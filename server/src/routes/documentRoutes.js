import { Router } from "express";
import {
  deleteDocument,
  getDocumentById,
  listDocuments,
  uploadDocuments,
} from "../controllers/documentController.js";
import { requireAuth } from "../middleware/auth.js";
import { uploadPdf } from "../middleware/upload.js";
import { uploadLimiter } from "../middleware/rateLimiter.js";

const router = Router();

router.use(requireAuth);

router.post("/upload", uploadLimiter, uploadPdf.array("files", 5), uploadDocuments);
router.get("/", listDocuments);
router.get("/:id", getDocumentById);
router.delete("/:id", deleteDocument);

export default router;
