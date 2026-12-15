import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DemandBlock } from "../../src/shared/types/requests.ts";
import type { SimilarityHit } from "../../src/shared/types/duplicates.ts";

vi.mock("../../src/modules/duplicates/duplicates.repository.ts", () => ({
  isDuplicateDetectionEnabled: vi.fn(),
  findPublishedPublicIdByRequestId: vi.fn(),
  findIndexablePublicIds: vi.fn(),
}));

vi.mock("../../src/modules/duplicates/indexLifecycle.ts", () => ({
  searchDuplicateIndex: vi.fn(),
  removeDuplicateIndexDocuments: vi.fn(),
}));

const repository = await import("../../src/modules/duplicates/duplicates.repository.ts");
const indexLifecycle = await import("../../src/modules/duplicates/indexLifecycle.ts");
const { checkDuplicates, findDuplicatesForRequest } =
  await import("../../src/modules/duplicates/duplicates.service.ts");

const DEMAND: DemandBlock = {
  title: "Automatizar conciliação bancária",
  requestType: "Automação",
  category: "Automação",
  processName: "Conciliação bancária mensal",
  description: "Conferência manual de extratos.",
  problem: "Retrabalho no fechamento.",
  expectedResult: "Conciliação automática.",
  justification: "Reduzir esforço manual.",
};

function hit(publicId: string, score: number): SimilarityHit {
  return {
    publicId,
    title: "Solicitação de Automação em andamento",
    summary: "Solicitação em andamento da categoria Automação, registrada no período 2026-Q4.",
    category: "Automação",
    status: "Em andamento",
    period: "2026-Q4",
    score,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(repository.isDuplicateDetectionEnabled).mockResolvedValue(true);
  vi.mocked(repository.findPublishedPublicIdByRequestId).mockResolvedValue("own-public-id");
  vi.mocked(repository.findIndexablePublicIds).mockImplementation(
    async (publicIds) => new Set(publicIds),
  );
  vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([]);
});

describe("duplicates.service — seção do Acompanhamento (issue #211)", () => {
  it("exclui a própria Solicitação e devolve no máximo 3 itens", async () => {
    vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([
      hit("own-public-id", 2000),
      hit("related-1", 1000),
      hit("related-2", 1000),
      hit("related-3", 950),
      hit("related-4", 900),
      hit("related-5", 850),
      hit("related-6", 800),
    ]);

    const body = await findDuplicatesForRequest("42", DEMAND);

    expect(body.confidence).toBe("high");
    expect(body.items).toHaveLength(3);
    expect(body.items.map((item) => item.publicId)).not.toContain("own-public-id");
    expect(body.items.map((item) => item.publicId)).toEqual([
      "related-1",
      "related-2",
      "related-3",
    ]);
  });

  it("filtra itens fora da margem de proximidade do topo", async () => {
    vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([
      hit("own-public-id", 2000),
      hit("related-1", 1000),
      hit("related-2", 100),
      hit("related-3", 100),
    ]);

    const body = await findDuplicatesForRequest("42", DEMAND);

    expect(body.confidence).toBe("high");
    expect(body.items.map((item) => item.publicId)).toEqual(["related-1"]);
  });

  it("topo abaixo do piso devolve none, sem faixa média", async () => {
    vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([
      hit("own-public-id", 2000),
      hit("related-1", 50),
    ]);

    await expect(findDuplicatesForRequest("42", DEMAND)).resolves.toEqual({
      confidence: "none",
      items: [],
    });
  });

  it("responde vazio quando a própria Solicitação não está publicada", async () => {
    vi.mocked(repository.findPublishedPublicIdByRequestId).mockResolvedValue(undefined);

    await expect(findDuplicatesForRequest("42", DEMAND)).resolves.toEqual({
      confidence: "none",
      items: [],
    });
  });

  it("responde vazio quando a flag está desligada", async () => {
    vi.mocked(repository.isDuplicateDetectionEnabled).mockResolvedValue(false);

    await expect(findDuplicatesForRequest("42", DEMAND)).resolves.toEqual({
      confidence: "none",
      items: [],
    });
    expect(repository.findIndexablePublicIds).not.toHaveBeenCalled();
  });
});

