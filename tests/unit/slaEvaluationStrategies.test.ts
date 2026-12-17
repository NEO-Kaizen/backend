import { it, expect } from "vitest";
import {
  planejarAtualizacao,
  type Item,
  type Estrategias,
} from "../../src/modules/sla/slaEvaluationStrategies.ts";
const p: Estrategias = {
  antecedenciaEmMs: 20,
  prioridades: { atual: 30, seguinte: 20, externa: 10 },
  reconciliar: false,
  recursos: "ocioso",
};
const i: Item = {
  requestId: 1,
  solicitacao: "P",
  ciclo: "C",
  execucao: "E",
  prioridade: 1,
  politica: 2,
  tecnologia: "t",
  calendario: "j",
  revisaoDasEvidencias: "R",
  validoAte: 130,
  impactoGlobal: false,
  selecao: { agora: 100, horizonteEmMs: 30, expediente: [{ inicio: 110, fim: 150 }] },
  acionamento: { agora: 100, corte: 100, janelaDeConsolidacaoEmMs: 0, limiteDeEsperaEmMs: 50 },
  candidato: {
    solicitacao: "P",
    proximaTransicaoTemporal: 120,
    condicoesAtuais: ["a"],
    evidencia: "suficiente",
    elegibilidade: "elegivel",
  },
  previsao: { instante: 120, validaAte: 140, prova: "t1" },
  eventos: [],
};
const linha = {
  request_id: 1,
  ciclo_ref: "C",
  execucao_ref: "E",
  evaluation_id: "1",
  policy_version_id: 2,
  publicavel: true,
  knowledge_state: "determinado",
  instante_avaliacao: new Date(80),
  corte: new Date(80),
  reuso: planejarAtualizacao(i, p).condicoes.reuso!,
};
it("antecipa só em janela anterior, com jornada, horizonte e folga", () => {
  expect(planejarAtualizacao(i, p)).toMatchObject({
    antes: true,
    admitir: true,
    modalidade: "recalculo",
  });
  for (const selecao of [
    { ...i.selecao, expediente: [] },
    { ...i.selecao, horizonteEmMs: 10 },
    { ...i.selecao, expediente: [{ inicio: 90, fim: 150 }] },
    { ...i.selecao, expediente: [{ inicio: 110, fim: 120 }] },
  ])
    expect(planejarAtualizacao({ ...i, selecao }, p).admitir).toBe(false);
  expect(planejarAtualizacao(i, { ...p, recursos: "normal" }).admitir).toBe(false);
  expect(planejarAtualizacao(i, { ...p, antecedenciaEmMs: 9 }).admitir).toBe(false);
});
it("prioriza páginas e impacto externo sem confundir com elegibilidade", () => {
  for (const [visualizadas, proximaPagina, valor] of [
    [["P"], [], 30],
    [[], ["P"], 20],
    [[], [], 10],
  ] as const) {
    const x = {
      ...i,
      impactoGlobal: true,
      selecao: { ...i.selecao, pagina: { visualizadas, proximaPagina } },
    };
    expect(planejarAtualizacao(x, p).oferta.prioridade).toBe(valor);
    expect(
      planejarAtualizacao({ ...x, candidato: { ...x.candidato, elegibilidade: "suspensa" } }, p)
        .admitir,
    ).toBe(false);
  }
});
it("não reutiliza resultado incompatível, negativo ou vencido", () => {
  const x = { ...i, impactoGlobal: true };
  expect(planejarAtualizacao(x, p, linha).modalidade).toBe("transicao-prevista");
  for (const r of [
    { ...linha, policy_version_id: 3 },
    { ...linha, ciclo_ref: "D" },
    { ...linha, publicavel: false },
    { ...linha, corte: new Date(110) },
    { ...linha, reuso: { ...linha.reuso, validoAte: 90 } },
  ])
    expect(planejarAtualizacao(x, p, r).modalidade).toBe("recalculo");
  for (const y of [
    { ...x, tecnologia: "v2" },
    { ...x, calendario: "j2" },
    { ...x, revisaoDasEvidencias: "novo" },
  ])
    expect(planejarAtualizacao(y, p, linha).modalidade).toBe("recalculo");
});
it("reconcilia fora da página e invalida apenas o escopo do evento tardio", () => {
  const normal = { ...p, recursos: "normal" as const };
  expect(planejarAtualizacao(i, { ...normal, reconciliar: true }).residual).toBe(true);
  const fato = {
    identidade: "f",
    tipo: "status" as const,
    instante: 50,
    disponivelEm: 99,
    solicitacao: "P",
  };
  expect(planejarAtualizacao({ ...i, eventos: [fato] }, normal, linha)).toMatchObject({
    admitir: true,
    modalidade: "recalculo",
  });
  expect(
    planejarAtualizacao({ ...i, eventos: [{ ...fato, ciclo: "outro" }] }, normal, linha).admitir,
  ).toBe(false);
});
it("recusa parâmetros inválidos e previsão sem prova", () => {
  expect(() => planejarAtualizacao(i, { ...p, antecedenciaEmMs: -1 })).toThrow();
  expect(() =>
    planejarAtualizacao({ ...i, previsao: { instante: 120, validaAte: 140, prova: "" } }, p),
  ).toThrow();
});
