import { expect, it } from "vitest";
import type {
  AlteracaoDisponibilizada,
  EntradaComunicacao,
} from "../../src/modules/sla/engine/contracts/evaluationChangeCommunication.ts";
import { consolidarComunicacao } from "../../src/modules/sla/engine/domain/consolidateChangeCommunication.ts";

const alt = (over: Partial<AlteracaoDisponibilizada> = {}): AlteracaoDisponibilizada => ({
  identidade: "a1",
  solicitacao: "S1",
  versao: "v1",
  referencia: "r1",
  instante: 0,
  impacto: "composicao",
  global: false,
  pagina: "pg1",
  autorizada: true,
  custodia: "c",
  ...over,
});
const params = (over = {}) => ({ agora: 100_000, janelaDeConsolidacaoEmMs: 60_000, ...over });
const entrada = (
  alteracoes: AlteracaoDisponibilizada[],
  over: Record<string, unknown> = {},
): EntradaComunicacao => ({
  parametros: params(),
  alteracoes,
  escopo: { solicitacoes: ["S1", "S2"], pagina: "pg1" },
  ...over,
});
function avaliar(x: EntradaComunicacao) {
  const r = consolidarComunicacao(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

it("consolida acontecimentos distintos contando solicitações e preservando identidades", () => {
  const v = avaliar(
    entrada([
      alt({ identidade: "a1", instante: 0, solicitacao: "S1" }),
      alt({ identidade: "a2", instante: 10, solicitacao: "S2", versao: "v2", referencia: "r2" }),
      alt({ identidade: "a3", instante: 20, solicitacao: "S1" }),
    ]),
  );
  expect(v.comunicacoes).toHaveLength(1);
  expect(v.comunicacoes[0]).toMatchObject({
    janela: { inicio: 0, fim: 60_000 },
    solicitacoes: ["S1", "S2"],
    quantidadeDeSolicitacoes: 2,
    alteracoes: ["a1", "a2", "a3"],
    versoes: ["v1", "v2"],
    referencias: ["r1", "r2"],
  });
});

it("deduplica acontecimentos repetidos", () => {
  const v = avaliar(entrada([alt({ identidade: "a1" }), alt({ identidade: "a1", instante: 10 })]));
  expect(v.ignoradas).toEqual([{ identidade: "a1", motivo: "duplicada" }]);
  expect(v.comunicacoes[0]?.alteracoes).toEqual(["a1"]);
});

it("a janela não reinicia sob acontecimentos contínuos", () => {
  const v = avaliar(
    entrada([
      alt({ identidade: "a1", instante: 0 }),
      alt({ identidade: "a2", instante: 59_000 }),
      alt({ identidade: "a3", instante: 61_000 }),
    ]),
  );
  expect(v.comunicacoes.map((c) => [c.janela.inicio, c.alteracoes])).toEqual([
    [0, ["a1", "a2"]],
    [61_000, ["a3"]],
  ]);
});

it("impacto global independe da página; alteração local de outra página é ignorada", () => {
  const v = avaliar(
    entrada([
      alt({ identidade: "g", global: true, pagina: "outra" }),
      alt({ identidade: "l", global: false, pagina: "outra" }),
    ]),
  );
  expect(v.comunicacoes[0]?.alteracoes).toEqual(["g"]);
  expect(v.ignoradas).toEqual([{ identidade: "l", motivo: "fora-do-escopo" }]);
});

it("isolamento por autorização, custódia e escopo", () => {
  const v = avaliar(
    entrada([
      alt({ identidade: "x", autorizada: false }),
      alt({ identidade: "y", custodia: null }),
      alt({ identidade: "z", solicitacao: "S3" }),
    ]),
  );
  expect(v.ignoradas.map((x) => x.motivo)).toEqual([
    "nao-autorizada",
    "nao-autorizada",
    "fora-do-escopo",
  ]);
  expect(v.comunicacoes).toEqual([]);
});

it("alteraçãos concorrentes preservadas e resultado determinístico sob permutação", () => {
  const lista = [
    alt({ identidade: "a1", instante: 0 }),
    alt({ identidade: "a2", instante: 5, solicitacao: "S2" }),
  ];
  expect(avaliar(entrada(lista))).toEqual(avaliar(entrada([...lista].reverse())));
});

it("idempotência, última sincronização e disponibilizada ≠ sincronizada", () => {
  const x = entrada(
    [alt({ identidade: "a1", instante: 0 }), alt({ identidade: "a2", instante: 20 })],
    { ultimaSincronizacao: 15 },
  );
  const v = avaliar(x);
  expect(v.comunicacoes[0]?.alteracoes).toEqual(["a2"]);
  expect(v.ignoradas).toEqual([{ identidade: "a1", motivo: "ja-sincronizada" }]);
  expect(avaliar(x)).toEqual(v);
  expect(v.comunicacoes[0]?.sincronizada).toBe(false);
  expect(v.comunicacoes[0]?.disponibilizada).toBe(true);
});

it("parâmetros inválidos são rejeitados", () => {
  expect(
    consolidarComunicacao(entrada([], { parametros: params({ janelaDeConsolidacaoEmMs: 0 }) })).ok,
  ).toBe(false);
  expect(consolidarComunicacao(entrada([], { parametros: params({ agora: 1.5 }) })).ok).toBe(false);
});
