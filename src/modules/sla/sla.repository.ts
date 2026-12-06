import type { Knex } from "knex";
import db from "../../database/conection.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type {
  SlaAssignmentContext,
  SlaHolidayScope,
  SlaStageKey,
  SlaTargetStageKey,
} from "../../shared/types/sla.ts";

export interface SlaVersionRow {
  readonly policy_version_id: number;
  readonly version_number: number;
  readonly state: "active";
  readonly justification: string;
  readonly created_by: string;
  readonly created_at: Date | string;
  readonly activated_by: string | null;
  readonly activated_at: Date | string | null;
  readonly effective_from: string | null;
  readonly cutover_at: Date | string | null;
}

export interface SlaStagePolicyRow {
  readonly stage_key: SlaStageKey;
  readonly sla_enabled: boolean;
}

export interface SlaTargetRow {
  readonly stage_key: SlaTargetStageKey;
  readonly context: SlaAssignmentContext | null;
  readonly priority_id: number;
  readonly target_minutes: number;
}

export interface SlaDevelopmentParamsRow {
  readonly default_hours: number;
  readonly min_hours: number;
  readonly max_hours: number;
}

export interface SlaCalendarRow {
  readonly timezone: string;
}

export interface SlaCalendarIntervalRow {
  readonly weekday: number;
  readonly start_time: string;
  readonly end_time: string;
}

export interface SlaHolidayRow {
  readonly holiday_date: string;
  readonly scope: SlaHolidayScope;
  readonly scope_value: string | null;
  readonly description: string;
}

export interface SlaConsumptionTriggerRow {
  readonly stage_key: SlaStageKey;
  readonly threshold_percent: number;
}

export interface SlaPolicySnapshot {
  readonly version: SlaVersionRow;
  readonly stages: SlaStagePolicyRow[];
  readonly targets: SlaTargetRow[];
  readonly development: SlaDevelopmentParamsRow;
  readonly calendar: SlaCalendarRow;
  readonly intervals: SlaCalendarIntervalRow[];
  readonly holidays: SlaHolidayRow[];
  readonly consumptionTriggers: SlaConsumptionTriggerRow[];
}

async function findActiveVersion(trx: Knex.Transaction): Promise<SlaVersionRow | undefined> {
  return (await trx("sla_policy_versions")
    .where({ state: "active" })
    .select(
      "policy_version_id",
      "version_number",
      "state",
      "justification",
      "created_by",
      "created_at",
      "activated_by",
      "activated_at",
      trx.raw("to_char(effective_from, 'YYYY-MM-DD') as effective_from"),
      "cutover_at",
    )
    .first()) as SlaVersionRow | undefined;
}

async function loadVersionBlocks(
  trx: Knex.Transaction,
  policyVersionId: number,
): Promise<Omit<SlaPolicySnapshot, "version">> {
  // Consultas sequenciais na mesma transação/connection: uma transação do Knex
  // usa um único cliente do pool, então `Promise.all` faria o pg enfileirar
  // queries no mesmo cliente (e emitiria o aviso de query concorrente).
  const stages = (await trx("sla_stage_policies")
    .where({ policy_version_id: policyVersionId })
    .select("stage_key", "sla_enabled")) as SlaStagePolicyRow[];

  const targets = (await trx("sla_targets")
    .where({ policy_version_id: policyVersionId })
    .select("stage_key", "context", "priority_id", "target_minutes")) as SlaTargetRow[];

  const development = (await trx("sla_development_params")
    .where({ policy_version_id: policyVersionId })
    .first("default_hours", "min_hours", "max_hours")) as SlaDevelopmentParamsRow | undefined;

  const calendar = (await trx("sla_calendars")
    .where({ policy_version_id: policyVersionId })
    .first("timezone")) as SlaCalendarRow | undefined;

  const intervals = (await trx("sla_calendar_intervals")
    .where({ calendar_version_id: policyVersionId })
    .select("weekday", "start_time", "end_time")) as SlaCalendarIntervalRow[];

  const holidays = (await trx("sla_holidays")
    .where({ calendar_version_id: policyVersionId })
    .select(
      trx.raw("to_char(holiday_date, 'YYYY-MM-DD') as holiday_date"),
      "scope",
      "scope_value",
      "description",
    )) as SlaHolidayRow[];

  // A tabela física continua `sla_alert_rules`; o termo de domínio público é
  // Gatilho de consumo (`consumptionTriggers`).
  const consumptionTriggers = (await trx("sla_alert_rules")
    .where({ policy_version_id: policyVersionId })
    .select("stage_key", "threshold_percent")) as SlaConsumptionTriggerRow[];

  if (!development || !calendar) {
    throw new AppError("Versão da Política de SLA incompleta.", 500);
  }

  return { stages, targets, development, calendar, intervals, holidays, consumptionTriggers };
}

/**
 * Resolve a versão vigente e todos os seus blocos em uma única operação de
 * leitura: uma transação com consultas sequenciais na mesma connection. O
 * resultado é cacheado pelo service; a ausência de versão ativa não entra no
 * cache.
 */
export async function getActivePolicySnapshot(): Promise<SlaPolicySnapshot | null> {
  return db.transaction(async (trx) => {
    const version = await findActiveVersion(trx);

    if (!version) {
      return null;
    }

    const blocks = await loadVersionBlocks(trx, version.policy_version_id);
    return { version, ...blocks };
  });
}
