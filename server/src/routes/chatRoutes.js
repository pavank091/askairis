import { Router } from "express";
import {
  askQuestion,
  askQuestionStream,
  createShareLink,
  deleteConversation,
  getConversation,
  getSharedConversation,
  listConversations,
  revokeShareLink,
  updateConversation,
} from "../controllers/chatController.js";
import { requireAuth } from "../middleware/auth.js";
import { chatLimiter } from "../middleware/rateLimiter.js";

const router = Router();

// Public read-only shared chat route (MUST stay above requireAuth)
router.get("/shared/:shareId", getSharedConversation);

router.use(requireAuth);

router.get("/conversations", listConversations);
router.get("/conversations/:id", getConversation);
router.patch("/conversations/:id", updateConversation);
router.post("/conversations/:id/share", createShareLink);
router.delete("/conversations/:id/share", revokeShareLink);
router.delete("/conversations/:id", deleteConversation);
router.post("/ask", chatLimiter, askQuestion);
router.post("/ask/stream", chatLimiter, askQuestionStream);

export default router;
