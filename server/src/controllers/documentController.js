import crypto from "node:crypto";
import path from "node:path";
import { env } from "../config/env.js";
import { Document } from "../models/Document.js";
import { Chunk } from "../models/Chunk.js";
import { Conversation } from "../models/Conversation.js";
import { Project } from "../models/Project.js";
import { assertPdfMagicBytes } from "../services/pdfExtractor.js";
import { queueDocumentIngestion } from "../services/ingestionService.js";
import { getUserUsage } from "../services/quotaService.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

function sanitizeFilename(name) {
  const base = path.basename(String(name || "document.pdf")).replace(/[^\w.\- ()]/g, "_");
  return base.slice(0, 180) || "document.pdf";
}

export const uploadDocuments = asyncHandler(async (req, res) => {
  const files = req.files?.length ? req.files : req.file ? [req.file] : [];
  if (files.length === 0) {
    throw new AppError("Please attach at least one PDF file under field 'files'.", 400, "NO_FILE");
  }

  let activeDocCount = await Document.countDocuments({
    userId: req.user.id,
    status: { $in: ["pending", "processing", "ready"] },
  });

  if (activeDocCount >= env.MAX_DOCS_PER_USER) {
    throw new AppError(
      `Document limit reached (${env.MAX_DOCS_PER_USER} PDFs per account). Delete an existing PDF to upload more.`,
      429,
      "DOC_QUOTA_EXCEEDED"
    );
  }

  const created = [];
  const skipped = [];

  for (const file of files) {
    const safeName = sanitizeFilename(file.originalname);

    if (activeDocCount >= env.MAX_DOCS_PER_USER) {
      skipped.push({
        originalName: safeName,
        reason: `Account limit of ${env.MAX_DOCS_PER_USER} PDFs reached.`,
      });
      continue;
    }

    try {
      assertPdfMagicBytes(file.buffer);
    } catch (err) {
      skipped.push({ originalName: safeName, reason: err.message });
      continue;
    }

    const contentHash = crypto.createHash("sha256").update(file.buffer).digest("hex");

    // Duplicate protection: avoids wasting Gemini embedding quota & Atlas M0 512 MB storage
    const duplicate = await Document.findOne({
      userId: req.user.id,
      contentHash,
      status: { $in: ["pending", "processing", "ready"] },
    });

    if (duplicate) {
      skipped.push({
        originalName: safeName,
        reason: `Already uploaded as "${duplicate.originalName}" (${duplicate.status}).`,
      });
      continue;
    }

    const doc = await Document.create({
      userId: req.user.id,
      originalName: safeName,
      mimeType: "application/pdf",
      sizeBytes: file.size,
      contentHash,
      status: "pending",
      statusMessage: "Queued for processing...",
    });

    queueDocumentIngestion(doc._id, file.buffer);
    created.push(doc);
    activeDocCount++;
  }

  if (created.length === 0) {
    throw new AppError(
      skipped[0]?.reason || "No valid PDF files were accepted.",
      400,
      "UPLOAD_REJECTED"
    );
  }

  const usage = await getUserUsage(req.user.id);
  // 202 Accepted: PDF ingestion runs asynchronously in the background
  res.status(202).json({
    message: `${created.length} PDF(s) queued for processing.`,
    documents: created,
    skipped,
    usage,
  });
});

export const listDocuments = asyncHandler(async (req, res) => {
  const [documents, usage] = await Promise.all([
    Document.find({ userId: req.user.id }).sort({ createdAt: -1 }).select("-contentHash"),
    getUserUsage(req.user.id),
  ]);
  res.json({ documents, usage });
});

export const getDocumentById = asyncHandler(async (req, res) => {
  const doc = await Document.findOne({ _id: req.params.id, userId: req.user.id }).select(
    "-contentHash"
  );
  if (!doc) {
    throw new AppError("Document not found.", 404, "DOCUMENT_NOT_FOUND");
  }
  res.json({ document: doc });
});

export const deleteDocument = asyncHandler(async (req, res) => {
  const doc = await Document.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
  if (!doc) {
    throw new AppError("Document not found.", 404, "DOCUMENT_NOT_FOUND");
  }

  // Only detach this user's deleted file. Preserve saved answers and shared snapshots.
  const references = { userId: req.user.id, documentIds: doc._id };
  const detach = { $pull: { documentIds: doc._id } };
  const [chunkResult] = await Promise.all([
    Chunk.deleteMany({ documentId: doc._id, userId: req.user.id }),
    Conversation.updateMany(references, detach),
    Project.updateMany(references, detach),
  ]);

  const usage = await getUserUsage(req.user.id);
  res.json({
    message: `Deleted "${doc.originalName}" and ${chunkResult.deletedCount} chunk(s).`,
    deletedDocumentId: doc._id,
    deletedChunks: chunkResult.deletedCount,
    usage,
  });
});
