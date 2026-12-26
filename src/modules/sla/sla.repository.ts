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
  connection: Knex,
  policyVersionId: number,
): Promise<SlaVersionRow | undefined> {
  return (await connection("sla_policy_versions")
    .where({ policy_version_id: policyVersionId })
    .select(versionColumns(connection))
    .first()) as SlaVersionRow | undefined;
}

export async function findActiveVersion(connection: Knex): Promise<SlaVersionRow | undefined> {
  return (await connection("sla_policy_versions")
    .where({ state: "active" })
    .select(versionColumns(connection))
    .first()) as SlaVersionRow | undefined;
}

export interface SlaVersionActivationRow extends SlaVersionRow {
  readonly timezone: string | null;
}
/** Versões observáveis com o fuso do calendário, para reconstruir aplicabilidade. */
export async function listVersionActivationRows(
  connection: Knex,
): Promise<SlaVersionActivationRow[]> {
  return (await connection("sla_policy_versions as v")
    .select(versionColumns(connection))
    .select(
      connection.raw(
        "(SELECT c.timezone FROM sla_calendars c WHERE c.policy_version_id = v.policy_version_id) AS timezone",
      ),
    )
    .orderBy("v.policy_version_id")) as SlaVersionActivationRow[];
}

export interface SlaPolicyActivationEvent {
  readonly auditId: string;
  readonly occurredAt: number;
  readonly versionId: number | null;
  readonly versionNumber: number | null;
  readonly cutoverAt: number | null;
  readonly effectiveFrom: string | null;
}
/**
 * Histórico de ativações registrado na auditoria autoritativa. A linha da
 * versão guarda só a ativação mais recente; os eventos permitem reconstruir
 * intervalos anteriores sem criar um segundo histórico de políticas.
 */
export async function listPolicyActivationEvents(
  connection: Knex,
): Promise<SlaPolicyActivationEvent[]> {
  const rows = await connection("audit_history")
    .where({ entity_type: "sla_policy" })
    .whereIn("action_type", ["sla_policy.create", "sla_policy.activate"])
    .orderBy("audit_id")
    .select("audit_id", "occurred_at", "action_type", "new_value");
  let criacaoPendente: { auditId: string; occurredAt: number; versionNumber: number } | undefined;
  const eventos: SlaPolicyActivationEvent[] = [];
  for (const row of rows as Array<{
    audit_id: number | string;
    occurred_at: Date | string;
    action_type: string;
    new_value: unknown;
  }>) {
    const occurredAt = new Date(row.occurred_at).getTime();
    if (!Number.isSafeInteger(occurredAt)) continue;
    let valor: unknown;
    try {
      valor = typeof row.new_value === "string" ? JSON.parse(row.new_value) : row.new_value;
    } catch {
      continue;
    }
    if (!valor || typeof valor !== "object") continue;
    const numero = Number((valor as { versionNumber?: unknown }).versionNumber);
    const versionNumber = Number.isSafeInteger(numero) && numero > 0 ? numero : null;
    if (row.action_type === "sla_policy.create") {
      criacaoPendente =
        versionNumber === null
          ? undefined
          : { auditId: String(row.audit_id), occurredAt, versionNumber };
      continue;
    }
    const versionIdRaw = Number((valor as { versionId?: unknown }).versionId);
    const versionId = Number.isSafeInteger(versionIdRaw) && versionIdRaw > 0 ? versionIdRaw : null;
    const cutoverRaw = (valor as { cutoverAt?: unknown }).cutoverAt;
    const cutoverAt = cutoverRaw ? new Date(String(cutoverRaw)).getTime() : null;
    const effectiveFrom = (valor as { effectiveFrom?: unknown }).effectiveFrom;
    // A ativação de bootstrap não grava versionId. Só a criação imediatamente
    // anterior, no MESMO instante registrado, identifica a versão; proximidade
    // cronológica sozinha não é prova de identidade.
    const criacao =
      versionId === null && versionNumber === null && criacaoPendente?.occurredAt === occurredAt
        ? criacaoPendente
        : undefined;
    eventos.push({
      auditId: String(row.audit_id),
      occurredAt,
      versionId,
      versionNumber: versionNumber ?? criacao?.versionNumber ?? null,
      cutoverAt: Number.isSafeInteger(cutoverAt) ? cutoverAt : null,
      effectiveFrom: typeof effectiveFrom === "string" ? effectiveFrom : null,
    });
    criacaoPendente = undefined;
  }
  return eventos;
}

