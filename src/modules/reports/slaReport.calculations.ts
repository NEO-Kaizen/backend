import {
  calculateStatusTime,
  StatusTimeHistoryDivergenceError,
  type StatusTimeInterval,
  type StatusTimeTransition,
} from "../auditHistory/statusTime.ts";
import {
  parseAuditedStatusName,
  isRequestStatusTransitionAction,
} from "../../shared/audit/statusTransition.ts";
import type {
  SlaReportCurrent,
  SlaReportMode,
  SlaReportQuery,
  SlaReportResponse,
  SlaReportStageRow,
  SlaReportStatusRow,
  SlaReportTimeStats,
} from "../DTOs/reports/SlaReport.dto.ts";
import type {
  SlaReportAuditRow,
  SlaReportRequestRow,
  SlaReportStageCatalogRow,
  SlaReportStatusRow as SlaReportStatusRecord,
} from "./slaReport.repository.ts";

const INITIAL_STATUS_NAME = "Solicitação enviada";
const REPORT_MODES = ["pause", "wait", "close_cycle", "close_cycle_wait"] as const;
const DAY_MS = 86_400_000;

interface StatusRecord {
  id: number;
  name: string;
  stageId: number | null;
  nextStageId: number | null;
  slaMode: string;
  isTerminal: boolean;
}

interface ReconstructedRequest {
  request: SlaReportRequestRow;
  intervals: readonly StatusTimeInterval[];
  currentStatus: StatusRecord;
}

interface CurrentEntry {
  protocol: string;
  statusId: number;
  statusName: string;
  enteredAt: string;
  ageMs: number;
}

interface MutableStats {
  durations: number[];
}

interface MutableCurrent {
  entries: CurrentEntry[];
}

interface StageBucket {
  stageId: number;
  nextStageId: number | null;
  stats: MutableStats;
  current: MutableCurrent;
}

interface StatusBucket {
  status: StatusRecord;
  stats: MutableStats;
  current: MutableCurrent;
}

function toNumber(value: number | string): number {
  return typeof value === "number" ? value : Number(value);
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function readStatusId(value: number | string | null): number | undefined {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && Number.isInteger(Number(value))) return Number(value);
  return undefined;
}

function statusTransition(
  value: string | null,
  snapshotStatusId: number | string | null,
  statusIdByName: ReadonlyMap<string, number>,
  statusById: ReadonlyMap<number, StatusRecord>,
): { status: string | null; statusId: number | undefined } {
  const parsedName = parseAuditedStatusName(value);
  if (parsedName === null) return { status: null, statusId: undefined };

  const statusId = readStatusId(snapshotStatusId) ?? statusIdByName.get(parsedName);
  return {
    status: statusId === undefined ? parsedName : (statusById.get(statusId)?.name ?? parsedName),
    statusId,
  };
}

function makeTransition(
  row: SlaReportAuditRow,
  statusIdByName: ReadonlyMap<string, number>,
  statusById: ReadonlyMap<number, StatusRecord>,
): StatusTimeTransition | null {
  if (!isRequestStatusTransitionAction(row.actionType)) return null;
  const transition = statusTransition(row.newValue, row.statusId, statusIdByName, statusById);
  if (transition.status === null) return null;
  const occurredAt = toDate(row.occurredAt);
  if (Number.isNaN(occurredAt.getTime())) return null;
  return { status: transition.status, statusId: transition.statusId, occurredAt };
}

