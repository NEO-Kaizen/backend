import express from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import { requireRole } from "../../shared/middleware/requireRole.ts";
import {
  createPresetController,
  deletePresetController,
  listPresetsController,
} from "./exportPresets.controller.ts";

const exportPresetsRoutes = express.Router();

exportPresetsRoutes.use(authMiddleware, requireRole("Gestor", "Administrador"));

exportPresetsRoutes.get("/", listPresetsController);
exportPresetsRoutes.post("/", createPresetController);
exportPresetsRoutes.delete("/:id", deletePresetController);

export default exportPresetsRoutes;