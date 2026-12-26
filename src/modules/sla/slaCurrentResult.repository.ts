import { createHash } from "node:crypto";
import type { Knex } from "knex";
import { listPolicyActivationIntervals } from "./sla.repository.ts";
import {
  changedWitnessKeys,
  evaluateCurrentCondition,
  isCurrentUsable,
  sameWitness,
  type CurrentLookup,
  type CurrentResult,
} from "./slaCurrentResult.ts";

export type CurrentResultInput = Readonly<{
  requestId: number;
  executionRef: string;
  cycleRef?: string;
  policyVersionId?: number;
  priorityId?: number;
  stageKey?: string;
  context?: string;
  classification?: string;
  knowledgeState: CurrentResult["knowledgeState"];
  publicavel: boolean;
  targetMs?: number;
  consumedMs?: number;
  balanceMs?: number;
  percentual?: number;
  corte: number;
  evaluatedAt: number;
  validUntil: number;
  witness: Readonly<Record<string, unknown>>;
  reasons?: readonly unknown[];
  provenance?: Readonly<Record<string, unknown>>;
}>;

export type SaveResult =
  | Readonly<{ ok: true; result: CurrentResult }>
  | Readonly<{ ok: false; motivo: string; requiresUpdate: boolean }>;

const ms = (v: Date | string | null): number | null => {
  if (v === null) return null;
  const n = new Date(v).getTime();
  return Number.isSafeInteger(n) ? n : null;
};
const int = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x);
const text = (x: unknown): x is string => typeof x === "string" && x.trim() === x && x.length > 0;
const obj = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

export function mapCurrentResultRow(r: Record<string, unknown>): CurrentResult {
  const corte = ms(r.corte as Date | string);
  const evaluatedAt = ms(r.evaluated_at as Date | string);
  const validUntil = ms(r.valid_until as Date | string);
  if (corte === null || evaluatedAt === null || validUntil === null)
    throw new Error("Resultado corrente com referência temporal inválida");
  return {
    currentId: String(r.current_id),
    requestId: Number(r.request_id),
    executionRef: String(r.execution_ref),
    cycleRef: r.cycle_ref === null ? null : String(r.cycle_ref),
    policyVersionId: r.policy_version_id === null ? null : Number(r.policy_version_id),
    priorityId: r.priority_id === null ? null : Number(r.priority_id),
    stageKey: r.stage_key === null ? null : String(r.stage_key),
    context: r.context === null ? null : String(r.context),
    classification: r.classification === null ? null : String(r.classification),
    knowledgeState: r.knowledge_state as CurrentResult["knowledgeState"],
    publicavel: r.publicavel === true,
    targetMs: r.target_ms === null ? null : Number(r.target_ms),
    consumedMs: r.consumed_ms === null ? null : Number(r.consumed_ms),
    balanceMs: r.balance_ms === null ? null : Number(r.balance_ms),
    percentual: r.percentual === null ? null : Number(r.percentual),
    corte,
    evaluatedAt,
    validUntil,
    witness: r.witness as Record<string, unknown>,
    reasons: Array.isArray(r.reasons) ? r.reasons : [],
    provenance: obj(r.provenance) ? r.provenance : {},
  };
}

// Catálogos globais são agregados uma vez por consulta, não uma vez por
// solicitação. O conteúdo do testemunho é o mesmo da versão anterior.
const WITNESS_CATALOGO = `
    catalogo AS (
      SELECT
        (SELECT md5(string_agg(p.priority_id::text || ':' || p.level, '|' ORDER BY p.priority_id))
          FROM priorities p) AS priority_catalog,
        (SELECT md5(string_agg(
          s.status_id::text || ':' || s.name || ':' || COALESCE(s.stage_id::text,'') || ':' ||
          COALESCE(s.next_stage_id::text,'') || ':' || s.sla_mode || ':' ||
          s.is_terminal::text || ':' || s.is_active::text, '|' ORDER BY s.status_id
        )) FROM statuses s) AS statuses,
        (SELECT md5(string_agg(st.stage_id::text || ':' || st.stage_key, '|' ORDER BY st.stage_id))
          FROM sla_stages st) AS stages
    )`;
