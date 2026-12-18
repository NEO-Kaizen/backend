import type { Knex } from "knex";
import db from "../../database/conection.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type {
  SlaAssignmentContext,
  SlaHolidayScope,
  SlaPolicyState,
  SlaStageKey,
  SlaTargetStageKey,
} from "../../shared/types/sla.ts";
import type { ListSlaPolicyVersionsQuery } from "./sla.schema.ts";
import type { SlaPolicyVersionWrite } from "./sla.validation.ts";

export interface SlaVersionRow {
  readonly policy_version_id: number;
  readonly version_number: number;
  readonly state: SlaPolicyState;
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
  readonly target_id: number;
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
  readonly holiday_id: number;
  readonly holiday_date: string;
  readonly name: string;
  readonly scope: SlaHolidayScope;
  readonly scope_value: string | null;
  readonly description: string | null;
  readonly created_at: Date;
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

function versionColumns(connection: Knex): Array<string | Knex.Raw> {
  return [
    "policy_version_id",
    "version_number",
    "state",
    "justification",
    "created_by",
    "created_at",
    "activated_by",
    "activated_at",
    connection.raw("to_char(effective_from, 'YYYY-MM-DD') as effective_from"),
    "cutover_at",
  ];
}

export async function findVersionRow(
  trx: Knex.Transaction,
  policyVersionId: number,
): Promise<SlaVersionRow | undefined> {
  return (await trx("sla_policy_versions")
    .where({ policy_version_id: policyVersionId })
    .select(versionColumns(trx))
    .first()) as SlaVersionRow | undefined;
}

export async function findActiveVersion(trx: Knex.Transaction): Promise<SlaVersionRow | undefined> {
  return (await trx("sla_policy_versions")
    .where({ state: "active" })
    .select(versionColumns(trx))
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
    .select(
      "target_id",
      "stage_key",
      "context",
      "priority_id",
      "target_minutes",
    )) as SlaTargetRow[];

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
      "holiday_id",
      trx.raw("to_char(holiday_date, 'YYYY-MM-DD') as holiday_date"),
      "name",
      "scope",
      "scope_value",
      "description",
      "created_at",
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

/** Carrega qualquer versão (rascunho, vigente ou substituída) dentro da transação. */
export async function loadVersionSnapshot(
  trx: Knex.Transaction,
  policyVersionId: number,
): Promise<SlaPolicySnapshot | undefined> {
  const version = await findVersionRow(trx, policyVersionId);
  if (!version) return undefined;

  const blocks = await loadVersionBlocks(trx, policyVersionId);
  return { version, ...blocks };
}

/** Resolve a versão vigente e seus blocos na transação corrente. */
export async function loadActiveVersionSnapshot(
  trx: Knex.Transaction,
): Promise<SlaPolicySnapshot | undefined> {
  const version = await findActiveVersion(trx);
  if (!version) return undefined;

  return loadVersionSnapshot(trx, version.policy_version_id);
}

export async function getVersionSnapshot(
  policyVersionId: number,
): Promise<SlaPolicySnapshot | null> {
  const snapshot = await db.transaction(async (trx) => loadVersionSnapshot(trx, policyVersionId));
  return snapshot ?? null;
}

export async function listVersionRows(query: ListSlaPolicyVersionsQuery): Promise<{
  rows: SlaVersionRow[];
  total: number;
}> {
  const filter = query.state === undefined ? {} : { state: query.state };

  const totalRow = await db("sla_policy_versions").where(filter).count("* as total").first();
  const total = Number(totalRow?.total ?? 0);

  const rows = (await db("sla_policy_versions")
    .where(filter)
    .select(versionColumns(db))
    .orderBy("version_number", "desc")
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize)) as SlaVersionRow[];

  return { rows, total };
}

/** Serializa escritas de versão para que duas ativações não compitam pela vigência. */
export async function lockVersionWrites(trx: Knex.Transaction): Promise<void> {
  await trx.raw("SELECT pg_advisory_xact_lock(hashtext('sla_policy_versions'))");
}

/** Ids de prioridade vigentes no catálogo, para validar a matriz da versão. */
export async function listPriorityIds(trx: Knex.Transaction): Promise<number[]> {
  const rows = (await trx("priorities").select("priority_id").orderBy("priority_id")) as Array<{
    priority_id: number;
  }>;
  return rows.map((row) => Number(row.priority_id));
}

export async function getNextVersionNumber(trx: Knex.Transaction): Promise<number> {
  const row = await trx("sla_policy_versions").max("version_number as value").first();
  return Number(row?.value ?? 0) + 1;
}

export async function insertVersion(
  trx: Knex.Transaction,
  input: { versionNumber: number; justification: string; createdBy: string },
): Promise<SlaVersionRow> {
  const rows = (await trx("sla_policy_versions")
    .insert({
      version_number: input.versionNumber,
      state: "draft",
      justification: input.justification,
      created_by: input.createdBy,
    })
    .returning("*")) as SlaVersionRow[];

  const row = rows[0];
  if (!row) {
    throw new AppError("Não foi possível criar a versão da Política de SLA.", 500);
  }
  return row;
}

export async function insertVersionBlocks(
  trx: Knex.Transaction,
  policyVersionId: number,
  write: SlaPolicyVersionWrite,
  createdBy: string,
): Promise<void> {
  await trx("sla_stage_policies").insert(
    write.stages.map((stage) => ({
      policy_version_id: policyVersionId,
      stage_key: stage.stageKey,
      sla_enabled: stage.slaEnabled,
    })),
  );

  if (write.targets.length > 0) {
    await trx("sla_targets").insert(
      write.targets.map((target) => ({
        policy_version_id: policyVersionId,
        stage_key: target.stageKey,
        context: target.context,
        priority_id: target.priorityId,
        target_minutes: target.targetMinutes,
      })),
    );
  }

  await trx("sla_development_params").insert({
    policy_version_id: policyVersionId,
    default_hours: write.development.defaultHours,
    min_hours: write.development.minHours,
    max_hours: write.development.maxHours,
  });

  await trx("sla_calendars").insert({
    policy_version_id: policyVersionId,
    timezone: write.calendar.timezone,
  });

  await trx("sla_calendar_intervals").insert(
    write.calendar.intervals.map((interval) => ({
      calendar_version_id: policyVersionId,
      weekday: interval.weekday,
      start_time: interval.startTime,
      end_time: interval.endTime,
    })),
  );

  if (write.calendar.holidays.length > 0) {
    await trx("sla_holidays").insert(
      write.calendar.holidays.map((holiday) => ({
        calendar_version_id: policyVersionId,
        holiday_date: holiday.date,
        name: holiday.name,
        scope: holiday.scope,
        scope_value: holiday.scopeValue,
        description: holiday.description,
        created_by: createdBy,
      })),
    );
  }

  if (write.consumptionTriggers.length > 0) {
    await trx("sla_alert_rules").insert(
      write.consumptionTriggers.map((trigger) => ({
        policy_version_id: policyVersionId,
        stage_key: trigger.stageKey,
        threshold_percent: trigger.thresholdPercent,
      })),
    );
  }
}

/** Data de vigência no fuso da versão e instante da ativação, ambos no banco. */
export async function getActivationClock(
  trx: Knex.Transaction,
  timezone: string,
): Promise<{
  effectiveFrom: string;
  cutoverAt: Date;
}> {
  const result = await trx.raw(
    "SELECT to_char(now() AT TIME ZONE ?, 'YYYY-MM-DD') AS effective_from, now() AS cutover_at",
    [timezone],
  );
  const row = result.rows[0] as { effective_from: string; cutover_at: Date } | undefined;
  if (!row) {
    throw new AppError("Não foi possível determinar a vigência da política.", 500);
  }
  return { effectiveFrom: row.effective_from, cutoverAt: row.cutover_at };
}

export async function activateVersionRow(
  trx: Knex.Transaction,
  policyVersionId: number,
  actorId: number,
  clock: { effectiveFrom: string; cutoverAt: Date },
): Promise<SlaVersionRow> {
  await trx("sla_policy_versions").where({ state: "active" }).update({ state: "superseded" });

  const rows = (await trx("sla_policy_versions")
    .where({ policy_version_id: policyVersionId })
    .update({
      state: "active",
      activated_by: String(actorId),
      activated_at: clock.cutoverAt,
      effective_from: clock.effectiveFrom,
      cutover_at: clock.cutoverAt,
    })
    .returning("*")) as SlaVersionRow[];

  const row = rows[0];
  if (!row) {
    throw new AppError("Não foi possível ativar a versão da Política de SLA.", 500);
  }
  return row;
}
