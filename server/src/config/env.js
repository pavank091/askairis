import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  // Supports comma-separated origins for local + production + preview deployments
  CLIENT_URL: z.string().default("http://localhost:5173"),

  MONGODB_URI: z.string().min(1, "MONGODB_URI is required in server/.env"),
  JWT_SECRET: z
    .string()
    .min(16, "JWT_SECRET must be at least 16 characters long in server/.env"),
  JWT_EXPIRES_IN: z.string().default("7d"),

  GEMINI_API_KEY: z.string().min(1, "GEMINI_API_KEY is required in server/.env"),
  GEMINI_CHAT_MODEL: z.string().default("gemini-flash-lite-latest"),
  GEMINI_EMBED_MODEL: z.string().default("gemini-embedding-001"),
  EMBEDDING_DIMENSIONS: z.coerce.number().int().min(128).max(3072).default(768),

  VECTOR_INDEX_NAME: z.string().default("chunk_vector_index"),

  MAX_FILE_SIZE_MB: z.coerce.number().positive().max(25).default(10),
  MAX_PDF_PAGES: z.coerce.number().int().positive().max(500).default(100),
  OCR_MAX_PAGES: z.coerce.number().int().positive().max(60).default(30),
  OCR_PAGES_PER_BATCH: z.coerce.number().int().min(1).max(15).default(6),

  MAX_DOCS_PER_USER: z.coerce.number().int().positive().max(200).default(15),
  MAX_QUESTIONS_PER_DAY: z.coerce.number().int().positive().max(1000).default(50),

  CHUNK_SIZE_CHARS: z.coerce.number().int().min(200).max(6000).default(1200),
  CHUNK_OVERLAP_CHARS: z.coerce.number().int().min(0).max(1500).default(180),
  EMBED_BATCH_SIZE: z.coerce.number().int().min(1).max(100).default(15),
  EMBED_BATCH_DELAY_MS: z.coerce.number().int().min(0).max(10000).default(400),
  RAG_TOP_K: z.coerce.number().int().min(1).max(20).default(6),
  RAG_MIN_SCORE: z.coerce.number().min(0).max(1).default(0.6),
  HYBRID_SEARCH_ENABLED: z
    .preprocess((val) => {
      if (typeof val === "string") {
        return !["false", "0", "no", "off"].includes(val.trim().toLowerCase());
      }
      return val;
    }, z.boolean())
    .default(true),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("\n[Config Error] Invalid or missing environment variables in server/.env:");
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  }
  console.error("\nCopy server/.env.example to server/.env and fill in your values.\n");
  process.exit(1);
}

if (parsed.data.CHUNK_OVERLAP_CHARS >= parsed.data.CHUNK_SIZE_CHARS) {
  console.error("[Config Error] CHUNK_OVERLAP_CHARS must be smaller than CHUNK_SIZE_CHARS.");
  process.exit(1);
}

export function normalizeOrigin(url) {
  return String(url || "").trim().replace(/\/+$/, "");
}

export const allowedOrigins = [
  ...new Set(
    parsed.data.CLIENT_URL.split(",")
      .map(normalizeOrigin)
      .filter(Boolean)
  ),
];

export const env = {
  ...parsed.data,
  allowedOrigins,
};
