import type {
  DashboardOverview,
  DashboardOperational,
  DashboardPeriod,
  DashboardQuery,
  DashboardServiceTimes,
  DashboardSettings,
  DashboardStrategic,
} from "../DTOs/reports/Dashboard.dto.ts";
import type { RequestPriority } from "../../shared/types/requests.ts";
import { STATUS_IDS } from "../../shared/types/status.ts";
import type { StatusTone } from "../../shared/types/systemTheme.ts";
import * as repository from "./dashboardIndicators.repository.ts";

const DAY_MS = 86_400_000;
export interface DashboardIndicators {
  period: DashboardPeriod;
  settings: DashboardSettings;
  overview: DashboardOverview;
  sla: null;
  serviceTimes: DashboardServiceTimes;
  operational: DashboardOperational;
  strategic: DashboardStrategic;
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
  statusId: number | string | null,
  closesRequest: boolean | null,
  completedAt: Date | string | null,
  startAt: Date,
  endAt: Date,
): boolean {
  return (
    statusId !== null &&
    closesRequest === true &&
    Number(statusId) !== STATUS_IDS.canceled &&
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

function startOfBucket(value: Date, granularity: DashboardPeriod["granularity"]): Date {
  const bucketStart = new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()),
  );
  if (granularity === "week") {
    bucketStart.setUTCDate(bucketStart.getUTCDate() - ((bucketStart.getUTCDay() + 6) % 7));
  } else if (granularity === "month") {
    bucketStart.setUTCDate(1);
  }
  return bucketStart;
}

function bucketKey(value: Date, granularity: DashboardPeriod["granularity"]): string {
  const bucketStart = startOfBucket(value, granularity);
  return granularity === "month"
    ? bucketStart.toISOString().slice(0, 7)
    : bucketStart.toISOString().slice(0, 10);
}

