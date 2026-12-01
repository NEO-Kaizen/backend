import type { RequestPriority } from "../../../shared/types/requests.ts";
import type { StatusTone } from "../../../shared/types/systemTheme.ts";

export type DashboardSituation = "open" | "closed" | "overdue" | "unassigned";

export interface DashboardQuery {
  from?: string;
  to?: string;
  situation?: DashboardSituation;
  statusId?: number;
  categoryId?: number;
  priorityId?: number | "unassigned";
}

export interface DashboardSummary {
  total: number;
  open: number;
  closed: number;
  overdue: number | null;
  unassigned: number;
}

export interface DashboardPeriod {
  startAt: string;
  endAt: string;
  granularity: "day" | "week" | "month";
}

export interface DashboardSettings {
  slaAlertWindowMs: number | null;
  inactivityThresholdMs: number;
}

export interface DashboardOverview {
  created: number;
  completed: number;
  overdue: number | null;
}

export interface DashboardServiceTimes {
  averageHandlingMs: number | null;
  averageFirstResponseMs: number | null;
  averageResolutionMs: number | null;
}

export interface DashboardOperational {
  backlog: number;
  backlogAtStart: number;
  resolutionRate: number | null;
  unassigned: number;
  stale: number;
}

export interface DashboardStrategic {
  inflowVsCompletion: Array<{ period: string; created: number; completed: number }>;
  statusAtPeriodEnd: Array<{
    id: number;
    name: string;
    tone: StatusTone;
    closesRequest: boolean;
    count: number;
  }>;
  priorityCreated: Array<{
    id: number | null;
    label: RequestPriority | "Não priorizada";
    count: number;
  }>;
  categoryPareto: Array<{
    id: number;
    name: string;
    count: number;
    share: number;
    cumulativeShare: number;
  }>;
}

export interface DashboardStatusMetric {
  id: number;
  name: string;
  count: number;
  tone: StatusTone;
  closesRequest: boolean;
}

export interface DashboardPriorityMetric {
  id: number | null;
  label: RequestPriority | "Não priorizada";
  count: number;
}

export interface DashboardFilterOptions {
  statuses: Array<{ id: number; name: string }>;
  categories: Array<{ id: number; name: string }>;
  priorities: Array<{ id: number; label: RequestPriority }>;
}

export interface DashboardCategoryMetric {
  id: number;
  name: string;
  count: number;
}

export interface DashboardTrendPoint {
  period: string;
  count: number;
}

export interface DashboardResponse {
  filters: {
    from: string | null;
    to: string | null;
    situation: DashboardSituation | null;
    statusId: number | null;
    categoryId: number | null;
    priorityId: number | "unassigned" | null;
  };
  filterOptions: DashboardFilterOptions;
  summary: DashboardSummary;
  period: DashboardPeriod;
  settings: DashboardSettings;
  overview: DashboardOverview;
  sla: null;
  serviceTimes: DashboardServiceTimes;
  operational: DashboardOperational;
  strategic: DashboardStrategic;
  byStatus: DashboardStatusMetric[];
  byPriority: DashboardPriorityMetric[];
  byCategory: DashboardCategoryMetric[];
  openedOverTime: DashboardTrendPoint[];
}
