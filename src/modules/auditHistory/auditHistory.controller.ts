import type { Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import { auditExportQuerySchema, auditHistoryQuerySchema } from "./auditHistory.schema.ts";
import {
  exportAuditLogsXlsx,
  getAuditHistoryDetail,
  listAuditHistoryLogs,
  listAuditLogsByProtocol,
} from "./auditHistory.service.ts";
import { allowedKeys, auditLogExportFields, parseFieldsParam } from "../../shared/export/exportPolicy.ts";
import { resolvePresetForUser } from "../exportPresets/exportPresets.service.ts";

export async function listAuditHistoryController(req: Request, res: Response): Promise<Response> {
  const parsed = auditHistoryQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "query"), 400);
  }

  return res.status(200).json(await listAuditHistoryLogs(parsed.data));
}

export async function getAuditHistoryDetailController(
  req: Request,
  res: Response,
): Promise<Response> {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id < 1) {
    throw new AppError("ID inválido", 400);
  }

  const detail = await getAuditHistoryDetail(id);
  return res.status(200).json(detail);
}

export async function getAuditLogsByProtocolController(
  req: Request,
  res: Response,
): Promise<Response> {
  if (!req.user) {
    throw new AppError("Token inválido ou expirado", 401);
  }

  const protocol = String(req.params.protocol ?? "").trim();
  if (protocol === "") {
    throw new AppError("Protocolo é obrigatório", 400);
  }

  const logs = await listAuditLogsByProtocol(protocol, {
    id: Number(req.user.id),
    role: req.user.role,
  });

  return res.status(200).json(logs);
}

export async function exportAuditLogsXlsxController(
  req: Request,
  res: Response,
): Promise<Response> {
  if (!req.user) {
    throw new AppError("Token inválido ou expirado", 401);
  }

  const raw = auditExportQuerySchema.safeParse(req.query);
  if (!raw.success) {
    throw new AppError(formatZodIssues(raw.error, "query"), 400);
  }

  let filters: { entityType?: typeof raw.data.entityType; actorId?: number } = {
    entityType: raw.data.entityType,
    actorId: raw.data.actorId,
  };
  let requestedFields: unknown = raw.data.fields;
  let presetId: number | null = raw.data.presetId ?? null;

  if (raw.data.presetId) {
    const preset = await resolvePresetForUser(raw.data.presetId, Number(req.user.id), "audit_logs");
    const presetFilters = (preset.config.filters ?? {}) as Record<string, unknown>;
    const merged = { ...presetFilters, ...req.query };
    // Revalida filtros do preset e query pelo schema canônico
    const mergedParsed = auditExportQuerySchema.safeParse(merged);
    if (!mergedParsed.success) {
      throw new AppError(formatZodIssues(mergedParsed.error, "query"), 400);
    }
    filters = { entityType: mergedParsed.data.entityType, actorId: mergedParsed.data.actorId };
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

  const file = await exportAuditLogsXlsx(filters, requestedFields, {
    id: Number(req.user.id),
    role: req.user.role,
    ipAddress: req.ip ?? null,
  }, presetId);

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