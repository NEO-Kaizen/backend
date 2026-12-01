import type {
  DashboardOverview,
  DashboardOperational,
  DashboardPeriod,
  DashboardQuery,
  DashboardServiceTimes,
  DashboardSettings,
} from "../DTOs/reports/Dashboard.dto.ts";
import * as repository from "./dashboardIndicators.repository.ts";

const DAY_MS = 86_400_000;
const CANCELLED_STATUS_ID = 17;

export interface DashboardIndicators {
  period: DashboardPeriod;
  settings: DashboardSettings;
  overview: DashboardOverview;
  sla: null;
  serviceTimes: DashboardServiceTimes;
  operational: DashboardOperational;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function utcDayStart(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function utcDayEnd(value: string): Date {
  const nextDay = utcDayStart(value);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  return new Date(nextDay.getTime() - 1);
}

function chooseEndAt(to: string | undefined, now: Date): Date {
  if (!to || to === now.toISOString().slice(0, 10)) return now;
  return utcDayEnd(to);
}

function selectGranularity(startAt: Date, endAt: Date): DashboardPeriod["granularity"] {
  const startDay = Date.UTC(startAt.getUTCFullYear(), startAt.getUTCMonth(), startAt.getUTCDate());
  const endDay = Date.UTC(endAt.getUTCFullYear(), endAt.getUTCMonth(), endAt.getUTCDate());
  const numberOfDays = Math.floor((endDay - startDay) / DAY_MS) + 1;

  if (numberOfDays <= 31) return "day";
  if (numberOfDays <= 180) return "week";
  return "month";
}

function isWithinPeriod(value: Date | string | null, startAt: Date, endAt: Date): boolean {
  if (value === null) return false;
  const timestamp = toDate(value).getTime();
  return timestamp >= startAt.getTime() && timestamp <= endAt.getTime();
}

function isCompletedAtPeriodEnd(
  statusId: number | string,
  closesRequest: boolean,
  completedAt: Date | string | null,
  startAt: Date,
  endAt: Date,
): boolean {
  return (
    Number(statusId) !== CANCELLED_STATUS_ID &&
    closesRequest &&
    isWithinPeriod(completedAt, startAt, endAt)
  );
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round(values.reduce((total, value) => total + value, 0) / values.length);
}

function roundedRate(numerator: number, denominator: number): number | null {
  if (denominator === 0) return null;
  return Math.round((numerator / denominator) * 10_000) / 10_000;
}

export async function getDashboardIndicators(
  filters: DashboardQuery,
): Promise<DashboardIndicators> {
  const now = new Date();
  const endAt = chooseEndAt(filters.to, now);
  const oldestRequestDate = await repository.fetchDashboardOldestRequestDate();
  const requestedStartAt = filters.from
    ? utcDayStart(filters.from)
    : oldestRequestDate
      ? toDate(oldestRequestDate)
      : endAt;
  const startAt =
    requestedStartAt.getTime() > endAt.getTime() ? endAt : requestedStartAt;

  const [rows, inactivityThresholdMs] = await Promise.all([
    repository.fetchDashboardIndicatorRows(startAt, endAt),
    repository.fetchDashboardInactivityThreshold(),
  ]);
  const matchingRows = rows.filter((row) => {
    if (filters.categoryId && Number(row.categoryId) !== filters.categoryId) return false;
    if (filters.priorityId === "unassigned") return row.priorityId === null;
    return !filters.priorityId || Number(row.priorityId) === filters.priorityId;
  });

  const createdRows = matchingRows.filter((row) =>
    isWithinPeriod(row.createdAt, startAt, endAt),
  );
  const completedRows = matchingRows.filter((row) =>
    isCompletedAtPeriodEnd(
      row.statusAtEndId,
      row.statusAtEndClosesRequest,
      row.statusAtEndEventAt,
      startAt,
      endAt,
    ),
  );
  const openAtEndRows = matchingRows.filter((row) => !row.statusAtEndClosesRequest);
  const backlogAtStartRows = matchingRows.filter(
    (row) =>
      toDate(row.createdAt).getTime() < startAt.getTime() &&
      row.statusAtStartClosesRequest === false,
  );
  const inactivityCutoff = endAt.getTime() - inactivityThresholdMs;

  const firstResponseDurations = matchingRows.flatMap((row) => {
    if (!isWithinPeriod(row.firstResponseAt, startAt, endAt) || row.firstResponseAt === null) {
      return [];
    }
    const duration = toDate(row.firstResponseAt).getTime() - toDate(row.createdAt).getTime();
    return duration >= 0 ? [duration] : [];
  });
  const completedDurations = completedRows.flatMap((row) => {
    if (row.statusAtEndEventAt === null) return [];
    const duration = toDate(row.statusAtEndEventAt).getTime() - toDate(row.createdAt).getTime();
    return duration >= 0 ? [duration] : [];
  });
  const handlingDurations = completedRows.flatMap((row) => {
    if (row.statusAtEndEventAt === null || row.firstAssignedAt === null) return [];
    const duration = toDate(row.statusAtEndEventAt).getTime() - toDate(row.firstAssignedAt).getTime();
    return duration >= 0 ? [duration] : [];
  });

  return {
    period: {
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      granularity: selectGranularity(startAt, endAt),
    },
    settings: {
      slaAlertWindowMs: null,
      inactivityThresholdMs,
    },
    overview: {
      created: createdRows.length,
      completed: completedRows.length,
      overdue: null,
    },
    sla: null,
    serviceTimes: {
      averageHandlingMs: average(handlingDurations),
      averageFirstResponseMs: average(firstResponseDurations),
      averageResolutionMs: average(completedDurations),
    },
    operational: {
      backlog: openAtEndRows.length,
      backlogAtStart: backlogAtStartRows.length,
      resolutionRate: roundedRate(
        completedRows.length,
        backlogAtStartRows.length + createdRows.length,
      ),
      unassigned: openAtEndRows.filter((row) => !row.assignedAtEnd).length,
      stale: openAtEndRows.filter(
        (row) => toDate(row.lastActivityAt).getTime() < inactivityCutoff,
      ).length,
    },
  };
}
