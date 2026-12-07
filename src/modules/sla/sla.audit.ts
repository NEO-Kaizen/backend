import type { Knex } from "knex";
import {
  recordAudit,
  type AuditEntityType,
  type ComposedAuditAction,
} from "../../shared/audit/auditLogger.ts";
import { SLA_STAGES } from "../../shared/types/sla.ts";
import { canonicalJson } from "../../shared/utils/json.ts";
import type {
  SlaCalendarDTO,
  SlaCalendarIntervalDTO,
  SlaConsumptionTriggerDTO,
  SlaHolidayDTO,
  SlaPolicyVersionDTO,
} from "../DTOs/sla/SlaPolicy.dto.ts";
import { slaHolidayKey } from "./sla.holiday.ts";

type SlaVersionBlocks = Pick<SlaPolicyVersionDTO, "versionId" | "calendar" | "consumptionTriggers">;

interface SlaVersionAuditContext {
  readonly previous: SlaVersionBlocks | null;
  readonly next: SlaVersionBlocks;
  readonly actorId: number;
  readonly justification: string;
}

interface SlaCalendarAuditValue {
  readonly timezone: string;
  readonly intervals: SlaCalendarDTO["intervals"];
}

interface AuditBlockChange<E extends AuditEntityType, A extends ComposedAuditAction<E>> {
  readonly entityType: E;
  readonly actionType: A;
  readonly previous: unknown;
  readonly next: unknown;
}

const STAGE_RANK = new Map(SLA_STAGES.map((stageKey, index) => [stageKey, index]));

function sortIntervals(intervals: readonly SlaCalendarIntervalDTO[]): SlaCalendarDTO["intervals"] {
  return [...intervals].sort(
    (left, right) =>
      left.weekday - right.weekday ||
      left.startTime.localeCompare(right.startTime) ||
      left.endTime.localeCompare(right.endTime),
  );
}

function sortConsumptionTriggers(
  triggers: readonly SlaConsumptionTriggerDTO[],
): SlaConsumptionTriggerDTO[] {
  return [...triggers].sort(
    (left, right) =>
      (STAGE_RANK.get(left.stageKey) ?? 0) - (STAGE_RANK.get(right.stageKey) ?? 0) ||
      left.thresholdPercent - right.thresholdPercent,
  );
}

/** O calendário auditado separa o fuso e a grade dos feriados (entidade própria). */
function calendarSchedule(calendar: SlaCalendarDTO): SlaCalendarAuditValue {
  return { timezone: calendar.timezone, intervals: sortIntervals(calendar.intervals) };
}

function holidayMap(holidays: readonly SlaHolidayDTO[]): Map<string, SlaHolidayDTO> {
  return new Map(holidays.map((holiday) => [slaHolidayKey(holiday), holiday]));
}

function sameValue(left: unknown, right: unknown): boolean {
  return canonicalJson(left) === canonicalJson(right);
}

function auditFields(context: SlaVersionAuditContext) {
  return {
    entityId: String(context.next.versionId),
    userId: context.actorId,
    note: context.justification,
    changeOrigin: "user" as const,
  };
}

/** Grava o bloco quando ele mudou; `previous = null` representa o primeiro valor. */
async function auditChangedBlock<E extends AuditEntityType, A extends ComposedAuditAction<E>>(
  trx: Knex.Transaction,
  context: SlaVersionAuditContext,
  change: AuditBlockChange<E, A>,
): Promise<void> {
  if (change.previous !== null && sameValue(change.previous, change.next)) {
    return;
  }

  await recordAudit(trx, {
    ...auditFields(context),
    entityType: change.entityType,
    actionType: change.actionType,
    previousValue: change.previous === null ? null : canonicalJson(change.previous),
    newValue: canonicalJson(change.next),
  });
}

async function auditCalendar(
  trx: Knex.Transaction,
  context: SlaVersionAuditContext,
): Promise<void> {
  await auditChangedBlock(trx, context, {
    entityType: "sla_calendar",
    actionType: "sla_calendar.update",
    previous: context.previous ? calendarSchedule(context.previous.calendar) : null,
    next: calendarSchedule(context.next.calendar),
  });
}

async function auditHolidays(
  trx: Knex.Transaction,
  context: SlaVersionAuditContext,
): Promise<void> {
  const previous = holidayMap(context.previous?.calendar.holidays ?? []);
  const next = holidayMap(context.next.calendar.holidays);
  const keys = [...new Set([...previous.keys(), ...next.keys()])].sort();

  for (const key of keys) {
    const before = previous.get(key);
    const after = next.get(key);

    if (before && after && sameValue(before, after)) {
      continue;
    }

    if (before) {
      await recordAudit(trx, {
        ...auditFields(context),
        entityType: "sla_holiday",
        actionType: "sla_holiday.remove",
        previousValue: canonicalJson(before),
        newValue: null,
      });
    }

    if (after) {
      await recordAudit(trx, {
        ...auditFields(context),
        entityType: "sla_holiday",
        actionType: "sla_holiday.create",
        previousValue: null,
        newValue: canonicalJson(after),
      });
    }
  }
}

async function auditConsumptionTriggers(
  trx: Knex.Transaction,
  context: SlaVersionAuditContext,
): Promise<void> {
  await auditChangedBlock(trx, context, {
    entityType: "sla_alert_rule",
    actionType: "sla_alert_rule.update",
    previous: context.previous
      ? sortConsumptionTriggers(context.previous.consumptionTriggers)
      : null,
    next: sortConsumptionTriggers(context.next.consumptionTriggers),
  });
}

/**
 * Audita os blocos de calendário, feriados e gatilhos que mudaram em relação à
 * versão vigente. O `entity_id` é a versão recém-criada, porque os blocos são
 * filhos imutáveis dela; o evento distingue o bloco pelo `entity_type`/`action_type`.
 *
 * Sequencial de propósito: as três auditorias compartilham a mesma transação e o
 * mesmo client do pool; `Promise.all` concorreria no client e tornaria a ordem
 * dos eventos não determinística.
 */
export async function auditSlaVersionBlocks(
  trx: Knex.Transaction,
  context: SlaVersionAuditContext,
): Promise<void> {
  await auditCalendar(trx, context);
  await auditHolidays(trx, context);
  await auditConsumptionTriggers(trx, context);
}
