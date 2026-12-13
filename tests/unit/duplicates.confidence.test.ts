import { describe, expect, it } from "vitest";
import type { SimilarityHit } from "../../src/shared/types/duplicates.ts";
import {
  classifyDuplicateConfidence,
  DUPLICATE_CONFIDENCE_CONFIG,
  normalizeSimilarityScore,
  selectDuplicateAlertHits,
} from "../../src/modules/duplicates/confidence.ts";

function hit(publicId: string, score: number): SimilarityHit {
  return {
    publicId,
    title: `Título ${publicId}`,
    summary: `Resumo ${publicId}`,
    category: "Automação",
    status: "Em andamento",
    period: "2026-Q4",
    score,
  };
}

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

  it("um candidato único acima do piso é high", () => {
    expect(classifyDuplicateConfidence([200])).toBe("high");
  });

  it("topo forte continua high mesmo com o segundo empatado", () => {
    expect(classifyDuplicateConfidence([1000, 1000])).toBe("high");
    expect(classifyDuplicateConfidence([1000, 999])).toBe("high");
  });

  it("topo abaixo do piso é none", () => {
    expect(classifyDuplicateConfidence([0.1])).toBe("none");
    expect(classifyDuplicateConfidence([50])).toBe("none");
  });

  it("borda do piso: logo abaixo é none e logo acima é high", () => {
    const rawAtFloor = DUPLICATE_CONFIDENCE_CONFIG.floor / (1 - DUPLICATE_CONFIDENCE_CONFIG.floor);

    expect(classifyDuplicateConfidence([rawAtFloor - 0.001])).toBe("none");
    expect(classifyDuplicateConfidence([rawAtFloor + 0.001])).toBe("high");
  });

  it("aceita configuração injetada para a calibração", () => {
    const calibrated = { version: "test-v1", floor: 0.75, margin: 1.15 };

    expect(classifyDuplicateConfidence([1], calibrated)).toBe("none");
    expect(classifyDuplicateConfidence([3], calibrated)).toBe("high");
  });

  it("a margem não rebaixa a faixa", () => {
    const calibrated = { version: "test-v1", floor: 0.5, margin: 1.15 };

    expect(classifyDuplicateConfidence([115, 100], calibrated)).toBe("high");
    expect(classifyDuplicateConfidence([114, 100], calibrated)).toBe("high");
  });
});

describe("seleção de itens do Alerta de duplicidade", () => {
  it("inclui o topo e candidatos igualmente fortes", () => {
    const hits = [hit("a", 1000), hit("b", 1000), hit("c", 900)];

    expect(selectDuplicateAlertHits(hits).map((item) => item.publicId)).toEqual(["a", "b", "c"]);
  });

  it("exclui candidato que não passa o piso, mesmo dentro da margem", () => {
    // 55 normaliza para 0,98214 (passa o piso); 50 normaliza para 0,98039
    // (não passa), mas ainda está dentro de 55 / 1,30.
    const hits = [hit("a", 55), hit("b", 50)];

    expect(selectDuplicateAlertHits(hits).map((item) => item.publicId)).toEqual(["a"]);
  });

  it("exclui candidato fora da margem de proximidade do topo", () => {
    // 1000 / 1,30 = 769,23: 700 fica fora e 800 fica dentro.
    const hits = [hit("a", 1000), hit("b", 700), hit("c", 800)];

    expect(selectDuplicateAlertHits(hits).map((item) => item.publicId)).toEqual(["a", "c"]);
  });

  it("mantém o limite de três itens no modal", () => {
    const hits = [hit("a", 1000), hit("b", 950), hit("c", 900), hit("d", 850)];

    expect(selectDuplicateAlertHits(hits).map((item) => item.publicId)).toEqual(["a", "b", "c"]);
  });

  it("topo abaixo do piso devolve lista vazia", () => {
    expect(selectDuplicateAlertHits([hit("a", 50)])).toEqual([]);
  });

  it("sem hits devolve lista vazia", () => {
    expect(selectDuplicateAlertHits([])).toEqual([]);
  });
});
