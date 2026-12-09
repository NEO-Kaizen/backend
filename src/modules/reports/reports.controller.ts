import type { Request, Response } from "express";
import { permissionActorFromRequest } from "../../shared/access/permissionActor.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { ValidationError } from "../../shared/errors/ValidationError.ts";
import { buildZodFieldErrors, formatZodIssues } from "../../shared/validation/zodErrors.ts";
import { queueFilterQuerySchema } from "../queue/queue.schemas.ts";
import { dashboardQuerySchema } from "./reports.schema.ts";
import { exportQueueCsv, getDashboard } from "./reports.service.ts";
import { slaReportQuerySchema } from "./slaReport.schema.ts";
import { getSlaReport } from "./slaReport.service.ts";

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
  const parsed = slaReportQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    const { message, fields } = buildZodFieldErrors(parsed.error, {}, "query");
    throw new ValidationError(fields, message);
  }
  return res.status(200).json(await getSlaReport(parsed.data));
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
