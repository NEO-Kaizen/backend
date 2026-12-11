import type { DashboardFilterOptions } from "./Dashboard.dto.ts";

export type SlaReportMode = "pause" | "wait" | "close_cycle" | "close_cycle_wait";
export type SlaReportPriorityFilter = number | "unassigned";
export type SlaReportFilterOptions = Pick<
  DashboardFilterOptions,
  "categories" | "priorities"
>;

export interface SlaReportQuery {
  from?: string;
  to?: string;
  categoryId?: number;
  priorityId?: SlaReportPriorityFilter;
}

export interface SlaReportTimeStats {
  completedCount: number;
  averageMs: number | null;
  p90Ms: number | null;
}

export interface SlaReportOldestItem {
  protocol: string;
  statusId: number;
  statusName: string;
  enteredAt: string;
  ageMs: number;
}

export interface SlaReportCurrent {
  count: number;
  averageAgeMs: number | null;
  oldest: SlaReportOldestItem[];
}

export interface SlaReportStageRow {
  stageId: 1 | 2 | 3 | 4 | 5;
  stageKey: "assignment" | "triage" | "mapping" | "development" | "homologation";
  nextStageId: 2 | 3 | null;
  timeStats: SlaReportTimeStats;
  current: SlaReportCurrent;
  sla: null;
}

export interface SlaReportStatusRow {
  statusId: number;
  statusName: string;
  slaMode: SlaReportMode;
  timeStats: SlaReportTimeStats;
  current: SlaReportCurrent;
}

export interface SlaReportResponse {
  calculatedAt: string;
  timeBasis: "calendar";
  filters: {
    from: string | null;
    to: string | null;
    categoryId: number | null;
    priorityId: SlaReportPriorityFilter | null;
  };
  filterOptions: SlaReportFilterOptions;
  population: {
    requestCount: number;
    unreconstructableCount: number;
  };
  stages: SlaReportStageRow[];
  nonStageStatuses: SlaReportStatusRow[];
  sla: null;
}
