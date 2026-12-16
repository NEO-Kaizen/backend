import { expect, it } from "vitest";
import type { Referencia } from "../../src/modules/sla/engine/contracts/foundation.ts";
import type { IdentidadeDeExecucao } from "../../src/modules/sla/engine/contracts/executionIdentity.ts";
import type {
  SuspensaoAssociavel,
  ReferenciaDePertenca,
} from "../../src/modules/sla/engine/contracts/executionSuspension.ts";
import type { SuspensaoQualificada } from "../../src/modules/sla/engine/contracts/temporalEffects.ts";
import { associarSuspensoes } from "../../src/modules/sla/engine/domain/associateExecutionSuspensions.ts";
import { derivarIdentidadeDeExecucao } from "../../src/modules/sla/engine/domain/deriveExecutionIdentity.ts";
import { produzirEfeitos } from "../../src/modules/sla/engine/domain/temporalEffects.ts";

const ref = (asOf = 100): Referencia => ({
  origem: "ensaio",
  revisao: "r1",
  asOf,
  precisao: "ms",
  fusoDeclarado: "UTC",
});
const exec = (over: Partial<IdentidadeDeExecucao> = {}): IdentidadeDeExecucao => ({
  solicitacao: "S",
  ciclo: "S:ciclo:c",
  execucao: "S:ciclo:c:execucao:c",
  obrigacao: null,
  inicio: 0,
  fim: 10,
  estado: "encerrada",
  proveniencia: ["c"],
  referencias: [ref()],
  ...over,
});
const susp = (
  id: string,
  i: number,
  f: number,
  over: Partial<SuspensaoQualificada> = {},
): SuspensaoQualificada => ({
  identidade: id,
  intervalo: { inicio: i, fim: f },
  motivo: "m" + id,
  referencia: ref(),
  origem: "ledger-manual",
  ...over,
});
const pert = (over: Partial<ReferenciaDePertenca> = {}): ReferenciaDePertenca => ({
  solicitacao: "S",
  ciclo: "S:ciclo:c",
  execucao: "S:ciclo:c:execucao:c",
  evidencia: ["E"],
  ...over,
});
const item = (s: SuspensaoQualificada, p?: ReferenciaDePertenca): SuspensaoAssociavel =>
  p ? { suspensao: s, pertenca: p } : { suspensao: s };

function avaliar(entrada: Parameters<typeof associarSuspensoes>[0]) {
  const r = associarSuspensoes(entrada);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}
const base = (
  suspensoes: SuspensaoAssociavel[],
  over: Partial<Parameters<typeof associarSuspensoes>[0]> = {},
) => ({
  execucao: exec(),
  corte: ref(),
  suspensoes,
  coberturaDeSuspensoes: [{ inicio: 0, fim: 10 }],
  ...over,
});

it("SUS-01 mesma execução qualificada é associada", () => {
  const v = avaliar(base([item(susp("a", 2, 4), pert())]));
  expect(v.associadas.map((x) => [x.identidade, x.intervalo])).toEqual([
    ["a", { inicio: 2, fim: 4 }],
  ]);
  expect(v.composicao).toEqual([{ inicio: 2, fim: 4 }]);
  expect(v.conhecimento).toBe("determinado");
});

it("SUS-02/03/04 outra solicitação, ciclo ou execução não pertencem", () => {
  const v = avaliar(
    base([
      item(susp("a", 2, 4), pert({ solicitacao: "T" })),
      item(susp("b", 2, 4), pert({ ciclo: "S:ciclo:r", execucao: "S:ciclo:r:execucao:r" })),
      item(susp("c", 2, 4), pert({ execucao: "S:ciclo:c:execucao:m" })),
    ]),
  );
  expect(v.naoPertencentes).toEqual(["a", "b", "c"]);
  expect(v.composicao).toEqual([]);
});

it("SUS-05 coincidência temporal sem evidência é insuficiência", () => {
  const v = avaliar(base([item(susp("a", 2, 4))]));
  expect(v.insuficientes).toEqual(["a"]);
  expect(v.associadas).toEqual([]);
  expect(v.conhecimento).toBe("insuficiente");
});

it("SUS-06 referências contraditórias são divergência", () => {
  const v = avaliar(base([item(susp("a", 2, 4, { ciclo: "C9" }), pert({ ciclo: "S:ciclo:c" }))]));
  expect(v.divergentes).toEqual(["a"]);
  expect(v.associadas).toEqual([]);
  expect(v.conhecimento).toBe("divergente");
});

it("SUS-07/08/15 pausa e retomada preservam identidade e histórico", () => {
  const v = avaliar(base([item(susp("a", 2, 3), pert()), item(susp("b", 3, 5), pert())]));
  expect(v.execucao).toEqual(exec());
  expect(v.composicao).toEqual([{ inicio: 2, fim: 5 }]);
  expect(v.proveniencia.suspensoes).toEqual(["a", "b"]);
  expect(v.associadas.map((x) => x.motivo)).toEqual(["ma", "mb"]);
});