function reconstructRequest(
  request: SlaReportRequestRow,
  auditRows: readonly SlaReportAuditRow[],
  statuses: readonly StatusRecord[],
  statusById: ReadonlyMap<number, StatusRecord>,
  statusIdByName: ReadonlyMap<string, number>,
  now: Date,
): ReconstructedRequest | null {
  const currentStatusId = toNumber(request.currentStatusId);
  const currentStatus = statusById.get(currentStatusId);
  if (!currentStatus) return null;

  const chronologicalRows = auditRows.filter((row) =>
    isRequestStatusTransitionAction(row.actionType),
  );
  const transitions: StatusTimeTransition[] = [];
  for (const row of chronologicalRows) {
    const transition = makeTransition(row, statusIdByName, statusById);
    if (!transition) return null;
    transitions.push(transition);
  }

  const earliest = chronologicalRows[0];
  const previous = statusTransition(
    earliest?.previousValue ?? null,
    earliest?.previousStatusId ?? null,
    statusIdByName,
    statusById,
  );
  if (earliest && previous.status === null) return null;

  const initialStatus = previous.status ?? INITIAL_STATUS_NAME;
  const initialStatusId = previous.statusId ?? statusIdByName.get(INITIAL_STATUS_NAME);
  const openedAt = toDate(request.createdAt);
  if (Number.isNaN(openedAt.getTime())) return null;

  try {
    const summary = calculateStatusTime({
      openedAt,
      initialStatus,
      initialStatusId,
      currentStatus: currentStatus.name,
      currentStatusId,
      currentIsTerminal: request.currentIsTerminal,
      pausedStatusIds: statuses
        .filter((status) => status.slaMode === "pause")
        .map((status) => status.id),
      terminalStatusIds: statuses.filter((status) => status.isTerminal).map((status) => status.id),
      transitions,
      now,
    });

    if (summary.intervals.some((interval) => !statusIdByName.has(interval.status))) return null;
    return { request, intervals: summary.intervals, currentStatus };
  } catch (error) {
    if (error instanceof StatusTimeHistoryDivergenceError) return null;
    throw error;
  }
}

function requestCreatedInPeriod(
  request: SlaReportRequestRow,
  filters: SlaReportQuery,
  calculatedAt: Date,
): boolean {
  const createdAt = toDate(request.createdAt).getTime();
  if (filters.from && createdAt < Date.parse(`${filters.from}T00:00:00.000Z`)) return false;
  if (!filters.to && createdAt > calculatedAt.getTime()) return false;
  if (filters.to) {
    const toExclusive = Date.parse(`${filters.to}T00:00:00.000Z`) + DAY_MS;
    if (createdAt >= toExclusive) return false;
  }
  return true;
}

function intervalDuration(interval: StatusTimeInterval): number {
  return interval.activeMilliseconds + interval.pausedMilliseconds;
}

function percentile90(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.ceil(sorted.length * 0.9) - 1] ?? null;
}

function timeStats(durations: readonly number[]): SlaReportTimeStats {
  return {
    completedCount: durations.length,
    averageMs:
      durations.length === 0
        ? null
        : Math.round(durations.reduce((sum, duration) => sum + duration, 0) / durations.length),
    p90Ms: percentile90(durations),
  };
}

function currentStats(entries: readonly CurrentEntry[]): SlaReportCurrent {
  const ordered = [...entries].sort(
    (left, right) => right.ageMs - left.ageMs || left.protocol.localeCompare(right.protocol),
  );
  return {
    count: entries.length,
    averageAgeMs:
      entries.length === 0
        ? null
        : Math.round(entries.reduce((sum, item) => sum + item.ageMs, 0) / entries.length),
    oldest: ordered.slice(0, 5).map((item) => ({
      protocol: item.protocol,
      statusId: item.statusId,
      statusName: item.statusName,
      enteredAt: item.enteredAt,
      ageMs: item.ageMs,
    })),
  };
}

function currentEntry(
  protocol: string,
  status: StatusRecord,
  enteredAt: string,
  now: Date,
): CurrentEntry {
  return {
    protocol,
    statusId: status.id,
    statusName: status.name,
    enteredAt,
    ageMs: Math.max(0, now.getTime() - toDate(enteredAt).getTime()),
  };
}

function lastStageEntry(
  intervals: readonly StatusTimeInterval[],
  stageId: number,
  nextStageId: number | null,
  statusByName: ReadonlyMap<string, StatusRecord>,
): StatusTimeInterval | null {
  let firstInCurrentVisit: StatusTimeInterval | null = null;
  for (let index = intervals.length - 1; index >= 0; index -= 1) {
    const interval = intervals[index];
    const status = interval ? statusByName.get(interval.status) : undefined;
    if (
      !interval ||
      status?.stageId !== stageId ||
      status.nextStageId !== nextStageId
    ) {
      break;
    }
    firstInCurrentVisit = interval;
  }
  return firstInCurrentVisit;
}

