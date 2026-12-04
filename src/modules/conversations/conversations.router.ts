import express from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import {
  requireAnyPermission,
  requirePermission,
} from "../../shared/middleware/requirePermission.ts";
import { createConversationMessage, getConversation } from "./conversations.controller.ts";

const conversationsRoutes = express.Router({ mergeParams: true });

conversationsRoutes.use(authMiddleware);

conversationsRoutes.get(
  "/",
  requireAnyPermission(["conversation:read", "request:track"]),
  getConversation,
);
conversationsRoutes.post(
  "/messages",
  requirePermission("conversation:write"),
  createConversationMessage,
);

export default conversationsRoutes;
