import type { Knex } from "knex";
import { avaliarOperacao } from "./slaOperationalEvaluation.ts";
import { prepararOperacao } from "../queue/queueSla.operational.ts";
import {
  captureValidityWitness,
  lookupCurrentResult,
  saveCurrentResult,
  type CurrentResultInput,
} from "./slaCurrentResult.repository.ts";
import type { CurrentLookup } from "./slaCurrentResult.ts";

export type CurrentEvaluation = (input: {
  requestId: number;
  protocol: string;
  now: number;
  lookup: CurrentLookup;
}) => Promise<CurrentResultInput | undefined>;

export type CurrentBatchIndicators = Readonly<{
  checked: number;
  reused: number;
  produced: number;
  rejected: number;
  failed: number;
}>;

/**
 * Produz resultados correntes em lote. O portão é consultado antes de qualquer
 * aquisição; o avaliador só é chamado quando o resultado não é reutilizável.
 */
export async function processCurrentBatch(
  db: Knex,
  options: Readonly<{ now: number; limit: number; evaluate: CurrentEvaluation }>,
): Promise<CurrentBatchIndicators> {
  if (
    !Number.isSafeInteger(options.now) ||
    options.now <= 0 ||
    !Number.isSafeInteger(options.limit) ||
    options.limit <= 0
  )
    throw new Error("Parâmetros do lote corrente inválidos");
  const pedidos = await db("requests as r")
    .join("statuses as s", "s.status_id", "r.status_id")
    .where("s.is_terminal", false)
    .orderBy("r.request_id")
    .limit(options.limit)
    .select("r.request_id", "r.protocol");
  let checked = 0;
  let reused = 0;
  let produced = 0;
  let rejected = 0;
  let failed = 0;
  for (const pedido of pedidos) {
    checked++;
    const requestId = Number(pedido.request_id);
    const lookup = await lookupCurrentResultForRequest(db, { requestId, now: options.now });
    if (lookup.condition === "valid-determined" || lookup.condition === "valid-indeterminate") {
      reused++;
      continue;
    }
    try {
      const entrada = await options.evaluate({
        requestId,
        protocol: String(pedido.protocol),
        now: options.now,
        lookup,
      });
      if (!entrada) {
        failed++;
        continue;
      }
      const salvo = await saveCurrentResult(db, entrada);
      if (salvo.ok) produced++;
      else rejected++;
    } catch {
      failed++;
    }
  }
  return { checked, reused, produced, rejected, failed };
}

/** Consulta o resultado mais recente da solicitação, sem presumir a execução. */
export async function lookupCurrentResultForRequest(
  db: Knex,
  input: Readonly<{ requestId: number; now: number }>,
): Promise<CurrentLookup> {
  const row = await db("sla_current_results")
    .where({ request_id: input.requestId })
    .orderBy("corte", "desc")
    .first("execution_ref");
  if (!row) return { condition: "missing" };
  return lookupCurrentResult(db, {
    requestId: input.requestId,
    executionRef: String(row.execution_ref),
    now: input.now,
  });
}

/**
 * Adaptador real: compõe e avalia somente a solicitação selecionada e devolve
 * a entrada para gravação protegida. Não atualiza endpoints nem publica.
 */
export async function evaluateWithOperationalEngine(
  db: Knex,
  input: Readonly<{ requestId: number; protocol: string; now: number }>,
): Promise<CurrentResultInput | undefined> {
  const witness = await captureValidityWitness(db, input.requestId);
  const politica = await db("sla_policy_versions")
    .where({ state: "active" })
    .first("policy_version_id");
  const policyVersionId = politica ? Number(politica.policy_version_id) : null;
  const entrada = await prepararOperacao(db, {
    solicitacao: input.protocol,
    corte: input.now,
    requestId: input.requestId,
  });
  const r = await avaliarOperacao(db, entrada);
  if (!r.ok) return undefined;
  const valor = r.valor.avaliacao?.conhecimento;
  const alvo = r.valor.avaliacao?.entrada.alvo.vinculo;
  const determinado = valor?.estado === "determinado" ? valor.valor : undefined;
  return {
    requestId: input.requestId,
    executionRef: entrada.provas?.conteudo.execucao ?? "nao-identificada",
    cycleRef: entrada.provas?.conteudo.ciclo,
    policyVersionId: policyVersionId ?? undefined,
    priorityId: alvo?.prioridade,
    stageKey: alvo?.etapa,
    context: alvo?.contexto,
    classification: determinado?.classificacao,
    knowledgeState:
      r.valor.conhecimento.estado === "determinado"
        ? "determinado"
        : r.valor.conhecimento.estado === "ausente"
          ? "ausente"
          : r.valor.conhecimento.estado === "divergente"
            ? "divergente"
            : r.valor.conhecimento.estado === "parcial"
              ? "parcial"
              : "insuficiente",
    publicavel: !!determinado,
    targetMs: determinado?.alvoEmMs,
    consumedMs: determinado?.consumoEmMs,
    balanceMs: determinado?.saldoEmMs,
    percentual: determinado?.percentual,
    corte: input.now,
    evaluatedAt: input.now,
    validUntil: Math.min(input.now + 60_000, r.valor.previsao?.instante ?? input.now + 60_000),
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
    },
  };
}
