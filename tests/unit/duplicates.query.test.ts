import { describe, expect, it } from "vitest";
import type { DemandBlock } from "../../src/shared/types/requests.ts";
import type { SimilarityDocument } from "../../src/shared/types/duplicates.ts";
import { MiniSearchIndex } from "../../src/modules/duplicates/miniSearchIndex.ts";
import { normalizeText } from "../../src/modules/duplicates/normalize.ts";
import {
  buildDuplicateQuery,
  buildDuplicateQueryTerms,
  DUPLICATE_QUERY_TERM_LIMIT,
} from "../../src/modules/duplicates/query.ts";
import { DUPLICATE_SEARCH_LIMIT } from "../../src/modules/duplicates/similarityIndex.ts";

function demand(overrides: Partial<DemandBlock> = {}): DemandBlock {
  return {
    title: "",
    requestType: "",
    category: "",
    processName: "",
    description: "",
    problem: "",
    expectedResult: "",
    justification: "",
    ...overrides,
  };
}

describe("consulta lexical da Demanda", () => {
  it("remove acentos, minúsculas e stopwords", () => {
    const terms = buildDuplicateQueryTerms(
      demand({ title: "A automação DO processo de conciliação" }),
    );

    expect(terms).toEqual(["automacao", "processo", "conciliacao"]);
  });

  it("envia o plural cru e deduplica pelo stem processado", () => {
    const terms = buildDuplicateQueryTerms(demand({ title: "relatórios relatório" }));

    expect(terms).toEqual(["relatorios"]);
  });

  it("envia o sinônimo cru para o motor expandir uma única vez", () => {
    const terms = buildDuplicateQueryTerms(demand({ title: "dashboard" }));

    expect(terms).toEqual(["dashboard"]);
    expect(terms).not.toContain("painel");
  });

  it("normaliza Outros uma única vez e casa com o índice", () => {
    const query = buildDuplicateQuery(
      demand({
        title: "Organizar outros documentos do arquivo",
        category: "Outros",
      }),
    );

    expect(query.split(" ")).toContain("outros");
    expect(normalizeText(query)).toBe(query);

    const index = new MiniSearchIndex();
    const document: SimilarityDocument = {
      publicId: "outros",
      title: "Arquivo físico do almoxarifado",
      summary: "Organizar outros documentos antigos por ano e tipo.",
      category: "Outros",
      status: "Em andamento",
      period: "2026-Q4",
    };
    index.rebuild([document]);

    expect(index.search(query, DUPLICATE_SEARCH_LIMIT)).toMatchObject([
      { publicId: "outros", category: "Outros" },
    ]);
  });

  it("mantém a consulta idempotente para o processTerm do MiniSearch", () => {
    const query = buildDuplicateQuery(
      demand({
        title: "Relatórios de conciliação e dashboard",
        category: "Automação",
      }),
    );

    expect(normalizeText(query)).toBe(query);
    expect(query.split(" ")).toEqual(["relatorios", "conciliacao", "dashboard", "automacao"]);
  });

  it("não trata Protocolo como sinônimo de chamado", () => {
    expect(buildDuplicateQueryTerms(demand({ title: "protocolo" }))).toEqual(["protocolo"]);
  });

  it("prioriza título, categoria e processo sobre os textos longos", () => {
    const terms = buildDuplicateQueryTerms(
      demand({
        title: "alfa beta",
        category: "gama",
        processName: "delta",
        description: "epsilon zeta",
        problem: "eta",
        expectedResult: "teta",
        justification: "iota",
      }),
    );

    expect(terms.slice(0, 4)).toEqual(["alfa", "beta", "gama", "delta"]);
  });

  it("limita a consulta a 12 termos", () => {
    const title = Array.from({ length: 30 }, (_, index) => `termo${index}`).join(" ");
    const terms = buildDuplicateQueryTerms(demand({ title }));

    expect(terms).toHaveLength(DUPLICATE_QUERY_TERM_LIMIT);
  });

  it("devolve string vazia quando a Demanda só tem stopwords", () => {
    expect(buildDuplicateQuery(demand({ title: "a o de da para" }))).toBe("");
  });
});
