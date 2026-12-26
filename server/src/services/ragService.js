import mongoose from "mongoose";
import { env } from "../config/env.js";
import { Chunk } from "../models/Chunk.js";
import {
  embedQuery,
  generateGroundedAnswer,
  rewriteFollowUpQuery,
  streamGroundedAnswer,
} from "./geminiService.js";
import { AppError } from "../utils/AppError.js";

/**
 * Pure helper: Reciprocal Rank Fusion (RRF) merges vector + keyword rankings cleanly
 * without needing fragile score normalization across cosine vs BM25 scales.
 */
export function fuseHybridResults(vectorMatches = [], keywordMatches = [], topK = 6, k = 60) {
  const byId = new Map();

  vectorMatches.forEach((doc, idx) => {
    const id = String(doc._id);
    const rrf = 1 / (k + idx + 1);
    byId.set(id, {
      ...doc,
      vectorScore: Number(doc.score ?? 0),
      keywordScore: 0,
      rrfScore: rrf,
      matchType: "vector",
    });
  });

  keywordMatches.forEach((doc, idx) => {
    const id = String(doc._id);
    const rrf = 1 / (k + idx + 1);
    const existing = byId.get(id);
    if (existing) {
      existing.keywordScore = Number(doc.textScore ?? 0);
      existing.rrfScore += rrf;
      existing.matchType = "hybrid";
    } else {
      byId.set(id, {
        ...doc,
        score: Number(doc.score ?? 0),
        vectorScore: 0,
        keywordScore: Number(doc.textScore ?? 0),
        rrfScore: rrf,
        matchType: "keyword",
      });
    }
  });

  return [...byId.values()]
    .sort((a, b) => b.rrfScore - a.rrfScore || b.vectorScore - a.vectorScore)
    .slice(0, topK);
}

/**
 * Reliable refusal detection so irrelevant source pills are NEVER displayed
 * when the model explicitly says it could not find the answer in the PDF.
 */
export function isRefusalAnswer(answerText = "") {
  const text = String(answerText || "").trim();
  if (!text) return true;
  return /could not find (this|any|relevant|the) (answer|information)|not (mentioned|present|found|included|stated|available|provided) in the (uploaded|provided|selected) pdf|cannot find (this|any|relevant) (answer|information)|does not contain (enough |relevant )?information to answer/i.test(
    text
  );
}

function buildCitations(chunks = []) {
  const seen = new Map();
  for (const chunk of chunks) {
    const key = `${chunk.documentId}:${chunk.pageNumber}`;
    const score = Number((chunk.vectorScore ?? chunk.score ?? 0).toFixed(3));
    const existing = seen.get(key);
    if (!existing || score > existing.score) {
      seen.set(key, {
        documentId: chunk.documentId,
        documentName: chunk.documentName,
        pageNumber: chunk.pageNumber,
        score,
        matchType: chunk.matchType || "vector",
        snippet:
          chunk.text.length > 240 ? `${chunk.text.slice(0, 240).trim()}...` : chunk.text,
      });
    }
  }
  return [...seen.values()].sort((a, b) => b.score - a.score);
}

/**
 * Extracts high-signal search tokens (especially exact IDs, roll numbers, codes) for keyword search.
 */
function buildKeywordQuery(text) {
  const stopWords = new Set([
    "what", "when", "where", "which", "whose", "whom", "with", "from", "into", "about",
    "tell", "give", "show", "list", "find", "explain", "does", "have", "that", "this",
    "your", "their", "there", "were", "been", "being", "some", "many", "much", "more",
    "most", "only", "very", "also", "then", "than", "they", "them", "will", "would",
    "could", "should", "pdf", "pdfs", "page", "pages", "document", "documents", "uploaded",
  ]);
  const tokens = String(text || "")
    .replace(/[^\w\s-]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !stopWords.has(t.toLowerCase()));
  return [...new Set(tokens)].slice(0, 12).join(" ");
}

