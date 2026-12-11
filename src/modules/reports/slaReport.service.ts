import type { SlaReportQuery, SlaReportResponse } from "../DTOs/reports/SlaReport.dto.ts";
import {
  fetchSlaReportAuditRows,
  fetchSlaReportRequests,
  fetchSlaReportStages,
  fetchSlaReportStatuses,
} from "./slaReport.repository.ts";
import { calculateSlaReport } from "./slaReport.calculations.ts";
import { formatSlaReportCsv } from "./slaReport.csv.ts";
import type { QueueCsvExport } from "../DTOs/reports/QueueExport.dto.ts";
import { getReportFilterOptions } from "./reports.service.ts";

export async function getSlaReport(filters: SlaReportQuery): Promise<SlaReportResponse> {
  const calculatedAt = new Date();
  const [requests, statuses, stages, filterOptions] = await Promise.all([
    fetchSlaReportRequests(filters, calculatedAt),
    fetchSlaReportStatuses(),
    fetchSlaReportStages(),
    getReportFilterOptions(),
  ]);
  const auditRows = await fetchSlaReportAuditRows(filters, calculatedAt);

  const report = calculateSlaReport(filters, calculatedAt, requests, auditRows, statuses, stages);
  return {
    ...report,
    filterOptions: {
      categories: filterOptions.categories,
      priorities: filterOptions.priorities,
    },
  };
}

export async function exportSlaReportCsv(filters: SlaReportQuery): Promise<QueueCsvExport> {
  const report = await getSlaReport(filters);
  return {
    content: formatSlaReportCsv(report),
    filename: `relatorio-sla-${report.calculatedAt.slice(0, 10)}.csv`,
  };
}
