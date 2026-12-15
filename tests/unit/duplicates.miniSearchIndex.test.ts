import { describe, expect, it } from "vitest";
import type { SimilarityDocument } from "../../src/shared/types/duplicates.ts";
import { MiniSearchIndex } from "../../src/modules/duplicates/miniSearchIndex.ts";
import { DUPLICATE_SEARCH_LIMIT } from "../../src/modules/duplicates/similarityIndex.ts";

function document(publicId: string, title: string): SimilarityDocument {
  return {
    publicId,
    title,
    summary: "Solicitação em andamento da categoria Automação, registrada no período 2026-Q4.",
    category: "Automação",
    status: "Em andamento",
    period: "2026-Q4",
  };
}

/**
 * Prefixo compartilhado entre `long` e `lost` para forçar a divisão de aresta da
 * árvore do MiniSearch durante a substituição em lote (upstream #316).
 */
function vacuumDocument(publicId: string, suffix: "long" | "lost"): SimilarityDocument {
  return {
    publicId,
    title: `${publicId}${suffix}`,
    summary: "Documento sintético para o teste de manutenção do índice.",
    category: "Automação",
    status: "Em andamento",
    period: "2026-Q4",
  };
}

describe("adaptador MiniSearch do índice de duplicidade", () => {
  it("adiciona documento novo e encontra pela busca", () => {
    const index = new MiniSearchIndex();

    index.upsert(document("a", "Conciliação bancária"));

    expect(index.search("conciliacao", DUPLICATE_SEARCH_LIMIT)).toMatchObject([
      { publicId: "a", title: "Conciliação bancária" },
    ]);
  });

  it("substitui documento existente sem duplicar", () => {
    const index = new MiniSearchIndex();

    index.upsert(document("a", "Conciliação bancária"));
    index.upsert(document("a", "Orçamento de viagem"));

    expect(index.search("conciliacao", DUPLICATE_SEARCH_LIMIT)).toEqual([]);
    expect(index.search("orcamento", DUPLICATE_SEARCH_LIMIT)).toMatchObject([{ publicId: "a" }]);
  });

  it("remove documento existente e ignora id ausente", () => {
    const index = new MiniSearchIndex();

    index.upsert(document("a", "Conciliação bancária"));

    expect(() => index.remove("inexistente")).not.toThrow();

    index.remove("a");

    expect(index.search("conciliacao", DUPLICATE_SEARCH_LIMIT)).toEqual([]);
  });

  it("removeMany mantém pontuação positiva dos documentos remanescentes", () => {
    const index = new MiniSearchIndex();

    index.rebuild([document("a", "Conciliação bancária"), document("b", "Conciliação bancária")]);

    index.removeMany(["b"]);

    const hits = index.search("conciliacao", DUPLICATE_SEARCH_LIMIT);
    expect(hits).toMatchObject([{ publicId: "a" }]);
    expect(hits[0]?.score).toBeGreaterThan(0);
  });

  it("rebuild substitui todo o conteúdo anterior", () => {
    const index = new MiniSearchIndex();

    index.upsert(document("a", "Conciliação bancária"));
    index.rebuild([document("b", "Orçamento de viagem")]);

    expect(index.search("conciliacao", DUPLICATE_SEARCH_LIMIT)).toEqual([]);
    expect(index.search("orcamento", DUPLICATE_SEARCH_LIMIT)).toMatchObject([{ publicId: "b" }]);
  });

  it("limita a busca ao topo configurado", () => {
    const index = new MiniSearchIndex();
    const documents = Array.from({ length: DUPLICATE_SEARCH_LIMIT + 5 }, (_, position) =>
      document(`doc-${position}`, "Conciliação bancária"),
    );

    index.rebuild(documents);

    expect(index.search("conciliacao", 100)).toHaveLength(DUPLICATE_SEARCH_LIMIT);
  });

  it("descarta hit que casou apenas Categoria ou período", () => {
    const index = new MiniSearchIndex();
    index.rebuild([
      {
        publicId: "categoria-apenas",
        title: "Rotina administrativa",
        summary: "Atividade operacional sem relação com a consulta.",
        category: "Automação",
        status: "Em andamento",
        period: "2026-Q4",
      },
    ]);

    expect(index.search("automacao", DUPLICATE_SEARCH_LIMIT)).toEqual([]);
    expect(index.search("2026", DUPLICATE_SEARCH_LIMIT)).toEqual([]);
  });

  it("não aceita o nome da Categoria repetido no título como conteúdo", () => {
    const index = new MiniSearchIndex();
    index.rebuild([
      {
        publicId: "c07",
        title: "Estudo de viabilidade para unificar o checklist",
        summary: "Avaliar a unificação dos checklists de abertura de loja.",
        category: "Estudo de viabilidade",
        status: "Concluída",
        period: "2026-Q4",
      },
    ]);

    // Só os termos da Categoria casam; o termo raro não existe no conteúdo.
    expect(index.search("zzqxestudoraro estudo viabilidade", DUPLICATE_SEARCH_LIMIT)).toEqual([]);
  });

  it("filtra o match de conteúdo antes de cortar no limite", () => {
    const index = new MiniSearchIndex();
    index.rebuild([
      {
        publicId: "categoria-primeiro",
        title: "Rotina administrativa",
        summary: "Atividade operacional.",
        category: "Conciliação",
        status: "Em andamento",
        period: "2026-Q4",
      },
      {
        publicId: "titulo-segundo",
        title: "Conciliação bancária",
        summary: "Conferência de extratos.",
        category: "Automação",
        status: "Concluída",
        period: "2026-Q4",
      },
    ]);

    expect(index.search("conciliacao", 1)).toMatchObject([{ publicId: "titulo-segundo" }]);
  });

  it("não deixa rejeição do auto-vacuum quando documentos são substituídos em sequência", async () => {
    const index = new MiniSearchIndex();
    const prefixes: string[] = [];

    for (const first of "abcdefghij") {
      for (const second of "abcdefghij") {
        for (const third of "abcdefghijklmnopqrstuvwxyz0123") {
          prefixes.push(`${first}${second}${third}`);
        }
      }
    }

    const batch = prefixes.slice(0, 1200);

    index.rebuild(batch.map((prefix) => vacuumDocument(prefix, "long")));
    for (const prefix of batch) {
      index.upsert(vacuumDocument(prefix, "lost"));
    }

    index.maintain();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(index.search("aaalost", DUPLICATE_SEARCH_LIMIT)).toMatchObject([{ publicId: "aaa" }]);
    expect(index.search("aaalong", DUPLICATE_SEARCH_LIMIT)).toEqual([]);
  });

  it("mantém plural e sinônimo funcionando no processamento do motor", () => {
    const index = new MiniSearchIndex();
    index.rebuild([
      {
        ...document("relatorios", "Relatórios mensais de vendas"),
        summary: "Consolidação de vendas por regional.",
        category: "Indicador",
      },
      {
        ...document("painel", "Painel comercial"),
        summary: "Indicadores de vendas por regional.",
        category: "Dashboard ou relatório",
      },
    ]);

    expect(index.search("relatorios", DUPLICATE_SEARCH_LIMIT)).toMatchObject([
      { publicId: "relatorios" },
    ]);
    expect(index.search("dashboard", DUPLICATE_SEARCH_LIMIT)).toMatchObject([
      { publicId: "painel" },
    ]);
  });
});
