import type { Knex } from "knex";
import { avaliarOperacao } from "./slaOperationalEvaluation.ts";
import { prepararOperacao } from "../queue/queueSla.operational.ts";
import {
  captureValidityWitness,
  captureValidityWitnesses,
  mapCurrentResultRow,
  saveCurrentResult,
  type CurrentResultInput,
} from "./slaCurrentResult.repository.ts";
import {
  changedWitnessKeys,
  computeCurrentValidUntil,
  DEFAULT_CURRENT_VALIDITY_POLICY,
  evaluateCurrentCondition,
  isCurrentUsable,
  type CurrentLookup,
  type CurrentValidityPolicy,
} from "./slaCurrentResult.ts";
import {
  countOpenWithoutCurrentResult,
  recordCurrentOutcome,
  selectDueRequests,
} from "./slaCurrentProgress.repository.ts";

export const DEFAULT_VERIFICATION_INTERVAL_MS = 30_000;
export const DEFAULT_FAILURE_BASE_MS = 30_000;
export const DEFAULT_FAILURE_MAX_MS = 15 * 60_000;

export type CurrentEvaluation = (input: {
  requestId: number;
  protocol: string;
  now: number;
  lookup: CurrentLookup;
  /** Testemunho já capturado no ciclo; a gravação o reconfere. */
  witness?: Readonly<Record<string, unknown>>;
}) => Promise<CurrentResultInput | undefined>;

export type CurrentBatchIndicators = Readonly<{
  openUniverse: number;
  eligibleUniverse: number;
  selected: number;
  checked: number;
  reused: number;
  produced: number;
  indeterminate: number;
  rejected: number;
  failed: number;
  deferred: number;
  withoutCurrentResult: number;
  durationMs: number;
}>;

export type CurrentBatchOptions = Readonly<{
  now: number;
  limit: number;
  evaluate: CurrentEvaluation;
  verificationIntervalMs?: number;
  failureBaseMs?: number;
  failureMaxMs?: number;
}>;

export type CurrentMaterial = Readonly<{
  lookup: CurrentLookup;
  witness?: Readonly<Record<string, unknown>>;
}>;

const positivo = (x: number | undefined, fallback: number): number =>
  x === undefined ? fallback : x;

/**
 * Produz resultados correntes em lote.
 *
 * A seleção é proporcional por vencimento (`due_at`): nunca tentadas primeiro,
 * depois falhas vencidas, resultados expirados e, por fim, verificações de
 * resultados válidos. O portão de validade é consultado antes de qualquer
 * aquisição; o avaliador só é chamado quando o resultado não é reutilizável.
 */
