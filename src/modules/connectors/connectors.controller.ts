import type { NextFunction, Request, Response } from "express";
import { permissionActorFromRequest } from "../../shared/access/permissionActor.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import {
  getEmailConfig,
  listPendingOperations,
  reprocessOperations,
  testEmailConnection,
  updateEmailConfig,
} from "./connectors.service.ts";
import {
  listPendingQuerySchema,
  reprocessEmailSchema,
  testEmailSchema,
  updateEmailConfigSchema,
} from "./connectors.schema.ts";

/** Controller fino: valida a borda, chama o service, responde uma vez. */

export async function getEmailConfigController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    res.json(await getEmailConfig());
  } catch (error) {
    next(error);
  }
}

export async function updateEmailConfigController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = updateEmailConfigSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(formatZodIssues(parsed.error, "body"), 400);

    const actor = permissionActorFromRequest(req);
    res.json(await updateEmailConfig(parsed.data, actor.id));
  } catch (error) {
    next(error);
  }
}

export async function testEmailController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = testEmailSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(formatZodIssues(parsed.error, "body"), 400);

    const actor = permissionActorFromRequest(req);
    res.json(await testEmailConnection(parsed.data.to, actor.id));
  } catch (error) {
    next(error);
  }
}

export async function listPendingController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = listPendingQuerySchema.safeParse(req.query);
    if (!parsed.success) throw new AppError(formatZodIssues(parsed.error, "query"), 400);

    const operations = await listPendingOperations(parsed.data.limit);
    res.json({ items: operations });
  } catch (error) {
    next(error);
  }
}

export async function reprocessController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = reprocessEmailSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new AppError(formatZodIssues(parsed.error, "body"), 400);

    const actor = permissionActorFromRequest(req);
    res.json(await reprocessOperations(parsed.data.operationId ?? null, actor.id));
  } catch (error) {
    next(error);
  }
}
