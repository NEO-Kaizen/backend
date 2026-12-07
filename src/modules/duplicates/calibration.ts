import type { SimilarityHit } from "../../shared/types/duplicates.ts";
import {
  classifyDuplicateConfidence,
  normalizeSimilarityScore,
  selectDuplicateAlertHits,
  type DuplicateConfidenceConfig,
} from "./confidence.ts";

/**
 * Calibração do piso e da margem do Alerta de duplicidade (issues #213, #277 e
 * #305).
 *
 * A calibração é offline: recebe observações já ranqueadas pelo motor
 * (`hits`) e o conjunto rotulado de `publicId`s relevantes. A varredura é
 * pura, sem I/O, para ser reproduzível e testável; o script operacional monta
 * as observações com o `MiniSearchIndex` real e grava o relatório.
 *
 * O objetivo é high-only: maximizar o F1 da faixa `high`, que é a única que
 * exibe o modal bloqueante. O piso decide a faixa; a margem apenas seleciona
 * os itens que acompanham o topo, então ela não rebaixa pares idênticos nem
 * famílias de duplicatas para uma faixa intermediária. Empates preferem o piso
 * com maior folga até o score observado mais próximo (evita overfitar a amostra
 * pequena), depois o piso mais alto e a margem mais alta.
 */
export interface CalibrationObservation {
  /** Hits já ordenados do melhor para o pior (top 20 do motor). */
  readonly hits: readonly SimilarityHit[];
  /** `publicId`s que o conjunto rotulado marca como relevantes. */
  readonly relevantPublicIds: readonly string[];
}

export interface CalibrationHighMetrics {
  readonly precision: number;
  readonly recall: number;
  readonly f1: number;
  readonly predicted: number;
  readonly actualPositive: number;
  readonly truePositives: number;
  readonly falsePositives: number;
  readonly falseNegatives: number;
  readonly selectedItems: number;
  readonly relevantSelectedItems: number;
}

/** Resultado das consultas que a regra binária mandou para `none`. */
export interface CalibrationNoneMetrics {
  readonly predicted: number;
  /** Consultas com relação rotulada que caíram em `none`. */
  readonly falseNegatives: number;
  /** Consultas sem relação rotulada que caíram em `none`. */
  readonly trueNegatives: number;
}

export interface CalibrationCandidate {
  readonly config: DuplicateConfidenceConfig;
  readonly high: CalibrationHighMetrics;
  readonly none: CalibrationNoneMetrics;
  readonly score: number;
}

export interface CalibrationGrid {
  readonly floors: readonly number[];
  readonly margins: readonly number[];
}

export interface CalibrationOptions {
  /** Versão gravada na configuração adotada, ex.: `calibrated-v3`. */
  readonly version: string;
  readonly grid?: CalibrationGrid;
}

export interface CalibrationResult {
  readonly best: CalibrationCandidate;
  readonly candidates: readonly CalibrationCandidate[];
  readonly grid: CalibrationGrid;
  readonly observations: number;
  readonly positives: number;
  readonly negatives: number;
}

const CALIBRATION_FLOOR_MIN = 0.2;
const CALIBRATION_FLOOR_MAX = 0.999;
const CALIBRATION_FLOOR_STEP = 0.001;
const CALIBRATION_MARGIN_MIN = 1.1;
const CALIBRATION_MARGIN_MAX = 1.3;
const CALIBRATION_MARGIN_STEP = 0.01;

const CALIBRATION_FLOOR_COUNT = Math.round(
  (CALIBRATION_FLOOR_MAX - CALIBRATION_FLOOR_MIN) / CALIBRATION_FLOOR_STEP + 1,
);
const CALIBRATION_MARGIN_COUNT = Math.round(
  (CALIBRATION_MARGIN_MAX - CALIBRATION_MARGIN_MIN) / CALIBRATION_MARGIN_STEP + 1,
);

/**
 * Faixa varrida: piso de 0,20 a 0,999 em passos de 0,001; margem de 1,10 a
 * 1,30 em passos de 0,01. O piso foi ampliado na #277 porque, sem os templates
 * no índice, os scores normalizados das duplicatas reais ficam próximos de 1;
 * a #305 tornou a faixa high-only e manteve a margem para filtrar os itens do
 * modal; ver docs/rules/duplicate-detection.md.
 */
export const DEFAULT_CALIBRATION_GRID = {
  floors: Array.from({ length: CALIBRATION_FLOOR_COUNT }, (_, index) =>
    roundToThousandths(CALIBRATION_FLOOR_MIN + index * CALIBRATION_FLOOR_STEP),
  ),
  margins: Array.from({ length: CALIBRATION_MARGIN_COUNT }, (_, index) =>
    roundToThousandths(CALIBRATION_MARGIN_MIN + index * CALIBRATION_MARGIN_STEP),
  ),
} as const satisfies CalibrationGrid;

