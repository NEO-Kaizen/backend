import type { Request, Response } from "express";
import { z } from "zod";
import { permissionActorFromRequest } from "../../shared/access/permissionActor.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import { evaluateScoreSchema, suggestPrioritySchema } from "./prioritization.schema.ts";
import * as service from "./prioritization.service.ts";

/** Valida `:protocol` no controller (substitui o cast — S2). */
const protocolParamsSchema = z.object({
  protocol: z.string().trim().min(1, "Protocolo é obrigatório."),
});

export const listCriteria = async (_req: Request, res: Response): Promise<Response> => {
  const response = await service.listActiveCriteria();

  return res.status(200).json(response);
};

export const evaluateScore = async (req: Request, res: Response): Promise<Response> => {
  const parsedParams = protocolParamsSchema.safeParse(req.params);
  if (!parsedParams.success) {
    throw new AppError(formatZodIssues(parsedParams.error, "params"), 400);
  }

  const parsed = evaluateScoreSchema.safeParse(req.body);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error), 400);
  }

  const response = await service.evaluateScore(
    parsedParams.data.protocol,
    parsed.data,
    permissionActorFromRequest(req),
    req.ip,
  );

  return res.status(200).json(response);
};

export const suggestPriority = async (req: Request, res: Response): Promise<Response> => {
  const parsedParams = protocolParamsSchema.safeParse(req.params);
  if (!parsedParams.success) {
    throw new AppError(formatZodIssues(parsedParams.error, "params"), 400);
  }

  const parsed = suggestPrioritySchema.safeParse(req.body);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error), 400);
  }

  const response = await service.suggestPriority(
    parsedParams.data.protocol,
    permissionActorFromRequest(req),
    parsed.data,
    req.ip,
  );

  res.set("Cache-Control", "no-store");
  return res.status(200).json(response);
};
