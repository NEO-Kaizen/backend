import type { SolicitacaoParaProcessar } from "../../src/modules/sla/engine/contracts/evaluationCandidates.ts";
import { expect, it } from "vitest";
import type {
  EntradaAcionamento,
  EventoOperacional,
} from "../../src/modules/sla/engine/contracts/evaluationTriggers.ts";
import { selecionarCandidaturas } from "../../src/modules/sla/engine/domain/selectEvaluationCandidates.ts";
import { qualificarAcionamentos } from "../../src/modules/sla/engine/domain/qualifyEvaluationTriggers.ts";

const sol = (over: Partial<SolicitacaoParaProcessar> = {}): SolicitacaoParaProcessar => ({
  solicitacao: "P",
  proximaTransicaoTemporal: 5,
  condicoesAtuais: ["c1"],
  elegibilidade: "elegivel",
  evidencia: "suficiente",
  ...over,
});
function selecao(
  solicitacoes: ReturnType<typeof sol>[],
  parametros: Record<string, unknown> = { agora: 0, horizonteEmMs: 10 },
) {
  const r = selecionarCandidaturas({
    parametros,
    solicitacoes,
    avaliacoes: {},
    eventos: [],
  } as never);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}
const ev = (over: Partial<EventoOperacional> = {}): EventoOperacional => ({
  identidade: "e1",
  solicitacao: "P",
  instante: 1,
  tipo: "status",
  ...over,
});
const entrada = (
  eventos: EventoOperacional[],
  sel = selecao([sol()]),
  over: Partial<EntradaAcionamento> = {},
): EntradaAcionamento => ({
  parametros: { agora: 0, corte: 100, janelaDeConsolidacaoEmMs: 10, limiteDeEsperaEmMs: 20 },
  eventos,
  selecao: sel,
  ...over,
});
function avaliar(x: EntradaAcionamento) {
  const r = qualificarAcionamentos(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

it("acontecimento relevante gera acionamento com fato preservado", () => {
  const v = avaliar(entrada([ev()]));
  expect(v.acionamentos).toHaveLength(1);
  expect(v.acionamentos[0]).toMatchObject({
    solicitacao: "P",
    eventos: ["e1"],
    modalidade: "recalculo",
    conhecimento: "determinado",
  });
  expect(v.acionamentos[0]?.motivos).toContain("consumo");
});

it("acontecimento irrelevante não aciona, mas não elimina a candidatura temporal", () => {
  const v = avaliar(entrada([ev({ tipo: "irrelevante" })]));
  expect(v.naoAcionados).toEqual([{ evento: "e1", motivo: "irrelevante" }]);
  expect(v.acionamentos).toHaveLength(1);
  expect(v.acionamentos[0]?.eventos).toEqual([]);
});

it("acontecimento indisponível no corte é excluído do acionamento", () => {
  const v = avaliar(entrada([ev({ disponivelEm: 200 })]));
  expect(v.naoAcionados).toEqual([{ evento: "e1", motivo: "indisponivel" }]);
});

it("deduplicação do mesmo acontecimento e consolidação de acontecimentos distintos", () => {
  const repetido = avaliar(entrada([ev(), ev()]));
  expect(repetido.acionamentos[0]?.eventos).toEqual(["e1"]);
  const distintos = avaliar(entrada([ev({ identidade: "e2", instante: 3 }), ev()]));
  expect(distintos.acionamentos).toHaveLength(1);
  expect(distintos.acionamentos[0]).toMatchObject({
    eventos: ["e1", "e2"],
    consolidado: true,
    instanteDeterminante: 1,
  });
});

it("isolamento entre solicitações", () => {
  const sel = selecao([sol(), sol({ solicitacao: "Q" })]);
  const v = avaliar(entrada([ev(), ev({ identidade: "q1", solicitacao: "Q" })], sel));
  expect(v.acionamentos.map((a) => a.solicitacao).sort()).toEqual(["P", "Q"]);
});

it("evento modificador posterior impede reutilização de previsão", () => {
  const selR = selecionarCandidaturas({
    parametros: { agora: 0, horizonteEmMs: 10, pagina: { visualizadas: ["P"], proximaPagina: [] } },
    solicitacoes: [sol({ proximaTransicaoTemporal: 20 })],
    avaliacoes: { P: { instanteDeAvaliacao: -1, validoAte: 30, condicoes: ["c1"] } },
    eventos: [],
  });
  if (!selR.ok) throw new Error(selR.motivo);
  const sel = selR.valor;
  expect(sel.candidaturas[0]?.modalidade).toBe("recuperacao");
  const v = avaliar(
    entrada([ev({ instante: 1 })], sel, { avaliacoes: { P: { instanteDeAvaliacao: 0 } } }),
  );
  expect(v.acionamentos[0]?.modalidade).toBe("recalculo");
});

it("alteração de política fora da aplicabilidade não invalida agora", () => {
  const v = avaliar(entrada([ev({ tipo: "politica", aplicavelEm: 50 })]));
  expect(v.naoAcionados).toEqual([{ evento: "e1", motivo: "fora-de-aplicabilidade" }]);
});

it("insuficiência e divergência preservadas na qualificação do acionamento", () => {
  const sel = selecao([sol({ evidencia: "divergente" })]);
  const v = avaliar(entrada([], sel));
  expect(v.acionamentos[0]?.conhecimento).toBe("divergente");
  expect(v.necessitaReconciliacao).toBe(true);
  const sel2 = selecao([sol({ evidencia: "insuficiente" })]);
  expect(avaliar(entrada([], sel2)).acionamentos[0]?.conhecimento).toBe("insuficiente");
});
