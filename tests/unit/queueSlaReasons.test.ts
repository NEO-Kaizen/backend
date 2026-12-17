import { describe, expect, it } from "vitest";
import { classifySlaReason, composeSlaReasons } from "../../src/modules/queue/queueSlaReasons.ts";

describe("motivos de SLA indeterminado", () => {
  it("não presume causa quando não há avaliação", () => {
    expect(composeSlaReasons({ priorityId: null })).toMatchObject([{ code: "sem-prioridade" }]);
    expect(composeSlaReasons({ priorityId: 3 })).toMatchObject([{ code: "sem-avaliacao" }]);
  });

  it("informa avaliação concluída aguardando publicação", () => {
    expect(
      composeSlaReasons({
        priorityId: 3,
        evaluation: {
          knowledgeState: "determinado",
          publicavel: true,
          payload: { conhecimento: { estado: "determinado" } },
          stage: "assignment",
          policyVersionId: 1,
        },
      }),
    ).toEqual([
      {
        code: "aguardando-publicacao",
        label: expect.any(String),
        stage: "assignment",
        policyVersion: "1",
      },
    ]);
  });

  it("traduz múltiplas lacunas persistidas, deduplicando equivalentes", () => {
    const motivos = composeSlaReasons({
      priorityId: 1,
      evaluation: {
        knowledgeState: "insuficiente",
        publicavel: false,
        payload: {
          conhecimento: {
            estado: "insuficiente",
            lacunas: [
              "sem versão demonstrada na criação",
              "cobertura ou autoridade externa insuficiente",
              "cobertura ou autoridade externa insuficiente",
            ],
          },
          limitacoes: ["matriz-aplicada", "configuração"],
        },
      },
    });
    expect(motivos.map((m) => m.code)).toEqual([
      "politica-inaplicavel",
      "informacao-insuficiente",
      "configuracao-incompleta",
    ]);
  });

  it("usa motivo genérico honesto quando a mensagem não é reconhecida", () => {
    expect(
      composeSlaReasons({
        priorityId: 1,
        evaluation: {
          knowledgeState: "divergente",
          publicavel: false,
          payload: { conhecimento: { estado: "divergente" }, limitacoes: ["algo-novo"] },
        },
      }),
    ).toMatchObject([{ code: "nao-classificado" }]);
    expect(classifySlaReason("mensagem desconhecida")).toBeNull();
  });

  it("não considera a limitação de matriz aplicada como motivo", () => {
    expect(
      composeSlaReasons({
        priorityId: 1,
        evaluation: {
          knowledgeState: "insuficiente",
          publicavel: false,
          payload: { limitacoes: ["matriz-aplicada"] },
        },
      }),
    ).toMatchObject([{ code: "nao-classificado" }]);
  });
});
