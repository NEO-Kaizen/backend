import type { DuplicateConfidence, SimilarityHit } from "../../shared/types/duplicates.ts";

/**
 * Regra de faixa do Alerta de duplicidade (issue #209; calibrada na #213,
 * revista na #277 e tornada binária na #305).
 *
 * O piso usa a similaridade bruta normalizada para `score / (score + 1)`,
 * porque o valor absoluto do BM25 não é portável entre motores. A faixa é
 * decidida **somente** pelo piso: topo forte é `high`, inclusive quando há
 * outro candidato empatado. A margem não rebaixa mais a confiança; ela limita
 * apenas os itens exibidos no modal, comparando os scores brutos do topo e de
 * cada candidato. A versão `calibrated-v3` foi adotada pela varredura high-only
 * de `npm run duplicates:calibrate` sobre
 * `scripts/duplicates/calibration-dataset.json`; o relatório com a faixa
 * varrida e as métricas fica em
 * `docs/operations/duplicate-detection-calibration.md`.
 */
export interface DuplicateConfidenceConfig {
  readonly version: string;
  readonly floor: number;
  /** Margem de proximidade dos itens em relação ao topo (não é gate de faixa). */
  readonly margin: number;
}

/**
 * Configuração versionada e injetável: a calibração pode passar um conjunto
 * próprio sem alterar a regra. O valor abaixo é o resultado da calibração da
 * issue #305 e deve ser refeito com uma amostra rotulada do corpus real antes
 * do piloto em produção.
 */
export const DUPLICATE_CONFIDENCE_CONFIG = {
  version: "calibrated-v3",
  floor: 0.982,
  margin: 1.3,
} as const satisfies DuplicateConfidenceConfig;

/** Limite de itens do modal de "Possível duplicidade". */
const DUPLICATE_ALERT_ITEM_LIMIT = 3;

/** Normaliza a similaridade bruta do motor para o intervalo [0, 1). */
export function normalizeSimilarityScore(score: number): number {
  if (!Number.isFinite(score) || score <= 0) return 0;
  return score / (score + 1);
}

function passesFloor(score: number, config: DuplicateConfidenceConfig): boolean {
  return normalizeSimilarityScore(score) >= config.floor;
}

/**
 * Classifica a faixa a partir dos scores brutos já ordenados do melhor para o
 * pior (`scores[0]` é o topo). Sem candidatos, a faixa é `none`.
 *
 * A margem não participa desta decisão: pares idênticos e famílias de
 * duplicatas continuam `high`; a margem filtra os itens em
 * `selectDuplicateAlertHits`.
 */
export function classifyDuplicateConfidence(
  scores: readonly number[],
  config: DuplicateConfidenceConfig = DUPLICATE_CONFIDENCE_CONFIG,
): DuplicateConfidence {
  const top = scores[0];

  if (top === undefined) return "none";

  return passesFloor(top, config) ? "high" : "none";
}

/**
 * Seleciona os itens do modal de "Possível duplicidade".
 *
 * O topo sempre entra. Os demais candidatos precisam passar o piso e ficar a
 * no máximo `margem` de distância do topo (`score >= topo / margem`), o que
 * evita exibir templates e itens apenas vagamente relacionados. O resultado é
 * limitado ao máximo do DTO (3 itens).
 */
export function selectDuplicateAlertHits(
  hits: readonly SimilarityHit[],
  config: DuplicateConfidenceConfig = DUPLICATE_CONFIDENCE_CONFIG,
): SimilarityHit[] {
  const top = hits[0];

  if (!top || !passesFloor(top.score, config)) return [];

  const minimumScore = top.score / config.margin;

  return hits
    .filter((hit, index) => {
      if (index === 0) return true;
      return passesFloor(hit.score, config) && hit.score >= minimumScore;
    })
    .slice(0, DUPLICATE_ALERT_ITEM_LIMIT);
}
