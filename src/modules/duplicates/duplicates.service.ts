import type {
  DuplicateAlertItem,
  DuplicateCheckResponse,
  SimilarityHit,
} from "../../shared/types/duplicates.ts";
import type { DemandBlock } from "../../shared/types/requests.ts";
import { classifyDuplicateConfidence, selectDuplicateAlertHits } from "./confidence.ts";
import {
  findIndexablePublicIds,
  findPublishedPublicIdByRequestId,
  isDuplicateDetectionEnabled,
} from "./duplicates.repository.ts";
import { removeDuplicateIndexDocuments, searchDuplicateIndex } from "./indexLifecycle.ts";
import { buildDuplicateQuery } from "./query.ts";
import { DUPLICATE_SEARCH_LIMIT } from "./similarityIndex.ts";

/**
 * Serviço do Alerta de duplicidade (issue #209).
 *
 * A busca lê a flag, o índice derivado da projeção pública e revalida os hits
 * contra a projeção (#354) para não devolver snapshot de Solicitação suprimida
 * antes do próximo poll. A degradação para `200 { confidence: "none", items: [] }`
 * cobre falha da busca ou da revalidação; nenhum texto da consulta é logado.
 */
export const EMPTY_DUPLICATE_CHECK_RESPONSE: DuplicateCheckResponse = {
  confidence: "none",
  items: [],
};

/** Construtor explícito por audiência: exatamente as seis chaves públicas. */
function toAlertItem(hit: SimilarityHit): DuplicateAlertItem {
  return {
    publicId: hit.publicId,
    title: hit.title,
    summary: hit.summary,
    category: hit.category,
    status: hit.status,
    period: hit.period,
  };
}

/**
 * Mesmo DTO do Alerta, aplicado a qualquer audiência: classifica a faixa pelo
 * piso e seleciona os itens próximos do topo pela margem. Lista vazia ou faixa
 * `none` degrada para a resposta pública vazia.
 */
function buildDuplicateCheckResponse(hits: readonly SimilarityHit[]): DuplicateCheckResponse {
  if (hits.length === 0) {
    return EMPTY_DUPLICATE_CHECK_RESPONSE;
  }

  const confidence = classifyDuplicateConfidence(hits.map((hit) => hit.score));

  if (confidence === "none") {
    return EMPTY_DUPLICATE_CHECK_RESPONSE;
  }

  return {
    confidence,
    items: selectDuplicateAlertHits(hits).map(toAlertItem),
  };
}

/** Só consulta quando a flag está ligada; `undefined` pede resposta vazia. */
async function buildEnabledDuplicateQuery(demand: DemandBlock): Promise<string | undefined> {
  if (!(await isDuplicateDetectionEnabled())) {
    return undefined;
  }

  return buildDuplicateQuery(demand);
}

/**
 * Revalida os hits contra a projeção publicada: o índice é reconciliado pelo
 * poll de 30 s e pode conter snapshot de Solicitação já suprimida (#354).
 * Em falha da leitura, devolve lista vazia para a resposta degradar.
 */
async function revalidateDuplicateHits(
  hits: readonly SimilarityHit[],
): Promise<readonly SimilarityHit[]> {
  const candidates = hits.slice(0, DUPLICATE_SEARCH_LIMIT);

  if (candidates.length === 0) return candidates;

  const publicIds = [...new Set(candidates.map((hit) => hit.publicId))];
  let indexablePublicIds: ReadonlySet<string>;

  try {
    indexablePublicIds = await findIndexablePublicIds(publicIds);
  } catch {
    console.warn("[duplicates] projection revalidation failed");
    return [];
  }

  const kept = candidates.filter((hit) => indexablePublicIds.has(hit.publicId));
  const discarded = publicIds.filter((publicId) => !indexablePublicIds.has(publicId));

  if (discarded.length > 0) {
    removeDuplicateIndexDocuments(discarded);
  }

  return kept;
}

export async function checkDuplicates(demand: DemandBlock): Promise<DuplicateCheckResponse> {
  const query = await buildEnabledDuplicateQuery(demand);

  if (!query) {
    return EMPTY_DUPLICATE_CHECK_RESPONSE;
  }

  const hits = await revalidateDuplicateHits(searchDuplicateIndex(query, DUPLICATE_SEARCH_LIMIT));

  return buildDuplicateCheckResponse(hits);
}

/**
 * Seção "Possíveis duplicidades" do Acompanhamento (issue #211).
 *
 * Usa o mesmo corpus, índice e DTO do Alerta, mas exclui a própria Solicitação
 * pelo `public_id` da projeção publicada. Se a Solicitação não está publicada,
 * a resposta é vazia — a seção nunca expõe um registro que a própria projeção
 * já suprimiu. Flag desligada também devolve vazio.
 */
export async function findDuplicatesForRequest(
  requestId: string,
  demand: DemandBlock,
): Promise<DuplicateCheckResponse> {
  const query = await buildEnabledDuplicateQuery(demand);

  if (!query) {
    return EMPTY_DUPLICATE_CHECK_RESPONSE;
  }

  const ownPublicId = await findPublishedPublicIdByRequestId(requestId);

  if (!ownPublicId) {
    return EMPTY_DUPLICATE_CHECK_RESPONSE;
  }

  const hits = await revalidateDuplicateHits(
    searchDuplicateIndex(query, DUPLICATE_SEARCH_LIMIT).filter(
      (hit) => hit.publicId !== ownPublicId,
    ),
  );

  return buildDuplicateCheckResponse(hits);
}
