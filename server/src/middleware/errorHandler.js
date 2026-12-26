import multer from "multer";
import { ZodError } from "zod";
import { env } from "../config/env.js";

export function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        error: `File too large. Maximum allowed size is ${env.MAX_FILE_SIZE_MB} MB per PDF.`,
        code: "FILE_TOO_LARGE",
      });
    }
    if (err.code === "LIMIT_FILE_COUNT") {
      return res.status(400).json({
        error: "You can upload up to 5 PDFs at a time.",
        code: "TOO_MANY_FILES",
      });
    }
    return res.status(400).json({ error: err.message, code: err.code });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: err.issues[0]?.message || "Invalid request data.",
      details: err.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      code: "VALIDATION_ERROR",
    });
  }

  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || "field";
    return res.status(409).json({
      error: `An account or record with that ${field} already exists.`,
      code: "DUPLICATE_KEY",
    });
  }

  if (err?.name === "CastError") {
    return res.status(400).json({ error: "Invalid resource ID format.", code: "INVALID_ID" });
  }

  const statusCode = err.statusCode || err.status || 500;
  const message =
    statusCode >= 500 && env.NODE_ENV === "production"
      ? "Something went wrong on the server."
      : err.message || "Internal server error.";

  if (statusCode >= 500) {
    console.error("[Error]", err);
  }

  return res.status(statusCode).json({
    error: message,
    code: err.code || "ERROR",
  });
}
