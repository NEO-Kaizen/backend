import express from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import { requireRole } from "../../shared/middleware/requireRole.ts";
import {
  exportQueueCsvController,
  exportQueueXlsxController,
  getDashboardController,
} from "./reports.controller.ts";

const reportsRoutes = express.Router();

reportsRoutes.get(
  "/dashboard",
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

reportsRoutes.get(
  "/requests.xlsx",
  authMiddleware,
  requireRole("Gestor", "Administrador"),
  exportQueueXlsxController,
);

export default reportsRoutes;