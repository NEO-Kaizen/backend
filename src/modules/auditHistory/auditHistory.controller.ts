import type { Request, Response } from "express";
import { permissionActorFromRequest } from "../../shared/access/requestAccess.ts";
import type { AuditHistoryFilters } from "../DTOs/auditHistory/AuditHistory.dto.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import { streamAttachmentDownload } from "../attachments/attachments.controller.ts";
import {
  auditAttachmentParamsSchema,
  auditExportQuerySchema,
  auditHistoryQuerySchema,
  auditProtocolParamsSchema,
} from "./auditHistory.schema.ts";
import {
  exportAuditLogsXlsx,
  getAuditHistoryDetail,
  getAuditAttachmentDownload,
  listAuditHistoryLogs,
  listAuditLogsByProtocol,
  getStatusTimesByProtocol,
} from "./auditHistory.service.ts";
import {
  allowedKeys,
  auditLogExportFields,
  parseFieldsParam,
} from "../../shared/export/exportPolicy.ts";
import { resolvePresetForUser } from "../exportPresets/exportPresets.service.ts";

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

export async function exportAuditLogsXlsxController(
  req: Request,
  res: Response,
): Promise<Response> {
  const actor = permissionActorFromRequest(req);

  const raw = auditExportQuerySchema.safeParse(req.query);
  if (!raw.success) {
    throw new AppError(formatZodIssues(raw.error, "query"), 400);
  }

  const toFilters = (data: typeof raw.data): AuditHistoryFilters => ({
    entityType: data.entityType,
    actorId: data.actorId,
    from: data.from,
    to: data.to,
    user: data.user || undefined,
    actionType: data.actionType || undefined,
    search: data.search || undefined,
    order: data.order,
  });

  let filters = toFilters(raw.data);
  let requestedFields: unknown = raw.data.fields;
  let presetId: number | null = raw.data.presetId ?? null;

  if (raw.data.presetId) {
    const preset = await resolvePresetForUser(raw.data.presetId, actor.id, "audit_logs");
    const presetFilters = (preset.config.filters ?? {}) as Record<string, unknown>;
    const merged = { ...presetFilters, ...req.query };
    // Revalida filtros do preset e query pelo schema canônico
    const mergedParsed = auditExportQuerySchema.safeParse(merged);
    if (!mergedParsed.success) {
      throw new AppError(formatZodIssues(mergedParsed.error, "query"), 400);
    }
    filters = toFilters(mergedParsed.data);
    if (requestedFields === undefined && preset.config.fields) {
      requestedFields = preset.config.fields;
    }
    presetId = preset.id;
  }

  const fieldsList = parseFieldsParam(requestedFields);
  if (fieldsList) {
    const allowed = allowedKeys(auditLogExportFields);
    const unknown = fieldsList.filter((f) => !allowed.has(f));
    if (unknown.length > 0) {
      throw new AppError(`Campos inválidos: ${unknown.join(", ")}`, 400);
    }
  }

  const file = await exportAuditLogsXlsx(filters, requestedFields, actor, req.ip ?? null, presetId);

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