export async function processCurrentBatch(
  db: Knex,
  options: CurrentBatchOptions,
): Promise<CurrentBatchIndicators> {
  const verificationIntervalMs = positivo(
    options.verificationIntervalMs,
    DEFAULT_VERIFICATION_INTERVAL_MS,
  );
  const failureBaseMs = positivo(options.failureBaseMs, DEFAULT_FAILURE_BASE_MS);
  const failureMaxMs = positivo(options.failureMaxMs, DEFAULT_FAILURE_MAX_MS);
  if (
    !Number.isSafeInteger(options.now) ||
    options.now <= 0 ||
    !Number.isSafeInteger(options.limit) ||
    options.limit <= 0 ||
    ![verificationIntervalMs, failureBaseMs, failureMaxMs].every(
      (x) => Number.isSafeInteger(x) && x > 0,
    ) ||
    failureMaxMs < failureBaseMs
  )
    throw new Error("Parâmetros do lote corrente inválidos");

  const inicio = Date.now();
  const universo = await selectDueRequests(db, { now: options.now, limit: options.limit });
  const materiais = await lookupCurrentResultsForRequests(db, {
    requestIds: universo.selected.map((x) => x.requestId),
    now: options.now,
  });

  let checked = 0;
  let reused = 0;
  let produced = 0;
  let indeterminate = 0;
  let rejected = 0;
  let failed = 0;

  for (const pedido of universo.selected) {
    checked++;
    const material = materiais.get(pedido.requestId);
    const lookup = material?.lookup ?? { condition: "missing" };
    if (material && isCurrentUsable(lookup.condition)) {
      reused++;
      await recordCurrentOutcome(db, {
        requestId: pedido.requestId,
        now: options.now,
        demandGeneration: pedido.demandGeneration,
        outcome: "reused",
        verificationIntervalMs,
        failureBaseMs,
        failureMaxMs,
      });
      continue;
    }
    try {
      const entrada = await options.evaluate({
        requestId: pedido.requestId,
        protocol: pedido.protocol,
        now: options.now,
        lookup,
        ...(material?.witness ? { witness: material.witness } : {}),
      });
      if (!entrada) {
        failed++;
        await recordCurrentOutcome(db, {
          requestId: pedido.requestId,
          now: options.now,
          demandGeneration: pedido.demandGeneration,
          outcome: "failed",
          verificationIntervalMs,
          failureBaseMs,
          failureMaxMs,
          error: "avaliador sem resultado",
        });
        continue;
      }
      const salvo = await saveCurrentResult(db, entrada);
      if (salvo.ok) {
        produced++;
        if (entrada.knowledgeState !== "determinado") indeterminate++;
        await recordCurrentOutcome(db, {
          requestId: pedido.requestId,
          now: options.now,
          demandGeneration: pedido.demandGeneration,
          outcome: entrada.knowledgeState === "determinado" ? "produced" : "indeterminate",
          verificationIntervalMs,
          failureBaseMs,
          failureMaxMs,
        });
      } else {
        rejected++;
        await recordCurrentOutcome(db, {
          requestId: pedido.requestId,
          now: options.now,
          demandGeneration: pedido.demandGeneration,
          outcome: "rejected",
          verificationIntervalMs,
          failureBaseMs,
          failureMaxMs,
          error: salvo.motivo,
        });
      }
    } catch (erro) {
      failed++;
      await recordCurrentOutcome(db, {
        requestId: pedido.requestId,
        now: options.now,
        demandGeneration: pedido.demandGeneration,
        outcome: "failed",
        verificationIntervalMs,
        failureBaseMs,
        failureMaxMs,
        error: erro instanceof Error ? erro.message : "erro desconhecido",
      });
    }
  }

  const semResultado = await countOpenWithoutCurrentResult(db, options.now);

  return {
    openUniverse: universo.open,
    eligibleUniverse: universo.eligible,
    selected: universo.selected.length,
    checked,
    reused,
    produced,
    indeterminate,
    rejected,
    failed,
    deferred: Math.max(0, universo.eligible - universo.selected.length),
    withoutCurrentResult: semResultado,
    durationMs: Date.now() - inicio,
  };
}

/** Consulta o resultado mais recente da solicitação, sem presumir a execução. */
export async function lookupCurrentResultForRequest(
  db: Knex,
  input: Readonly<{ requestId: number; now: number }>,
): Promise<CurrentLookup> {
  const material = (
    await lookupCurrentResultsForRequests(db, {
      requestIds: [input.requestId],
      now: input.now,
    })
  ).get(input.requestId);
  return material?.lookup ?? { condition: "missing" };
}

/**
 * Portão em lote: uma leitura dos resultados e uma captura de testemunho para
 * todo o conjunto selecionado. A condição é decidida localmente, sem repetir
 * agregações globais por solicitação.
 */
export async function lookupCurrentResultsForRequests(
  db: Knex,
  input: Readonly<{ requestIds: readonly number[]; now: number }>,
): Promise<Map<number, CurrentMaterial>> {
  const ids = [...new Set(input.requestIds)];
  if (!ids.length) return new Map();
  const linhas: Record<string, unknown>[] = await db("sla_current_results")
    .whereIn("request_id", ids)
    .orderBy([
      { column: "request_id", order: "asc" },
      { column: "corte", order: "desc" },
    ]);
  const maisRecente = new Map<number, Record<string, unknown>>();
  for (const linha of linhas) {
    const requestId = Number(linha.request_id);
    if (!maisRecente.has(requestId)) maisRecente.set(requestId, linha);
  }
  const testemunhos = await captureValidityWitnesses(db, ids);
  const materiais = new Map<number, CurrentMaterial>();
  for (const requestId of ids) {
    const witness = testemunhos.get(requestId);
    const linha = maisRecente.get(requestId);
    if (!linha) {
      materiais.set(requestId, {
        lookup: { condition: "missing" },
        ...(witness ? { witness } : {}),
      });
      continue;
    }
    const result = mapCurrentResultRow(linha);
    const condition = witness
      ? evaluateCurrentCondition({ result, now: input.now, witness })
      : "invalid";
    const lookup: CurrentLookup =
      condition === "expired" || condition === "invalid"
        ? {
            condition,
            result,
            changed:
              condition === "invalid" && witness ? changedWitnessKeys(result.witness, witness) : [],
          }
        : condition === "missing"
          ? { condition }
          : { condition, result };
    materiais.set(requestId, { lookup, ...(witness ? { witness } : {}) });
  }
  return materiais;
}

