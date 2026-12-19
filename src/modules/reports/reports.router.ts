import express, { type RequestHandler } from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import { requesterDualAuth } from "../../shared/middleware/dualAuth.ts";
import { requirePermission } from "../../shared/middleware/requirePermission.ts";
import {
  exportQueueCsvController,
  exportQueueXlsxController,
  exportSlaReportCsvController,
  getDashboardController,
  getReportPdfController,
  getRequesterRequestPdfController,
  getSlaReportController,
} from "./reports.controller.ts";

const reportsRoutes = express.Router();
const preventDashboardCaching: RequestHandler = (_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
};

reportsRoutes.get(
  "/request/protocol/:protocol/pdf",
  requesterDualAuth,
  getRequesterRequestPdfController,
);

// PDF interno segue a mesma chave da fila (`queue:export`), com Custódia da
// Fila (Responsável da solicitação), para alinhar ao botão do frontend.
reportsRoutes.get(
  "/request/internal/:protocol/pdf",
  authMiddleware,
  requirePermission("queue:export"),
  getReportPdfController,
);

// Dashboard consolidado: chave global `reports:read`.
reportsRoutes.get(
  "/dashboard",
  preventDashboardCaching,
  authMiddleware,
  requirePermission("reports:read"),
  getDashboardController,
);

reportsRoutes.get(
  "/sla",
  preventDashboardCaching,
  authMiddleware,
  requirePermission("reports:read"),
  getSlaReportController,
);

reportsRoutes.get(
  "/sla.csv",
  preventDashboardCaching,
  authMiddleware,
  requirePermission("reports:read"),
  exportSlaReportCsvController,
);

// Exportação da Fila: `queue:export` com a Custódia da Fila (Responsável da
// solicitação); a chave é negada ao Analista pela matriz base.
reportsRoutes.get(
  "/requests.csv",
  authMiddleware,
  requirePermission("queue:export"),
  exportQueueCsvController,
);

reportsRoutes.get(
  "/requests.xlsx",
  authMiddleware,
  requirePermission("queue:export"),
  exportQueueXlsxController,
);

export default reportsRoutes;
