import { expect, it } from "vitest";
import type {
  EntradaCoordenacao,
  TrabalhoDeAvaliacao,
} from "../../src/modules/sla/engine/contracts/evaluationCoordination.ts";
import { coordenarTrabalho } from "../../src/modules/sla/engine/domain/coordinateEvaluationWork.ts";

const trabalho = (over: Partial<TrabalhoDeAvaliacao> = {}): TrabalhoDeAvaliacao => ({
  identidade: "t1",
  solicitacao: "P",
  prioridade: 1,
  interativo: false,
  enfileiradoEm: 0,
  corteDasEvidencias: 10,
  estado: "pendente",
  modalidade: "recalculo",
  conhecimento: "determinado",
  ...over,
});
const parametros = (over = {}) => ({
  agora: 0,
  maxConcorrencia: 2,
  tamanhoDoLote: 10,
  intervaloEntreLotesEmMs: 5,
  esperaMaximaEmMs: 100,
  reservaInterativa: 1,
  ...over,
});
const entrada = (
  trabalhos: TrabalhoDeAvaliacao[],
  over: Record<string, unknown> = {},
): EntradaCoordenacao => ({ parametros: parametros(), trabalhos, eventosTardios: [], ...over });
function avaliar(x: EntradaCoordenacao) {
  const r = coordenarTrabalho(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

it("prioridade efetiva com herança define a ordem", () => {
  const v = avaliar(
    entrada([
      trabalho({ identidade: "a", prioridade: 1, prioridadeHerdada: 5 }),
      trabalho({ identidade: "b", prioridade: 3 }),
    ]),
  );
  expect(v.selecionados.map((x) => [x.identidade, x.prioridadeEfetiva])).toEqual([
    ["a", 5],
    ["b", 3],
  ]);
});

it("concorrência limitada e esgotada", () => {
  const v = avaliar(
    entrada(
      [trabalho({ identidade: "run", estado: "em-execucao" }), trabalho({ identidade: "p" })],
      { parametros: parametros({ maxConcorrencia: 1 }) },
    ),
  );
  expect(v.selecionados).toEqual([]);
  expect(v.limitacoes).toContain("concorrencia-esgotada");
});

it("tamanho do lote limita a seleção", () => {
  const v = avaliar(
    entrada(
      [trabalho({ identidade: "a", prioridade: 2 }), trabalho({ identidade: "b", prioridade: 1 })],
      { parametros: parametros({ tamanhoDoLote: 1 }) },
    ),
  );
  expect(v.selecionados.map((x) => x.identidade)).toEqual(["a"]);
  expect(v.adiados).toEqual(["b"]);
});

it("deduplicação entre pendente e em execução", () => {
  const v = avaliar(
    entrada([trabalho({ identidade: "x", estado: "em-execucao" }), trabalho({ identidade: "x" })]),
  );
  expect(v.deduplicados).toEqual(["x"]);
  expect(v.selecionados.map((x) => x.identidade)).not.toContain("x");
});

it("reserva interativa protege operações interativas", () => {
  const v = avaliar(
    entrada(
      [
        trabalho({ identidade: "n1", prioridade: 10 }),
        trabalho({ identidade: "n2", prioridade: 9 }),
        trabalho({ identidade: "i1", interativo: true, prioridade: 1 }),
      ],
      { parametros: parametros({ maxConcorrencia: 2, reservaInterativa: 1 }) },
    ),
  );
  expect(v.selecionados.map((x) => x.identidade)).toContain("i1");
  expect(v.selecionados.filter((x) => !x.interativo)).toHaveLength(1);
});

it("espera máxima promove trabalho antigo", () => {
  const v = avaliar(
    entrada(
      [
        trabalho({ identidade: "novo", prioridade: 10, enfileiradoEm: 150 }),
        trabalho({ identidade: "antigo", prioridade: 1, enfileiradoEm: 0 }),
      ],
      { parametros: parametros({ agora: 200, esperaMaximaEmMs: 100 }) },
    ),
  );
  expect(v.selecionados[0]?.identidade).toBe("antigo");
  expect(v.selecionados[0]?.promovidoPorEspera).toBe(true);
});

it("acontecimento tardio invalida sem perder o trabalho", () => {
  const v = avaliar(
    entrada([trabalho({ identidade: "x", corteDasEvidencias: 10 })], {
      eventosTardios: [{ identidade: "e", ocorrencia: 5, disponibilidade: 20, solicitacao: "P" }],
    }),
  );
  expect(v.invalidados).toEqual(["x"]);
  expect(v.selecionados.map((x) => x.identidade)).not.toContain("x");
  expect(v.adiados).not.toContain("x");
});

it("recuperação de trabalho interrompido", () => {
  const v = avaliar(entrada([trabalho({ identidade: "r", estado: "interrompido" })]));
  expect(v.recuperaveis).toEqual(["r"]);
  expect(v.selecionados[0]?.motivo).toBe("recuperacao");
});

it("parâmetros inválidos são rejeitados", () => {
  expect(
    coordenarTrabalho(entrada([], { parametros: parametros({ maxConcorrencia: 0 }) })).ok,
  ).toBe(false);
  expect(coordenarTrabalho(entrada([], { parametros: parametros({ agora: 1.5 }) })).ok).toBe(false);
});

it("determinismo sob permutação", () => {
  const a = trabalho({ identidade: "a", prioridade: 2 });
  const b = trabalho({ identidade: "b", prioridade: 2 });
  expect(avaliar(entrada([a, b]))).toEqual(avaliar(entrada([b, a])));
});
