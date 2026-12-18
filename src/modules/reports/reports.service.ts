import type {
  DashboardFilterOptions,
  DashboardPriorityMetric,
  DashboardQuery,
  DashboardResponse,
} from "../DTOs/reports/Dashboard.dto.ts";
import type { QueueCsvExport, QueueExportRow } from "../DTOs/reports/QueueExport.dto.ts";
import { BUSINESS_TIME_ZONE } from "../../shared/datetime/businessDay.ts";
import type { QueueExportQuery } from "../../shared/types/queue.types.ts";
import type { RequestPriority } from "../../shared/types/requests.ts";
import type { StatusTone } from "../../shared/types/systemTheme.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import {
  hasAdministrativeAuditOrigin,
  resolveResponsibleScope,
} from "../../shared/access/custody.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import { csvDocument, csvField } from "../../shared/utils/csv.ts";
import { buildXlsx, pruneEmptyColumns } from "../../shared/utils/xlsx.ts";
import { resolveExportLogo } from "../../shared/export/exportLogo.ts";
import {
  canViewSensitiveExportFields,
  parseFieldsParam,
  queueExportFields,
  resolveFields,
} from "../../shared/export/exportPolicy.ts";
import type { PermissionActor } from "../../shared/access/permissionActor.ts";
import db from "../../database/conection.ts";
import * as repository from "./reports.repository.ts";
import { getDashboardIndicators } from "./dashboardIndicators.service.ts";

const CSV_HEADERS = [
  "Protocolo",
  "Data de Abertura",
  "Área",
  "Processo",
  "Categoria",
  "Status",
  "Prioridade",
  "Responsável",
  "Data de Mapeamento",
  "Data da Última Atualização",
  "Resultado da Triagem",
  "Data de Conclusão",
] as const;

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: BUSINESS_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const filenameDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export async function getDashboard(filters: DashboardQuery): Promise<DashboardResponse> {
  const [indicators, summary, byStatus, byPriority, byCategory, openedOverTime, filterOptions] =
    await Promise.all([
      getDashboardIndicators(filters),
      repository.fetchDashboardSummary(),
      repository.fetchDashboardByStatus(filters),
      repository.fetchDashboardByPriority(filters),
      repository.fetchDashboardByCategory(filters),
      repository.fetchDashboardOpenedOverTime(filters),
      getReportFilterOptions(),
    ]);

  return {
    filters: {
      from: filters.from ?? null,
      to: filters.to ?? null,
      situation: filters.situation ?? null,
      statusId: filters.statusId ?? null,
      categoryId: filters.categoryId ?? null,
      priorityId: filters.priorityId ?? null,
    },
    filterOptions,
    summary: {
      total: Number(summary?.total ?? 0),
      open: Number(summary?.open ?? 0),
      closed: Number(summary?.closed ?? 0),
      overdue: null,
      unassigned: Number(summary?.unassigned ?? 0),
    },
    ...indicators,
    byStatus: byStatus.map((item) => ({
      id: Number(item.id),
      name: item.name,
      count: Number(item.count),
      tone: item.tone as StatusTone,
      closesRequest: item.closesRequest,
    })),
    byPriority: byPriority.map((item): DashboardPriorityMetric => ({
      id: item.id === null ? null : Number(item.id),
      label: item.label as RequestPriority | "Não priorizada",
      count: Number(item.count),
    })),
    byCategory: byCategory.map((item) => ({
      id: Number(item.id),
      name: item.name,
      count: Number(item.count),
    })),
    openedOverTime: openedOverTime.map((item) => ({
      period: item.period,
      count: Number(item.count),
    })),
  };
}

export async function getReportFilterOptions(): Promise<DashboardFilterOptions> {
  const filterOptions = await repository.fetchDashboardFilterOptions();
  return {
    statuses: filterOptions.statuses.map((item) => ({
      id: Number(item.id),
      name: item.name,
    })),
    categories: filterOptions.categories.map((item) => ({
      id: Number(item.id),
      name: item.name,
    })),
    priorities: filterOptions.priorities.map((item) => ({
      id: Number(item.id),
      label: item.label as RequestPriority,
    })),
  };
}

function formatDateTime(value: string | Date | null): string {
  if (!value) return "";

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dateTimeFormatter.format(date).replace(",", "");
}

