import type { Knex } from "knex";
import db from "../../database/conection.ts";
import { toDateOnly } from "../../shared/utils/date.ts";
import { canonicalJson } from "../../shared/utils/json.ts";
import type {
  Classification,
  CriterionRow,
  EvaluationRow,
  PriorityRangeRow,
  PrioritySuggestionSignals,
} from "../../shared/types/prioritization.ts";

/**
 * Prazo desejado: coluna DATE volta `Date` do driver pg (não string), então
 * converte via `toDateOnly`; string é aceita como já normalizada e qualquer
 * outro valor vira ausente.
 */
function toDeadlineString(value: unknown): string | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : toDateOnly(value);
  }
  return typeof value === "string" ? toDateOnly(value) : null;
}

/** Coluna DECIMAL do pg retorna string — normaliza para number uma vez (M1). */
function normalizeRow(row: EvaluationRow): EvaluationRow {
  return { ...row, score: Number(row.score) };
}

interface RequestEvaluationContext {
  requestId: string;
  assigneeUserId: number | null;
  reopenRef: string | null;
}

export async function findRequestEvaluationContext(
  protocol: string,
  source: Knex | Knex.Transaction = db,
): Promise<RequestEvaluationContext | undefined> {
  return source("requests as r")
    .leftJoin("details_professional as dp", "dp.professional_id", "r.professional_id")
    .where("r.protocol", protocol)
    .select(source.raw('r.reopen_ref AS "reopenRef"'))
    .first({ requestId: "r.request_id", assigneeUserId: "dp.user_id" });
}

/**
 * Sinais estruturados da Solicitação usados pela Sugestão de prioridade (B1),
 * mais o `assigneeUserId` necessário à decisão de Custódia no serviço.
 *
 * Monta os sinais campo a campo, coercionando tipos do banco, em vez de espalhar
 * a linha Knex (que vazaria `assigneeUserId` dentro dos sinais e exigiria `as`).
 */
export async function findRequestSuggestionContext(
  protocol: string,
): Promise<{ signals: PrioritySuggestionSignals; assigneeUserId: number | null } | undefined> {
  const row = await db("requests as r")
    .leftJoin("details_professional as dp", "dp.professional_id", "r.professional_id")
    .where("r.protocol", protocol)
    .first({
      assigneeUserId: "dp.user_id",
      operationalImpact: "r.operational_impact",
      perceivedCriticality: "r.perceived_criticality",
      hasManualControls: "r.has_manual_controls",
      desiredDeadline: "r.desired_deadline",
      executionFrequency: "r.execution_frequency",
      approximateVolume: "r.approximate_volume",
      peopleInvolved: "r.people_involved",
      estimatedMonthlyEffort: "r.estimated_monthly_effort",
      averageDuration: "r.average_duration",
      dependsOnOtherAreas: "r.depends_on_other_areas",
      requestType: "r.request_type",
      mainRisks: "r.main_risks",
      clientImpact: "r.client_impact",
      justification: "r.justification",
      otherAreasDetail: "r.other_areas_detail",
      processSteps: "r.process_steps",
      systemsUsed: "r.systems_used",
    });

  if (!row) return undefined;

  const signals: PrioritySuggestionSignals = {
    operationalImpact: typeof row.operationalImpact === "string" ? row.operationalImpact : null,
    perceivedCriticality:
      typeof row.perceivedCriticality === "string" ? row.perceivedCriticality : null,
    hasManualControls: row.hasManualControls === null ? null : Boolean(row.hasManualControls),
    desiredDeadline: toDeadlineString(row.desiredDeadline),
    executionFrequency: typeof row.executionFrequency === "string" ? row.executionFrequency : null,
    approximateVolume: typeof row.approximateVolume === "string" ? row.approximateVolume : null,
    peopleInvolved: row.peopleInvolved === null ? null : Number(row.peopleInvolved),
    estimatedMonthlyEffort:
      row.estimatedMonthlyEffort === null ? null : Number(row.estimatedMonthlyEffort),
    averageDuration: typeof row.averageDuration === "string" ? row.averageDuration : null,
    dependsOnOtherAreas: row.dependsOnOtherAreas === null ? null : Boolean(row.dependsOnOtherAreas),
    requestType: typeof row.requestType === "string" ? row.requestType : null,
    /** Sinais de texto lidos da Solicitação. */
    mainRisks: typeof row.mainRisks === "string" ? row.mainRisks : null,
    clientImpact: typeof row.clientImpact === "string" ? row.clientImpact : null,
    justification: typeof row.justification === "string" ? row.justification : null,
    otherAreasDetail: typeof row.otherAreasDetail === "string" ? row.otherAreasDetail : null,
    processSteps: typeof row.processSteps === "string" ? row.processSteps : null,
    systemsUsed: typeof row.systemsUsed === "string" ? row.systemsUsed : null,
    /** `preliminaryComplexity` vem do rascunho da Triagem no corpo da requisição, não do banco. */
    preliminaryComplexity: null,
  };

  return { signals, assigneeUserId: row.assigneeUserId ?? null };
}

export async function listActiveCriteria(): Promise<CriterionRow[]> {
  return db("criteria").where({ active: true }).orderBy("display_order", "asc");
}

/** Faixa RN-008 em que o score (arredondado) cai — lida da tabela `priorities`. */
export async function findRangeByScore(score: number): Promise<PriorityRangeRow | undefined> {
  const scoreRounded = Number(score.toFixed(1));
  return db("priorities")
    .where("min_score", "<=", scoreRounded)
    .andWhere("max_score", ">=", scoreRounded)
    .orderBy("min_score", "asc")
    .first();
}

/**
 * Última avaliação (estado atual) de um protocolo — nulo na 1ª avaliação.
 *
 * `FOR SHARE` na mesma transação do upsert: sob `READ COMMITTED`, a leitura é
 * reavaliada após o wait do lock e enxerga o valor commitado pela transação
 * concorrente — evita trilha de auditoria falsa em avaliações simultâneas.
 */
export async function findCurrentEvaluationForShare(
  trx: Knex.Transaction,
  protocol: string,
): Promise<EvaluationRow | undefined> {
  const row = await trx("prioritization_evaluations").where({ protocol }).forShare().first();
  return row ? normalizeRow(row) : undefined;
}

/** Upsert do estado atual, dentro da transação fornecida. */
export async function upsertEvaluation(
  trx: Knex.Transaction,
  evaluation: {
    protocol: string;
    notes: Record<string, number>;
    score: number;
    classification: Classification;
    calculatedBy: number;
  },
): Promise<EvaluationRow> {
  const data = {
    protocol: evaluation.protocol,
    notes: canonicalJson(evaluation.notes),
    score: evaluation.score,
    classification: evaluation.classification,
    calculated_by: evaluation.calculatedBy,
    calculated_at: trx.raw("clock_timestamp()"),
    updated_at: trx.raw("clock_timestamp()"),
  };

  const rows = (await trx("prioritization_evaluations")
    .insert(data)
    .onConflict("protocol")
    .merge(data)
    .returning("*")) as EvaluationRow[];

  const row = rows[0];
  if (!row) {
    throw new Error("Falha ao salvar a avaliação.");
  }
  return normalizeRow(row);
}