/**
 * Adaptador real: compõe e avalia somente a solicitação selecionada e devolve
 * a entrada para gravação protegida. Não atualiza endpoints nem publica.
 */
export async function evaluateWithOperationalEngine(
  db: Knex,
  input: Readonly<{
    requestId: number;
    protocol: string;
    now: number;
    witness?: Readonly<Record<string, unknown>>;
  }>,
  policy: CurrentValidityPolicy = DEFAULT_CURRENT_VALIDITY_POLICY,
): Promise<CurrentResultInput | undefined> {
  const witness = input.witness ?? (await captureValidityWitness(db, input.requestId));
  const politica = await db("sla_policy_versions")
    .where({ state: "active" })
    .first("policy_version_id");
  const politicaAtiva = politica ? Number(politica.policy_version_id) : null;
  const estadoDaSolicitacao = await db("requests")
    .where({ request_id: input.requestId })
    .first("priority_id", "status_id");
  if (!estadoDaSolicitacao) throw new Error("Solicitação inexistente");
  // Sem prioridade não há meta de SLA: é ausência legítima, não falha técnica.
  // O testemunho invalida este resultado assim que a prioridade for atribuída.
  if (estadoDaSolicitacao.priority_id === null)
    return {
      requestId: input.requestId,
      executionRef: "sem-execucao:" + input.protocol,
      policyVersionId: politicaAtiva ?? undefined,
      knowledgeState: "ausente",
      publicavel: false,
      corte: input.now,
      evaluatedAt: input.now,
      validUntil: computeCurrentValidUntil({
        now: input.now,
        knowledgeState: "ausente",
        policy,
      }),
      witness,
      reasons: [{ estado: "ausente", lacunas: ["prioridade não atribuída"] }],
      provenance: {
        fonte: "slaOperationalEvaluation",
        motivo: "sem-prioridade",
        corte: input.now,
        politica: politicaAtiva,
        autoridade: { origem: "requests", requestId: input.requestId },
      },
    };
  const entrada = await prepararOperacao(db, {
    solicitacao: input.protocol,
    corte: input.now,
    requestId: input.requestId,
  });
  const r = await avaliarOperacao(db, entrada);
  if (!r.ok) return undefined;
  const valor = r.valor.avaliacao?.conhecimento;
  const alvo = r.valor.avaliacao?.entrada.alvo.vinculo;
  // A versão que mediu é a vinculada ao ciclo, não necessariamente a ativa agora.
  const policyVersionId = alvo ? Number(alvo.versaoDaPolitica) : politicaAtiva;
  const determinado = valor?.estado === "determinado" ? valor.valor : undefined;
  const knowledgeState =
    r.valor.conhecimento.estado === "determinado"
      ? "determinado"
      : r.valor.conhecimento.estado === "ausente"
        ? "ausente"
        : r.valor.conhecimento.estado === "divergente"
          ? "divergente"
          : r.valor.conhecimento.estado === "parcial"
            ? "parcial"
            : "insuficiente";
  return {
    requestId: input.requestId,
    executionRef: entrada.provas?.conteudo.execucao ?? "nao-identificada",
    cycleRef: entrada.provas?.conteudo.ciclo,
    policyVersionId: policyVersionId ?? undefined,
    priorityId: alvo?.prioridade,
    stageKey: alvo?.etapa,
    context: alvo?.contexto,
    classification: determinado?.classificacao,
    knowledgeState,
    publicavel: !!determinado,
    targetMs: determinado?.alvoEmMs,
    consumedMs: determinado?.consumoEmMs,
    balanceMs: determinado?.saldoEmMs,
    percentual: determinado?.percentual,
    corte: input.now,
    evaluatedAt: input.now,
    validUntil: computeCurrentValidUntil({
      now: input.now,
      knowledgeState,
      nextTemporalChange: r.valor.previsao?.instante,
      policy,
    }),
    witness,
    reasons: r.valor.avaliacao?.conhecimento.estado === "determinado" ? [] : [r.valor.conhecimento],
    provenance: {
      fonte: "slaOperationalEvaluation",
      corte: input.now,
      ciclo: entrada.provas?.conteudo.ciclo,
      execucao: entrada.provas?.conteudo.execucao,
      politica: policyVersionId,
      autoridade: entrada.provas?.referencia,
      identidade: entrada.provas?.identidade,
      previsao: r.valor.previsao ?? null,
    },
  };
}
