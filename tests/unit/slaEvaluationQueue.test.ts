import { expect, it } from "vitest";
import { planejarOferta, type Oferta } from "../../src/modules/sla/slaEvaluationQueue.ts";
const o: Oferta = {
  solicitacao: "P",
  requestId: 1,
  ciclo: "C",
  execucao: "E",
  prioridade: 1,
  selecao: { agora: 100, horizonteEmMs: 10, pagina: { visualizadas: ["P"], proximaPagina: [] } },
  acionamento: { agora: 100, corte: 100, janelaDeConsolidacaoEmMs: 0, limiteDeEsperaEmMs: 10 },
  candidato: {
    solicitacao: "P",
    condicoesAtuais: ["A"],
    evidencia: "suficiente",
    elegibilidade: "elegivel",
    proximaTransicaoTemporal: 150,
  },
  anterior: { instanteDeAvaliacao: 80, validoAte: 200, condicoes: ["A"] },
  eventos: [],
};
const fato = {
  tipo: "status",
  identidade: "x",
  solicitacao: "P",
  instante: 50,
  disponivelEm: 95,
  ciclo: "C",
  execucao: "E",
} as const;
it("distingue previsão, recuperação e validade vencida", () => {
  expect(planejarOferta(o)?.modalidade).toBe("recuperacao");
  expect(
    planejarOferta({ ...o, candidato: { ...o.candidato, proximaTransicaoTemporal: 105 } })
      ?.modalidade,
  ).toBe("transicao-prevista");
  expect(
    planejarOferta({ ...o, anterior: { instanteDeAvaliacao: 80, validoAte: 90, condicoes: ["A"] } })
      ?.modalidade,
  ).toBe("recalculo");
});
it("OPS-002 delimita solicitação, ciclo e execução antes de deduplicar", () => {
  const outros = [
    { ...fato, ciclo: "D" },
    { ...fato, execucao: "F" },
    { ...fato, solicitacao: "Q" },
  ];
  expect(planejarOferta({ ...o, eventos: outros })?.modalidade).toBe("recuperacao");
  expect(planejarOferta({ ...o, eventos: [...outros, fato, fato] })?.fontes).toEqual([
    { source_id: "evento:x", source: fato },
  ]);
});
it("OPS-002 invalida pela disponibilidade tardia dentro do corte", () => {
  expect(planejarOferta({ ...o, eventos: [fato] })?.modalidade).toBe("recalculo");
  expect(planejarOferta({ ...o, eventos: [{ ...fato, disponivelEm: 101 }] })?.modalidade).toBe(
    "recuperacao",
  );
  expect(planejarOferta({ ...o, eventos: [{ ...fato, disponivelEm: 60 }] })?.fontes).toHaveLength(
    2,
  );
});
it("recusa identidade divergente e prioridade inválida", () => {
  expect(() => planejarOferta({ ...o, eventos: [fato, { ...fato, instante: 20 }] })).toThrow(
    "divergente",
  );
  expect(() => planejarOferta({ ...o, prioridade: NaN })).toThrow("Escopo");
});
it("exige relevância, elegibilidade e evidência mesmo com evento modificador", () => {
  expect(planejarOferta({ ...o, selecao: { agora: 100, horizonteEmMs: 10 } })).toBeNull();
  expect(
    planejarOferta({
      ...o,
      eventos: [fato],
      candidato: { ...o.candidato, elegibilidade: "suspensa" },
    }),
  ).toBeNull();
  expect(
    planejarOferta({
      ...o,
      eventos: [fato],
      candidato: { ...o.candidato, evidencia: "insuficiente" },
    }),
  ).toBeNull();
});
