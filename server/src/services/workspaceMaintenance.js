import { Conversation } from "../models/Conversation.js";
import { Document } from "../models/Document.js";
import { Project } from "../models/Project.js";

export async function prepareConversationIndexes() {
  // The previous default could prevent the index building on an existing DB.
  // Only touch BSON nulls. Missing fields and real share tokens are left intact.
  await Conversation.collection.updateMany(
    { shareId: { $type: "null" } },
    { $unset: { shareId: 1 } }
  );
  await Conversation.createIndexes();
}

// Repair references left by older releases without overwriting project edits
// or changing the projects' last-edited times.
export async function pruneMissingProjectDocuments() {
  const stale = Project.aggregate([
    { $match: { "documentIds.0": { $exists: true } } },
    { $lookup: {
      from: Document.collection.name,
      localField: "documentIds",
      foreignField: "_id",
      as: "existing",
    } },
    { $project: { userId: 1, missing: { $setDifference: ["$documentIds", "$existing._id"] } } },
    { $match: { "missing.0": { $exists: true } } },
  ]).cursor({ batchSize: 100 });

  for await (const { _id, userId, missing } of stale) {
    await Project.updateOne(
      { _id, userId },
      { $pull: { documentIds: { $in: missing } } },
      { timestamps: false }
    );
  }
}