const WITNESS_PROJECTION = `
    jsonb_build_object(
      'request', jsonb_build_object(
        'statusId', r.status_id,
        'priorityId', r.priority_id,
        'reopenRef', r.reopen_ref,
        'lastReopenedAt', r.last_reopened_at,
        'updatedAt', r.updated_at
      ),
      'audit', jsonb_build_object(
        'maxAuditId', COALESCE((
          SELECT max(a.audit_id) FROM audit_history a
          WHERE a.entity_type = 'request'
            AND (a.entity_id = r.protocol OR a.request_protocol = r.protocol)
        ), 0),
        'count', (
          SELECT count(*) FROM audit_history a
          WHERE a.entity_type = 'request'
            AND (a.entity_id = r.protocol OR a.request_protocol = r.protocol)
        )
      ),
      'pauses', (
        SELECT jsonb_build_object(
          'count', count(*),
          'hash', md5(COALESCE(string_agg(
            p.pause_id::text || ':' || p.started_at::text || ':' ||
            COALESCE(p.ended_at::text, '') || ':' || p.created_at::text,
            '|' ORDER BY p.pause_id
          ), ''))
        ) FROM sla_pauses p WHERE p.request_id = r.request_id
      ),
      'priorityCatalog', c.priority_catalog,
      'statusCatalog', jsonb_build_object('statuses', c.statuses, 'stages', c.stages)
    )`;

/**
 * Testemunho conservador das dependências do cálculo. Não interpreta SLA e não
 * compõe a solicitação: lê versões/identidades das fontes efetivamente usadas.
 */
export async function captureValidityWitness(
  db: Knex,
  requestId: number,
): Promise<Record<string, unknown>> {
  if (!int(requestId) || requestId <= 0) throw new Error("Solicitação inválida");
  const witness = (await captureValidityWitnesses(db, [requestId])).get(requestId);
  if (!obj(witness)) throw new Error("Solicitação inexistente para testemunho");
  return witness;
}

/**
 * Versão coletiva do testemunho. A publicação valida um conjunto inteiro no
 * mesmo snapshot sem uma consulta por solicitação.
 */
export async function captureValidityWitnesses(
  db: Knex,
  requestIds: readonly number[],
): Promise<Map<number, Record<string, unknown>>> {
  if (!Array.isArray(requestIds) || requestIds.some((id) => !int(id) || id <= 0))
    throw new Error("Solicitação inválida");
  const ids = [...new Set(requestIds)];
  if (!ids.length) return new Map();
  const r = await db.raw(
    `WITH ${WITNESS_CATALOGO}
     SELECT
       r.request_id,
       (extract(epoch FROM COALESCE(r.last_reopened_at, r.created_at)) * 1000)::bigint
         AS instante_relevante,
       ${WITNESS_PROJECTION} AS witness
     FROM requests r CROSS JOIN catalogo c
     WHERE r.request_id = ANY(?::bigint[])
     ORDER BY r.request_id`,
    [ids],
  );
  const intervalos = await listPolicyActivationIntervals(db);
  const linhaTempo = createHash("sha256").update(JSON.stringify(intervalos)).digest("hex");
  const testemunhos = new Map<number, Record<string, unknown>>();
  for (const row of r.rows as Array<{
    request_id: number | string;
    instante_relevante: string | number;
    witness: unknown;
  }>) {
    if (!obj(row.witness)) continue;
    const instante = Number(row.instante_relevante);
    // Somente a ativação que cobre o instante de vinculação (criação ou
    // reabertura corrente) integra o testemunho. Ativações posteriores que
    // apenas alongam o intervalo não o invalidam.
    const candidatos = intervalos.filter(
      (x) => x.start <= instante && (x.end === null || instante < x.end),
    );
    const aplicavel = candidatos.length === 1 ? candidatos[0] : undefined;
    const policy = aplicavel
      ? {
          versao: String(aplicavel.versionId),
          inicio: aplicavel.start,
          numero: aplicavel.versionNumber,
          criadaEm: aplicavel.versionCreatedAt,
          corteAplicacao: aplicavel.cutoverAt,
          effectiveFrom: aplicavel.effectiveFrom,
        }
      : { indeterminado: linhaTempo, candidatos: candidatos.length };
    testemunhos.set(Number(row.request_id), { ...row.witness, policy });
  }
  return testemunhos;
}

