import { env } from "../config/env.js";
import { Document } from "../models/Document.js";
import { Chunk } from "../models/Chunk.js";
import { extractPdfPages } from "./pdfExtractor.js";
import { chunkPages } from "./chunker.js";
import { embedDocuments, extractScannedPdfWithOcr } from "./geminiService.js";

/**
 * Marks any PDFs stranded in pending/processing (e.g., after server restart/crash) as failed
 * so users never see an infinite spinner and can cleanly retry/re-upload.
 */
export async function recoverStaleDocuments() {
  const result = await Document.updateMany(
    { status: { $in: ["pending", "processing"] } },
    {
      $set: {
        status: "failed",
        statusMessage: "Interrupted by server restart",
        errorMessage: "Server restarted while processing this PDF. Click Retry to upload it again.",
      },
    }
  );
  return result.modifiedCount || 0;
}

/**
 * Background ingestion pipeline (Extract -> Optional Batched OCR -> Chunk -> Embed -> MongoDB Atlas).
 *
 * Returns HTTP 202 immediately so 100-page PDFs don't time out the upload request.
 * At 10,000-user scale, replace setImmediate() with Redis + BullMQ workers.
 */
export function queueDocumentIngestion(documentId, fileBuffer) {
  setImmediate(() => {
    processDocumentIngestion(documentId, fileBuffer).catch((err) => {
      console.error(`[Ingestion Fatal] Doc ${documentId}:`, err);
    });
  });
}

async function processDocumentIngestion(documentId, fileBuffer) {
  const doc = await Document.findById(documentId);
  if (!doc) return;

  try {
    doc.status = "processing";
    doc.statusMessage = "Extracting text from PDF pages...";
    doc.errorMessage = null;
    await doc.save();

    let { totalPages, pages, needsOcr } = await extractPdfPages(fileBuffer);
    doc.pageCount = totalPages;

    if (needsOcr) {
      if (totalPages > env.OCR_MAX_PAGES) {
        throw new Error(
          `This ${totalPages}-page PDF appears to be scanned/image-based. Automatic OCR currently supports up to ${env.OCR_MAX_PAGES} scanned pages.`
        );
      }
      doc.statusMessage = `Scanned PDF detected — running Gemini OCR on ${totalPages} pages...`;
      await doc.save();
      pages = await extractScannedPdfWithOcr(
        fileBuffer,
        totalPages,
        async (startPage, endPage, total) => {
          await Document.findByIdAndUpdate(documentId, {
            statusMessage: `Running OCR (pages ${startPage}-${endPage} of ${total})...`,
          });
        }
      );
    }

    const totalExtractedChars = pages.reduce((sum, p) => sum + p.text.length, 0);
    if (totalExtractedChars < 25) {
      throw new Error("Could not extract readable text from this PDF even with OCR.");
    }

    doc.statusMessage = `Chunking ${totalPages} pages${needsOcr ? " (OCR)" : ""}...`;
    await doc.save();

    const chunks = chunkPages(pages, {
      chunkSizeChars: env.CHUNK_SIZE_CHARS,
      chunkOverlapChars: env.CHUNK_OVERLAP_CHARS,
    });

    if (chunks.length === 0) {
      throw new Error("PDF text could not be split into usable chunks.");
    }

    doc.statusMessage = `Generating embeddings (0/${chunks.length} chunks)...`;
    await doc.save();

    const embeddings = await embedDocuments(
      chunks.map((c) => c.text),
      async (done, total) => {
        await Document.findByIdAndUpdate(documentId, {
          statusMessage: `Generating embeddings (${done}/${total} chunks)...`,
        });
      }
    );

    doc.statusMessage = "Saving vectors to MongoDB Atlas...";
    await doc.save();

    await Chunk.deleteMany({ documentId: doc._id });

    const chunkDocs = chunks.map((chunk, idx) => ({
      userId: doc.userId,
      documentId: doc._id,
      documentName: doc.originalName,
      pageNumber: chunk.pageNumber,
      chunkIndex: chunk.chunkIndex,
      text: chunk.text,
      tokenEstimate: chunk.tokenEstimate,
      embedding: embeddings[idx],
    }));

    const insertBatchSize = 100;
    for (let i = 0; i < chunkDocs.length; i += insertBatchSize) {
      await Chunk.insertMany(chunkDocs.slice(i, i + insertBatchSize), { ordered: false });
    }

    doc.chunkCount = chunkDocs.length;
    doc.status = "ready";
    doc.statusMessage = `Ready (${doc.pageCount} pages, ${doc.chunkCount} chunks)`;
    await doc.save();

    console.log(
      `[Ingestion Done] "${doc.originalName}" -> ${doc.pageCount} pages, ${doc.chunkCount} chunks${needsOcr ? " (OCR)" : ""}`
    );
  } catch (err) {
    console.error(`[Ingestion Failed] "${doc.originalName}":`, err.message);
    await Chunk.deleteMany({ documentId: doc._id }).catch(() => {});
    await Document.findByIdAndUpdate(documentId, {
      status: "failed",
      statusMessage: "Processing failed",
      errorMessage: err.message || "Unexpected error while processing PDF.",
    }).catch(() => {});
  }
}
