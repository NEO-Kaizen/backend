import { describe, expect, it } from "vitest";
import {
  DEFAULT_CALIBRATION_GRID,
  calibrateDuplicateConfidence,
  evaluateDuplicateConfidenceCandidate,
  type CalibrationObservation,
} from "../../src/modules/duplicates/calibration.ts";
import { DUPLICATE_CONFIDENCE_CONFIG } from "../../src/modules/duplicates/confidence.ts";
import type { SimilarityHit } from "../../src/shared/types/duplicates.ts";

function makeHit(publicId: string, score: number): SimilarityHit {
  return {
    publicId,
    title: `Título ${publicId}`,
    summary: `Resumo ${publicId}`,
    category: "Automação",
    status: "Concluída",
    period: "2026-Q1",
    score,
  };
}

describe("calibração do piso e da margem (issues #213, #277 e #305)", () => {
  it("varre piso × margem e devolve a configuração de maior objetivo", () => {
    const observations: CalibrationObservation[] = [
      // Positiva isolada: topo muito acima do segundo, deve virar `high`.
      { hits: [makeHit("a", 100), makeHit("b", 1)], relevantPublicIds: ["a"] },
      // Negativa: nenhum hit relevante e topo abaixo do piso.
      { hits: [makeHit("c", 0.1)], relevantPublicIds: [] },
    ];

    const result = calibrateDuplicateConfidence(observations, {
      version: "test-v1",
      grid: { floors: [0.3, 0.5], margins: [1.1, 1.2] },
    });

    expect(result.grid).toEqual({ floors: [0.3, 0.5], margins: [1.1, 1.2] });
    expect(result.observations).toBe(2);
    expect(result.positives).toBe(1);
    expect(result.negatives).toBe(1);
    expect(result.candidates).toHaveLength(4);
    expect(result.best.config.version).toBe("test-v1");
    expect(result.best.score).toBe(1);
    expect(result.best.high.truePositives).toBe(1);
    expect(result.best.high.falsePositives).toBe(0);
    expect(result.best.none.trueNegatives).toBe(1);
    expect(result.best.none.falseNegatives).toBe(0);
  });

  it("empata pelo piso mais alto e depois pela margem mais alta", () => {
    const result = calibrateDuplicateConfidence([], {
      version: "test-v1",
      grid: { floors: [0.3, 0.5], margins: [1.1, 1.2] },
    });

    expect(result.best.config).toEqual({ version: "test-v1", floor: 0.5, margin: 1.2 });
    expect(result.best.score).toBe(0);
  });

  it("em empate perfeito, prefere o piso com maior folga até os scores observados", () => {
    const observations: CalibrationObservation[] = [
      { hits: [makeHit("a", 1000)], relevantPublicIds: ["a"] },
      { hits: [makeHit("b", 50)], relevantPublicIds: [] },
    ];

    const result = calibrateDuplicateConfidence(observations, {
      version: "test-v1",
      grid: { floors: [0.99, 0.992], margins: [1.1] },
    });

    // 0,99 fica mais longe do positivo (0,999) do que 0,992.
    expect(result.best.config.floor).toBe(0.99);
    expect(result.best.score).toBe(1);
  });

  it("calcula precisão, recall e F1 da faixa alta e as negativas em none", () => {
    const observations: CalibrationObservation[] = [
      { hits: [makeHit("a", 100), makeHit("b", 1)], relevantPublicIds: ["a"] },
      { hits: [makeHit("c", 100)], relevantPublicIds: [] },
      { hits: [makeHit("d", 0.1)], relevantPublicIds: ["d"] },
    ];

    const candidate = evaluateDuplicateConfidenceCandidate(observations, {
      version: "test-v1",
      floor: 0.3,
      margin: 1.1,
    });

    // `a` e `c` são previstas em alta; só `a` é verdadeira.
    expect(candidate.high.predicted).toBe(2);
    expect(candidate.high.truePositives).toBe(1);
    expect(candidate.high.falsePositives).toBe(1);
    expect(candidate.high.actualPositive).toBe(2);
    expect(candidate.high.precision).toBe(0.5);
    expect(candidate.high.recall).toBe(0.5);
    expect(candidate.high.f1).toBe(0.5);

    // `d` fica abaixo do piso: é falso negativo em `none`.
    expect(candidate.none.predicted).toBe(1);
    expect(candidate.none.falseNegatives).toBe(1);
    expect(candidate.none.trueNegatives).toBe(0);
  });

  it("respeita o limite de três itens do DTO ao contar acertos", () => {
    const observations: CalibrationObservation[] = [
      {
        hits: [makeHit("a", 1000), makeHit("b", 990), makeHit("c", 980), makeHit("d", 970)],
        relevantPublicIds: ["d"],
      },
    ];

    const candidate = evaluateDuplicateConfidenceCandidate(observations, {
      version: "test-v1",
      floor: 0.3,
      margin: 1.1,
    });

    // Faixa alta devolve no máximo 3 itens; `d` é o quarto e não é contado.
    expect(candidate.high.predicted).toBe(1);
    expect(candidate.high.truePositives).toBe(0);
    expect(candidate.high.selectedItems).toBe(3);
    expect(candidate.high.falseNegatives).toBe(1);
  });

  it("mantém high para pares idênticos e mostra os dois itens", () => {
    const observations: CalibrationObservation[] = [
      { hits: [makeHit("a", 1000), makeHit("b", 1000)], relevantPublicIds: ["a"] },
    ];

    const candidate = evaluateDuplicateConfidenceCandidate(observations, {
      version: "test-v1",
      floor: 0.3,
      margin: 1.1,
    });

    expect(candidate.high.predicted).toBe(1);
    expect(candidate.high.truePositives).toBe(1);
    expect(candidate.high.selectedItems).toBe(2);
    expect(candidate.none.predicted).toBe(0);
  });

  it("a margem filtra itens mas não rebaixa a faixa", () => {
    const observations: CalibrationObservation[] = [
      { hits: [makeHit("a", 1000), makeHit("b", 100)], relevantPublicIds: ["a"] },
    ];

    const candidate = evaluateDuplicateConfidenceCandidate(observations, {
      version: "test-v1",
      floor: 0.3,
      margin: 1.1,
    });

    expect(candidate.high.predicted).toBe(1);
    expect(candidate.high.truePositives).toBe(1);
    expect(candidate.high.selectedItems).toBe(1);
    expect(candidate.none.predicted).toBe(0);
  });

  it("rejeita grade vazia ou com piso/margem inválidos", () => {
    expect(() =>
      calibrateDuplicateConfidence([], {
        version: "test-v1",
        grid: { floors: [], margins: [1.1] },
      }),
    ).toThrow(/pelo menos um piso/);

    expect(() =>
      calibrateDuplicateConfidence([], {
        version: "test-v1",
        grid: { floors: [0], margins: [1.1] },
      }),
    ).toThrow(/Piso inválido/);

    expect(() =>
      calibrateDuplicateConfidence([], {
        version: "test-v1",
        grid: { floors: [0.3], margins: [0.9] },
      }),
    ).toThrow(/Margem inválida/);
  });

  it("mantém a configuração adotada dentro da grade documentada", () => {
    expect(DUPLICATE_CONFIDENCE_CONFIG.version).toBe("calibrated-v3");
    expect(DEFAULT_CALIBRATION_GRID.floors).toContain(DUPLICATE_CONFIDENCE_CONFIG.floor);
    expect(DEFAULT_CALIBRATION_GRID.margins).toContain(DUPLICATE_CONFIDENCE_CONFIG.margin);
  });
});
