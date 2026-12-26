import path from "node:path";
import multer from "multer";
import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

const maxBytes = env.MAX_FILE_SIZE_MB * 1024 * 1024;

// memoryStorage keeps upload in RAM (capped at 10 MB) so no temp files leak onto disk.
// Interview note: for huge files / 1000s of users, stream directly to S3/R2 + worker queue.
export const uploadPdf = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: maxBytes,
    files: 5,
  },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const isPdfMime = file.mimetype === "application/pdf";
    const isPdfExt = ext === ".pdf";

    if (!isPdfMime || !isPdfExt) {
      return cb(new AppError("Only PDF files (.pdf) are allowed.", 400, "INVALID_FILE_TYPE"));
    }
    return cb(null, true);
  },
});
