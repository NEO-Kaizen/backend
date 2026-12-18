import type { Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import { createPresetSchema, presetResourceQuerySchema } from "./exportPresets.schemas.ts";
import * as service from "./exportPresets.service.ts";

function requireUser(req: Request): number {
  if (!req.user) throw new AppError("Token inválido ou expirado", 401);
  return Number(req.user.id);
}

export async function listPresetsController(req: Request, res: Response): Promise<Response> {
  const userId = requireUser(req);
  const parsed = presetResourceQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "query"), 400);
  }
  const items = await service.listPresets(userId, parsed.data.resource);
  return res.status(200).json({ items });
}

export async function createPresetController(req: Request, res: Response): Promise<Response> {
  const userId = requireUser(req);
  const parsed = createPresetSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "body"), 400);
  }
  const preset = await service.createPreset({
    userId,
    resource: parsed.data.resource,
    name: parsed.data.name,
    config: parsed.data.config,
  });
  return res.status(201).json(preset);
}

export async function deletePresetController(req: Request, res: Response): Promise<Response> {
  const userId = requireUser(req);
  const presetId = Number(req.params.id);
  if (!Number.isInteger(presetId) || presetId < 1) {
    throw new AppError("ID inválido", 400);
  }
  await service.removePreset(presetId, userId);
  return res.status(204).send();
}
