import type { DuplicateConfidence } from "../../shared/types/duplicates.ts";

/**
 * Regra de faixa do Alerta de duplicidade (issue #209; calibrada na #213 e
 * revista na #277).
 *
 * O piso usa a similaridade bruta normalizada para `score / (score + 1)`,
 * porque o valor absoluto do BM25 não é portável entre motores. A margem
 * compara os scores **brutos** do topo e do segundo: normalizar antes da
 * margem satura os dois perto de 1 e destrói a razão entre candidatos fortes,
 * impedindo que uma duplicata exata vire `high` quando existe um segundo
 * item relacionado. A versão `calibrated-v2` foi adotada pela varredura de
 * `npm run duplicates:calibrate` sobre
 * `scripts/duplicates/calibration-dataset.json`; o relatório com a faixa
 * varrida e as métricas fica em
 * `docs/operations/duplicate-detection-calibration.md`.
 */
export interface DuplicateConfidenceConfig {
  readonly version: string;
  readonly floor: number;
  readonly margin: number;
}

/**
 * Configuração versionada e injetável: a calibração pode passar um conjunto
 * próprio sem alterar a regra. O valor abaixo é o resultado da calibração da
 * issue #213 e deve ser refeito com uma amostra rotulada do corpus real antes
 * do piloto em produção.
 */
export const DUPLICATE_CONFIDENCE_CONFIG = {
  version: "calibrated-v2",
  floor: 0.982,
  margin: 1.3,
} as const satisfies DuplicateConfidenceConfig;

/**
 * Limite de itens por faixa do DTO. Fica junto da regra de faixa para que a
 * calibração e o serviço usem o mesmo número.
 */
export const DUPLICATE_CONFIDENCE_ITEM_LIMITS = {
  high: 3,
  medium: 5,
  none: 0,
} as const satisfies Record<DuplicateConfidence, number>;

export function duplicateConfidenceItemLimit(confidence: DuplicateConfidence): number {
  return DUPLICATE_CONFIDENCE_ITEM_LIMITS[confidence];
}

/** Normaliza a similaridade bruta do motor para o intervalo [0, 1). */
export function normalizeSimilarityScore(score: number): number {
  if (!Number.isFinite(score) || score <= 0) return 0;
  return score / (score + 1);
}

/**
 * Classifica a faixa a partir dos scores brutos já ordenados do melhor para o
 * pior (`hits[0]` é o topo). Sem candidatos, a faixa é `none`.
 *
 * Piso: score normalizado. Margem: razão entre os scores brutos, para não
 * saturar quando o topo e o segundo são ambos fortes.
 */
export function classifyDuplicateConfidence(
  scores: readonly number[],
  config: DuplicateConfidenceConfig = DUPLICATE_CONFIDENCE_CONFIG,
): DuplicateConfidence {
  const top = scores[0];

  if (top === undefined) return "none";

  const normalizedTop = normalizeSimilarityScore(top);
  if (normalizedTop < config.floor) return "none";

  const second = scores[1];
  const marginSatisfied = second === undefined || second <= 0 || top >= config.margin * second;

  return marginSatisfied ? "high" : "medium";
}
