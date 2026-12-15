import { expect, it } from "vitest";
import type { LinhaDeAvaliacao } from "../../src/modules/sla/slaEvaluation.repository.ts";
import {
  qualificarDisponibilizacao,
  deLinhaPersistida,
} from "../../src/modules/sla/engine/domain/qualifyEvaluationPublication.ts";
import type {
  ConsultaDeDisponibilizacao,
  ResultadoDisponibilizado,
} from "../../src/modules/sla/engine/contracts/evaluationPublication.ts";

const linha = (over: Partial<LinhaDeAvaliacao> = {}): LinhaDeAvaliacao => ({
  evaluation_id: "11111111-1111-1111-1111-111111111111",
  request_id: 1,
  ciclo_ref: "C1",
  execucao_ref: "E1",
  policy_version_id: 2,
  priority_id: 2,
  stage_key: "assignment",
  context: "assignment_triage",
  target_ms: "28800000",
  consumed_ms: "18000000",
  balance_ms: "10800000",
  percentual: "62.5",
  classification: "cumprido",
  knowledge_state: "determinado",
  publicavel: true,
  instante_avaliacao: new Date(100),
  corte: new Date(90),
  proveniencia: { componentes: ["FND-015", "FND-016"] },
  payload: null,
  computed_at: new Date(100),
  superseded_by: null,
  consolidado_em: null,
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
const disp = (...ls: LinhaDeAvaliacao[]): ResultadoDisponibilizado[] =>
  ls.map((l) => deLinhaPersistida(l)!).filter(Boolean);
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
  const v = avaliar(consulta({ corteDaConsulta: 95 }), disp(linha({ corte: new Date(80) })));
  expect(v.estado).toBe("desatualizado");
  expect(v.limitacoes).toContain("resultado-anterior-ao-corte-da-consulta");
});

it("insuficiência e não publicabilidade não viram resultado oficial", () => {
  for (const l of [linha({ knowledge_state: "insuficiente" }), linha({ publicavel: false })]) {
    const v = avaliar(consulta(), disp(l));
    expect(v.estado).toBe("insuficiente");
    expect(v.limitacoes).toContain("resultado-nao-publicavel");
  }
});

it("divergência é preservada e nunca publicada como válida", () => {
  const v = avaliar(consulta(), disp(linha({ knowledge_state: "divergente" })));
  expect(v.estado).toBe("divergente");
});

it("múltiplas avaliações correntes são divergentes", () => {
  const v = avaliar(
    consulta(),
    disp(linha(), linha({ evaluation_id: "22222222-2222-2222-2222-222222222222" })),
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
    evaluation_id: "33333333-3333-3333-3333-333333333333",
    superseded_by: "11111111-1111-1111-1111-111111111111",
    instante_avaliacao: new Date(50),
    corte: new Date(40),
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
    request_id: 2,
    evaluation_id: "44444444-4444-4444-4444-444444444444",
  });
  expect(avaliar(consulta(), disp(outraSolicitacao)).estado).toBe("inexistente");
  const outraExecucao = linha({
    execucao_ref: "E2",
    evaluation_id: "55555555-5555-5555-5555-555555555555",
  });
  const porExecucao = avaliar(consulta({ execucaoRef: "E1" }), disp(linha(), outraExecucao));
  expect(porExecucao.avaliacao?.execucaoRef).toBe("E1");
});

it("projeção de PER-001 preserva identidade e rejeita datas inválidas", () => {
  const p = deLinhaPersistida(linha());
  expect(p).toMatchObject({
    evaluationId: "11111111-1111-1111-1111-111111111111",
    execucaoRef: "E1",
    policyVersionId: 2,
    knowledgeState: "determinado",
    publicavel: true,
    instanteAvaliacao: 100,
    corte: 90,
  });
  expect(deLinhaPersistida(linha({ corte: "invalida" as never }))).toBeUndefined();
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
    [a.evaluation_id, 110, "valido-atual"],
    ["outra", 120, "desatualizado"],
    [a.evaluation_id, 109, "desatualizado"],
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
