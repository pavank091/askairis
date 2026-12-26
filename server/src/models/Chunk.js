import mongoose from "mongoose";

const chunkSchema = new mongoose.Schema(
  {
    // Stored as ObjectId for Atlas Vector Search pre-filtering (strict multi-user isolation)
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
      required: true,
      index: true,
    },
    documentName: {
      type: String,
      required: true,
    },
    pageNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    text: {
      type: String,
      required: true,
    },
    tokenEstimate: {
      type: Number,
      default: 0,
    },
    // Fixed-length float vector (default 768 dims from gemini-embedding-001)
    embedding: {
      type: [Number],
      required: true,
      select: false,
    },
  },
  { timestamps: true }
);

chunkSchema.index({ userId: 1, documentId: 1, chunkIndex: 1 });
// Standard MongoDB text index for Hybrid Search (BM25-style keyword leg alongside $vectorSearch)
// Does NOT count against Atlas M0's 3-index Atlas Search / Vector Search limit.
chunkSchema.index({ text: "text", documentName: "text" }, { name: "chunk_text_search" });

export const Chunk = mongoose.model("Chunk", chunkSchema);
