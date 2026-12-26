import { expect, it } from "vitest";
import type { Referencia } from "../../src/modules/sla/engine/contracts/foundation.ts";
import type {
  EntradaModo,
  LinhaDeGradeQualificada,
} from "../../src/modules/sla/engine/contracts/statusModeConsumption.ts";
import type {
  ConsultaStatus,
  LinhaStatus,
} from "../../src/modules/sla/engine/contracts/statusMetadata.ts";
import { resolverModoDeStatus } from "../../src/modules/sla/engine/domain/resolveStatusMode.ts";
import { interpretarStatus } from "../../src/modules/sla/engine/domain/interpretStatus.ts";
import { produzirEfeitos } from "../../src/modules/sla/engine/domain/temporalEffects.ts";
import { derivarIdentidadeDeExecucao } from "../../src/modules/sla/engine/domain/deriveExecutionIdentity.ts";
import { associarSuspensoes } from "../../src/modules/sla/engine/domain/associateExecutionSuspensions.ts";
import { subtrair } from "../../src/modules/sla/engine/domain/intervals.ts";

const ref = (asOf = 100, revisao = "r1"): Referencia => ({
  origem: "ensaio",
  revisao,
  asOf,
  precisao: "ms",
  fusoDeclarado: "UTC",
});
const janela = { inicio: 0, fim: 20 };

