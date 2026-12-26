import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env, normalizeOrigin } from "./config/env.js";
import authRoutes from "./routes/authRoutes.js";
import documentRoutes from "./routes/documentRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import projectRoutes from "./routes/projectRoutes.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { AppError } from "./utils/AppError.js";

export function createCorsOriginChecker(origins = env.allowedOrigins) {
  const normalizedList = new Set(origins.map(normalizeOrigin).filter(Boolean));
  return function checkOrigin(origin, callback) {
    // Allow non-browser requests (curl, health checks, server-to-server)
    if (!origin) return callback(null, true);
    const cleaned = normalizeOrigin(origin);
    if (normalizedList.has(cleaned)) {
      return callback(null, true);
    }
    return callback(new AppError(`CORS blocked for origin: ${origin}`, 403, "CORS_FORBIDDEN"));
  };
}

export function createApp() {
  const app = express();

  // Required behind Render/Railway/Vercel reverse proxies so express-rate-limit sees real client IPs
  app.set("trust proxy", 1);

  app.use(helmet());
  app.use(
    cors({
      origin: createCorsOriginChecker(env.allowedOrigins),
      credentials: false,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "ragbot-api",
      limits: {
        maxFileSizeMb: env.MAX_FILE_SIZE_MB,
        maxPdfPages: env.MAX_PDF_PAGES,
        ocrMaxPages: env.OCR_MAX_PAGES,
        maxDocsPerUser: env.MAX_DOCS_PER_USER,
        maxQuestionsPerDay: env.MAX_QUESTIONS_PER_DAY,
        vectorStore: "mongodb-atlas-vector-search",
        hybridSearch: env.HYBRID_SEARCH_ENABLED,
        streaming: true,
        embeddingModel: env.GEMINI_EMBED_MODEL,
        embeddingDimensions: env.EMBEDDING_DIMENSIONS,
        chatModel: env.GEMINI_CHAT_MODEL,
      },
    });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/documents", documentRoutes);
  app.use("/api/projects", projectRoutes);
  app.use("/api/chat", chatRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
