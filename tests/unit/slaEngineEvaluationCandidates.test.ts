import { expect, it } from "vitest";
import type {
  EntradaSelecao,
  SolicitacaoParaProcessar,
} from "../../src/modules/sla/engine/contracts/evaluationCandidates.ts";
import { selecionarCandidaturas } from "../../src/modules/sla/engine/domain/selectEvaluationCandidates.ts";
import { produzirEfeitos } from "../../src/modules/sla/engine/domain/temporalEffects.ts";

const ref = (asOf = 10) => ({
  origem: "o",
  revisao: "r",
  asOf,
  precisao: "ms" as const,
  fusoDeclarado: "UTC",
});
const sol = (over: Partial<SolicitacaoParaProcessar> = {}): SolicitacaoParaProcessar => ({
  solicitacao: "P",
  proximaTransicaoTemporal: 5,
  condicoesAtuais: ["c1"],
  elegibilidade: "elegivel",
  evidencia: "suficiente",
  ...over,
});
const entrada = (over: Partial<EntradaSelecao> = {}): EntradaSelecao => ({
  parametros: { agora: 0, horizonteEmMs: 10 },
  solicitacoes: [sol()],
  avaliacoes: {},
  eventos: [],
  ...over,
});
function avaliar(x: EntradaSelecao) {
  const r = selecionarCandidaturas(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

it("marco temporal dentro do horizonte gera candidatura determinada", () => {
  const v = avaliar(entrada());
  expect(v.candidaturas).toHaveLength(1);
  expect(v.candidaturas[0]).toMatchObject({
    solicitacao: "P",
    motivo: "marco-temporal",
    classeDePrioridade: "temporal",
    instanteDeterminante: 5,
    conhecimento: "determinado",
  });
  expect(v.dentroDoExpediente).toBeNull();
});

it("previsão válida é aproveitada sem recálculo", () => {
  const v = avaliar(
    entrada({ avaliacoes: { P: { instanteDeAvaliacao: -1, validoAte: 10, condicoes: ["c1"] } } }),
  );
  expect(v.candidaturas[0]).toMatchObject({
    motivo: "marco-temporal",
    modalidade: "transicao-prevista",
  });
  expect(v.candidaturas[0]?.modalidade).not.toBe("recalculo");
});

it("evento modificador invalida a previsão", () => {
  const v = avaliar(
    entrada({
      avaliacoes: { P: { instanteDeAvaliacao: -1, validoAte: 10, condicoes: ["c1"] } },
      eventos: [{ identidade: "ev1", solicitacao: "P", instante: 1, tipo: "prioridade" }],
    }),
  );
  expect(v.candidaturas[0]).toMatchObject({
    motivo: "evento-modificador",
    classeDePrioridade: "invalidacao",
    instanteDeterminante: 1,
  });
});

it("fora do horizonte, sob demanda e próxima página", () => {
  expect(
    avaliar(entrada({ solicitacoes: [sol({ proximaTransicaoTemporal: 20 })] })).naoElegiveis,
  ).toEqual([{ solicitacao: "P", motivo: "fora-do-horizonte" }]);
  expect(
    avaliar(
      entrada({
        solicitacoes: [sol({ proximaTransicaoTemporal: 20 })],
        parametros: {
          agora: 0,
          horizonteEmMs: 10,
          pagina: { visualizadas: ["P"], proximaPagina: [] },
        },
      }),
    ).candidaturas[0]?.motivo,
  ).toBe("sobre-demanda");
  expect(
    avaliar(
      entrada({
        solicitacoes: [sol({ proximaTransicaoTemporal: 20 })],
        parametros: {
          agora: 0,
          horizonteEmMs: 10,
          pagina: { visualizadas: [], proximaPagina: ["P"] },
        },
      }),
    ).candidaturas[0]?.motivo,
  ).toBe("proxima-pagina");
});

it("impacto global: solicitação fora da página entra na seleção", () => {
  const v = avaliar(
    entrada({
      solicitacoes: [
        sol({ solicitacao: "P", proximaTransicaoTemporal: 20 }),
        sol({ solicitacao: "Q", proximaTransicaoTemporal: 5 }),
      ],
      parametros: {
        agora: 0,
        horizonteEmMs: 10,
        pagina: { visualizadas: ["P"], proximaPagina: [] },
      },
    }),
  );
  const q = v.candidaturas.find((c) => c.solicitacao === "Q");
  expect(q?.foraDaPagina).toBe(true);
  expect(v.candidaturas.find((c) => c.solicitacao === "P")?.classeDePrioridade).toBe("interativa");
});

it("condições suspensas ou não elegíveis não geram candidatura", () => {
  for (const elegibilidade of ["suspensa", "nao-elegivel"] as const) {
    const v = avaliar(entrada({ solicitacoes: [sol({ elegibilidade })] }));
    expect(v.candidaturas).toEqual([]);
    expect(v.naoElegiveis).toEqual([{ solicitacao: "P", motivo: "elegibilidade" }]);
  }
});

it("evidência insuficiente ou divergente gera reconciliação explícita", () => {
  const insuf = avaliar(
    entrada({
      solicitacoes: [sol({ evidencia: "insuficiente", proximaTransicaoTemporal: undefined })],
    }),
  );
  expect(insuf.candidaturas[0]).toMatchObject({
    motivo: "reconciliacao",
    conhecimento: "insuficiente",
  });
  expect(insuf.necessitaReconciliacao).toBe(true);
  const diverg = avaliar(entrada({ solicitacoes: [sol({ evidencia: "divergente" })] }));
  expect(diverg.candidaturas[0]).toMatchObject({
    motivo: "reconciliacao",
    conhecimento: "divergente",
  });
  expect(diverg.necessitaReconciliacao).toBe(true);
});

it("parâmetros inválidos são rejeitados", () => {
  expect(selecionarCandidaturas(entrada({ parametros: { agora: 0, horizonteEmMs: 0 } })).ok).toBe(
    false,
  );
  expect(
    selecionarCandidaturas(entrada({ parametros: { agora: 1.5, horizonteEmMs: 10 } })).ok,
  ).toBe(false);
});

it("determinismo e identidade independentes da ordem de entrada", () => {
  const a = avaliar(
    entrada({
      solicitacoes: [
        sol({ solicitacao: "P" }),
        sol({ solicitacao: "Q", proximaTransicaoTemporal: 3 }),
      ],
    }),
  );
  const b = avaliar(
    entrada({
      solicitacoes: [
        sol({ solicitacao: "Q", proximaTransicaoTemporal: 3 }),
        sol({ solicitacao: "P" }),
      ],
    }),
  );
  expect(b).toEqual(a);
  expect(a.candidaturas.map((c) => c.identidade)).toEqual(
    [...a.candidaturas.map((c) => c.identidade)].sort(
      (x, y) =>
        a.candidaturas.find((c) => c.identidade === x)!.instanteDeterminante -
          a.candidaturas.find((c) => c.identidade === y)!.instanteDeterminante || (x < y ? -1 : 1),
    ),
  );
});

it("coopera com componente certificado: fim de suspensão vira próximo marco", async () => {
  const efeitos = produzirEfeitos({
    janela: { inicio: 0, fim: 10 },
    corte: ref(),
    trechos: [
      {
        identidade: "t",
        intervalo: { inicio: 0, fim: 10 },
        status: "S",
        classificacao: { etapa: "assignment", contexto: "triage" },
        modo: "consume",
        provas: ["t"],
      },
    ],
    suspensoes: [
      {
        identidade: "s",
        intervalo: { inicio: 3, fim: 5 },
        motivo: "m",
        referencia: ref(),
        origem: "ledger-manual",
      },
    ],
    coberturaDeSuspensoes: [{ inicio: 0, fim: 10 }],
  });
  if (!efeitos.ok) throw new Error(efeitos.motivo);
  const proximo = efeitos.valor.suspensao[0]?.fim;
  expect(proximo).toBe(5);
  const v = avaliar(
    entrada({
      parametros: { agora: 3, horizonteEmMs: 5 },
      solicitacoes: [sol({ proximaTransicaoTemporal: proximo, condicoesAtuais: ["suspensao:s"] })],
    }),
  );
  expect(v.candidaturas[0]).toMatchObject({ motivo: "marco-temporal", instanteDeterminante: 5 });
});

it("duplo filtro: prioritária não é necessariamente elegível; sob demanda recupera resultado válido", () => {
  const v = avaliar(
    entrada({
      parametros: {
        agora: 0,
        horizonteEmMs: 10,
        pagina: { visualizadas: ["P"], proximaPagina: [] },
      },
      solicitacoes: [sol({ proximaTransicaoTemporal: 20 })],
      avaliacoes: { P: { instanteDeAvaliacao: -1, validoAte: 30, condicoes: ["c1"] } },
    }),
  );
  expect(v.candidaturas[0]).toMatchObject({
    modalidade: "recuperacao",
    motivo: "sobre-demanda",
    relevancia: "interativa",
    conhecimento: "determinado",
  });
  expect(v.candidaturas[0]?.identidade).not.toContain("recalculo");
});

it("transição prevista quando a previsão cobre o marco", () => {
  const v = avaliar(
    entrada({ avaliacoes: { P: { instanteDeAvaliacao: -1, validoAte: 10, condicoes: ["c1"] } } }),
  );
  expect(v.candidaturas[0]).toMatchObject({
    motivo: "marco-temporal",
    modalidade: "transicao-prevista",
  });
});

it("passar do tempo não invalida previsão válida; evento, horizonte ou evidência sim", () => {
  const base = { instanteDeAvaliacao: -1, validoAte: 500, condicoes: ["c1"] };
  expect(
    avaliar(
      entrada({
        parametros: { agora: 100, horizonteEmMs: 400 },
        solicitacoes: [sol({ proximaTransicaoTemporal: 600 })],
        avaliacoes: { P: { ...base, validoAte: 700 } },
      }),
    ).naoElegiveis,
  ).toEqual([{ solicitacao: "P", motivo: "previsao-valida" }]);
  expect(
    avaliar(
      entrada({
        parametros: { agora: 100, horizonteEmMs: 400 },
        avaliacoes: { P: base },
        eventos: [{ identidade: "e", solicitacao: "P", instante: 50, tipo: "status" }],
      }),
    ).candidaturas[0]?.motivo,
  ).toBe("evento-modificador");
  expect(
    avaliar(
      entrada({
        parametros: { agora: 100, horizonteEmMs: 400 },
        avaliacoes: { P: { ...base, validoAte: 120 } },
        solicitacoes: [sol({ proximaTransicaoTemporal: 150 })],
      }),
    ).candidaturas[0]?.modalidade,
  ).toBe("recalculo");
});

it("sem relevância não gera candidatura", () => {
  const v = avaliar(entrada({ solicitacoes: [sol({ proximaTransicaoTemporal: undefined })] }));
  expect(v.candidaturas).toEqual([]);
  expect(v.naoElegiveis).toEqual([{ solicitacao: "P", motivo: "sem-relevancia" }]);
});
