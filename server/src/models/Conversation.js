import mongoose from "mongoose";

const citationSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
      required: true,
    },
    documentName: { type: String, required: true },
    pageNumber: { type: Number, required: true },
    score: { type: Number, required: true },
    matchType: {
      type: String,
      enum: ["vector", "keyword", "hybrid"],
      default: "vector",
    },
    snippet: { type: String, required: true },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    citations: {
      type: [citationSchema],
      default: [],
    },
    insufficientContext: {
      type: Boolean,
      default: false,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

// Public snapshots deliberately have no PDF identifiers, filenames, excerpts or scores.
const publicCitationSchema = new mongoose.Schema(
  { documentName: String, pageNumber: Number },
  { _id: false }
);

const publicMessageSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ["user", "assistant"] },
    content: String,
    insufficientContext: Boolean,
    citations: [publicCitationSchema],
    createdAt: Date,
  },
  { _id: false }
);

const snapshotSchema = new mongoose.Schema(
  { title: String, messages: [publicMessageSchema] },
  { _id: false }
);

const conversationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      default: "New Chat",
      maxlength: 120,
    },
    documentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Document",
      },
    ],
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      default: null,
      index: true,
    },
    isPinned: {
      type: Boolean,
      default: false,
      index: true,
    },
    pinnedAt: {
      type: Date,
      default: null,
    },
    shareId: {
      type: String,
      // A sparse index skips absent fields, but indexes an explicit null.
      set: (value) => value ?? undefined,
      unique: true,
      sparse: true,
    },
    sharedSnapshot: {
      type: snapshotSchema,
      select: false,
    },
    sharedAt: {
      type: Date,
      default: null,
    },
    messages: {
      type: [messageSchema],
      default: [],
    },
  },
  // Database startup normalizes legacy nulls before building the unique index.
  { timestamps: true, autoIndex: false }
);

conversationSchema.index({ userId: 1, isPinned: -1, updatedAt: -1 });
conversationSchema.index({ userId: 1, projectId: 1, updatedAt: -1 });

export const Conversation = mongoose.model("Conversation", conversationSchema);
