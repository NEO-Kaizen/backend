import type { Request, Response } from "express";
import { permissionActorFromRequest } from "../../shared/access/permissionActor.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import {
  createPresetSchema,
  presetIdParamsSchema,
  presetResourceQuerySchema,
} from "./exportPresets.schemas.ts";
import * as service from "./exportPresets.service.ts";

export async function listPresetsController(req: Request, res: Response): Promise<Response> {
  const actor = permissionActorFromRequest(req);
  const parsed = presetResourceQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "query"), 400);
  }
  const items = await service.listPresets(actor, parsed.data.resource);
  return res.status(200).json({ items });
}

export async function createPresetController(req: Request, res: Response): Promise<Response> {
  const actor = permissionActorFromRequest(req);
  const parsed = createPresetSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "body"), 400);
  }
  const preset = await service.createPreset({
    actor,
    resource: parsed.data.resource,
    name: parsed.data.name,
    config: parsed.data.config,
  });
  return res.status(201).json(preset);
}

export async function deletePresetController(req: Request, res: Response): Promise<Response> {
  const actor = permissionActorFromRequest(req);
  const parsed = presetIdParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "params"), 400);
  }
  await service.removePreset(parsed.data.id, actor);
  return res.status(204).send();
}
