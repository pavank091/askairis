import { createSnapshot } from "../services/shareSnapshot.js";
import crypto from "node:crypto";
import mongoose from "mongoose";
import { z } from "zod";
import { Conversation } from "../models/Conversation.js";
import { Document } from "../models/Document.js";
import { Project } from "../models/Project.js";
import { answerQuestionWithRag, streamQuestionWithRag } from "../services/ragService.js";
import {
  getUserUsage,
  refundDailyQuestionQuota,
  reserveDailyQuestionQuota,
} from "../services/quotaService.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const askSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, "Please enter a question.")
    .max(1500, "Question is too long (max 1500 characters)."),
  conversationId: z.string().optional().nullable(),
  documentIds: z.array(z.string()).max(20).optional().default([]),
  projectId: z.string().optional().nullable(),
});

const updateConversationSchema = z.object({
  title: z.string().trim().min(1, "Title cannot be empty.").max(120).optional(),
  isPinned: z.boolean().optional(),
  projectId: z.string().nullable().optional(),
});

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function serializeConversationMeta(conv) {
  return {
    _id: conv._id,
    title: conv.title,
    documentIds: conv.documentIds || [],
    projectId: conv.projectId || null,
    isPinned: Boolean(conv.isPinned),
    pinnedAt: conv.pinnedAt || null,
    shareId: conv.shareId || null,
    sharedAt: conv.sharedAt || null,
    updatedAt: conv.updatedAt,
    createdAt: conv.createdAt,
  };
}

async function resolveAskContext(req) {
  const { question, conversationId, documentIds, projectId } = askSchema.parse(req.body);

  // Verify user owns all requested documents (IDOR defense!) and ensure they are ready
  const readyFilter = { userId: req.user.id, status: "ready" };
  if (documentIds.length > 0) {
    for (const id of documentIds) {
      if (!mongoose.isValidObjectId(id)) {
        throw new AppError("Invalid document ID in selection.", 400, "INVALID_DOCUMENT_ID");
      }
    }
    readyFilter._id = { $in: documentIds };
  }

  const readyDocs = await Document.find(readyFilter).select("_id originalName");
  if (readyDocs.length === 0) {
    throw new AppError(
      "Upload and wait for at least one PDF to finish processing before asking questions.",
      400,
      "NO_READY_DOCUMENTS"
    );
  }

  const targetDocIds = readyDocs.map((d) => d._id);

  let conversation = null;
  if (conversationId) {
    if (!mongoose.isValidObjectId(conversationId)) {
      throw new AppError("Invalid conversation ID.", 400, "INVALID_CONVERSATION_ID");
    }
    conversation = await Conversation.findOne({ _id: conversationId, userId: req.user.id });
    if (!conversation) {
      throw new AppError("Conversation not found.", 404, "CONVERSATION_NOT_FOUND");
    }
  } else {
    let validProjectId = null;
    if (projectId) {
      if (!mongoose.isValidObjectId(projectId)) {
        throw new AppError("Invalid project ID.", 400, "INVALID_PROJECT_ID");
      }
      const proj = await Project.findOne({ _id: projectId, userId: req.user.id }).select("_id");
      if (!proj) {
        throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
      }
      validProjectId = proj._id;
    }

    conversation = new Conversation({
      userId: req.user.id,
      title: question.length > 55 ? `${question.slice(0, 55).trim()}...` : question,
      documentIds: targetDocIds,
      projectId: validProjectId,
      messages: [],
    });
  }

  return { question, conversation, targetDocIds };
}

/**
 * Public read-only shared chat snapshot (NO auth required, NO user email/userId exposed).
 */
