import type { Knex } from "knex";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import { canonicalJson } from "../../shared/utils/json.ts";
import type {
  SlaCalendarDTO,
  SlaHolidayDTO,
  SlaPolicyVersionDTO,
} from "../DTOs/sla/SlaPolicy.dto.ts";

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

/** O calendário auditado separa o fuso e a grade dos feriados (entidade própria). */
function calendarSchedule(calendar: SlaCalendarDTO): SlaCalendarAuditValue {
  return { timezone: calendar.timezone, intervals: calendar.intervals };
}

function holidayKey(holiday: SlaHolidayDTO): string {
  return `${holiday.date}|${holiday.scope}|${holiday.scopeValue ?? ""}`;
}

function holidayMap(holidays: readonly SlaHolidayDTO[]): Map<string, SlaHolidayDTO> {
  return new Map(holidays.map((holiday) => [holidayKey(holiday), holiday]));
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

async function auditCalendar(
  trx: Knex.Transaction,
  context: SlaVersionAuditContext,
): Promise<void> {
  const previous = context.previous ? calendarSchedule(context.previous.calendar) : null;
  const next = calendarSchedule(context.next.calendar);

  if (previous && sameValue(previous, next)) {
    return;
  }

  await recordAudit(trx, {
    ...auditFields(context),
    entityType: "sla_calendar",
    actionType: "sla_calendar.update",
    previousValue: previous ? canonicalJson(previous) : null,
    newValue: canonicalJson(next),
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
  const previous = context.previous?.consumptionTriggers ?? null;
  const next = context.next.consumptionTriggers;

  if (previous && sameValue(previous, next)) {
    return;
  }

  await recordAudit(trx, {
    ...auditFields(context),
    entityType: "sla_alert_rule",
    actionType: "sla_alert_rule.update",
    previousValue: previous ? canonicalJson(previous) : null,
    newValue: canonicalJson(next),
  });
}

/**
 * Audita os blocos de calendário, feriados e gatilhos que mudaram em relação à
 * versão vigente. O `entity_id` é a versão recém-criada, porque os blocos são
 * filhos imutáveis dela; o evento distingue o bloco pelo `entity_type`/`action_type`.
 */
export async function auditSlaVersionBlocks(
  trx: Knex.Transaction,
  context: SlaVersionAuditContext,
): Promise<void> {
  await auditCalendar(trx, context);
  await auditHolidays(trx, context);
  await auditConsumptionTriggers(trx, context);
}
