import type { Request, Response } from "express";
import { permissionActorFromRequest } from "../../shared/access/requestAccess.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import { pauseSlaSchema, resumeSlaSchema, slaProtocolParamsSchema } from "./slaPause.schema.ts";
import * as service from "./slaPause.service.ts";

function protocolFromRequest(req: Request): string {
  const parsed = slaProtocolParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "params"), 400);
  }
  return parsed.data.protocol;
}

export const getSlaPauseState = async (req: Request, res: Response): Promise<Response> => {
  const response = await service.getSlaPauseState(
    protocolFromRequest(req),
    permissionActorFromRequest(req),
    req.ip,
  );
  return res.status(200).json(response);
};

export const pauseSla = async (req: Request, res: Response): Promise<Response> => {
  const parsed = pauseSlaSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error), 400);
  }

  const response = await service.pauseSla(
    protocolFromRequest(req),
    parsed.data,
    permissionActorFromRequest(req),
    req.ip,
  );
  return res.status(200).json(response);
};

export const resumeSla = async (req: Request, res: Response): Promise<Response> => {
  const parsed = resumeSlaSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error), 400);
  }

  const response = await service.resumeSla(
    protocolFromRequest(req),
    parsed.data,
    permissionActorFromRequest(req),
    req.ip,
  );
  return res.status(200).json(response);
};