export const getSharedConversation = asyncHandler(async (req, res) => {
  const shareId = String(req.params.shareId || "").trim();
  if (!shareId || !/^[a-zA-Z0-9_-]{8,40}$/.test(shareId)) {
    throw new AppError("Invalid share link.", 400, "INVALID_SHARE_ID");
  }

  // An old live link has no reliable historical boundary. Never serve the live conversation.
  res.set("Cache-Control", "private, no-store");
  const conv = await Conversation.findOne({ shareId })
    .select("-_id sharedAt sharedSnapshot.title sharedSnapshot.messages.role sharedSnapshot.messages.content " +
      "sharedSnapshot.messages.createdAt sharedSnapshot.messages.insufficientContext " +
      "sharedSnapshot.messages.citations.documentName sharedSnapshot.messages.citations.pageNumber")
    .lean();

  if (!conv?.sharedSnapshot) {
    throw new AppError("This link is unavailable. Ask the owner for a new snapshot.", 404, "SHARE_NOT_FOUND");
  }

  res.json({
    conversation: {
      title: conv.sharedSnapshot.title,
      sharedAt: conv.sharedAt,
      updatedAt: conv.sharedAt,
      messages: conv.sharedSnapshot.messages,
    },
  });
});

export const listConversations = asyncHandler(async (req, res) => {
  const q = String(req.query.q || "").trim();
  const projectFilter = req.query.projectId ? String(req.query.projectId).trim() : null;

  const filter = { userId: req.user.id };

  if (projectFilter && projectFilter !== "all") {
    if (!mongoose.isValidObjectId(projectFilter)) {
      throw new AppError("Invalid project filter.", 400, "INVALID_PROJECT_ID");
    }
    filter.projectId = projectFilter;
  }

  if (q) {
    const safeRegex = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ title: safeRegex }, { "messages.content": safeRegex }];
  }

  const conversations = await Conversation.find(filter)
    .sort({ isPinned: -1, pinnedAt: -1, updatedAt: -1 })
    .limit(100)
    .select("title documentIds projectId isPinned pinnedAt shareId sharedAt updatedAt createdAt")
    .lean();

  res.json({ conversations: conversations.map(serializeConversationMeta) });
});

export const getConversation = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError("Invalid conversation ID.", 400, "INVALID_CONVERSATION_ID");
  }
  const conversation = await Conversation.findOne({
    _id: req.params.id,
    userId: req.user.id,
  });
  if (!conversation) {
    throw new AppError("Conversation not found.", 404, "CONVERSATION_NOT_FOUND");
  }
  res.json({ conversation });
});

export const updateConversation = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError("Invalid conversation ID.", 400, "INVALID_CONVERSATION_ID");
  }
  const data = updateConversationSchema.parse(req.body);

  const conv = await Conversation.findOne({
    _id: req.params.id,
    userId: req.user.id,
  });
  if (!conv) {
    throw new AppError("Conversation not found.", 404, "CONVERSATION_NOT_FOUND");
  }

  if (data.title !== undefined) {
    conv.title = data.title;
  }

  if (data.isPinned !== undefined) {
    conv.isPinned = data.isPinned;
    conv.pinnedAt = data.isPinned ? new Date() : null;
  }

  if (data.projectId !== undefined) {
    if (data.projectId === null || data.projectId === "") {
      conv.projectId = null;
    } else {
      if (!mongoose.isValidObjectId(data.projectId)) {
        throw new AppError("Invalid project ID.", 400, "INVALID_PROJECT_ID");
      }
      const proj = await Project.findOne({ _id: data.projectId, userId: req.user.id }).select("_id");
      if (!proj) {
        throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
      }
      conv.projectId = proj._id;
    }
  }

  await conv.save();
  res.json({ conversation: serializeConversationMeta(conv) });
});

export const createShareLink = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError("Invalid conversation ID.", 400, "INVALID_CONVERSATION_ID");
  }
  const owner = { _id: req.params.id, userId: req.user.id };
  const unshared = { ...owner, sharedSnapshot: null };
  const source = await Conversation.findOne(unshared).select("title messages").lean();

  // Publish the token and frozen transcript together. A second Share click
  // returns the winner's link without extending the existing snapshot.
  let conv;
  if (source) {
    conv = await Conversation.findOneAndUpdate(
      unshared,
      {
        $set: {
          shareId: crypto.randomBytes(12).toString("base64url"),
          sharedAt: new Date(),
          sharedSnapshot: createSnapshot(source),
        },
      },
      { new: true, runValidators: true }
    ).select("-messages");
  }
  if (!conv) {
    conv = await Conversation.findOne({ ...owner, sharedSnapshot: { $ne: null } }).select("-messages");
  }
  if (!conv?.shareId) {
    throw new AppError("Conversation not found.", 404, "CONVERSATION_NOT_FOUND");
  }

  res.json({
    shareId: conv.shareId,
    sharedAt: conv.sharedAt,
    conversation: serializeConversationMeta(conv),
  });
});