function stageGroup(stageId: number, nextStageId: number | null): string {
  return stageId === 1 ? `${stageId}:${nextStageId}` : String(stageId);
}

function createStageBuckets(stages: readonly SlaReportStageCatalogRow[]): Map<string, StageBucket> {
  const buckets = new Map<string, StageBucket>();
  for (const stage of stages) {
    const stageId = toNumber(stage.stageId);
    const destinations = stageId === 1 ? [2, 3] : [null];
    for (const nextStageId of destinations) {
      buckets.set(stageGroup(stageId, nextStageId), {
        stageId,
        nextStageId,
        stats: { durations: [] },
        current: { entries: [] },
      });
    }
  }
  return buckets;
}

function toStageRows(
  stages: readonly SlaReportStageCatalogRow[],
  buckets: ReadonlyMap<string, StageBucket>,
): SlaReportStageRow[] {
  return stages.flatMap((stage) => {
    const stageId = toNumber(stage.stageId);
    const destinations = stageId === 1 ? [2, 3] : [null];
    return destinations.map((nextStageId) => {
      const bucket = buckets.get(stageGroup(stageId, nextStageId));
      if (!bucket) throw new Error(`Configuração ausente para etapa ${stageId}.`);
      return {
        stageId: stageId as SlaReportStageRow["stageId"],
        stageKey: stage.stageKey as SlaReportStageRow["stageKey"],
        nextStageId: nextStageId as SlaReportStageRow["nextStageId"],
        timeStats: timeStats(bucket.stats.durations),
        current: currentStats(bucket.current.entries),
        sla: null,
      };
    });
  });
}

function isReportMode(value: string): value is SlaReportMode {
  return REPORT_MODES.some((mode) => mode === value);
}

function createStatusBuckets(statuses: readonly StatusRecord[]): Map<number, StatusBucket> {
  return new Map(
    statuses
      .filter((status) => status.stageId === null && isReportMode(status.slaMode))
      .map((status) => [status.id, { status, stats: { durations: [] }, current: { entries: [] } }]),
  );
}

function normalizeStatuses(rows: readonly SlaReportStatusRecord[]): StatusRecord[] {
  return rows.map((row) => ({
    id: toNumber(row.statusId),
    name: row.statusName,
    stageId: row.stageId === null ? null : toNumber(row.stageId),
    nextStageId: row.nextStageId === null ? null : toNumber(row.nextStageId),
    slaMode: row.slaMode,
    isTerminal: row.isTerminal,
  }));
}