export interface SlaPolicyActivationInterval {
  readonly versionId: number | null;
  readonly versionNumber: number | null;
  readonly versionCreatedAt: number | null;
  readonly auditId: string;
  readonly start: number;
  readonly end: number | null;
  readonly cutoverAt: number;
  readonly effectiveFrom: string | null;
}

/**
 * Linha do tempo de ativações reconstruída da auditoria autoritativa. Um evento
 * fecha o intervalo anterior e abre o seguinte; a versão de bootstrap sem
 * `versionId` só é resolvida pela criação imediatamente anterior no mesmo
 * instante. Intervalos sem versão resolvida são preservados como desconhecidos.
 */
export async function listPolicyActivationIntervals(
  connection: Knex,
): Promise<SlaPolicyActivationInterval[]> {
  const rows = await listVersionActivationRows(connection);
  const eventos = await listPolicyActivationEvents(connection);
  const porNumero = new Map(rows.map((r) => [r.version_number, r]));
  const intervalos: SlaPolicyActivationInterval[] = [];
  let aberto: SlaPolicyActivationInterval | undefined;
  for (const evento of eventos) {
    if (aberto && aberto.end === null) {
      intervalos[intervalos.length - 1] = { ...aberto, end: evento.occurredAt };
    }
    const numero =
      evento.versionId !== null
        ? (rows.find((r) => r.policy_version_id === evento.versionId)?.version_number ?? null)
        : evento.versionNumber;
    const linha = numero === null ? undefined : porNumero.get(numero);
    aberto = {
      versionId: evento.versionId ?? (linha ? linha.policy_version_id : null),
      versionNumber: numero,
      versionCreatedAt: linha ? new Date(linha.created_at).getTime() : null,
      auditId: evento.auditId,
      start: evento.occurredAt,
      end: null,
      cutoverAt: evento.cutoverAt ?? evento.occurredAt,
      effectiveFrom: evento.effectiveFrom,
    };
    intervalos.push(aberto);
  }
  return intervalos;
}

/**
 * Leitura agregada da versão e de todos os seus blocos: uma consulta,
 * agregados independentes (sem produto entre metas, horários e feriados). É a
 * única implementação da estrutura da política, compartilhada por HTTP e motor.
 */
