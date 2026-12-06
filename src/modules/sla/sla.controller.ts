import type { Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import * as service from "./sla.service.ts";
import {
  createSlaPolicyVersionSchema,
  listSlaPolicyVersionsQuerySchema,
  slaVersionIdParamSchema,
} from "./sla.schema.ts";

/** Id do ator autenticado; o gate de chave já validou a sessão. */
function actorIdFromRequest(req: Request): number {
  if (!req.user) {
    throw new AppError("Token inválido ou expirado", 401);
  }
  const actorId = Number(req.user.id);
  if (!Number.isInteger(actorId)) {
    throw new AppError("Token inválido ou expirado", 401);
  }
  return actorId;
}

function parseVersionId(req: Request): number {
  const parsed = slaVersionIdParamSchema.safeParse(req.params.versionId);
  if (!parsed.success) {
    throw new AppError("Id de versão inválido.", 400, "validation_error");
  }
  return Number(parsed.data);
}

export const getActivePolicy = async (_req: Request, res: Response): Promise<Response> => {
  const response = await service.getActivePolicy();
  return res.status(200).json(response);
};

export const createVersion = async (req: Request, res: Response): Promise<Response> => {
  const parsed = createSlaPolicyVersionSchema.safeParse(req.body);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error), 400, "validation_error");
  }

  const created = await service.createVersion(parsed.data, actorIdFromRequest(req));
  return res.status(201).json(created);
};

export const listVersions = async (req: Request, res: Response): Promise<Response> => {
  const parsed = listSlaPolicyVersionsQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "query"), 400, "validation_error");
  }

  return res.status(200).json(await service.listVersions(parsed.data));
};

export const getVersion = async (req: Request, res: Response): Promise<Response> => {
  const version = await service.getVersion(parseVersionId(req));
  return res.status(200).json(version);
};

export const activateVersion = async (req: Request, res: Response): Promise<Response> => {
  const activated = await service.activateVersion(parseVersionId(req), actorIdFromRequest(req));
  return res.status(200).json(activated);
};
