import express from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import { requireRole } from "../../shared/middleware/requireRole.ts";
import { ROLES } from "../../shared/types/role.ts";
import { getAttachment, getAttachmentsArchive } from "./attachments.controller.ts";

// RF09 — visualizar e baixar Anexos. `:protocol` vem do mount
// `/requests/:protocol/attachments` (mergeParams). Todos os perfis passam pelo
// `requireRole` (que também barra o token de troca de senha obrigatória); a
// autorização por posse/custódia acontece no service. O acesso sem sessão
// (identidade pública) fica fora do escopo — ver `docs/rules/attachments.md`.
const router = express.Router({ mergeParams: true });

// Declarada antes de `/:attachmentId` para não ser capturada pelo parâmetro.
router.get("/archive", authMiddleware, requireRole(...ROLES), getAttachmentsArchive);
router.get("/:attachmentId", authMiddleware, requireRole(...ROLES), getAttachment);

export default router;