function linha(over: Partial<LinhaDeGradeQualificada> = {}): LinhaDeGradeQualificada {
  return {
    status: "A",
    nome: "A",
    core: false,
    modo: "consume",
    vigencia: janela,
    referencia: ref(),
    revisao: "G1",
    terminalidade: "nao-terminal",
    pausaOperacional: false,
    ...over,
  };
}
function entrada(grade: LinhaDeGradeQualificada[], over: Partial<EntradaModo> = {}): EntradaModo {
  return {
    status: "A",
    instante: 5,
    corte: ref(),
    referenciaDaGrade: "G1",
    completudeDaGrade: "comprovada",
    grade,
    ...over,
  };
}
function avaliar(x: EntradaModo) {
  const r = resolverModoDeStatus(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

it("MODE-01/02/03 consume, pause e wait são distintos e não criam execução", () => {
  for (const modo of ["consume", "pause", "wait"] as const) {
    const v = avaliar(entrada([linha({ modo })]));
    expect(v.conhecimento).toMatchObject({ estado: "determinado", valor: { modo } });
    expect(JSON.stringify(v)).not.toContain("execucao");
  }
});

it("MODE-04/05/06 encerramentos preservam as distinções", () => {
  const modos = ["close_cycle_wait", "close_cycle", "close_terminal"] as const;
  const vistos = modos.map((modo) => avaliar(entrada([linha({ modo })])).conhecimento);
  for (const [i, m] of modos.entries())
    expect(vistos[i]).toMatchObject({ estado: "determinado", valor: { modo: m } });
  expect(new Set(modos).size).toBe(3);
});

it("MODE-07/08 e MODE-09/10: nome, id e core não classificam", () => {
  const cinco = avaliar(entrada([linha({ status: "5", modo: "consume" })], { status: "5" }));
  const seis = avaliar(entrada([linha({ status: "6", modo: "consume" })], { status: "6" }));
  expect(cinco.conhecimento).toMatchObject({ valor: { modo: "consume" } });
  expect(seis.conhecimento).toMatchObject({ valor: { modo: "consume" } });
  const base = avaliar(entrada([linha({ modo: "pause" })]));
  const renomeada = avaliar(entrada([linha({ modo: "pause", nome: "Outro nome", core: true })]));
  expect(renomeada.conhecimento).toEqual(base.conhecimento);
});

it("MODE-11/12 Status customizado com ou sem classificação suficiente", () => {
  const suficiente = avaliar(entrada([linha({ status: "X", modo: "pause" })], { status: "X" }));
  expect(suficiente.conhecimento).toMatchObject({
    estado: "determinado",
    valor: { modo: "pause" },
  });
  const insuficiente = avaliar(entrada([], { status: "X", completudeDaGrade: "nao-demonstrada" }));
  expect(insuficiente.conhecimento.estado).toBe("insuficiente");
});

it("MODE-13/14 terminalidade desconhecida e is_paused=false com encerramento", () => {
  const v = avaliar(entrada([linha({ terminalidade: "desconhecida" })]));
  expect(v.conhecimento).toMatchObject({ valor: { terminalidade: "desconhecida" } });
  expect(v.limitacoes).toContain("terminalidade-nao-demonstrada");
  const encerramento = avaliar(
    entrada([linha({ modo: "close_terminal", pausaOperacional: false })]),
  );
  expect(encerramento.conhecimento).toMatchObject({ valor: { modo: "close_terminal" } });
  expect(
    encerramento.conhecimento.estado === "determinado" &&
      encerramento.conhecimento.valor.modo === "consume",
  ).toBe(false);
});

it("MODE-15 informação materialmente incompatível é divergência", () => {
  const v = avaliar(
    entrada([
      linha({ modo: "consume", terminalidade: "nao-terminal" }),
      linha({ modo: "pause", terminalidade: "nao-terminal" }),
    ]),
  );
  expect(v.conhecimento.estado).toBe("divergente");
});

it("MODE-16/17/18/19 vigência e referência histórica", () => {
  const historica = avaliar(
    entrada([linha({ revisao: "G1", modo: "pause" }), linha({ revisao: "G2", modo: "consume" })], {
      referenciaDaGrade: "G1",
    }),
  );
  expect(historica.conhecimento).toMatchObject({ valor: { modo: "pause", revisao: "G1" } });
  const indisponivel = avaliar(entrada([linha({ referencia: ref(200) })]));
  expect(indisponivel.conhecimento.estado).toBe("insuficiente");
  expect(indisponivel.limitacoes).toContain("referencia-indisponivel-no-corte");
  const foraDeVigencia = avaliar(entrada([linha({ vigencia: { inicio: 10, fim: 20 } })]));
  expect(foraDeVigencia.conhecimento).toEqual({ estado: "ausente", fonte: "grade" });
  const semCompletude = avaliar(
    entrada([linha({ vigencia: { inicio: 10, fim: 20 } })], {
      completudeDaGrade: "nao-demonstrada",
    }),
  );
  expect(semCompletude.conhecimento.estado).toBe("insuficiente");
  const vazioComprovado = avaliar(entrada([], { completudeDaGrade: "comprovada" }));
  expect(vazioComprovado.conhecimento).toEqual({ estado: "ausente", fonte: "grade" });
});

it("MODE-20/21/22/23 PA-01 e independência das causas", () => {
  const pausa = avaliar(entrada([linha({ modo: "pause" })]));
  expect(pausa.conhecimento).toMatchObject({ valor: { modo: "pause" } });
  // O componente não cria identidade: devolve a mesma entrada e nenhuma execução.
  expect(pausa.entrada).toEqual(entrada([linha({ modo: "pause" })]));
  expect(
    pausa.conhecimento.estado === "determinado" && "execucao" in pausa.conhecimento.valor,
  ).toBe(false);
});

it("MODE-24/25 determinismo por permutação e invalidade estrutural", () => {
  const linhas = [linha({ modo: "pause" }), linha({ modo: "pause", revisao: "G2" })];
  expect(avaliar(entrada([...linhas].reverse())).conhecimento).toEqual(
    avaliar(entrada(linhas)).conhecimento,
  );
  expect(resolverModoDeStatus(entrada([linha({ modo: "inexistente" as never })])).ok).toBe(false);
  expect(resolverModoDeStatus(entrada([linha()], { instante: 1.5 })).ok).toBe(false);
});

it("COOP 05 e 14: consume coopera com 05; pause entra nos efeitos de 14", () => {
  const linha05 = (over: Partial<LinhaStatus["conteudo"]> = {}): LinhaStatus => ({
    identidade: "l",
    referencia: ref(),
    conteudo: {
      status: "A",
      grade: "G",
      modoTemporal: "consume",
      etapa: "assignment",
      nextStageId: 2,
      inicio: { instante: 0, incluido: true },
      fim: { instante: 10, incluido: false },
      ...over,
    },
  });
  const consulta = (l: LinhaStatus): ConsultaStatus => ({
    corte: ref(),
    observacao: { identidade: "o", referencia: ref(), conteudo: { status: "A", instante: 5 } },
    catalogo: { estado: "presente", grade: "G", linhas: [l] },
  });
  const r05 = interpretarStatus(consulta(linha05()));
  expect(r05.ok && r05.valor.conhecimento.estado).toBe("determinado");
  const r05pausa = interpretarStatus(
    consulta(linha05({ modoTemporal: "pause", etapa: null, nextStageId: null })),
  );
  expect(r05pausa.ok && r05pausa.valor.conhecimento.estado).toBe("insuficiente");

  const modo = avaliar(entrada([linha({ modo: "pause" })]));
  if (modo.conhecimento.estado !== "determinado") throw new Error("modo");
  const efeitos = produzirEfeitos({
    janela: { inicio: 0, fim: 10 },
    corte: ref(),
    trechos: [
      {
        identidade: "t",
        intervalo: { inicio: 0, fim: 10 },
        status: "A",
        classificacao: { etapa: "assignment", contexto: "triage" },
        modo: modo.conhecimento.valor.modo,
        provas: ["t"],
      },
    ],
    suspensoes: [],
    coberturaDeSuspensoes: [{ inicio: 0, fim: 10 }],
  });
  if (!efeitos.ok) throw new Error(efeitos.motivo);
  expect(efeitos.valor.pausa).toEqual([{ inicio: 0, fim: 10 }]);
});

it("COM-03 MODE-22/23: pausa por Status e pausa manual cooperam sem dupla exclusão", () => {
  // 1. EXE-001 real: execução [0,10).
  const identidade = derivarIdentidadeDeExecucao({
    solicitacao: "S",
    corte: ref(100),
    coberturaDeAcontecimentos: "comprovada",
    acontecimentos: [
      { identidade: "c", tipo: "criacao", instante: 0, referencia: ref() },
      { identidade: "f", tipo: "encerramento", instante: 10, referencia: ref() },
    ],
  });
  if (!identidade.ok || identidade.valor.conhecimento !== "determinado") throw new Error("EXE-001");
  const execucao = identidade.valor.execucoes[0]!;

  // 2. MODE-001 real: pausa por Status [2,6).
  const pausa = avaliar(
    entrada([linha({ modo: "pause", vigencia: { inicio: 2, fim: 6 } })], { instante: 3 }),
  );
  if (pausa.conhecimento.estado !== "determinado") throw new Error("MODE");
  const modoDaPausa = pausa.conhecimento.valor.modo;
  expect(modoDaPausa).toBe("pause");
  const origemDaCausa = modoDaPausa === "pause" ? "status" : "outra";

  // 3. Suspensões qualificadas: Status [2,6) e manual [4,8).
  const sStatus = {
    identidade: "status-2",
    intervalo: { inicio: 2, fim: 6 },
    motivo: "Status",
    referencia: ref(),
    origem: origemDaCausa as "status",
  };
  const sManual = {
    identidade: "manual-4",
    intervalo: { inicio: 4, fim: 8 },
    motivo: "Terceiro",
    referencia: ref(),
    origem: "ledger-manual" as const,
  };
  const pertenca = {
    solicitacao: execucao.solicitacao,
    ciclo: execucao.ciclo,
    execucao: execucao.execucao,
    evidencia: ["E"] as [string, ...string[]],
  };

  // 4. EXE-002 real: associação das duas causas à mesma execução.
  const associacao = associarSuspensoes({
    execucao,
    corte: ref(100),
    coberturaDeSuspensoes: [{ inicio: 0, fim: 10 }],
    suspensoes: [
      { suspensao: sStatus, pertenca },
      { suspensao: sManual, pertenca },
    ],
  });
  if (!associacao.ok) throw new Error(associacao.motivo);
  expect(associacao.valor.composicao).toEqual([{ inicio: 2, fim: 8 }]);
  expect(associacao.valor.proveniencia.suspensoes).toEqual(["manual-4", "status-2"]);
  expect(associacao.valor.execucao).toEqual(execucao);

  // 5. FND-014 real: suspensão efetiva [2,8) e camadas.
  const efeitos = produzirEfeitos({
    janela: { inicio: 0, fim: 10 },
    corte: ref(100),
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
    suspensoes: [sStatus, sManual],
    coberturaDeSuspensoes: [{ inicio: 0, fim: 10 }],
  });
  if (!efeitos.ok) throw new Error(efeitos.motivo);
  expect(efeitos.valor.suspensao).toEqual([{ inicio: 2, fim: 8 }]);
  const durar = (js: readonly { inicio: number; fim: number }[]) =>
    js.reduce((total, j) => total + (j.fim - j.inicio), 0);
  expect(durar(efeitos.valor.suspensao)).toBe(6);
  const naoSuspensa = subtrair([{ inicio: 0, fim: 10 }], efeitos.valor.suspensao);
  if (!naoSuspensa.ok) throw new Error(naoSuspensa.motivo);
  expect(naoSuspensa.valor).toEqual([
    { inicio: 0, fim: 2 },
    { inicio: 8, fim: 10 },
  ]);
  expect(durar(naoSuspensa.valor)).toBe(4);
});
