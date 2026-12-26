// Usage: node scripts/testWorkspace.js with a local MongoDB on port 27017.
// Always use an isolated, temporary database. Never connect using the app's URI.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import mongoose from "mongoose";

const port = Number(process.env.AIRIS_TEST_PORT || 27017);
assert(Number.isInteger(port) && port > 0 && port < 65536);
const dbName = "airis_test_" + randomUUID().replaceAll("-", "");
process.env.MONGODB_URI = "mongodb://127.0.0.1:" + port + "/" + dbName + "?directConnection=true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = randomUUID();
process.env.GEMINI_API_KEY = "offline-test";

const { createApp } = await import("../src/app.js");
const { Conversation } = await import("../src/models/Conversation.js");
const { Project } = await import("../src/models/Project.js");
const { Document } = await import("../src/models/Document.js");
const { Chunk } = await import("../src/models/Chunk.js");
const { prepareConversationIndexes, pruneMissingProjectDocuments } =
  await import("../src/services/workspaceMaintenance.js");

let server;
async function request(path, { method = "GET", token, body, expected = 200 } = {}) {
  const res = await fetch("http://127.0.0.1:" + server.address().port + "/api" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: "Bearer " + token }),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  assert.equal(res.status, expected, method + " " + path + ": " + JSON.stringify(data));
  if (path.startsWith("/chat/shared/")) assert.match(res.headers.get("cache-control"), /no-store/);
  return data;
}

async function register(name) {
  return request("/auth/register", {
    method: "POST", expected: 201,
    body: { name, email: name + "@example.com", password: randomUUID() },
  });
}

try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  assert.equal(mongoose.connection.name, dbName);
  server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { user, token } = await register("Owner");
  const other = await register("Other");
  const userId = new mongoose.Types.ObjectId(user.id);

  // Simulate older data on which the sparse index could not build.
  await Conversation.collection.insertMany([{ userId, shareId: null }, { userId, shareId: null }]);
  await prepareConversationIndexes();
  await prepareConversationIndexes();
  assert.equal(await Conversation.countDocuments({ shareId: { $exists: true } }), 0);
  const indexes = await Conversation.collection.indexes();
  assert(indexes.some((idx) => idx.key.shareId && idx.unique && idx.sparse));
  await Conversation.create([{ userId }, { userId }, { userId, shareId: null }]);
  assert.equal(await Conversation.countDocuments({ shareId: { $exists: true } }), 0);
  console.log("PASS legacy null cleanup, sparse index and multiple unshared chats");

  const [pdf, kept] = await Document.create(["private.pdf", "other.pdf"].map((originalName) => ({
    userId, originalName, sizeBytes: 125, status: "ready",
  })));
  const citation = {
    documentName: pdf.originalName, documentId: pdf._id, snippet: "private source text",
    score: 0.91, pageNumber: 7, matchType: "hybrid",
  };
  const conv = await Conversation.create({
    title: "First title", userId, documentIds: [pdf._id, kept._id],
    messages: [
      { role: "user", content: "Question" },
      { role: "assistant", content: "Answer", citations: [citation] },
    ],
  });
  const path = "/chat/conversations/" + conv._id;
  const share = () => request(path + "/share", { method: "POST", token });
  const revoke = () => request(path + "/share", { method: "DELETE", token });
  const read = (id, expected = 200) => request("/chat/shared/" + id, { expected });
  for (const method of ["POST", "DELETE"]) {
    await request(path + "/share", { method, token: other.token, expected: 404 });
  }
  const legacyId = "oldLiveLink12345";
  await Conversation.updateOne({ _id: conv._id }, { $set: { shareId: legacyId, sharedAt: new Date() } });
  await read(legacyId, 404);
  const links = await Promise.all([share(), share(), share()]);
  const id = links[0].shareId;
  assert.notEqual(id, legacyId);
  assert(links.every((link) => link.shareId === id));
  await read(legacyId, 404);
  await assert.rejects(Conversation.create({ userId, shareId: id }), { code: 11000 });
  const initial = await read(id);
  const snapshot = initial.conversation;
  assert.equal(snapshot.title, "First title");
  assert.deepEqual(snapshot.messages.map((m) => m.content), ["Question", "Answer"]);
  assert.deepEqual(snapshot.messages[1].citations, [{ documentName: "PDF 1", pageNumber: 7 }]);
  for (const value of [user.email, user.id, pdf.originalName, String(pdf._id), citation.snippet, "score", "matchType"]) {
    assert(!JSON.stringify(initial).includes(value), "Leaked private metadata: " + value);
  }
  const ownerChat = (await request(path, { token })).conversation;
  assert.equal(ownerChat.messages[1].citations[0].snippet, citation.snippet);
  assert(!("sharedSnapshot" in ownerChat));
  await request(path, { token, method: "PATCH", body: { title: "Later title" } });
  const active = await Conversation.findById(conv._id);
  active.messages.push({ role: "user", content: "Later question" });
  await active.save();
  assert.equal((await share()).shareId, id);
  assert.deepEqual(await read(id), initial);
  console.log("PASS frozen public responses, privacy, legacy links, ownership and concurrent sharing");

  const missing = new mongoose.Types.ObjectId();
  const project = await Project.create({ name: "Test", userId, documentIds: [pdf._id, kept._id, missing] });
  const otherDoc = await Document.create({ userId: other.user.id, originalName: "theirs.pdf", sizeBytes: 100 });
  const otherProject = await Project.create({ name: "Separate", userId: other.user.id, documentIds: [otherDoc._id] });
  const ids = async (record) => (await Project.findById(record._id)).documentIds.map(String);
  await pruneMissingProjectDocuments();
  await pruneMissingProjectDocuments();
  assert.deepEqual(await ids(project), [pdf, kept].map((d) => String(d._id)));
  await Chunk.create({
    userId, documentId: pdf._id, documentName: pdf.originalName, pageNumber: 7, chunkIndex: 0,
    text: citation.snippet, embedding: [1, 2],
  });
  await request("/documents/" + pdf._id, { method: "DELETE", token: other.token, expected: 404 });
  await request("/documents/" + pdf._id, { method: "DELETE", token });
  assert.equal(await Chunk.countDocuments({ documentId: pdf._id }), 0);
  assert.equal(await Document.findById(pdf._id), null);
  assert.deepEqual(await ids(project), [String(kept._id)]);
  assert.deepEqual(await ids(otherProject), [String(otherDoc._id)]);
  assert.deepEqual((await request(path, { token })).conversation.documentIds, [String(kept._id)]);
  assert.deepEqual(await read(id), initial);
  console.log("PASS old project repair, scoped PDF deletion and preserved conversation history");

  await revoke();
  await read(id, 404);
  const revoked = await Conversation.collection.findOne({ _id: conv._id });
  for (const field of ["shareId", "sharedSnapshot", "sharedAt"]) assert(!(field in revoked));
  const fresh = await share();
  assert.notEqual(fresh.shareId, id);
  assert.equal((await read(fresh.shareId)).conversation.messages.length, 3);
  await read(id, 404);
  await request(path, { token, method: "DELETE" });
  await read(fresh.shareId, 404);
  console.log("PASS link revocation, rotation and chat deletion");
} finally {
  if (server) server.close();
  if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
}
