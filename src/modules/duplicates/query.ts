import type { DemandBlock } from "../../shared/types/requests.ts";
import { processTerm, tokenizePt } from "./normalize.ts";

/**
 * Consulta lexical do Alerta de duplicidade (issues #209 e #277).
 *
 * Monta a consulta a partir dos campos da aba de Demanda, na ordem de
 * prioridade título → categoria → processo → descrição → problema → resultado
 * esperado → justificativa. Stopwords saem; os termos são deduplicados pelo
 * conjunto de stems/sinônimos processados e limitados a 12.
 *
 * O token enviado ao MiniSearch é o normalizado **cru** (sem stem): o motor
 * aplica `processTerm` uma única vez. Enviar o stem já processado fazia o
 * motor reprocessá-lo e, no caso de `Outros`, descartar `outro` como stopword
 * — a consulta não casava com o índice. O contrato é idempotente:
 * `normalizeText(query) === query`.
 */
export const DUPLICATE_QUERY_TERM_LIMIT = 12;

const DEMAND_FIELDS: readonly (keyof DemandBlock)[] = [
  "title",
  "category",
  "processName",
  "description",
  "problem",
  "expectedResult",
  "justification",
];

function pushTerms(value: string, terms: string[], seen: Set<string>): void {
  for (const rawTerm of tokenizePt(value)) {
    const processed = processTerm(rawTerm);
    if (processed === null) continue;

    const candidates = Array.isArray(processed) ? processed : [processed];
    if (candidates.every((candidate) => !candidate || seen.has(candidate))) continue;

    for (const candidate of candidates) {
      if (candidate) seen.add(candidate);
    }

    // `tokenizePt` já entrega o termo normalizado (minúsculo e sem acentos).
    terms.push(rawTerm);
    if (terms.length >= DUPLICATE_QUERY_TERM_LIMIT) return;
  }
}

/**
 * Extrai termos normalizados crus, deduplicados pelo conjunto de
 * stems/sinônimos processados e na ordem de prioridade dos campos da Demanda.
 */
export function buildDuplicateQueryTerms(demand: DemandBlock): string[] {
  const terms: string[] = [];
  const seen = new Set<string>();

  for (const field of DEMAND_FIELDS) {
    pushTerms(demand[field], terms, seen);
    if (terms.length >= DUPLICATE_QUERY_TERM_LIMIT) break;
  }

  return terms;
}

/** Texto enviado ao motor de busca; vazio quando não há termo útil. */
export function buildDuplicateQuery(demand: DemandBlock): string {
  return buildDuplicateQueryTerms(demand).join(" ");
}
