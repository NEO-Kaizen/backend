import type { Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import { queueFilterQuerySchema } from "../queue/queue.schemas.ts";
import { allowedKeys, queueExportFields, parseFieldsParam } from "../../shared/export/exportPolicy.ts";
import { dashboardQuerySchema, queueExportQuerySchema } from "./reports.schema.ts";
import { exportQueueCsv, exportQueueXlsx, getDashboard } from "./reports.service.ts";
import { resolvePresetForUser } from "../exportPresets/exportPresets.service.ts";

export async function getDashboardController(req: Request, res: Response): Promise<Response> {
  const parsed = dashboardQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "query"), 400);
  }

  return res.status(200).json(await getDashboard(parsed.data));
}

export async function exportQueueCsvController(req: Request, res: Response): Promise<Response> {
  const parsed = queueFilterQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "query"), 400);
  }

  const file = await exportQueueCsv(parsed.data);

  return res
    .status(200)
    .set({
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${file.filename}"`,
      "Content-Type": "text/csv; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    })
    .send(file.content);
}

export async function exportQueueXlsxController(req: Request, res: Response): Promise<Response> {
  if (!req.user) {
    throw new AppError("Token inválido ou expirado", 401);
  }

  const raw = queueExportQuerySchema.safeParse(req.query);
  if (!raw.success) {
    throw new AppError(formatZodIssues(raw.error, "query"), 400);
  }

  let filtersSource: Record<string, unknown> = { ...req.query };
  delete filtersSource.fields;
  delete filtersSource.presetId;
  let requestedFields: unknown = raw.data.fields;
  let presetId: number | null = raw.data.presetId ?? null;

  if (raw.data.presetId) {
    const preset = await resolvePresetForUser(raw.data.presetId, Number(req.user.id), "queue");
    const presetFilters = (preset.config.filters ?? {}) as Record<string, unknown>;
    const presetFields = preset.config.fields;

    // merge: preset como base, query explícita por cima (sem fields/presetId)
    filtersSource = { ...presetFilters, ...filtersSource };
    if (requestedFields === undefined && presetFields) {
      requestedFields = presetFields;
    }
    presetId = preset.id;
  }

  const parsedFilters = queueFilterQuerySchema.safeParse(filtersSource);
  if (!parsedFilters.success) {
    throw new AppError(formatZodIssues(parsedFilters.error, "query"), 400);
  }

  const fieldsList = parseFieldsParam(requestedFields);
  if (fieldsList) {
    const allowed = allowedKeys(queueExportFields);
    const unknown = fieldsList.filter((f) => !allowed.has(f));
    if (unknown.length > 0) {
      throw new AppError(`Campos inválidos: ${unknown.join(", ")}`, 400);
    }
  }

  const file = await exportQueueXlsx(parsedFilters.data, requestedFields, {
    id: Number(req.user.id),
    role: req.user.role,
    ipAddress: req.ip ?? null,
  }, presetId);

  return res
    .status(200)
    .set({
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${file.filename}"`,
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "X-Content-Type-Options": "nosniff",
    })
    .send(file.buffer);
}