import express from "express";
import { requesterDualAuth } from "../../shared/middleware/dualAuth.ts";
import { requirePermissionIfSession } from "../../shared/middleware/requirePermission.ts";
import { downloadAttachment } from "./attachments.controller.ts";

const attachmentsRouter = express.Router({ mergeParams: true });

attachmentsRouter.get(
  "/:attachmentId",
  requesterDualAuth,
  requirePermissionIfSession(["request:read", "request:track"]),
  downloadAttachment,
);

export default attachmentsRouter;
