import express from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import { requirePermission } from "../../shared/middleware/requirePermission.ts";
import {
  activateVersion,
  createVersion,
  getActivePolicy,
  getVersion,
  listTimezones,
  listVersions,
} from "./sla.controller.ts";

const slaPolicyRoutes = express.Router();

slaPolicyRoutes.get("/", authMiddleware, requirePermission("sla_policy:read"), getActivePolicy);
slaPolicyRoutes.get(
  "/timezones",
  authMiddleware,
  requirePermission("sla_policy:read"),
  listTimezones,
);
slaPolicyRoutes.get(
  "/versions",
  authMiddleware,
  requirePermission("sla_policy:read"),
  listVersions,
);
slaPolicyRoutes.get(
  "/versions/:versionId",
  authMiddleware,
  requirePermission("sla_policy:read"),
  getVersion,
);
slaPolicyRoutes.post(
  "/versions",
  authMiddleware,
  requirePermission("sla_policy:manage"),
  createVersion,
);
slaPolicyRoutes.post(
  "/versions/:versionId/activate",
  authMiddleware,
  requirePermission("sla_policy:manage"),
  activateVersion,
);

export default slaPolicyRoutes;