async function retrieveRelevantChunks({ userId, documentIds = [], question, history = [], onStatus }) {
  const emit = (msg) => {
    if (typeof onStatus === "function") onStatus(msg);
  };

  let retrievalQuery = question;
  if (history.length > 0) {
    emit("Understanding follow-up context...");
    retrievalQuery = await rewriteFollowUpQuery(question, history);
  }

  emit("Reading your PDFs...");

  const queryVector = await embedQuery(retrievalQuery);
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const docObjectIds =
    Array.isArray(documentIds) && documentIds.length > 0
      ? documentIds.map((id) => new mongoose.Types.ObjectId(id))
      : null;

  const vectorFilter = { userId: userObjectId };
  if (docObjectIds) {
    vectorFilter.documentId = { $in: docObjectIds };
  }

  const candidateLimit = Math.max(env.RAG_TOP_K * 2, 10);

  const vectorPromise = Chunk.aggregate([
    {
      $vectorSearch: {
        index: env.VECTOR_INDEX_NAME,
        path: "embedding",
        queryVector,
        numCandidates: Math.max(60, candidateLimit * 10),
        limit: candidateLimit,
        filter: vectorFilter,
      },
    },
    {
      $project: {
        _id: 1,
        documentId: 1,
        documentName: 1,
        pageNumber: 1,
        chunkIndex: 1,
        text: 1,
        score: { $meta: "vectorSearchScore" },
      },
    },
  ]).catch((err) => {
    const msg = String(err?.message || "");
    if (msg.includes("index") || msg.includes("vectorSearch") || msg.includes("$vectorSearch")) {
      throw new AppError(
        `Atlas Vector Search index "${env.VECTOR_INDEX_NAME}" is missing or still building. Verify it in MongoDB Atlas (ragbot.chunks).`,
        503,
        "VECTOR_INDEX_MISSING"
      );
    }
    throw err;
  });

  const keywordQuery = env.HYBRID_SEARCH_ENABLED ? buildKeywordQuery(retrievalQuery) : "";
  const keywordPromise = keywordQuery
    ? Chunk.find(
        {
          userId: userObjectId,
          ...(docObjectIds ? { documentId: { $in: docObjectIds } } : {}),
          $text: { $search: keywordQuery },
        },
        {
          _id: 1,
          documentId: 1,
          documentName: 1,
          pageNumber: 1,
          chunkIndex: 1,
          text: 1,
          textScore: { $meta: "textScore" },
        }
      )
        .sort({ textScore: { $meta: "textScore" } })
        .limit(candidateLimit)
        .lean()
        .catch(() => [])
    : Promise.resolve([]);

  const [vectorMatches, keywordMatches] = await Promise.all([vectorPromise, keywordPromise]);

  // Keep vector matches above threshold; also keep exact keyword matches (names / roll numbers / codes / IDs)
  const strongVectorMatches = vectorMatches.filter((m) => (m.score ?? 0) >= env.RAG_MIN_SCORE);
  const strongKeywordMatches = keywordMatches.filter((m) => (m.textScore ?? 0) >= 0.45);

  const fused = fuseHybridResults(strongVectorMatches, strongKeywordMatches, env.RAG_TOP_K);
  return { relevantChunks: fused, retrievalQuery };
}

export async function answerQuestionWithRag({
  userId,
  documentIds = [],
  question,
  history = [],
}) {
  const { relevantChunks } = await retrieveRelevantChunks({
    userId,
    documentIds,
    question,
    history,
  });

  if (relevantChunks.length === 0) {
    return {
      answer:
        "I could not find relevant information in your selected PDF(s) to answer this question.",
      citations: [],
      insufficientContext: true,
    };
  }

  const answer = await generateGroundedAnswer({
    question,
    chunks: relevantChunks,
    history,
  });

  const insufficientContext = isRefusalAnswer(answer);
  return {
    answer,
    citations: insufficientContext ? [] : buildCitations(relevantChunks),
    insufficientContext,
  };
}

export async function streamQuestionWithRag({
  userId,
  documentIds = [],
  question,
  history = [],
  onStatus,
  onToken,
}) {
  const { relevantChunks } = await retrieveRelevantChunks({
    userId,
    documentIds,
    question,
    history,
    onStatus,
  });

  if (relevantChunks.length === 0) {
    const refusal =
      "I could not find relevant information in your selected PDF(s) to answer this question.";
    if (typeof onToken === "function") onToken(refusal);
    return {
      answer: refusal,
      citations: [],
      insufficientContext: true,
    };
  }

  if (typeof onStatus === "function") {
    onStatus("Generating grounded answer...");
  }

  const answer = await streamGroundedAnswer({
    question,
    chunks: relevantChunks,
    history,
    onToken,
  });

  const insufficientContext = isRefusalAnswer(answer);
  return {
    answer,
    citations: insufficientContext ? [] : buildCitations(relevantChunks),
    insufficientContext,
  };
}
