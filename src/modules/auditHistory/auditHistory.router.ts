import express from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import { requireRole } from "../../shared/middleware/requireRole.ts";
import {
  exportAuditLogsXlsxController,
  getAuditHistoryDetailController,
  getAuditLogsByProtocolController,
  listAuditHistoryController,
} from "./auditHistory.controller.ts";

const auditHistoryRoutes = express.Router();

auditHistoryRoutes.use((_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
});

auditHistoryRoutes.get(
  "/",
  authMiddleware,
  requireRole("Administrador", "Gestor"),
  listAuditHistoryController,
);

auditHistoryRoutes.get(
  "/export.xlsx",
  authMiddleware,
  requireRole("Administrador", "Gestor"),
  exportAuditLogsXlsxController,
);

auditHistoryRoutes.get(
  "/:id",
  authMiddleware,
  requireRole("Administrador", "Gestor"),
  getAuditHistoryDetailController,
);

export default auditHistoryRoutes;

export const auditLogsRouter = express.Router();

auditLogsRouter.get(
  "/:protocol",
  authMiddleware,
  requireRole("Analista", "Gestor", "Administrador"),
  getAuditLogsByProtocolController,
);