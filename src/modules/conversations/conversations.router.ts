import express from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import {
  requireAnyPermission,
  requirePermission,
  requirePermissionIfSession,
} from "../../shared/middleware/requirePermission.ts";
import { requesterDualAuth } from "../../shared/middleware/dualAuth.ts";
import { uploadConversationFiles } from "../../shared/middleware/upload.ts";
import { downloadConversationAttachment } from "../attachments/attachments.controller.ts";
import {
  createConversationMessage,
  deleteConversationMessage,
  getConversation,
  markConversationRead,
  updateConversationMessage,
  updateConversationResponse,
} from "./conversations.controller.ts";

const conversationsRoutes = express.Router({ mergeParams: true });

// Anexo da Conversa aceita sessão interna ou identidade pública, como o
// acompanhamento. Fica antes do gate de sessão das rotas de escrita.
conversationsRoutes.get(
  "/attachments/:attachmentId",
  requesterDualAuth,
  requirePermissionIfSession(["conversation:read", "request:track"]),
  downloadConversationAttachment,
);

conversationsRoutes.use(authMiddleware);

conversationsRoutes.get(
  "/",
  requireAnyPermission(["conversation:read", "request:track"]),
  getConversation,
);
conversationsRoutes.put(
  "/read",
  requireAnyPermission(["conversation:read", "request:track"]),
  markConversationRead,
);
conversationsRoutes.patch(
  "/response",
  requirePermission("conversation:write"),
  updateConversationResponse,
);
conversationsRoutes.post(
  "/messages",
  requireAnyPermission(["conversation:write", "conversation:reply"]),
  uploadConversationFiles,
  createConversationMessage,
);
conversationsRoutes.patch(
  "/messages/:messageId",
  requireAnyPermission(["conversation:write", "conversation:reply"]),
  uploadConversationFiles,
  updateConversationMessage,
);
conversationsRoutes.delete(
  "/messages/:messageId",
  requireAnyPermission(["conversation:write", "conversation:reply"]),
  deleteConversationMessage,
);

export default conversationsRoutes;
