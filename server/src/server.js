import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { createApp } from "./app.js";
import { recoverStaleDocuments } from "./services/ingestionService.js";
import { Chunk } from "./models/Chunk.js";
import { prepareConversationIndexes, pruneMissingProjectDocuments } from "./services/workspaceMaintenance.js";

async function start() {
  await connectDB();
  await prepareConversationIndexes();
  await pruneMissingProjectDocuments();

  // Recover documents stranded in pending/processing if server restarted mid-ingestion
  const recovered = await recoverStaleDocuments();
  if (recovered > 0) {
    console.log(`[Recovery] Marked ${recovered} interrupted PDF job(s) as failed.`);
  }

  // Ensure standard MongoDB text index exists for Hybrid Search (does NOT count toward Atlas M0's 3 Search index cap)
  if (env.HYBRID_SEARCH_ENABLED) {
    Chunk.createIndexes().catch((err) => {
      console.warn("[Index Create Warning] Chunk text index skipped:", err.message);
    });
  }

  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`[Server] RAG Chatbot API running on http://localhost:${env.PORT}`);
    console.log(
      `[Limits] Max ${env.MAX_PDF_PAGES}p (${env.OCR_MAX_PAGES}p OCR) | ${env.MAX_FILE_SIZE_MB} MB | ${env.MAX_DOCS_PER_USER} PDFs/user | ${env.MAX_QUESTIONS_PER_DAY} Q/day`
    );
    console.log(
      `[RAG] ${env.GEMINI_EMBED_MODEL} (${env.EMBEDDING_DIMENSIONS}d) | chat=${env.GEMINI_CHAT_MODEL} | hybrid=${env.HYBRID_SEARCH_ENABLED} | origins=${env.allowedOrigins.join(",")}`
    );
  });
}

start().catch((err) => {
  console.error("[Startup Failed]", err.message);
  process.exit(1);
});