function addRequestMetrics(
  item: ReconstructedRequest,
  stageBuckets: Map<string, StageBucket>,
  statusBuckets: Map<number, StatusBucket>,
  statusByName: ReadonlyMap<string, StatusRecord>,
  now: Date,
  includeTimeStats: boolean,
): void {
  const stageDurations = new Map<string, number>();
  const statusDurations = new Map<number, number>();

  for (const interval of item.intervals) {
    const status = statusByName.get(interval.status);
    if (!status) throw new Error(`Status ausente ao agregar intervalo: ${interval.status}.`);
    const duration = intervalDuration(interval);
    if (status.stageId !== null) {
      const key = stageGroup(status.stageId, status.nextStageId);
      stageDurations.set(key, (stageDurations.get(key) ?? 0) + duration);
    }
    if (statusBuckets.has(status.id)) {
      statusDurations.set(status.id, (statusDurations.get(status.id) ?? 0) + duration);
    }
  }

  if (includeTimeStats) {
    for (const [key, duration] of stageDurations) {
      const bucket = stageBuckets.get(key);
      if (!bucket) continue;
      const isCurrentGroup =
        !item.currentStatus.isTerminal &&
        item.currentStatus.stageId === bucket.stageId &&
        (bucket.stageId !== 1 || item.currentStatus.nextStageId === bucket.nextStageId);
      if (!isCurrentGroup) bucket.stats.durations.push(duration);
    }

    for (const [statusId, duration] of statusDurations) {
      const bucket = statusBuckets.get(statusId);
      if (!bucket) continue;
      if (item.currentStatus.id !== statusId) bucket.stats.durations.push(duration);
    }
  }

  if (item.currentStatus.isTerminal) return;
  const currentInterval = item.intervals.at(-1);
  if (!currentInterval) return;

  if (item.currentStatus.stageId !== null) {
    const bucket = stageBuckets.get(
      stageGroup(item.currentStatus.stageId, item.currentStatus.nextStageId),
    );
    const entry = lastStageEntry(
      item.intervals,
      item.currentStatus.stageId,
      item.currentStatus.nextStageId,
      statusByName,
    );
    if (bucket && entry) {
      bucket.current.entries.push(
        currentEntry(item.request.protocol, item.currentStatus, entry.enteredAt, now),
      );
    }
  }

  const statusBucket = statusBuckets.get(item.currentStatus.id);
  if (statusBucket) {
    statusBucket.current.entries.push(
      currentEntry(item.request.protocol, item.currentStatus, currentInterval.enteredAt, now),
    );
  }
}

function toStatusRows(buckets: ReadonlyMap<number, StatusBucket>): SlaReportStatusRow[] {
  return [...buckets.values()]
    .sort((left, right) => left.status.id - right.status.id)
    .map(({ status, stats, current }) => ({
      statusId: status.id,
      statusName: status.name,
      slaMode: status.slaMode as SlaReportMode,
      timeStats: timeStats(stats.durations),
      current: currentStats(current.entries),
    }));
}

export function calculateSlaReport(
  filters: SlaReportQuery,
  calculatedAt: Date,
  requests: readonly SlaReportRequestRow[],
  auditRows: readonly SlaReportAuditRow[],
  statusRows: readonly SlaReportStatusRecord[],
  stageRows: readonly SlaReportStageCatalogRow[],
): Omit<SlaReportResponse, "filterOptions"> {
  const statuses = normalizeStatuses(statusRows);
  const statusById = new Map(statuses.map((status) => [status.id, status]));
  const statusByName = new Map(statuses.map((status) => [status.name, status]));
  const statusIdByName = new Map(statuses.map((status) => [status.name, status.id]));
  const auditByProtocol = new Map<string, SlaReportAuditRow[]>();
  for (const row of auditRows) {
    const grouped = auditByProtocol.get(row.protocol) ?? [];
    grouped.push(row);
    auditByProtocol.set(row.protocol, grouped);
  }
  const stageBuckets = createStageBuckets(stageRows);
  const statusBuckets = createStatusBuckets(statuses);

  let requestCount = 0;
  let unreconstructableCount = 0;
  for (const request of requests) {
    const isPopulation = requestCreatedInPeriod(request, filters, calculatedAt);
    if (isPopulation) requestCount += 1;
    const reconstructed = reconstructRequest(
      request,
      auditByProtocol.get(request.protocol) ?? [],
      statuses,
      statusById,
      statusIdByName,
      calculatedAt,
    );
    if (!reconstructed) {
      if (isPopulation) unreconstructableCount += 1;
      continue;
    }
    addRequestMetrics(
      reconstructed,
      stageBuckets,
      statusBuckets,
      statusByName,
      calculatedAt,
      isPopulation,
    );
  }

  return {
    calculatedAt: calculatedAt.toISOString(),
    timeBasis: "calendar",
    filters: {
      from: filters.from ?? null,
      to: filters.to ?? null,
      categoryId: filters.categoryId ?? null,
      priorityId: filters.priorityId ?? null,
    },
    population: { requestCount, unreconstructableCount },
    stages: toStageRows(stageRows, stageBuckets),
    nonStageStatuses: toStatusRows(statusBuckets),
    sla: null,
  };
}
