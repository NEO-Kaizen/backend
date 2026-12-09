import type { SlaReportQuery, SlaReportResponse } from "../DTOs/reports/SlaReport.dto.ts";
import {
  fetchSlaReportAuditRows,
  fetchSlaReportRequests,
  fetchSlaReportStages,
  fetchSlaReportStatuses,
} from "./slaReport.repository.ts";
import { calculateSlaReport } from "./slaReport.calculations.ts";

export async function getSlaReport(filters: SlaReportQuery): Promise<SlaReportResponse> {
  const calculatedAt = new Date();
  const [requests, statuses, stages] = await Promise.all([
    fetchSlaReportRequests(filters, calculatedAt),
    fetchSlaReportStatuses(),
    fetchSlaReportStages(),
  ]);
  const auditRows = await fetchSlaReportAuditRows(filters, calculatedAt);

  return calculateSlaReport(filters, calculatedAt, requests, auditRows, statuses, stages);
}
