import express from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import { requirePermission } from "../../shared/middleware/requirePermission.ts";
import { getSlaPauseState, pauseSla, resumeSla } from "./slaPause.controller.ts";

// `:protocol` vem do mount `/requests/:protocol/sla` (mergeParams).
const slaRoutes = express.Router({ mergeParams: true });

slaRoutes.use(authMiddleware);

slaRoutes.get("/", requirePermission("request:read"), getSlaPauseState);
slaRoutes.post("/pause", requirePermission("request:sla_pause"), pauseSla);
slaRoutes.post("/resume", requirePermission("request:sla_pause"), resumeSla);

export default slaRoutes;
