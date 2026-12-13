import type { RequestPriority } from "../../../shared/types/requests.ts";
import type { StatusTone } from "../../../shared/types/systemTheme.ts";

export type DashboardSituation = "open" | "closed" | "overdue" | "unassigned";

/**
 * Filtro de prioridade do dashboard.
 * `"unassigned"` significa "solicitações ainda não priorizadas" (sentinela do
 * sentinela definida em `docs/rules/reports.md`), não "sem responsável".
 */
export type DashboardPriorityFilter = number | "unassigned";

export interface DashboardQuery {
  from?: string;
  to?: string;
  situation?: DashboardSituation;
  statusId?: number;
  categoryId?: number;
  priorityId?: DashboardPriorityFilter;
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
  unreconstructableStatusAtStart: number;
  unreconstructableStatusAtEnd: number;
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
  /**
   * Nome legado de `statuses.is_terminal` (ver `docs/rules/reports.md`).
   * O Motor de Status v4 expõe o mesmo conceito como `isTerminal` em
   * `PortalStatus`; mantido por compatibilidade do contrato do dashboard.
   */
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
    priorityId: DashboardPriorityFilter | null;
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
