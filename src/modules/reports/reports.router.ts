import express, { type RequestHandler } from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import { requireRole } from "../../shared/middleware/requireRole.ts";
import { exportQueueCsvController, getDashboardController } from "./reports.controller.ts";

const reportsRoutes = express.Router();
const preventDashboardCaching: RequestHandler = (_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
};

reportsRoutes.get(
  "/dashboard",
  preventDashboardCaching,
  authMiddleware,
  requireRole("Gestor", "Administrador"),
  getDashboardController,
);

reportsRoutes.get(
  "/requests.csv",
  authMiddleware,
  requireRole("Gestor", "Administrador"),
  exportQueueCsvController,
);

export default reportsRoutes;