/** Contrato de consumo: localiza, valida e reutiliza sem compor nem avaliar. */
export async function lookupCurrentResult(
  db: Knex,
  input: Readonly<{ requestId: number; executionRef: string; now: number }>,
): Promise<CurrentLookup> {
  if (!int(input.requestId) || input.requestId <= 0 || !text(input.executionRef) || !int(input.now))
    throw new Error("Consulta de resultado corrente inválida");
  const row = await db("sla_current_results")
    .where({ request_id: input.requestId, execution_ref: input.executionRef })
    .first();
  if (!row) return { condition: "missing" };
  const result = mapCurrentResultRow(row);
  const witness = await captureValidityWitness(db, input.requestId);
  const condition = evaluateCurrentCondition({ result, now: input.now, witness });
  if (condition === "expired" || condition === "invalid") {
    return {
      condition,
      result,
      changed: condition === "invalid" ? changedWitnessKeys(result.witness, witness) : [],
    };
  }
  if (condition === "missing") return { condition };
  return { condition, result };
}

/**
 * Grava a corrente somente se o testemunho ainda for o atual e o corte for
 * estritamente posterior ao corrente da solicitação. A transação e o lock
 * serializam a escrita por solicitação, independentemente da execução.
 */
export async function saveCurrentResult(
  db: Knex,
  entrada: CurrentResultInput,
): Promise<SaveResult> {
  if (
    !int(entrada.requestId) ||
    entrada.requestId <= 0 ||
    !text(entrada.executionRef) ||
    !int(entrada.corte) ||
    !int(entrada.evaluatedAt) ||
    !int(entrada.validUntil) ||
    entrada.validUntil <= entrada.evaluatedAt ||
    !obj(entrada.witness) ||
    (entrada.publicavel && entrada.knowledgeState !== "determinado")
  )
    return { ok: false, motivo: "resultado corrente inválido", requiresUpdate: false };

  try {
    return await db.transaction(async (trx) => {
      await trx.raw("SELECT pg_advisory_xact_lock(hashtextextended(?, 0))", [
        JSON.stringify(["sla_current_results", entrada.requestId]),
      ]);
      const witness = await captureValidityWitness(trx, entrada.requestId);
      if (!sameWitness(entrada.witness, witness))
        return { ok: false as const, motivo: "stale-witness", requiresUpdate: true };
      const existente = await trx("sla_current_results")
        .where({ request_id: entrada.requestId })
        .forUpdate()
        .first();
      if (existente && Number(ms(existente.corte)) >= entrada.corte)
        return { ok: false as const, motivo: "not-newer", requiresUpdate: true };

      const dados = {
        request_id: entrada.requestId,
        execution_ref: entrada.executionRef,
        cycle_ref: entrada.cycleRef ?? null,
        policy_version_id: entrada.policyVersionId ?? null,
        priority_id: entrada.priorityId ?? null,
        stage_key: entrada.stageKey ?? null,
        context: entrada.context ?? null,
        classification: entrada.classification ?? null,
        knowledge_state: entrada.knowledgeState,
        publicavel: entrada.publicavel,
        target_ms: entrada.targetMs ?? null,
        consumed_ms: entrada.consumedMs ?? null,
        balance_ms: entrada.balanceMs ?? null,
        percentual: entrada.percentual ?? null,
        corte: new Date(entrada.corte),
        evaluated_at: new Date(entrada.evaluatedAt),
        valid_until: new Date(entrada.validUntil),
        witness: entrada.witness,
        reasons: JSON.stringify(entrada.reasons ?? []),
        provenance: JSON.stringify(entrada.provenance ?? {}),
        updated_at: trx.fn.now(),
      };
      const row = existente
        ? await trx("sla_current_results")
            .where({ current_id: existente.current_id })
            .update(dados)
            .returning("*")
        : await trx("sla_current_results").insert(dados).returning("*");
      const salvo = row[0];
      if (!salvo) throw new Error("Resultado corrente não gravado");
      return { ok: true as const, result: mapCurrentResultRow(salvo) };
    });
  } catch (erro) {
    const code = obj(erro) && "code" in erro ? String(erro.code) : "";
    if (code === "23505" || code === "40001")
      return { ok: false, motivo: "gravação concorrente", requiresUpdate: true };
    throw erro;
  }
}

export function canConsume(lookup: CurrentLookup): boolean {
  return "condition" in lookup && isCurrentUsable(lookup.condition);
}
