import express from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import { requireAnyPermission } from "../../shared/middleware/requirePermission.ts";
import { getAttachment, getAttachmentsArchive } from "./attachments.controller.ts";

// RF09 — visualizar e baixar Anexos. `:protocol` vem do mount
// `/requests/:protocol/attachments` (mergeParams). O gate grosso exige sessão e
// `request:track` (Posse) ou `request:read` (visão interna); a linha é
// resolvida no service (Posse ou Custódia). O acesso sem sessão (identidade
// pública) fica fora do escopo — ver `docs/rules/attachments.md`.
const router = express.Router({ mergeParams: true });

const attachmentGate = requireAnyPermission(["request:track", "request:read"]);

// Declarada antes de `/:attachmentId` para não ser capturada pelo parâmetro.
router.get("/archive", authMiddleware, attachmentGate, getAttachmentsArchive);
router.get("/:attachmentId", authMiddleware, attachmentGate, getAttachment);

export default router;