describe("duplicates.service — revalidação na leitura (issue #354)", () => {
  it("mantém apenas hits indexáveis antes de classificar a confiança", async () => {
    vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([
      hit("own-public-id", 2000),
      hit("cancelled-public-id", 2000),
      hit("related-1", 1000),
    ]);
    vi.mocked(repository.findIndexablePublicIds).mockResolvedValue(new Set(["related-1"]));

    const body = await findDuplicatesForRequest("42", DEMAND);

    expect(repository.findIndexablePublicIds).toHaveBeenCalledWith([
      "cancelled-public-id",
      "related-1",
    ]);
    expect(indexLifecycle.removeDuplicateIndexDocuments).toHaveBeenCalledWith([
      "cancelled-public-id",
    ]);
    expect(body).toEqual({
      confidence: "high",
      items: [
        {
          publicId: "related-1",
          title: "Solicitação de Automação em andamento",
          summary:
            "Solicitação em andamento da categoria Automação, registrada no período 2026-Q4.",
          category: "Automação",
          status: "Em andamento",
          period: "2026-Q4",
        },
      ],
    });
  });

  it("remove hits descartados também no POST e não remove os válidos", async () => {
    vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([
      hit("stale-1", 1000),
      hit("related-1", 1000),
    ]);
    vi.mocked(repository.findIndexablePublicIds).mockResolvedValue(new Set(["related-1"]));

    const body = await checkDuplicates(DEMAND);

    expect(indexLifecycle.removeDuplicateIndexDocuments).toHaveBeenCalledTimes(1);
    expect(indexLifecycle.removeDuplicateIndexDocuments).toHaveBeenCalledWith(["stale-1"]);
    expect(body.confidence).toBe("high");
    expect(body.items.map((item) => item.publicId)).toEqual(["related-1"]);
  });

  it("não consulta a projeção quando a busca não devolve hits", async () => {
    await expect(checkDuplicates(DEMAND)).resolves.toEqual({ confidence: "none", items: [] });
    await expect(findDuplicatesForRequest("42", DEMAND)).resolves.toEqual({
      confidence: "none",
      items: [],
    });

    expect(repository.findIndexablePublicIds).not.toHaveBeenCalled();
    expect(indexLifecycle.removeDuplicateIndexDocuments).not.toHaveBeenCalled();
  });

  it("limita a revalidação a 20 public_ids únicos", async () => {
    const hits = Array.from({ length: 22 }, (_, index) =>
      hit(`public-${index.toString().padStart(2, "0")}`, 1000),
    );
    vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue(hits);

    await checkDuplicates(DEMAND);

    expect(repository.findIndexablePublicIds).toHaveBeenCalledTimes(1);
    const revalidatedIds = vi.mocked(repository.findIndexablePublicIds).mock.calls[0]?.[0];
    expect(revalidatedIds).toHaveLength(20);
    expect(new Set(revalidatedIds).size).toBe(20);
  });

  it("falha na revalidação do Acompanhamento degrada para resposta vazia", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([hit("related-1", 1000)]);
    vi.mocked(repository.findIndexablePublicIds).mockRejectedValue(new Error("banco indisponível"));

    await expect(findDuplicatesForRequest("42", DEMAND)).resolves.toEqual({
      confidence: "none",
      items: [],
    });

    expect(indexLifecycle.removeDuplicateIndexDocuments).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith("[duplicates] projection revalidation failed");
  });

  it("falha na revalidação do Alerta degrada para resposta vazia", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([hit("related-1", 1000)]);
    vi.mocked(repository.findIndexablePublicIds).mockRejectedValue(new Error("banco indisponível"));

    await expect(checkDuplicates(DEMAND)).resolves.toEqual({
      confidence: "none",
      items: [],
    });

    expect(indexLifecycle.removeDuplicateIndexDocuments).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledOnce();
  });
});
