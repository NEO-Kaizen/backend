import type { Knex } from "knex";
import db from "../../database/conection.ts";
import { whereUtcDayRange } from "../../shared/datetime/businessDay.ts";
import type { SlaReportQuery } from "../DTOs/reports/SlaReport.dto.ts";

export interface SlaReportRequestRow {
  protocol: string;
  createdAt: Date | string;
  currentStatusId: number | string;
  currentStatusName: string;
  currentIsTerminal: boolean;
  categoryId: number | string;
  priorityId: number | string | null;
}

export interface SlaReportStatusRow {
  statusId: number | string;
  statusName: string;
  stageId: number | string | null;
  nextStageId: number | string | null;
  slaMode: string;
  isTerminal: boolean;
}

export interface SlaReportStageCatalogRow {
  stageId: number | string;
  stageKey: string;
}

export interface SlaReportAuditRow {
  protocol: string;
  auditId: number | string;
  actionType: string;
  previousValue: string | null;
  newValue: string | null;
  previousStatusId: number | string | null;
  statusId: number | string | null;
  occurredAt: Date | string;
}

const STATUS_TRANSITION_ACTIONS = [
  "request.status_change",
  "request.override_status_admin",
  "request.status_override",
  "request.reopen",
  "request.triage",
  "request.mark_duplicate",
] as const;

function applyReportFilters(query: Knex.QueryBuilder, filters: SlaReportQuery): void {
  if (filters.categoryId !== undefined) query.where("r.category_id", filters.categoryId);
  if (filters.priorityId === "unassigned") query.whereNull("r.priority_id");
  else if (filters.priorityId !== undefined) query.where("r.priority_id", filters.priorityId);
}

function applyRequestScope(
  query: Knex.QueryBuilder,
  filters: SlaReportQuery,
  calculatedAt: Date,
): void {
  query.where((scope) => {
    if (filters.from || filters.to) {
      scope.where((population) => {
        whereUtcDayRange(population, "r.created_at", filters);
        if (!filters.to) population.andWhere("r.created_at", "<=", calculatedAt);
      });
      scope.orWhere((current) => {
        current
          .where("current_status.is_terminal", false)
          .andWhere("r.created_at", "<=", calculatedAt);
      });
    } else {
      scope.where("r.created_at", "<=", calculatedAt);
    }
  });
}

export async function fetchSlaReportRequests(
  filters: SlaReportQuery,
  calculatedAt: Date,
): Promise<SlaReportRequestRow[]> {
  const query = db("requests as r")
    .join("statuses as current_status", "current_status.status_id", "r.status_id")
    .select(
      "r.protocol",
      "r.created_at as createdAt",
      "current_status.status_id as currentStatusId",
      "current_status.name as currentStatusName",
      "current_status.is_terminal as currentIsTerminal",
      "r.category_id as categoryId",
      "r.priority_id as priorityId",
    );

  applyReportFilters(query, filters);
  applyRequestScope(query, filters, calculatedAt);

  return (await query) as SlaReportRequestRow[];
}

export async function fetchSlaReportStatuses(): Promise<SlaReportStatusRow[]> {
  return (await db("statuses")
    .select(
      "status_id as statusId",
      "name as statusName",
      "stage_id as stageId",
      "next_stage_id as nextStageId",
      "sla_mode as slaMode",
      "is_terminal as isTerminal",
    )
    .orderBy("order_number", "asc")) as SlaReportStatusRow[];
}

export async function fetchSlaReportStages(): Promise<SlaReportStageCatalogRow[]> {
  return (await db("sla_stages")
    .select("stage_id as stageId", "stage_key as stageKey")
    .orderBy("stage_id", "asc")) as SlaReportStageCatalogRow[];
}

export async function fetchSlaReportAuditRows(
  filters: SlaReportQuery,
  calculatedAt: Date,
): Promise<SlaReportAuditRow[]> {
  const query = db("audit_history as a")
    .join("requests as r", "r.protocol", "a.entity_id")
    .join("statuses as current_status", "current_status.status_id", "r.status_id")
    .select(
      "a.entity_id as protocol",
      "a.audit_id as auditId",
      "a.action_type as actionType",
      "a.previous_value as previousValue",
      "a.new_value as newValue",
      "a.previous_status_id as previousStatusId",
      "a.status_id as statusId",
      "a.occurred_at as occurredAt",
    )
    .where("a.entity_type", "request")
    .whereIn("a.action_type", STATUS_TRANSITION_ACTIONS)
    .modify((builder) => applyReportFilters(builder, filters))
    .modify((builder) => applyRequestScope(builder, filters, calculatedAt))
    .orderBy("a.entity_id", "asc")
    .orderBy("a.occurred_at", "asc")
    .orderBy("a.audit_id", "asc");
  return (await query) as SlaReportAuditRow[];
}
