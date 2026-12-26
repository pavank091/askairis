import { PDFParse } from "pdf-parse";
import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

/**
 * Checks PDF magic bytes (%PDF-) instead of trusting only extension/MIME header.
 */
export function assertPdfMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 5) {
    throw new AppError("Uploaded file is empty or corrupted.", 400, "INVALID_PDF");
  }
  const signature = buffer.subarray(0, 5).toString("ascii");
  if (signature !== "%PDF-") {
    throw new AppError("File content is not a valid PDF document.", 400, "INVALID_PDF_MAGIC");
  }
}

/**
 * Normalizes messy PDF spacing/control characters while preserving paragraph breaks.
 */
function cleanPageText(rawText) {
  return String(rawText || "")
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Strips pdf-parse v2's synthetic page separators like "-- 1 of 6 --" so
 * scanned/image PDFs are never mistaken for real text.
 */
function stripPageMarkers(rawText) {
  return String(rawText || "").replace(/^\s*--\s*\d+\s+of\s+\d+\s*--\s*$/gm, "");
}

/**
 * Extracts text page-by-page using pdf-parse v2.
 * Returns { totalPages, pages: [{ pageNumber, text }], needsOcr }.
 */
export async function extractPdfPages(buffer) {
  assertPdfMagicBytes(buffer);

  let parser = null;
  try {
    parser = new PDFParse({ data: buffer });
    const result = await parser.getText();

    const totalPages = result?.total ?? result?.pages?.length ?? 0;
    if (totalPages === 0) {
      throw new AppError("Could not detect any pages in this PDF.", 400, "EMPTY_PDF");
    }

    if (totalPages > env.MAX_PDF_PAGES) {
      throw new AppError(
        `This PDF has ${totalPages} pages. Maximum allowed limit is ${env.MAX_PDF_PAGES} pages.`,
        400,
        "PDF_PAGE_LIMIT_EXCEEDED"
      );
    }

    const rawPages = Array.isArray(result?.pages) ? result.pages : [];
    const pages = rawPages
      .map((page, index) => ({
        pageNumber: page.num ?? index + 1,
        text: cleanPageText(stripPageMarkers(page.text)),
      }))
      .filter((page) => page.text.length > 0);

    // Only use flat result.text fallback if pdf-parse returned no per-page array at all
    if (rawPages.length === 0 && typeof result?.text === "string") {
      const cleanedFlat = cleanPageText(stripPageMarkers(result.text));
      if (cleanedFlat.length > 0) {
        pages.push({ pageNumber: 1, text: cleanedFlat });
      }
    }

    const totalChars = pages.reduce((sum, p) => sum + p.text.length, 0);
    const needsOcr = totalChars < 30;

    return { totalPages, pages: needsOcr ? [] : pages, needsOcr };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      `Failed to parse PDF: ${err.message || "corrupted or password-protected PDF."}`,
      400,
      "PDF_PARSE_FAILED"
    );
  } finally {
    if (parser && typeof parser.destroy === "function") {
      await parser.destroy().catch(() => {});
    }
  }
}
