import express from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import {
  requireAnyPermission,
  requirePermission,
} from "../../shared/middleware/requirePermission.ts";
import {
  createConversationMessage,
  getConversation,
  updateConversationResponse,
} from "./conversations.controller.ts";

const conversationsRoutes = express.Router({ mergeParams: true });

conversationsRoutes.use(authMiddleware);

conversationsRoutes.get(
  "/",
  requireAnyPermission(["conversation:read", "request:track"]),
  getConversation,
);
conversationsRoutes.patch(
  "/response",
  requirePermission("conversation:write"),
  updateConversationResponse,
);
conversationsRoutes.post(
  "/messages",
  requireAnyPermission(["conversation:write", "conversation:reply"]),
  createConversationMessage,
);

export default conversationsRoutes;
