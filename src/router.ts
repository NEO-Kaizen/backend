import { Router } from "express";
import authRoutes from "./modules/auth/auth.router.ts";
import requestsRoutes from "./modules/requests/requests.router.ts";
import triageRoutes from "./modules/requests/triage/triage.router.ts";
import usersRoutes from "./modules/users/users.router.ts";
import queueRoutes from "./modules/queue/queue.router.ts";
import prioritizationRoutes from "./modules/prioritization/prioritization.router.ts";
import portalConfigRoutes from "./modules/portalConfig/portalConfig.router.ts";
import internalNotesRoutes from "./modules/internalNotes/internalNotes.router.ts";
import reportsRoutes from "./modules/reports/reports.router.ts";
import pendingItemsRoutes, {
  publicVerifyRouter,
} from "./modules/pendingItems/pendingItems.router.ts";
import auditHistoryRoutes, { auditLogsRouter } from "./modules/auditHistory/auditHistory.router.ts";
import exportPresetsRoutes from "./modules/exportPresets/exportPresets.router.ts";
import profilesRoutes from "./modules/profiles/profiles.router.ts";
import notificationsRoutes from "./modules/notifications/notifications.router.ts";
import attachmentsRoutes from "./modules/attachments/attachments.router.ts";
import conversationsRoutes from "./modules/conversations/conversations.router.ts";
import slaPauseRoutes from "./modules/sla/slaPause.router.ts";
import slaPolicyRoutes from "./modules/sla/sla.router.ts";
import connectorsRoutes from "./modules/connectors/connectors.router.ts";

const router = Router();

router.use("/prioritization", prioritizationRoutes);

router.use("/auth", authRoutes);
router.use("/requests/:protocol/internal-notes", internalNotesRoutes);
router.use("/requests/:protocol/conversation", conversationsRoutes);
router.use("/requests/:protocol/pending-items", pendingItemsRoutes);
router.use("/requests/:protocol/sla", slaPauseRoutes);
router.use("/requests/:protocol/attachments", attachmentsRoutes);
router.use("/requests/:protocol/public", publicVerifyRouter);
router.use("/requests", requestsRoutes);
router.use("/requests", triageRoutes);
router.use("/users", usersRoutes);
router.use("/profiles", profilesRoutes);

router.use("/queue", queueRoutes);
router.use("/portal-config", portalConfigRoutes);
router.use("/sla-policy", slaPolicyRoutes);
router.use("/reports", reportsRoutes);
router.use("/export-presets", exportPresetsRoutes);
router.use("/audit-history", auditHistoryRoutes);
router.use("/audit-logs", auditLogsRouter);
router.use("/notifications", notificationsRoutes);
router.use("/connectors", connectorsRoutes);

export default router;