function createTimeSeries(
  startAt: Date,
  endAt: Date,
  granularity: DashboardPeriod["granularity"],
): Array<{ period: string; created: number; completed: number }> {
  const periods: Array<{ period: string; created: number; completed: number }> = [];
  const endDay = Date.UTC(endAt.getUTCFullYear(), endAt.getUTCMonth(), endAt.getUTCDate());
  const cursor = startOfBucket(startAt, granularity);

  while (cursor.getTime() <= endDay) {
    periods.push({
      period: bucketKey(cursor, granularity),
      created: 0,
      completed: 0,
    });
    if (granularity === "day") cursor.setUTCDate(cursor.getUTCDate() + 1);
    else if (granularity === "week") cursor.setUTCDate(cursor.getUTCDate() + 7);
    else cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  return periods;
}

function matchesCurrentStatusFilters(
  row: repository.DashboardIndicatorRow,
  filters: DashboardQuery,
): boolean {
  if (filters.statusId && Number(row.currentStatusId) !== filters.statusId) return false;
  if (filters.situation === "open" && row.currentStatusClosesRequest) return false;
  if (filters.situation === "closed" && !row.currentStatusClosesRequest) return false;
  if (filters.situation === "overdue") return false;
  if (
    filters.situation === "unassigned" &&
    (row.currentStatusClosesRequest ||
      row.professionalId !== null ||
      row.mappingProfessionalId !== null)
  ) {
    return false;
  }
  return true;
}

function matchesCategoryFilter(
  row: repository.DashboardIndicatorRow,
  filters: DashboardQuery,
): boolean {
  return !filters.categoryId || Number(row.categoryId) === filters.categoryId;
}

function matchesPriorityFilter(
  row: repository.DashboardIndicatorRow,
  filters: DashboardQuery,
): boolean {
  if (filters.priorityId === "unassigned") return row.priorityId === null;
  return !filters.priorityId || Number(row.priorityId) === filters.priorityId;
}

function roundToFourDecimals(value: number): number {
  return Math.round(value * 10_000) / 10_000;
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
  const startAt = requestedStartAt.getTime() > endAt.getTime() ? endAt : requestedStartAt;

  const [rows, inactivityThresholdMs] = await Promise.all([
    repository.fetchDashboardIndicatorRows(startAt, endAt),
    repository.fetchDashboardInactivityThreshold(),
  ]);
  const matchingRows = rows.filter((row) => {
    return matchesCategoryFilter(row, filters) && matchesPriorityFilter(row, filters);
  });

  const createdRows = matchingRows.filter((row) => isWithinPeriod(row.createdAt, startAt, endAt));
  const completedRows = matchingRows.filter((row) =>
    isCompletedAtPeriodEnd(
      row.statusAtEndId,
      row.statusAtEndClosesRequest,
      row.statusAtEndEventAt,
      startAt,
      endAt,
    ),
  );
  const openAtEndRows = matchingRows.filter((row) => row.statusAtEndClosesRequest === false);
  const unreconstructableStatusAtStart = matchingRows.filter(
    (row) => toDate(row.createdAt).getTime() < startAt.getTime() && row.statusAtStartId === null,
  ).length;
  const unreconstructableStatusAtEnd = matchingRows.filter(
    (row) => row.statusAtEndId === null,
  ).length;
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
    const duration =
      toDate(row.statusAtEndEventAt).getTime() - toDate(row.firstAssignedAt).getTime();
    return duration >= 0 ? [duration] : [];
  });
  const granularity = selectGranularity(startAt, endAt);
  const timeSeries = createTimeSeries(startAt, endAt, granularity);
  const timeSeriesByPeriod = new Map(timeSeries.map((item) => [item.period, item]));
  for (const row of matchingRows) {
    if (isWithinPeriod(row.createdAt, startAt, endAt)) {
      const period = timeSeriesByPeriod.get(bucketKey(toDate(row.createdAt), granularity));
      if (period) period.created += 1;
    }
  }
  for (const row of completedRows) {
    if (row.statusAtEndEventAt !== null && isWithinPeriod(row.statusAtEndEventAt, startAt, endAt)) {
      const period = timeSeriesByPeriod.get(bucketKey(toDate(row.statusAtEndEventAt), granularity));
      if (period) period.completed += 1;
    }
  }

  const statusCounts = new Map<
    number,
    {
      id: number;
      name: string;
      tone: StatusTone;
      closesRequest: boolean;
      order: number;
      count: number;
    }
  >();
  for (const row of matchingRows) {
    if (
      row.statusAtEndId === null ||
      row.statusAtEndName === null ||
      row.statusAtEndTone === null ||
      row.statusAtEndClosesRequest === null ||
      row.statusAtEndOrder === null
    ) {
      continue;
    }
    const id = Number(row.statusAtEndId);
    const existing = statusCounts.get(id);
    if (existing) {
      existing.count += 1;
    } else {
      statusCounts.set(id, {
        id,
        name: row.statusAtEndName,
        tone: row.statusAtEndTone as StatusTone,
        closesRequest: row.statusAtEndClosesRequest,
        order: Number(row.statusAtEndOrder),
        count: 1,
      });
    }
  }

  const priorityCounts = new Map<
    string,
    {
      id: number | null;
      label: RequestPriority | "Não priorizada";
      order: number | null;
      count: number;
    }
  >();
  for (const row of rows.filter(
    (item) =>
      isWithinPeriod(item.createdAt, startAt, endAt) &&
      matchesCategoryFilter(item, filters) &&
      matchesCurrentStatusFilters(item, filters),
  )) {
    const id = row.priorityId === null ? null : Number(row.priorityId);
    const key = id === null ? "unassigned" : String(id);
    const existing = priorityCounts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      priorityCounts.set(key, {
        id,
        label: (row.priorityLabel ?? "Não priorizada") as RequestPriority | "Não priorizada",
        order: row.priorityOrder === null ? null : Number(row.priorityOrder),
        count: 1,
      });
    }
  }

  const categoryCounts = new Map<number, { id: number; name: string; count: number }>();
  for (const row of rows.filter(
    (item) =>
      isWithinPeriod(item.createdAt, startAt, endAt) &&
      matchesPriorityFilter(item, filters) &&
      matchesCurrentStatusFilters(item, filters),
  )) {
    const id = Number(row.categoryId);
    const existing = categoryCounts.get(id);
    if (existing) existing.count += 1;
    else categoryCounts.set(id, { id, name: row.categoryName, count: 1 });
  }

  const categoriesByCount = [...categoryCounts.values()].sort(
    (left, right) => right.count - left.count || left.name.localeCompare(right.name, "pt-BR"),
  );
  const categoryTotal = categoriesByCount.reduce((total, item) => total + item.count, 0);
  let cumulativeShare = 0;
  const categoryPareto = categoriesByCount.map((item, index) => {
    const share = roundToFourDecimals(item.count / categoryTotal);
    cumulativeShare = roundToFourDecimals(cumulativeShare + share);
    return {
      ...item,
      share,
      cumulativeShare: index === categoriesByCount.length - 1 ? 1 : cumulativeShare,
    };
  });
  return {
    period: {
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      granularity,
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
      stale: openAtEndRows.filter((row) => toDate(row.lastActivityAt).getTime() < inactivityCutoff)
        .length,
      unreconstructableStatusAtStart,
      unreconstructableStatusAtEnd,
    },
    strategic: {
      inflowVsCompletion: timeSeries,
      statusAtPeriodEnd: [...statusCounts.values()]
        .sort((left, right) => left.order - right.order)
        .map(({ order: _order, ...item }) => item),
      priorityCreated: [...priorityCounts.values()]
        .sort(
          (left, right) =>
            (left.order ?? Number.POSITIVE_INFINITY) - (right.order ?? Number.POSITIVE_INFINITY),
        )
        .map(({ order: _order, ...item }) => item),
      categoryPareto,
    },
  };
}
