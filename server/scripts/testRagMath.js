/**
 * Standalone sanity check (NO API key or MongoDB needed!)
 * Run: npm run test:math
 *
 * Verifies:
 * 1. Custom page-aware chunking + overlap
 * 2. Cosine similarity math
 * 3. Hybrid Search Reciprocal Rank Fusion (RRF)
 * 4. Refusal answer detection (prevents fake citation pills)
 * 5. Follow-up query rewrite heuristic
 */
import assert from "node:assert/strict";
import { chunkPages, cosineSimilarity } from "../src/services/chunker.js";

// Test pure helpers directly without loading env-gated services
const dummyEnvBackup = {
  MONGODB_URI: process.env.MONGODB_URI,
  JWT_SECRET: process.env.JWT_SECRET,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
};
process.env.MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test_secret_key_at_least_16_chars";
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || "test_dummy_key";

const { fuseHybridResults, isRefusalAnswer } = await import("../src/services/ragService.js");
const { needsFollowUpRewrite } = await import("../src/services/geminiService.js");
const { createCorsOriginChecker } = await import("../src/app.js");

const samplePages = [
  {
    pageNumber: 1,
    text: [
      "Retrieval-Augmented Generation (RAG) combines semantic search with large language models. Instead of retraining a model on private PDFs, we retrieve relevant chunks at query time.",
      "Chunk overlap ensures that a sentence or idea spanning two adjacent chunks is preserved in both chunks, reducing lost context during vector search.",
      "MongoDB Atlas Vector Search indexes dense float arrays called embeddings and compares them using cosine similarity along with pre-filters like userId for tenant isolation.",
    ].join("\n\n"),
  },
  {
    pageNumber: 2,
    text: "Hallucination happens when an LLM invents unsupported facts. Grounding prompts, low temperature, similarity thresholds, and page citations keep answers trustworthy.",
  },
];

const chunks = chunkPages(samplePages, { chunkSizeChars: 260, chunkOverlapChars: 50 });

console.log("=== Chunker Output ===");
for (const c of chunks) {
  console.log(`[Chunk ${c.chunkIndex} | Page ${c.pageNumber} | ~${c.tokenEstimate} tokens] ${c.text}\n`);
}
assert.ok(chunks.length >= 3, "Expected multiple chunks across 2 pages");
assert.equal(chunks[0].pageNumber, 1, "First chunk must track page 1");
assert.equal(chunks[chunks.length - 1].pageNumber, 2, "Last chunk must track page 2");

// Regression test: lossless chunking with dots inside names, decimals, emails, URLs & Node.js/Express.js
const resumeText = [
  "Pavan Kumar +91-6301182371",
  "B.TECH pavank.ug24.ec@nitp.ac.in",
  "Electronics & Communication Engineering linkedin.com/in/pavandotcom",
  "National Institute of Technology, Patna github.com/pavank091",
  "Education",
  "B.Tech., ECE National Institute of Technology, Patna 7.74 Sep 2026",
  "Senior Secondary Sri Medha V Junior College/TSBIE 92.5 May 2023",
  "Secondary S.T Anthony's School/Telangana SSC 10.0 May 2021",
  "Projects",
  "URL Shortener Sep 2026 Tools: Node.js, Express.js, MongoDB, Mongoose, EJS, JavaScript",
  "Developed a URL shortening web application. Implemented RESTful APIs using Node.js and Express.js for URL creation, redirection, and request handling.",
  "Spreadsheet Application June 2026 Tools: HTML, CSS, JavaScript, Local Storage. Built formulas including SUM, AVG, MIN, and MAX.",
  "Skills: Programming Languages: C++, JavaScript, Python. Technologies: HTML, CSS, React.js, Node.js, Express.js, MongoDB, Mongoose, EJS.",
  "Achievements: NPTEL Top 5%. LeetCode Rank 3,477. Kabaddi Regional Level.",
  "Positions of Responsibility: Web Co-Lead, Web and Coding Club/NITP. Technical Team Member, Robotics Club/NITP.",
].join("\n");
const resumeChunks = chunkPages([{ pageNumber: 1, text: resumeText }], {
  chunkSizeChars: 450,
  chunkOverlapChars: 80,
});
const joinedResume = resumeChunks.map((c) => c.text).join(" ");
for (const mustKeep of [
  "Pavan Kumar",
  "pavank.ug24.ec@nitp.ac.in",
  "linkedin.com/in/pavandotcom",
  "7.74",
  "92.5",
  "10.0",
  "Implemented RESTful APIs using Node.js and Express.js",
  "React.js, Node.js, Express.js",
  "Web Co-Lead",
]) {
  assert.ok(joinedResume.includes(mustKeep), `Chunker dropped text: "${mustKeep}"`);
}
console.log("=== Lossless Resume Chunker Regression === OK (" + resumeChunks.length + " chunks)");

