import express from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import { requirePermission } from "../../shared/middleware/requirePermission.ts";
import { getActivePolicy } from "./sla.controller.ts";

const slaPolicyRoutes = express.Router();

slaPolicyRoutes.get("/", authMiddleware, requirePermission("sla_policy:read"), getActivePolicy);

export default slaPolicyRoutes;