it("SUS-09/10 reabertura e nova obrigação não herdam suspensões", () => {
  const reaberta = exec({
    ciclo: "S:ciclo:r",
    execucao: "S:ciclo:r:execucao:r",
    fim: undefined,
    estado: "aberta",
  });
  const v = avaliar(
    base([item(susp("a", 2, 4), pert({ ciclo: "S:ciclo:c", execucao: "S:ciclo:c:execucao:c" }))], {
      execucao: reaberta,
    }),
  );
  expect(v.naoPertencentes).toEqual(["a"]);
  expect(v.composicao).toEqual([]);
});

it("SUS-11/12/19/20 recorte, exterioridade, ausência sem cobertura e indisponibilidade", () => {
  const recortada = avaliar(
    base([item(susp("a", 2, 8), pert())], { execucao: exec({ inicio: 4, fim: 10 }) }),
  );
  expect(recortada.associadas[0]?.intervalo).toEqual({ inicio: 4, fim: 8 });
  expect(recortada.associadas[0]?.original).toEqual({ inicio: 2, fim: 8 });
  const exterior = avaliar(base([item(susp("x", 20, 30))]));
  expect(exterior.exteriores).toEqual(["x"]);
  expect(exterior.conhecimento).toBe("determinado");
  const semCobertura = avaliar(base([], { coberturaDeSuspensoes: [] }));
  expect(semCobertura.conhecimento).toBe("insuficiente");
  const comCobertura = avaliar(base([]));
  expect(comCobertura.conhecimento).toBe("determinado");
  expect(comCobertura.composicao).toEqual([]);
  const indisponivel = avaliar(base([item(susp("f", 2, 4, { referencia: ref(200) }), pert())]));
  expect(indisponivel.excluidas).toEqual(["f"]);
});

it("SUS-13/14 suspensão aberta: continuidade sustentada versus não sustentada", () => {
  const comContinuidade = avaliar(
    base([item(susp("a", 2, 10, { aberta: true, conhecidaAte: 6 }), pert())]),
  );
  expect(comContinuidade.associadas[0]?.intervalo).toEqual({ inicio: 2, fim: 6 });
  expect(comContinuidade.associadas[0]?.estado).toBe("vigente");
  const semContinuidade = avaliar(base([item(susp("b", 2, 10, { aberta: true }), pert())]));
  expect(semContinuidade.insuficientes).toEqual(["b"]);
  expect(semContinuidade.conhecimento).toBe("insuficiente");
});

it("SUS-16/17 sobreposição e causas remanescentes são compostas uma vez", () => {
  const v = avaliar(base([item(susp("a", 2, 5), pert()), item(susp("b", 4, 6), pert())]));
  expect(v.composicao).toEqual([{ inicio: 2, fim: 6 }]);
  const causas = avaliar(
    base([
      item(susp("a", 2, 4), pert()),
      item(susp("b", 3, 6, { aberta: true, conhecidaAte: 6 }), pert()),
    ]),
  );
  expect(causas.composicao).toEqual([{ inicio: 2, fim: 6 }]);
  expect(causas.proveniencia.suspensoes).toEqual(["a", "b"]);
});

it("SUS-21/22 determinismo e validação estrutural", () => {
  const itens = [item(susp("a", 2, 4), pert()), item(susp("b", 3, 5), pert())];
  const direto = avaliar(base(itens));
  const inverso = avaliar(base([...itens].reverse()));
  const ordenar = (v: typeof direto) =>
    [...v.associadas]
      .sort((x, y) => (x.identidade < y.identidade ? -1 : 1))
      .map((x) => [x.identidade, x.intervalo]);
  expect(ordenar(inverso)).toEqual(ordenar(direto));
  expect(inverso.composicao).toEqual(direto.composicao);
  expect(associarSuspensoes(base([], { execucao: exec({ inicio: 10, fim: 5 }) })).ok).toBe(false);
});

it("COOP EXE-001 → EXE-002 → FND-014 com resultados reais e oráculo literal", () => {
  const id = derivarIdentidadeDeExecucao({
    solicitacao: "S",
    corte: ref(100),
    coberturaDeAcontecimentos: "comprovada",
    acontecimentos: [
      { identidade: "c", tipo: "criacao", instante: 0, referencia: ref() },
      { identidade: "f", tipo: "encerramento", instante: 10, referencia: ref() },
    ],
  });
  if (!id.ok || id.valor.conhecimento !== "determinado") throw new Error("EXE-001");
  const execucao = id.valor.execucoes[0]!;
  expect(execucao.execucao).toBe("S:ciclo:c:execucao:c");

  const s1 = susp("s1", 2, 4);
  const s2 = susp("s2", 3, 6);
  const associacao = avaliar(
    base(
      [
        item(s1, pert({ execucao: execucao.execucao, ciclo: execucao.ciclo })),
        item(s2, pert({ execucao: "S:ciclo:c:execucao:outra" })),
      ],
      { execucao },
    ),
  );
  expect(associacao.associadas.map((x) => x.identidade)).toEqual(["s1"]);
  expect(associacao.naoPertencentes).toEqual(["s2"]);
  expect(associacao.composicao).toEqual([{ inicio: 2, fim: 4 }]);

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
    suspensoes: [s1],
    coberturaDeSuspensoes: [{ inicio: 0, fim: 10 }],
  });
  if (!efeitos.ok) throw new Error(efeitos.motivo);
  expect(efeitos.valor.suspensao).toEqual(associacao.composicao);
  expect(efeitos.valor.proveniencia.suspensoes).toEqual(["s1"]);
});