// Cosine similarity intuition demo
const car = [0.9, 0.8, 0.1];
const automobile = [0.88, 0.82, 0.12];
const banana = [0.05, 0.1, 0.95];
const simCarAuto = cosineSimilarity(car, automobile);
const simCarBanana = cosineSimilarity(car, banana);
console.log("=== Cosine Similarity Demo ===");
console.log(`similarity("car", "automobile") = ${simCarAuto.toFixed(4)}`);
console.log(`similarity("car", "banana")     = ${simCarBanana.toFixed(4)}`);
assert.ok(simCarAuto > 0.99 && simCarBanana < 0.3);

// Hybrid RRF fusion test
const vectorHits = [
  { _id: "c1", documentId: "d1", pageNumber: 1, text: "alpha", score: 0.82 },
  { _id: "c2", documentId: "d1", pageNumber: 2, text: "beta", score: 0.78 },
];
const keywordHits = [
  { _id: "c2", documentId: "d1", pageNumber: 2, text: "beta INV-2049", textScore: 2.1 },
  { _id: "c3", documentId: "d1", pageNumber: 3, text: "roll 2301128", textScore: 1.8 },
];
const fused = fuseHybridResults(vectorHits, keywordHits, 3);
assert.equal(fused[0]._id, "c2", "Chunk appearing in both vector & keyword must rank #1 via RRF");
assert.equal(fused[0].matchType, "hybrid");
assert.equal(fused.find((x) => x._id === "c1")?.matchType, "vector");
assert.equal(fused.find((x) => x._id === "c3")?.matchType, "keyword");
console.log("=== Hybrid RRF Test ===");
console.log(fused.map((x) => `${x._id}:${x.matchType}`).join(" > "));

// Refusal detection test
assert.equal(isRefusalAnswer("I could not find this answer in the uploaded PDF(s)."), true);
assert.equal(isRefusalAnswer("That information is not mentioned in the uploaded PDF."), true);
assert.equal(isRefusalAnswer("Ankita Kumari scored 8.5 CGPA (Page 2)."), false);
console.log("=== Refusal Detection Test === OK");

// Follow-up heuristic test
assert.equal(needsFollowUpRewrite("What about semester 3?", [{ role: "user", content: "hi" }]), true);
assert.equal(needsFollowUpRewrite("Explain that point", [{ role: "assistant", content: "ok" }]), true);
assert.equal(needsFollowUpRewrite("Who won the 2022 FIFA World Cup according to the PDF?", []), false);
console.log("=== Follow-Up Rewrite Heuristic === OK");

// Multi-origin CORS checker test
const checkCors = createCorsOriginChecker(["http://localhost:5173/", "https://docmind.vercel.app"]);
await new Promise((resolve, reject) => {
  checkCors("http://localhost:5173", (err, ok) => (err || !ok ? reject(err) : resolve()));
});
await new Promise((resolve, reject) => {
  checkCors("https://docmind.vercel.app/", (err, ok) => (err || !ok ? reject(err) : resolve()));
});
await new Promise((resolve, reject) => {
  checkCors("https://evil.example.com", (err) => (err ? resolve() : reject(new Error("Should block"))));
});
console.log("=== Multi-Origin CORS Test === OK");

// Restore env
for (const [k, v] of Object.entries(dummyEnvBackup)) {
  if (v === undefined) delete process.env[k];
  else process.env[k] = v;
}

console.log("\nAll RAG math, hybrid RRF, refusal, follow-up & CORS checks passed!");