function roundToThousandths(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function safeRatio(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : numerator / denominator;
}

function harmonicMean(precision: number, recall: number): number {
  const sum = precision + recall;
  return sum === 0 ? 0 : (2 * precision * recall) / sum;
}

function emptyMetrics(actualPositive: number): CalibrationHighMetrics {
  return {
    precision: 0,
    recall: 0,
    f1: 0,
    predicted: 0,
    actualPositive,
    truePositives: 0,
    falsePositives: 0,
    falseNegatives: actualPositive,
    selectedItems: 0,
    relevantSelectedItems: 0,
  };
}

function observationConfidence(
  observation: CalibrationObservation,
  config: DuplicateConfidenceConfig,
) {
  return classifyDuplicateConfidence(
    observation.hits.map((hit) => hit.score),
    config,
  );
}

function evaluateHighBand(
  observations: readonly CalibrationObservation[],
  config: DuplicateConfidenceConfig,
): CalibrationHighMetrics {
  let predicted = 0;
  let truePositives = 0;
  let falsePositives = 0;
  let actualPositive = 0;
  let selectedItems = 0;
  let relevantSelectedItems = 0;

  for (const observation of observations) {
    const relevant = new Set(observation.relevantPublicIds);
    const confidence = observationConfidence(observation, config);

    if (relevant.size > 0) actualPositive += 1;
    if (confidence !== "high") continue;

    predicted += 1;

    const selected = selectDuplicateAlertHits(observation.hits, config);
    const relevantSelected = selected.filter((hit) => relevant.has(hit.publicId)).length;

    selectedItems += selected.length;
    relevantSelectedItems += relevantSelected;

    if (relevantSelected > 0) {
      truePositives += 1;
    } else {
      falsePositives += 1;
    }
  }

  if (predicted === 0) return emptyMetrics(actualPositive);

  const precision = safeRatio(truePositives, predicted);
  const recall = safeRatio(truePositives, actualPositive);

  return {
    precision,
    recall,
    f1: harmonicMean(precision, recall),
    predicted,
    actualPositive,
    truePositives,
    falsePositives,
    falseNegatives: Math.max(0, actualPositive - truePositives),
    selectedItems,
    relevantSelectedItems,
  };
}

function evaluateNoneBand(
  observations: readonly CalibrationObservation[],
  config: DuplicateConfidenceConfig,
): CalibrationNoneMetrics {
  let predicted = 0;
  let falseNegatives = 0;
  let trueNegatives = 0;

  for (const observation of observations) {
    const confidence = observationConfidence(observation, config);

    if (confidence !== "none") continue;

    predicted += 1;

    if (observation.relevantPublicIds.length > 0) {
      falseNegatives += 1;
    } else {
      trueNegatives += 1;
    }
  }

  return { predicted, falseNegatives, trueNegatives };
}

/** Avalia uma configuração contra o conjunto rotulado. */
export function evaluateDuplicateConfidenceCandidate(
  observations: readonly CalibrationObservation[],
  config: DuplicateConfidenceConfig,
): CalibrationCandidate {
  const high = evaluateHighBand(observations, config);
  const none = evaluateNoneBand(observations, config);

  return {
    config,
    high,
    none,
    score: high.f1,
  };
}

function assertGrid(grid: CalibrationGrid): void {
  if (grid.floors.length === 0 || grid.margins.length === 0) {
    throw new Error("A grade de calibração precisa de pelo menos um piso e uma margem.");
  }

  for (const floor of grid.floors) {
    if (!Number.isFinite(floor) || floor <= 0 || floor >= 1) {
      throw new Error(`Piso inválido na grade de calibração: ${floor}.`);
    }
  }

  for (const margin of grid.margins) {
    if (!Number.isFinite(margin) || margin < 1) {
      throw new Error(`Margem inválida na grade de calibração: ${margin}.`);
    }
  }
}

/**
 * Varre piso × margem e devolve os candidatos ordenados do melhor para o pior.
 * O primeiro é a configuração adotada e deve ser registrado com `version`.
 */
export function calibrateDuplicateConfidence(
  observations: readonly CalibrationObservation[],
  options: CalibrationOptions,
): CalibrationResult {
  const grid = options.grid ?? DEFAULT_CALIBRATION_GRID;
  assertGrid(grid);

  const candidates: CalibrationCandidate[] = [];

  for (const floor of grid.floors) {
    for (const margin of grid.margins) {
      candidates.push(
        evaluateDuplicateConfidenceCandidate(observations, {
          version: options.version,
          floor,
          margin,
        }),
      );
    }
  }

  const observedTopScores = observations.flatMap((observation) => {
    const top = observation.hits[0];
    return top === undefined ? [] : [normalizeSimilarityScore(top.score)];
  });

  /**
   * Folga do piso até o score observado mais próximo. Entre candidatos com o
   * mesmo objetivo, o maior afastamento das duas classes evita escolher um
   * piso colado em uma única paráfrase da amostra. A folga é pré-calculada por
   * piso: o comparador roda muitas vezes durante a ordenação.
   */
  const floorSeparationByFloor = new Map<number, number>();
  for (const floor of grid.floors) {
    let separation = 0;
    if (observedTopScores.length > 0) {
      separation = Number.POSITIVE_INFINITY;
      for (const score of observedTopScores) {
        separation = Math.min(separation, Math.abs(score - floor));
      }
    }
    floorSeparationByFloor.set(floor, separation);
  }

  const floorSeparation = (floor: number): number => floorSeparationByFloor.get(floor) ?? 0;

  candidates.sort((left, right) => {
    return (
      right.score - left.score ||
      floorSeparation(right.config.floor) - floorSeparation(left.config.floor) ||
      right.config.floor - left.config.floor ||
      right.config.margin - left.config.margin
    );
  });

  const best = candidates[0];
  if (!best) {
    throw new Error("A grade de calibração não produziu candidatos.");
  }

  return {
    best,
    candidates,
    grid,
    observations: observations.length,
    positives: observations.filter((observation) => observation.relevantPublicIds.length > 0)
      .length,
    negatives: observations.filter((observation) => observation.relevantPublicIds.length === 0)
      .length,
  };
}
