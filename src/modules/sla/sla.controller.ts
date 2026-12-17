import type { Request, Response } from "express";
import { permissionActorFromRequest } from "../../shared/access/requestAccess.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import * as service from "./sla.service.ts";
import {
  activateSlaPolicyVersionSchema,
  createSlaPolicyVersionSchema,
  listSlaPolicyVersionsQuerySchema,
  slaVersionIdParamSchema,
} from "./sla.schema.ts";

/** Ator autenticado: o gate de chave já carregou sessão e Permissões efetivas. */
function actorIdFromRequest(req: Request): number {
  return permissionActorFromRequest(req).id;
}

function parseVersionId(req: Request): number {
  const parsed = slaVersionIdParamSchema.safeParse(req.params.versionId);
  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "params"), 400, "validation_error");
  }
  return Number(parsed.data);
}

export const getActivePolicy = async (_req: Request, res: Response): Promise<Response> => {
  const response = await service.getActivePolicy();
  return res.status(200).json(response);
};

export const listTimezones = async (_req: Request, res: Response): Promise<Response> => {
  return res.status(200).json(service.listTimezones());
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
  const parsedBody = activateSlaPolicyVersionSchema.safeParse(req.body ?? undefined);
  if (!parsedBody.success) {
    throw new AppError(formatZodIssues(parsedBody.error), 400, "validation_error");
  }

  const activated = await service.activateVersion(
    parseVersionId(req),
    actorIdFromRequest(req),
    parsedBody.data,
  );
  return res.status(200).json(activated);
};
