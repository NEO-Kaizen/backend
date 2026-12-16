import express from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import { requesterDualAuth } from "../../shared/middleware/dualAuth.ts";
import {
  requireAnyPermission,
  requirePermissionIfSession,
} from "../../shared/middleware/requirePermission.ts";
import { downloadAttachment, getAttachmentsArchive } from "./attachments.controller.ts";

const attachmentsRouter = express.Router({ mergeParams: true });

const attachmentGate = requireAnyPermission(["request:track", "request:read"]);

// Antes de `/:attachmentId` para não ser capturado pelo parâmetro.
attachmentsRouter.get("/archive", authMiddleware, attachmentGate, getAttachmentsArchive);
attachmentsRouter.get(
  "/:attachmentId",
  requesterDualAuth,
  requirePermissionIfSession(["request:read", "request:track"]),
  downloadAttachment,
);

export default attachmentsRouter;
