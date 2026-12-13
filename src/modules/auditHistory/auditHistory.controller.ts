import type { Request, Response } from "express";
import { permissionActorFromRequest } from "../../shared/access/requestAccess.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import { streamAttachmentDownload } from "../attachments/attachments.controller.ts";
import {
  auditAttachmentParamsSchema,
  auditHistoryQuerySchema,
  auditProtocolParamsSchema,
} from "./auditHistory.schema.ts";
import {
  listAuditHistoryLogs,
  getAuditHistoryDetail,
  getAuditAttachmentDownload,
  listAuditLogsByProtocol,
  getStatusTimesByProtocol,
} from "./auditHistory.service.ts";

export async function listAuditHistoryController(req: Request, res: Response): Promise<Response> {
  const parsed = auditHistoryQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "query"), 400);
  }

  return res
    .status(200)
    .json(await listAuditHistoryLogs(parsed.data, permissionActorFromRequest(req)));
}

export async function getAuditHistoryDetailController(
  req: Request,
  res: Response,
): Promise<Response> {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id < 1) {
    throw new AppError("ID inválido", 400);
  }

  const detail = await getAuditHistoryDetail(id, permissionActorFromRequest(req), req.ip);
  return res.status(200).json(detail);
}

export async function getAuditAttachmentDownloadController(
  req: Request,
  res: Response,
): Promise<void> {
  const parsed = auditAttachmentParamsSchema.safeParse(req.params);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "params"), 400);
  }

  const download = await getAuditAttachmentDownload(
    parsed.data.id,
    parsed.data.attachmentId,
    permissionActorFromRequest(req),
    req.ip,
  );

  await streamAttachmentDownload(res, download);
}

export async function getAuditLogsByProtocolController(
  req: Request,
  res: Response,
): Promise<Response> {
  if (!req.user) {
    throw new AppError("Token inválido ou expirado", 401);
  }

  const parsedParams = auditProtocolParamsSchema.safeParse(req.params);
  if (!parsedParams.success) {
    throw new AppError(formatZodIssues(parsedParams.error, "params"), 400);
  }
  const protocol = parsedParams.data.protocol;

  const logs = await listAuditLogsByProtocol(protocol, permissionActorFromRequest(req), req.ip);

  return res.status(200).json(logs);
}

export async function getStatusTimesByProtocolController(
  req: Request,
  res: Response,
): Promise<Response> {
  if (!req.user) {
    throw new AppError("Token inválido ou expirado", 401);
  }

  const parsedParams = auditProtocolParamsSchema.safeParse(req.params);
  if (!parsedParams.success) {
    throw new AppError(formatZodIssues(parsedParams.error, "params"), 400);
  }
  const protocol = parsedParams.data.protocol;

  const result = await getStatusTimesByProtocol(protocol, permissionActorFromRequest(req), req.ip);

  return res.status(200).json(result);
}
