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

// Leitura e resposta aceitam a porta pública do acompanhamento (protocolo +
// nome + e-mail) ou a sessão interna. Com sessão, o gate de chave continua
// valendo; sem sessão, a identidade é provada no service.
conversationsRoutes.get(
  "/",
  requesterDualAuth,
  requirePermissionIfSession(["conversation:read", "request:track"]),
  getConversation,
);
conversationsRoutes.post(
  "/messages",
  requesterDualAuth,
  requirePermissionIfSession(["conversation:write", "conversation:reply"]),
  uploadConversationFiles,
  createConversationMessage,
);

conversationsRoutes.use(authMiddleware);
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