async function readVersionSnapshot(
  trx: Knex,
  policyVersionId: number,
): Promise<SlaPolicySnapshotForEvaluation | undefined> {
  const resultado = await trx.raw(
    `
    SELECT
      v.policy_version_id, v.version_number, v.state, v.justification, v.created_by,
      v.created_at, v.activated_by, v.activated_at,
      to_char(v.effective_from, 'YYYY-MM-DD') AS effective_from,
      v.cutover_at, c.timezone,
      ARRAY(SELECT to_jsonb(e) FROM sla_stage_policies e
        WHERE e.policy_version_id = v.policy_version_id ORDER BY stage_key) AS stages,
      ARRAY(SELECT to_jsonb(m) FROM sla_targets m
        WHERE m.policy_version_id = v.policy_version_id ORDER BY target_id) AS targets,
      (SELECT to_jsonb(d) FROM sla_development_params d
        WHERE d.policy_version_id = v.policy_version_id) AS development,
      ARRAY(SELECT to_jsonb(i) FROM sla_calendar_intervals i
        WHERE i.calendar_version_id = v.policy_version_id
        ORDER BY weekday, start_time) AS intervals,
      ARRAY(
        SELECT jsonb_build_object(
          'holiday_id', f.holiday_id,
          'holiday_date', to_char(f.holiday_date, 'YYYY-MM-DD'),
          'name', f.name,
          'scope', f.scope,
          'scope_value', f.scope_value,
          'description', f.description,
          'created_at', f.created_at
        )
        FROM sla_holidays f
        WHERE f.calendar_version_id = v.policy_version_id
        ORDER BY holiday_id
      ) AS holidays,
      ARRAY(SELECT to_jsonb(g) FROM sla_alert_rules g
        WHERE g.policy_version_id = v.policy_version_id ORDER BY stage_key) AS consumption_triggers
    FROM sla_policy_versions v
    LEFT JOIN sla_calendars c ON c.policy_version_id = v.policy_version_id
    WHERE v.policy_version_id = ?`,
    [policyVersionId],
  );
  const row = resultado.rows[0] as
    | {
        policy_version_id: number;
        version_number: number;
        state: SlaVersionRow["state"];
        justification: string;
        created_by: string;
        created_at: Date | string;
        activated_by: string | null;
        activated_at: Date | string | null;
        effective_from: string | null;
        cutover_at: Date | string | null;
        timezone: string | null;
        stages: SlaStagePolicyRow[];
        targets: SlaTargetRow[];
        development: SlaDevelopmentParamsRow | null;
        intervals: SlaCalendarIntervalRow[];
        holidays: SlaHolidayRow[];
        consumption_triggers: SlaConsumptionTriggerRow[];
      }
    | undefined;
  if (!row) return undefined;
  return {
    version: {
      policy_version_id: row.policy_version_id,
      version_number: row.version_number,
      state: row.state,
      justification: row.justification,
      created_by: row.created_by,
      created_at: row.created_at,
      activated_by: row.activated_by,
      activated_at: row.activated_at,
      effective_from: row.effective_from,
      cutover_at: row.cutover_at,
    },
    stages: row.stages,
    targets: row.targets,
    development: row.development ?? undefined,
    calendar: row.timezone ? { timezone: row.timezone } : undefined,
    intervals: row.intervals,
    holidays: row.holidays,
    consumptionTriggers: row.consumption_triggers,
  };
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

    return (await loadVersionSnapshot(trx, version.policy_version_id)) ?? null;
  });
}

/** Carrega qualquer versão (rascunho, vigente ou substituída) dentro da transação. */
export async function loadVersionSnapshot(
  trx: Knex,
  policyVersionId: number,
): Promise<SlaPolicySnapshot | undefined> {
  const snapshot = await readVersionSnapshot(trx, policyVersionId);
  if (!snapshot) return undefined;
  if (!snapshot.development || !snapshot.calendar) {
    throw new AppError("Versão da Política de SLA incompleta.", 500);
  }
  return { ...snapshot, development: snapshot.development, calendar: snapshot.calendar };
}

/**
 * Snapshot para o motor: reutiliza a mesma leitura da RF10, mas preserva a
 * ausência de blocos como ausência/indeterminação, em vez de erro HTTP.
 */
export type SlaPolicySnapshotForEvaluation = Readonly<{
  version: SlaVersionRow;
  stages: SlaStagePolicyRow[];
  targets: SlaTargetRow[];
  development: SlaDevelopmentParamsRow | undefined;
  calendar: SlaCalendarRow | undefined;
  intervals: SlaCalendarIntervalRow[];
  holidays: SlaHolidayRow[];
  consumptionTriggers: SlaConsumptionTriggerRow[];
}>;
export async function loadVersionSnapshotForEvaluation(
  connection: Knex,
  policyVersionId: number,
): Promise<SlaPolicySnapshotForEvaluation | undefined> {
  return readVersionSnapshot(connection, policyVersionId);
}

/** Resolve a versão vigente e seus blocos na transação corrente. */
export async function loadActiveVersionSnapshot(trx: Knex): Promise<SlaPolicySnapshot | undefined> {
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
