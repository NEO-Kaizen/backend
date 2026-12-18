import { expect, it } from "vitest";
import { qualificarDisponibilizacao } from "../../src/modules/sla/engine/domain/qualifyEvaluationPublication.ts";
import type {
  ConsultaDeDisponibilizacao,
  ResultadoDisponibilizado,
} from "../../src/modules/sla/engine/contracts/evaluationPublication.ts";

const linha = (over: Partial<ResultadoDisponibilizado> = {}): ResultadoDisponibilizado => ({
  evaluationId: "11111111-1111-1111-1111-111111111111",
  solicitacao: "1",
  cicloRef: "C1",
  execucaoRef: "E1",
  policyVersionId: 2,
  knowledgeState: "determinado",
  publicavel: true,
  instanteAvaliacao: 100,
  corte: 90,
  supersededBy: null,
  consolidadoEm: null,
  proveniencia: ["PER-001:11111111-1111-1111-1111-111111111111"],
  ...over,
});
const consulta = (over: Partial<ConsultaDeDisponibilizacao> = {}): ConsultaDeDisponibilizacao => ({
  solicitacao: "1",
  instanteDaConsulta: 110,
  corteDaConsulta: 90,
  autorizado: true,
  custodia: "assigned",
  ...over,
});
const disp = (...ls: ResultadoDisponibilizado[]): ResultadoDisponibilizado[] => ls;
function avaliar(c: ConsultaDeDisponibilizacao, ls: ResultadoDisponibilizado[]) {
  const r = qualificarDisponibilizacao(c, ls);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

it("resultado oficial válido é disponibilizado como atual", () => {
  const v = avaliar(consulta(), disp(linha()));
  expect(v).toMatchObject({
    estado: "valido-atual",
    conhecimento: "determinado",
    avaliacao: { evaluationId: "11111111-1111-1111-1111-111111111111", execucaoRef: "E1" },
  });
  expect(v.proveniencia).toEqual(["PER-001:11111111-1111-1111-1111-111111111111"]);
});

it("resultado anterior ao corte da consulta é desatualizado, não atual", () => {
  const v = avaliar(consulta({ corteDaConsulta: 95 }), disp(linha({ corte: 80 })));
  expect(v.estado).toBe("desatualizado");
  expect(v.limitacoes).toContain("resultado-anterior-ao-corte-da-consulta");
});

it("insuficiência e não publicabilidade não viram resultado oficial", () => {
  for (const l of [
    linha({ knowledgeState: "insuficiente" }),
    linha({ publicavel: false }),
  ]) {
    const v = avaliar(consulta(), disp(l));
    expect(v.estado).toBe("insuficiente");
    expect(v.limitacoes).toContain("resultado-nao-publicavel");
  }
});

it("divergência é preservada e nunca publicada como válida", () => {
  const v = avaliar(consulta(), disp(linha({ knowledgeState: "divergente" })));
  expect(v.estado).toBe("divergente");
});

it("múltiplas avaliações correntes são divergentes", () => {
  const v = avaliar(
    consulta(),
    disp(linha(), linha({ evaluationId: "22222222-2222-2222-2222-222222222222" })),
  );
  expect(v.estado).toBe("divergente");
  expect(v.limitacoes).toContain("multiplas-avaliacoes-correntes");
});

it("inexistência e não autorização são estados distintos", () => {
  expect(avaliar(consulta(), []).estado).toBe("inexistente");
  const nao = avaliar(consulta({ autorizado: false }), disp(linha()));
  expect(nao).toMatchObject({ estado: "nao-autorizado", conhecimento: "ausente" });
  expect(nao.avaliacao).toBeUndefined();
});

it("histórico é preservado sem reclassificação retroativa", () => {
  const antiga = linha({
    evaluationId: "33333333-3333-3333-3333-333333333333",
    supersededBy: "11111111-1111-1111-1111-111111111111",
    instanteAvaliacao: 50,
    corte: 40,
  });
  const v = avaliar(consulta(), disp(antiga, linha()));
  expect(v.avaliacao?.evaluationId).toBe("11111111-1111-1111-1111-111111111111");
  expect(v.historico.map((x) => x.evaluationId)).toEqual([
    "11111111-1111-1111-1111-111111111111",
    "33333333-3333-3333-3333-333333333333",
  ]);
  expect(v.historico[1]?.supersededBy).toBe("11111111-1111-1111-1111-111111111111");
});

it("isolamento entre solicitações e execuções", () => {
  const outraSolicitacao = linha({
    solicitacao: "2",
    evaluationId: "44444444-4444-4444-4444-444444444444",
  });
  expect(avaliar(consulta(), disp(outraSolicitacao)).estado).toBe("inexistente");
  const outraExecucao = linha({
    execucaoRef: "E2",
    evaluationId: "55555555-5555-5555-5555-555555555555",
  });
  const porExecucao = avaliar(consulta({ execucaoRef: "E1" }), disp(linha(), outraExecucao));
  expect(porExecucao.avaliacao?.execucaoRef).toBe("E1");
});

it("a leitura não muta a coleção de entrada", () => {
  const ls = disp(linha());
  const copia = structuredClone(ls);
  avaliar(consulta(), ls);
  expect(ls).toEqual(copia);
});

it("corte posterior respeita prova vigente da mesma avaliação sem alterar o corte persistido", () => {
  const a = linha();
  for (const [evaluationId, validoAte, estado] of [
    [a.evaluationId, 110, "valido-atual"],
    ["outra", 120, "desatualizado"],
    [a.evaluationId, 109, "desatualizado"],
  ] as const) {
    const r = qualificarDisponibilizacao(consulta({ corteDaConsulta: 105 }), disp(a), {
      evaluationId,
      validoAte,
    });
    if (!r.ok) throw new Error(r.motivo);
    expect(r.valor.estado).toBe(estado);
    expect(r.valor.avaliacao?.corte).toBe(90);
  }
});