function triageResultFromInternalNotes(raw: string | null): string {
  if (!raw) return "";

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return "";

    const record = parsed as Record<string, unknown>;
    const assessment =
      typeof record.__triage === "object" && record.__triage !== null
        ? (record.__triage as Record<string, unknown>)
        : record;

    return typeof assessment.result === "string" ? assessment.result : "";
  } catch {
    return "";
  }
}

function rowToCsv(row: QueueExportRow): string {
  return [
    row.protocol,
    formatDateTime(row.createdAt),
    row.area,
    row.processName,
    row.category,
    row.status,
    row.priority,
    row.assignee,
    formatDateTime(row.mappingScheduledFor),
    formatDateTime(row.updatedAt),
    triageResultFromInternalNotes(row.internalNotes),
    formatDateTime(row.completedAt),
  ]
    .map(csvField)
    .join(";");
}

export async function exportQueueCsv(
  filters: QueueExportQuery,
  actor: PermissionActor,
): Promise<QueueCsvExport> {
  // A exportação usa a mesma Custódia da Fila: `all` exporta tudo; `assigned`
  // exporta só as solicitações em que o ator é Responsável.
  const scope = resolveResponsibleScope(actor.permissions, "queue:export", actor.id);
  if (!scope) {
    throw new AppError("Custódia inválida para queue:export.", 403);
  }
  const scopedUserId = scope.kind === "assigned" ? scope.userId : undefined;
  const rows = await repository.fetchQueueExportRows(filters, scopedUserId);
  const lines = [CSV_HEADERS.map(csvField).join(";"), ...rows.map(rowToCsv)];

  return {
    content: csvDocument(lines),
    filename: `solicitacoes-${filenameDateFormatter.format(new Date())}.csv`,
  };
}

export interface QueueXlsxExport {
  buffer: Buffer;
  filename: string;
}

function formatQueueRow(row: QueueExportRow) {
  return {
    protocol: row.protocol,
    createdAt: formatDateTime(row.createdAt),
    area: row.area ?? "",
    processName: row.processName,
    category: row.category,
    status: row.status,
    priority: row.priority ?? "",
    assignee: row.assignee ?? "",
    mappingScheduledFor: formatDateTime(row.mappingScheduledFor),
    updatedAt: formatDateTime(row.updatedAt),
    triageResult: triageResultFromInternalNotes(row.internalNotes),
    completedAt: formatDateTime(row.completedAt),
  };
}

export async function exportQueueXlsx(
  filters: QueueExportQuery,
  requestedFields: unknown,
  actor: PermissionActor,
  ipAddress: string | null,
  presetId: number | null,
): Promise<QueueXlsxExport> {
  const scope = resolveResponsibleScope(actor.permissions, "queue:export", actor.id);
  if (!scope) {
    throw new AppError("Custódia inválida para queue:export.", 403);
  }
  const scopedUserId = scope.kind === "assigned" ? scope.userId : undefined;

  const columns = resolveFields(
    queueExportFields,
    canViewSensitiveExportFields(actor.permissions),
    parseFieldsParam(requestedFields),
  );
  const rows = (await repository.fetchQueueExportRows(filters, scopedUserId)).map(formatQueueRow);

  // Remove colunas sem nenhum valor para evitar planilhas "brancas".
  const effectiveColumns = pruneEmptyColumns(columns, rows);
  const logo = await resolveExportLogo();
  const buffer = await buildXlsx("Solicitações", effectiveColumns, rows, {
    title: "Fila Centralizada",
    logo,
  });

  await db.transaction(async (trx) => {
    await recordAudit(trx, {
      entityType: "report",
      actionType: "report.export_queue",
      entityId: presetId ? `preset:${presetId}` : "queue",
      userId: actor.id,
      newValue: JSON.stringify({
        format: "xlsx",
        rowCount: rows.length,
        fields: effectiveColumns.map((column) => column.key),
        filters,
        presetId,
      }),
      ipAddress,
      changeOrigin: hasAdministrativeAuditOrigin(actor.permissions) ? "admin" : "internal",
    });
  });

  return {
    buffer,
    filename: `solicitacoes-${filenameDateFormatter.format(new Date())}.xlsx`,
  };
}