export const revokeShareLink = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError("Invalid conversation ID.", 400, "INVALID_CONVERSATION_ID");
  }
  const conv = await Conversation.findOneAndUpdate(
    { _id: req.params.id, userId: req.user.id },
    { $unset: { shareId: 1, sharedAt: 1, sharedSnapshot: 1 } },
    { new: true }
  ).select("-messages");
  if (!conv) {
    throw new AppError("Conversation not found.", 404, "CONVERSATION_NOT_FOUND");
  }

  res.json({
    message: "Share link revoked.",
    conversation: serializeConversationMeta(conv),
  });
});

export const deleteConversation = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError("Invalid conversation ID.", 400, "INVALID_CONVERSATION_ID");
  }
  const deleted = await Conversation.findOneAndDelete({
    _id: req.params.id,
    userId: req.user.id,
  });
  if (!deleted) {
    throw new AppError("Conversation not found.", 404, "CONVERSATION_NOT_FOUND");
  }
  res.json({ message: "Conversation deleted.", deletedConversationId: deleted._id });
});

export const askQuestion = asyncHandler(async (req, res) => {
  const { question, conversation, targetDocIds } = await resolveAskContext(req);
  const quota = await reserveDailyQuestionQuota(req.user.id);

  let ragResult;
  try {
    ragResult = await answerQuestionWithRag({
      userId: req.user.id,
      documentIds: targetDocIds,
      question,
      history: conversation.messages,
    });
  } catch (err) {
    await refundDailyQuestionQuota(req.user.id, quota.dateKey);
    throw err;
  }

  const userMsg = { role: "user", content: question, citations: [] };
  const assistantMsg = {
    role: "assistant",
    content: ragResult.answer,
    citations: ragResult.citations,
    insufficientContext: ragResult.insufficientContext,
  };

  conversation.documentIds = targetDocIds;
  conversation.messages.push(userMsg, assistantMsg);
  await conversation.save();

  const usage = await getUserUsage(req.user.id);
  res.json({
    conversationId: conversation._id,
    title: conversation.title,
    projectId: conversation.projectId || null,
    message: conversation.messages[conversation.messages.length - 1],
    messages: conversation.messages,
    usage,
  });
});

/**
 * Server-Sent Events (SSE) streaming endpoint for live typing UX.
 * Emits: `status`, `token`, `done`, `error`.
 */
export const askQuestionStream = asyncHandler(async (req, res) => {
  const { question, conversation, targetDocIds } = await resolveAskContext(req);
  const quota = await reserveDailyQuestionQuota(req.user.id);

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") res.flushHeaders();

  let clientClosed = false;
  req.on("close", () => {
    clientClosed = true;
  });

  const sendEvent = (event, data) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const ragResult = await streamQuestionWithRag({
      userId: req.user.id,
      documentIds: targetDocIds,
      question,
      history: conversation.messages,
      onStatus: (message) => sendEvent("status", { message }),
      onToken: (text) => sendEvent("token", { text }),
    });

    const userMsg = { role: "user", content: question, citations: [] };
    const assistantMsg = {
      role: "assistant",
      content: ragResult.answer,
      citations: ragResult.citations,
      insufficientContext: ragResult.insufficientContext,
    };

    conversation.documentIds = targetDocIds;
    conversation.messages.push(userMsg, assistantMsg);
    await conversation.save();

    const usage = await getUserUsage(req.user.id);
    sendEvent("done", {
      conversationId: conversation._id,
      title: conversation.title,
      projectId: conversation.projectId || null,
      message: conversation.messages[conversation.messages.length - 1],
      messages: conversation.messages,
      usage,
    });
  } catch (err) {
    await refundDailyQuestionQuota(req.user.id, quota.dateKey);
    sendEvent("error", {
      error: err?.message || "Failed to generate streamed answer.",
    });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});
