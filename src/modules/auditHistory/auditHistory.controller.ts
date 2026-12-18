import type { Request, Response } from "express";
import { permissionActorFromRequest } from "../../shared/access/requestAccess.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import { streamAttachmentDownload } from "../attachments/attachments.controller.ts";
import {
  allowedKeys,
  auditLogExportFields,
  parseFieldsParam,
} from "../../shared/export/exportPolicy.ts";
import { resolvePresetForUser } from "../exportPresets/exportPresets.service.ts";
import {
  auditAttachmentParamsSchema,
  auditExportFilterSchema,
  auditExportQuerySchema,
  auditHistoryQuerySchema,
  auditProtocolParamsSchema,
} from "./auditHistory.schema.ts";
import {
  exportAuditLogsXlsx,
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

export async function exportAuditLogsXlsxController(
  req: Request,
  res: Response,
): Promise<Response> {
  const actor = permissionActorFromRequest(req);

  const parsed = auditExportQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "query"), 400);
  }

  const explicitFilters: Record<string, unknown> = {};
  if (parsed.data.entityType !== undefined) {
    explicitFilters.entityType = parsed.data.entityType;
  }
  if (parsed.data.actorId !== undefined) {
    explicitFilters.actorId = parsed.data.actorId;
  }
  let filtersSource: Record<string, unknown> = explicitFilters;
  let requestedFields: unknown = parsed.data.fields;
  const presetId: number | null = parsed.data.presetId ?? null;

  if (presetId !== null) {
    const preset = await resolvePresetForUser(presetId, actor.id, "audit_logs");
    const presetFilters: Record<string, unknown> = {
      ...(preset.config.filters ?? {}),
    };
    delete presetFilters.fields;
    delete presetFilters.presetId;

    // Precedência: preset como base; parâmetro explícito da query sobrescreve.
    filtersSource = { ...presetFilters, ...explicitFilters };

    if (requestedFields === undefined && preset.config.fields) {
      requestedFields = preset.config.fields;
    }
  }

  const parsedFilters = auditExportFilterSchema.safeParse(filtersSource);
  if (!parsedFilters.success) {
    throw new AppError(formatZodIssues(parsedFilters.error, "query"), 400);
  }

  const fieldsList = parseFieldsParam(requestedFields);
  if (fieldsList) {
    const allowed = allowedKeys(auditLogExportFields);
    const unknown = fieldsList.filter((field) => !allowed.has(field));
    if (unknown.length > 0) {
      throw new AppError(`Campos inválidos: ${unknown.join(", ")}`, 400);
    }
  }

  const file = await exportAuditLogsXlsx(
    parsedFilters.data,
    requestedFields,
    actor,
    req.ip ?? null,
    presetId,
  );

  return res
    .status(200)
    .set({
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${file.filename}"`,
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "X-Content-Type-Options": "nosniff",
    })
    .send(file.buffer);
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
