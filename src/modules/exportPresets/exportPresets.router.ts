import express from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import { requirePermission } from "../../shared/middleware/requirePermission.ts";
import {
  createPresetController,
  deletePresetController,
  listPresetsController,
} from "./exportPresets.controller.ts";

const exportPresetsRoutes = express.Router();

exportPresetsRoutes.use(authMiddleware, requirePermission("queue:export"));

exportPresetsRoutes.get("/", listPresetsController);
exportPresetsRoutes.post("/", createPresetController);
exportPresetsRoutes.delete("/:id", deletePresetController);

export default exportPresetsRoutes;
