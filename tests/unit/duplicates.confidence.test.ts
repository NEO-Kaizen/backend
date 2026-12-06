import { describe, expect, it } from "vitest";
import {
  classifyDuplicateConfidence,
  DUPLICATE_CONFIDENCE_CONFIG,
  normalizeSimilarityScore,
} from "../../src/modules/duplicates/confidence.ts";

describe("normalização da similaridade", () => {
  it("mapeia score bruto para score / (score + 1)", () => {
    expect(normalizeSimilarityScore(1)).toBe(0.5);
    expect(normalizeSimilarityScore(3)).toBe(0.75);
    expect(normalizeSimilarityScore(0)).toBe(0);
    expect(normalizeSimilarityScore(-2)).toBe(0);
    expect(normalizeSimilarityScore(Number.NaN)).toBe(0);
  });
});

describe("regra de confiança do Alerta de duplicidade", () => {
  it("sem candidatos é none", () => {
    expect(classifyDuplicateConfidence([])).toBe("none");
  });

  it("um candidato único acima do piso é alta (margem satisfeita)", () => {
    expect(classifyDuplicateConfidence([200])).toBe("high");
  });

  it("topo forte e bem acima do segundo é alta", () => {
    expect(classifyDuplicateConfidence([300, 100])).toBe("high");
  });

  it("dois candidatos equivalentes são média (margem reprovada)", () => {
    expect(classifyDuplicateConfidence([1000, 1000])).toBe("medium");
  });

  it("scores altos e próximos continuam média, sem saturar a margem", () => {
    expect(classifyDuplicateConfidence([1000, 999])).toBe("medium");
    expect(classifyDuplicateConfidence([652.66, 113.35])).toBe("high");
  });

  it("topo abaixo do piso é none", () => {
    expect(classifyDuplicateConfidence([0.1])).toBe("none");
    expect(classifyDuplicateConfidence([50])).toBe("none");
  });

  it("borda do piso: logo abaixo é none e logo acima é alta", () => {
    const rawAtFloor = DUPLICATE_CONFIDENCE_CONFIG.floor / (1 - DUPLICATE_CONFIDENCE_CONFIG.floor);

    expect(classifyDuplicateConfidence([rawAtFloor - 0.001])).toBe("none");
    expect(classifyDuplicateConfidence([rawAtFloor + 0.001])).toBe("high");
  });

  it("aceita configuração injetada para a calibração", () => {
    const calibrated = { version: "test-v1", floor: 0.75, margin: 1.15 };

    expect(classifyDuplicateConfidence([1], calibrated)).toBe("none");
    expect(classifyDuplicateConfidence([3], calibrated)).toBe("high");
  });

  it("aplica a margem relativa entre os scores brutos do topo e do segundo", () => {
    const calibrated = { version: "test-v1", floor: 0.5, margin: 1.15 };

    expect(classifyDuplicateConfidence([115, 100], calibrated)).toBe("high");
    expect(classifyDuplicateConfidence([114, 100], calibrated)).toBe("medium");
  });
});
