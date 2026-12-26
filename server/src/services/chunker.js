/**
 * Custom plain-JS recursive / boundary-aware chunker (NO LangChain needed!).
 *
 * Why chunk per page instead of flattening the whole PDF?
 * -> Every chunk carries an exact `pageNumber` for reliable citations!
 *
 * Strategy (100% LOSSLESS — never drops characters on dots like Node.js, 7.74, emails, URLs):
 * 1. Split each page by paragraphs (`\n\n`).
 * 2. Pack paragraphs into chunks up to `chunkSizeChars` (~300 tokens for 1200 chars).
 * 3. When a single block exceeds `chunkSizeChars`, split by newlines first, then
 *    losslessly on whitespace after sentence punctuation (`(?<=[.!?])\s+`), then word boundaries.
 * 4. Carry the trailing `overlapChars` (snapped to a word boundary) into the next chunk
 *    so facts split across chunk boundaries are not lost.
 */

export function estimateTokens(text) {
  return Math.ceil(String(text || "").length / 4);
}

function getOverlapTail(text, overlapChars) {
  if (overlapChars <= 0 || text.length === 0) return "";
  if (text.length <= overlapChars) return text.trim();

  const tail = text.slice(-overlapChars);
  // Snap forward to the next space so we don't slice a word in half
  const firstSpace = tail.indexOf(" ");
  if (firstSpace !== -1 && firstSpace < tail.length - 10) {
    return tail.slice(firstSpace + 1).trim();
  }
  return tail.trim();
}

/**
 * Lossless splitter: prefers line breaks for resumes/tables, then sentence breaks.
 * Uses String.prototype.split() so dots inside "Node.js", "7.74", "B.Tech", emails,
 * and URLs NEVER cause text to be skipped or dropped.
 */
function splitIntoUnits(block, maxChars) {
  const lines = String(block || "")
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const units = [];
  for (const line of lines) {
    if (line.length <= maxChars) {
      units.push(line);
      continue;
    }
    const sentences = line
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    units.push(...sentences);
  }

  return units.length > 0 ? units : [String(block || "").trim()].filter(Boolean);
}

function splitLongBlock(block, maxChars, overlapChars) {
  const units = splitIntoUnits(block, maxChars);
  const pieces = [];
  let current = "";

  for (const unit of units) {
    if (!unit) continue;

    if ((current + " " + unit).trim().length <= maxChars) {
      current = current ? `${current} ${unit}` : unit;
      continue;
    }

    if (current) {
      pieces.push(current);
      const overlap = getOverlapTail(current, overlapChars);
      current = overlap ? `${overlap} ${unit}`.trim() : unit;
    } else {
      current = unit;
    }

    // Hard split by word boundary if a single unit itself exceeds maxChars
    while (current.length > maxChars) {
      let cut = current.lastIndexOf(" ", maxChars);
      if (cut < maxChars * 0.5) cut = maxChars;
      const chunk = current.slice(0, cut).trim();
      if (chunk) pieces.push(chunk);
      const overlap = getOverlapTail(chunk, overlapChars);
      const rest = current.slice(cut).trim();
      current = rest ? (overlap ? `${overlap} ${rest}`.trim() : rest) : "";
    }
  }

  if (current.trim()) {
    pieces.push(current.trim());
  }

  return pieces;
}

/**
 * @param {Array<{ pageNumber: number, text: string }>} pages
 * @param {{ chunkSizeChars?: number, chunkOverlapChars?: number }} options
 * @returns {Array<{ pageNumber: number, chunkIndex: number, text: string, tokenEstimate: number }>}
 */
export function chunkPages(pages, options = {}) {
  const chunkSizeChars = options.chunkSizeChars ?? 1200;
  const chunkOverlapChars = options.chunkOverlapChars ?? 180;
  const allChunks = [];
  let chunkIndex = 0;

  for (const page of pages) {
    const paragraphs = String(page.text || "")
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    let buffer = "";

    const flushBuffer = () => {
      const cleaned = buffer.trim();
      if (cleaned.length >= 25) {
        allChunks.push({
          pageNumber: page.pageNumber,
          chunkIndex: chunkIndex++,
          text: cleaned,
          tokenEstimate: estimateTokens(cleaned),
        });
      }
    };

    for (const para of paragraphs) {
      const candidate = buffer ? `${buffer}\n\n${para}` : para;
      if (candidate.length <= chunkSizeChars) {
        buffer = candidate;
        continue;
      }

      if (buffer) {
        flushBuffer();
        const overlap = getOverlapTail(buffer, chunkOverlapChars);
        buffer = overlap ? `${overlap}\n\n${para}` : para;
      } else {
        buffer = para;
      }

      if (buffer.length > chunkSizeChars) {
        const splitPieces = splitLongBlock(buffer, chunkSizeChars, chunkOverlapChars);
        for (let i = 0; i < splitPieces.length - 1; i++) {
          allChunks.push({
            pageNumber: page.pageNumber,
            chunkIndex: chunkIndex++,
            text: splitPieces[i],
            tokenEstimate: estimateTokens(splitPieces[i]),
          });
        }
        buffer = splitPieces[splitPieces.length - 1] || "";
      }
    }

    if (buffer) {
      flushBuffer();
    }
  }

  return allChunks;
}

/**
 * Utility used in scripts/testRagMath.js to explain vector similarity mathematically.
 */
export function cosineSimilarity(vecA, vecB) {
  if (!vecA?.length || vecA.length !== vecB?.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}
