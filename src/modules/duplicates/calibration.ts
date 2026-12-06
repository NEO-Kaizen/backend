import type { SimilarityHit } from "../../shared/types/duplicates.ts";
import {
  classifyDuplicateConfidence,
  duplicateConfidenceItemLimit,
  normalizeSimilarityScore,
  type DuplicateConfidenceConfig,
} from "./confidence.ts";

/**
 * Calibração do piso e da margem do Alerta de duplicidade (issue #213).
 *
 * A calibração é offline: recebe observações já ranqueadas pelo motor
 * (`hits`) e o conjunto rotulado de `publicId`s relevantes. A varredura é
 * pura, sem I/O, para ser reproduzível e testável; o script operacional monta
 * as observações com o `MiniSearchIndex` real e grava o relatório.
 *
 * O objetivo privilegia a faixa alta (bloqueante): 60% do F1 de `high` e 40%
 * do F1 de `high + medium`. Empates preferem o piso com maior folga até o
 * score observado mais próximo (evita overfitar a amostra pequena), depois o
 * piso mais alto e a margem mais alta.
 */
export interface CalibrationObservation {
  /** Hits já ordenados do melhor para o pior (top 20 do motor). */
  readonly hits: readonly SimilarityHit[];
  /** `publicId`s que o conjunto rotulado marca como relevantes. */
  readonly relevantPublicIds: readonly string[];
}

export interface CalibrationMetrics {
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

export interface CalibrationCandidate {
  readonly config: DuplicateConfidenceConfig;
  readonly high: CalibrationMetrics;
  readonly any: CalibrationMetrics;
  readonly score: number;
}

export interface CalibrationGrid {
  readonly floors: readonly number[];
  readonly margins: readonly number[];
}

export interface CalibrationOptions {
  /** Versão gravada na configuração adotada, ex.: `calibrated-v2`. */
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

const HIGH_WEIGHT = 0.6;
const ANY_WEIGHT = 0.4;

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
 * ver docs/rules/duplicate-detection.md.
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

function emptyMetrics(actualPositive: number): CalibrationMetrics {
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

function evaluateBand(
  observations: readonly CalibrationObservation[],
  config: DuplicateConfidenceConfig,
  band: "high" | "any",
): CalibrationMetrics {
  let predicted = 0;
  let truePositives = 0;
  let falsePositives = 0;
  let actualPositive = 0;
  let selectedItems = 0;
  let relevantSelectedItems = 0;

  for (const observation of observations) {
    const relevant = new Set(observation.relevantPublicIds);
    const confidence = classifyDuplicateConfidence(
      observation.hits.map((hit) => hit.score),
      config,
    );
    const inBand = band === "high" ? confidence === "high" : confidence !== "none";

    if (relevant.size > 0) actualPositive += 1;
    if (!inBand) continue;

    predicted += 1;

    const selected = observation.hits.slice(0, duplicateConfidenceItemLimit(confidence));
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

/** Avalia uma configuração contra o conjunto rotulado. */
export function evaluateDuplicateConfidenceCandidate(
  observations: readonly CalibrationObservation[],
  config: DuplicateConfidenceConfig,
): CalibrationCandidate {
  const high = evaluateBand(observations, config, "high");
  const any = evaluateBand(observations, config, "any");

  return {
    config,
    high,
    any,
    score: HIGH_WEIGHT * high.f1 + ANY_WEIGHT * any.f1,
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
      right.high.f1 - left.high.f1 ||
      right.high.precision - left.high.precision ||
      right.any.f1 - left.any.f1 ||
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
