import { Router } from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import { requirePermission } from "../../shared/middleware/requirePermission.ts";
import {
  getEmailConfigController,
  listPendingController,
  reprocessController,
  testEmailController,
  updateEmailConfigController,
} from "./connectors.controller.ts";
import { rateLimitEmailTest, validateTestEmailBody } from "./connectors.rateLimit.ts";

/** Configuração administrativa dos Conectores (RF31). */
const connectorsRoutes = Router();

connectorsRoutes.use(authMiddleware, requirePermission("connector:manage"));

connectorsRoutes.get("/email", getEmailConfigController);
connectorsRoutes.patch("/email", updateEmailConfigController);
connectorsRoutes.post(
  "/email/test",
  validateTestEmailBody,
  rateLimitEmailTest,
  testEmailController,
);
connectorsRoutes.get("/email/pending", listPendingController);
connectorsRoutes.post("/email/reprocess", reprocessController);

export default connectorsRoutes;
