import type { Request, Response } from "express";
import { permissionActorFromRequest } from "../../shared/access/permissionActor.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { ValidationError } from "../../shared/errors/ValidationError.ts";
import { buildZodFieldErrors, formatZodIssues } from "../../shared/validation/zodErrors.ts";
import { queueFilterQuerySchema } from "../queue/queue.schemas.ts";
import { assertExportFieldsKnown, queueExportFields } from "../../shared/export/exportPolicy.ts";
import { resolvePresetForUser } from "../exportPresets/exportPresets.service.ts";
import {
  dashboardQuerySchema,
  queueExportOptionsSchema,
  requestPdfExportSchema,
} from "./reports.schema.ts";
import {
  exportQueueCsv,
  exportQueueXlsx,
  getDashboard,
  getGenerateRequestPDF,
  getRequesterRequestPDF,
} from "./reports.service.ts";
import { slaReportQuerySchema } from "./slaReport.schema.ts";
import { exportSlaReportCsv, getSlaReport } from "./slaReport.service.ts";

function parseSlaReportQuery(query: Request["query"]) {
  const parsed = slaReportQuerySchema.safeParse(query);
  if (!parsed.success) {
    const { message, fields } = buildZodFieldErrors(parsed.error, {}, "query");
    throw new ValidationError(fields, message);
  }
  return parsed.data;
}

export async function getReportPdfController(req: Request, res: Response): Promise<Response> {
  const parsed = requestPdfExportSchema.safeParse(req.params);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "params"), 400);
  }

  const pdfBuffer = await getGenerateRequestPDF(
    { protocol: parsed.data.protocol },
    permissionActorFromRequest(req),
    req.ip,
  );

  return res
    .status(200)
    .set({
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="relatorio-solicitacao-${parsed.data.protocol}.pdf"`,
      "Content-Type": "application/pdf",
      "Content-Length": pdfBuffer.length.toString(),
      "X-Content-Type-Options": "nosniff",
    })
    .send(pdfBuffer);
}

export async function getRequesterRequestPdfController(
  req: Request,
  res: Response,
): Promise<Response> {
  const rawProtocol = req.params.protocol;
  const protocol = typeof rawProtocol === "string" ? rawProtocol.trim() : "";

  if (!protocol) {
    throw new AppError("Protocolo é obrigatório", 400);
  }

  const pdfBuffer = await getRequesterRequestPDF(protocol, {
    user: req.user,
    requesterIdentity: req.requesterIdentity ?? null,
  });

  return res
    .status(200)
    .set({
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="solicitacao-${protocol}.pdf"`,
      "Content-Type": "application/pdf",
      "Content-Length": pdfBuffer.length.toString(),
      "X-Content-Type-Options": "nosniff",
    })
    .send(pdfBuffer);
}

export async function getDashboardController(req: Request, res: Response): Promise<Response> {
  const parsed = dashboardQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    const dateIssue = parsed.error.issues.find(
      (issue) => issue.path[0] === "from" || issue.path[0] === "to",
    );
    throw new AppError(dateIssue?.message ?? formatZodIssues(parsed.error, "query"), 400);
  }

  return res.status(200).json(await getDashboard(parsed.data));
}

export async function getSlaReportController(req: Request, res: Response): Promise<Response> {
  return res.status(200).json(await getSlaReport(parseSlaReportQuery(req.query)));
}

export async function exportSlaReportCsvController(req: Request, res: Response): Promise<Response> {
  const file = await exportSlaReportCsv(parseSlaReportQuery(req.query));
  return res
    .status(200)
    .set({
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${file.filename}"`,
      "Content-Type": "text/csv; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    })
    .send(file.content);
}

export async function exportQueueCsvController(req: Request, res: Response): Promise<Response> {
  const parsed = queueFilterQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "query"), 400);
  }

  const file = await exportQueueCsv(parsed.data, permissionActorFromRequest(req));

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
  const actor = permissionActorFromRequest(req);

  const options = queueExportOptionsSchema.safeParse({
    fields: req.query.fields,
    presetId: req.query.presetId,
  });
  if (!options.success) {
    throw new AppError(formatZodIssues(options.error, "query"), 400);
  }

  let filtersSource: Record<string, unknown> = { ...req.query };
  delete filtersSource.fields;
  delete filtersSource.presetId;

  let requestedFields: unknown = options.data.fields;
  const presetId: number | null = options.data.presetId ?? null;

  if (presetId !== null) {
    const preset = await resolvePresetForUser(presetId, actor.id, "queue");
    const presetFilters: Record<string, unknown> = {
      ...(preset.config.filters ?? {}),
    };
    delete presetFilters.fields;
    delete presetFilters.presetId;

    // Precedência: preset como base; parâmetro explícito da query sobrescreve.
    // Filtros mutuamente exclusivos do preset não podem sobreviver a um
    // override explícito do outro lado do par (assigneeId × unassigned).
    const explicitFilters = { ...filtersSource };
    const mergedFilters: Record<string, unknown> = { ...presetFilters, ...explicitFilters };
    if ("assigneeId" in explicitFilters && !("unassigned" in explicitFilters)) {
      delete mergedFilters.unassigned;
    }
    if ("unassigned" in explicitFilters && !("assigneeId" in explicitFilters)) {
      delete mergedFilters.assigneeId;
    }
    filtersSource = mergedFilters;

    if (requestedFields === undefined && preset.config.fields) {
      requestedFields = preset.config.fields;
    }
  }

  const parsedFilters = queueFilterQuerySchema.safeParse(filtersSource);
  if (!parsedFilters.success) {
    throw new AppError(formatZodIssues(parsedFilters.error, "query"), 400);
  }

  assertExportFieldsKnown(requestedFields, queueExportFields);

  const file = await exportQueueXlsx(
    parsedFilters.data,
    requestedFields,
    actor,
    req.ip ?? null,
    presetId,
  );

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
