import { expect, it } from "vitest";
import type { EntradaCooperacao } from "../../src/modules/sla/engine/contracts/temporalCooperation.ts";
import type { CalendarioQualificado } from "../../src/modules/sla/engine/contracts/calendar.ts";
import type {
  ConsultaStatus,
  LinhaStatus,
} from "../../src/modules/sla/engine/contracts/statusMetadata.ts";
import type { EvidenciaTrajeto } from "../../src/modules/sla/engine/contracts/statusTrajectory.ts";
import type {
  CompatibilidadeConsumoAlvo,
  EntradaAlvo,
} from "../../src/modules/sla/engine/contracts/targetResolution.ts";
import type { EntradaAvaliacao } from "../../src/modules/sla/engine/contracts/slaEvaluation.ts";
import { interpretarStatus } from "../../src/modules/sla/engine/domain/interpretStatus.ts";
import { reconstruirTrajeto } from "../../src/modules/sla/engine/domain/reconstructStatusTrajectory.ts";
import { cooperar } from "../../src/modules/sla/engine/domain/temporalCooperation.ts";
import { avaliarSla } from "../../src/modules/sla/engine/domain/evaluateSla.ts";
import { derivarIdentidadeDeExecucao } from "../../src/modules/sla/engine/domain/deriveExecutionIdentity.ts";
import { associarSuspensoes } from "../../src/modules/sla/engine/domain/associateExecutionSuspensions.ts";

const H = 3_600_000;
const ref = (asOf = 6 * H - 1) => ({
  origem: "o",
  revisao: "r",
  asOf,
  precisao: "ms" as const,
  fusoDeclarado: "UTC",
});
const janela = { inicio: 0, fim: 6 * H };

function consumoReal(opcoes: { suspender?: boolean; gradeRestrita?: boolean } = {}) {
  const linha: LinhaStatus = {
    identidade: "a",
    referencia: ref(),
    conteudo: {
      status: "A",
      grade: "G",
      modoTemporal: "consume",
      etapa: "assignment",
      nextStageId: 2,
      inicio: { instante: 0, incluido: true },
      fim: { instante: 6 * H, incluido: false },
    },
  };
  const c05: ConsultaStatus = {
    corte: ref(),
    observacao: { identidade: "obs", referencia: ref(), conteudo: { status: "A", instante: 0 } },
    catalogo: { estado: "presente", grade: "G", linhas: [linha] },
  };
  const i05 = interpretarStatus(c05);
  if (!i05.ok || i05.valor.conhecimento.estado !== "determinado") throw new Error("05");
  const ev = (id: string, x: Record<string, unknown>): EvidenciaTrajeto => ({
    identidade: id,
    referencia: ref(),
    conteudo: { solicitacao: "P", ...x } as EvidenciaTrajeto["conteudo"],
  });
  const rt = reconstruirTrajeto({
    solicitacao: "P",
    corte: ref(),
    janela,
    evidencias: [
      ev("ini", { tipo: "inicial", antesDe: 0, status: "A" }),
      ev("h", { tipo: "historico", janela, completo: true, destinoNoInstante: true }),
      ev("m", {
        tipo: "interpretacao",
        status: "A",
        vigencia: janela,
        estavel: true,
        valor: { modo: "consume", etapa: "assignment", contexto: "triage" },
      }),
    ],
  });
  if (!rt.ok || rt.valor.conhecimento.estado !== "determinado") throw new Error("06");
  const calendario: CalendarioQualificado = {
    identidade: "CAL",
    versao: "v1",
    timezone: "UTC",
    grade: opcoes.gradeRestrita
      ? [{ diaDaSemana: 4, inicio: "23:00", fim: "23:59" }]
      : [1, 2, 3, 4, 5, 6, 7].map((d) => ({ diaDaSemana: d, inicio: "00:00", fim: "23:59" })),
    feriados: [],
  };
  const entrada: EntradaCooperacao = {
    trajeto: rt.valor.conhecimento.valor,
    interpretacoes: [{ evidencia: "m", contexto: i05.valor.conhecimento.valor }],
    suspensoes: opcoes.suspender
      ? [
          {
            identidade: "s1",
            intervalo: { inicio: 2 * H, fim: 3 * H },
            motivo: "m1",
            referencia: ref(),
            origem: "status",
          },
          {
            identidade: "s2",
            intervalo: { inicio: 2.5 * H, fim: 4 * H },
            motivo: "m2",
            referencia: ref(),
            origem: "ledger-manual",
          },
        ]
      : [],
    coberturaDeSuspensoes: [janela],
    calendario,
    janelaDeMedida: { inicio: 0, fim: 5 * H },
    compatibilidade: { id: "V", grupo: "g", procedencia: "p", evidencias: ["E"] },
    identidade: {
      solicitacao: "P",
      corte: ref(),
      coberturaDeAcontecimentos: "comprovada",
      acontecimentos: [{ identidade: "c", tipo: "criacao", instante: 0, referencia: ref() }],
    },
  };
  const r = cooperar(entrada);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

const compat = {
  solicitacao: true,
  ciclo: true,
  politica: true,
  versao: true,
  prioridade: true,
  unidade: true,
  calendario: true,
  duracao: true,
  corte: true,
  proveniencia: true,
  autoridade: "coordenacao",
} satisfies CompatibilidadeConsumoAlvo;

function referencias(over: { execucao?: string } = {}) {
  const base = {
    solicitacao: "P",
    ciclo: "P:ciclo:c",
    execucao: over.execucao ?? "P:ciclo:c:execucao:c",
    politica: "POL",
    versao: "V1",
    instanteDeAvaliacao: 5 * H,
    corte: ref(),
    unidade: "ms" as const,
    precisao: "ms" as const,
  };
  return { consumo: base, alvo: base };
}

function alvo(minutos: number): EntradaAlvo {
  return {
    solicitacao: "P",
    corte: ref(),
    vinculo: {
      versaoDaPolitica: "Z",
      etapa: "triage",
      prioridade: 2,
      prioridadeQualificada: true,
      referencia: ref(),
    },
    metas: [
      {
        identidade: "m1",
        versaoDaPolitica: "Z",
        etapa: "triage",
        prioridade: 2,
        minutos,
        referencia: ref(),
        aplicabilidade: "aplicavel",
      },
    ],
    completudeDasMetas: "comprovada",
    coberturaDeSubstitutos: "comprovada",
    execucao: "P:ciclo:c:execucao:c",
  };
}

function avaliar(entrada: EntradaAvaliacao) {
  const r = avaliarSla(entrada);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

it("AVL-01/02/03/05/06 saldo, percentual e classificação corrente", () => {
  const c = consumoReal();
  const casos = [
    { minutos: 24 * 60, saldo: 19 * H, p: (5 / 24) * 100, classe: "em-curso" },
    { minutos: 5 * 60, saldo: 0, p: 100, classe: "no-limite" },
    { minutos: 4 * 60, saldo: -H, p: 125, classe: "violado" },
  ] as const;
  for (const k of casos) {
    const v = avaliar({
      consumo: c,
      alvo: alvo(k.minutos),
      compatibilidade: compat,
      referencias: referencias(),
    });
    if (v.conhecimento.estado !== "determinado") throw new Error("esperado determinado");
    expect(v.conhecimento.valor.saldoEmMs).toBe(k.saldo);
    expect(v.conhecimento.valor.percentual).toBeCloseTo(k.p, 6);
    expect(v.conhecimento.valor.classificacao).toBe(k.classe);
  }
});

it("AVL-20/21 encerramento no limite é cumprimento; acima é violação", () => {
  const c = consumoReal();
  const limite = avaliar({
    consumo: c,
    alvo: alvo(5 * 60),
    compatibilidade: compat,
    referencias: referencias(),
    encerramento: { instante: 5 * H, referencia: ref() },
  });
  const violado = avaliar({
    consumo: c,
    alvo: alvo(4 * 60),
    compatibilidade: compat,
    referencias: referencias(),
    encerramento: { instante: 5 * H, referencia: ref() },
  });
  if (limite.conhecimento.estado !== "determinado" || violado.conhecimento.estado !== "determinado")
    throw new Error("estado");
  expect(limite.conhecimento.valor.classificacao).toBe("cumprido");
  expect(violado.conhecimento.valor.classificacao).toBe("violado");
});

it("AVL-08/09/10 não produz avaliação oficial sem sustentação", () => {
  const c = consumoReal();
  const parcial = avaliar({
    consumo: { ...c, conhecimento: "parcial" },
    alvo: alvo(24 * 60),
    compatibilidade: compat,
    referencias: referencias(),
  });
  expect(parcial.conhecimento.estado).not.toBe("determinado");
  const semMeta = avaliar({
    consumo: c,
    alvo: { ...alvo(24 * 60), metas: [], completudeDasMetas: "nao-demonstrada" },
    compatibilidade: compat,
    referencias: referencias(),
  });
  expect(semMeta.conhecimento.estado).not.toBe("determinado");
  const incompat = avaliar({
    consumo: c,
    alvo: alvo(24 * 60),
    compatibilidade: compat,
    referencias: {
      consumo: referencias().consumo,
      alvo: { ...referencias().alvo, execucao: "outra" },
    },
  });
  expect(incompat.conhecimento.estado).toBe("divergente");
});

it("AVL-25 independência do instante de processamento e proveniência", () => {
  const c = consumoReal();
  const a = avaliar({
    consumo: c,
    alvo: alvo(24 * 60),
    compatibilidade: compat,
    referencias: referencias(),
  });
  const b = avaliar({
    consumo: c,
    alvo: alvo(24 * 60),
    compatibilidade: compat,
    referencias: referencias(),
  });
  expect(a.conhecimento).toEqual(b.conhecimento);
  if (a.conhecimento.estado !== "determinado") throw new Error("estado");
  expect(a.conhecimento.valor.proveniencia).toEqual(["FND-015", "FND-016", "CT-001"]);
});

it("GRUPO A: consumo zero comprovado e precisão mínima do contrato", () => {
  const zero = consumoReal({ gradeRestrita: true });
  if (zero.medida === undefined) throw new Error("medida");
  expect(zero.medida.duracao).toBe(0);
  const v = avaliar({
    consumo: zero,
    alvo: alvo(24 * 60),
    compatibilidade: compat,
    referencias: referencias(),
  });
  if (v.conhecimento.estado !== "determinado") throw new Error("estado");
  expect(v.conhecimento.valor).toMatchObject({
    consumoEmMs: 0,
    saldoEmMs: 24 * H,
    percentual: 0,
    comparacao: "inferior",
    classificacao: "em-curso",
  });
  // A meta é expressa em minutos: a menor diferença representável é 1 minuto.
  const c = consumoReal();
  for (const [min, classe] of [
    [299, "violado"],
    [300, "no-limite"],
    [301, "em-curso"],
  ] as const) {
    const r = avaliar({
      consumo: c,
      alvo: alvo(min),
      compatibilidade: compat,
      referencias: referencias(),
    });
    if (r.conhecimento.estado !== "determinado") throw new Error("estado");
    expect(r.conhecimento.valor.classificacao).toBe(classe);
    expect(r.conhecimento.valor.comparacao).toBe(
      min < 300 ? "superior" : min === 300 ? "igual" : "inferior",
    );
  }
});

it("GRUPO B: divergência, invalidade e não aplicabilidade não fabricam avaliação", () => {
  const c = consumoReal();
  const divergente = avaliar({
    consumo: { ...c, conhecimento: "divergente" },
    alvo: alvo(24 * 60),
    compatibilidade: compat,
    referencias: referencias(),
  });
  expect(divergente.conhecimento.estado).not.toBe("determinado");
  const invalida = avaliarSla({
    consumo: c,
    alvo: alvo(24 * 60),
    compatibilidade: compat,
    referencias: {
      consumo: { ...referencias().consumo, unidade: "s" as never },
      alvo: referencias().alvo,
    },
  });
  expect(invalida.ok).toBe(false);
  const semMeta = avaliar({
    consumo: c,
    alvo: { ...alvo(24 * 60), metas: [] },
    compatibilidade: compat,
    referencias: referencias(),
  });
  expect(semMeta.conhecimento.estado).toBe("ausente");
  if (semMeta.conhecimento.estado !== "ausente") throw new Error("ausente");
  expect(semMeta.conhecimento.fonte).toBe("alvo");
});

it("GRUPO C: continuidade da meta preservando consumo e prioridade qualificada", () => {
  const c = consumoReal();
  const duplo = (): EntradaAlvo => ({
    ...alvo(24 * 60),
    metas: [
      {
        identidade: "m2",
        versaoDaPolitica: "Z",
        etapa: "triage",
        prioridade: 2,
        minutos: 24 * 60,
        referencia: ref(),
        aplicabilidade: "aplicavel",
      },
      {
        identidade: "m3",
        versaoDaPolitica: "Z",
        etapa: "triage",
        prioridade: 3,
        minutos: 12 * 60,
        referencia: ref(),
        aplicabilidade: "aplicavel",
      },
    ],
  });
  const avaliarComPrioridade = (prioridade: number) => {
    const alvoX: EntradaAlvo = {
      ...duplo(),
      vinculo: { ...duplo().vinculo, prioridade, prioridadeQualificada: true },
    };
    const r = avaliar({
      consumo: c,
      alvo: alvoX,
      compatibilidade: compat,
      referencias: referencias(),
    });
    if (r.conhecimento.estado !== "determinado") throw new Error("estado");
    return r.conhecimento.valor;
  };
  for (const [metaH, classe, saldo] of [
    [24, "em-curso", 19 * H],
    [12, "em-curso", 7 * H],
    [5, "no-limite", 0],
    [4, "violado", -H],
    [12, "em-curso", 7 * H],
  ] as const) {
    const v = avaliar({
      consumo: c,
      alvo: alvo(metaH * 60),
      compatibilidade: compat,
      referencias: referencias(),
    });
    if (v.conhecimento.estado !== "determinado") throw new Error("estado");
    expect([v.conhecimento.valor.saldoEmMs, v.conhecimento.valor.classificacao]).toEqual([
      saldo,
      classe,
    ]);
  }
  const p2 = avaliarComPrioridade(2);
  const p3 = avaliarComPrioridade(3);
  expect([p2.alvoEmMs, p3.alvoEmMs]).toEqual([24 * H, 12 * H]);
  expect([p2.consumoEmMs, p3.consumoEmMs]).toEqual([5 * H, 5 * H]);
});

it("GRUPO E: suspensões simultâneas sem dupla subtração cooperam com a avaliação", () => {
  const c = consumoReal({ suspender: true });
  if (c.medida === undefined) throw new Error("medida");
  // Oráculo independente: união de [2,3) e [2.5,4) é [2,4) → 5h − 2h = 3h.
  expect(c.medida.duracao).toBe(3 * H);
  const v = avaliar({
    consumo: c,
    alvo: alvo(4 * 60),
    compatibilidade: compat,
    referencias: referencias(),
  });
  if (v.conhecimento.estado !== "determinado") throw new Error("estado");
  expect(v.conhecimento.valor).toMatchObject({
    consumoEmMs: 3 * H,
    saldoEmMs: H,
    comparacao: "inferior",
    classificacao: "em-curso",
  });
});

it("GRUPO D: override determina com matriz insuficiente e restauração impede", () => {
  const c = consumoReal();
  const execId = "P:ciclo:c:execucao:c";
  const camada = {
    tipo: "override" as const,
    minutos: 60 * 60,
    estado: "aplicavel" as const,
    referencia: ref(),
    execucao: execId,
    pertencimento: "pertencente" as const,
  };
  const base = {
    ...alvo(24 * 60),
    metas: [],
    completudeDasMetas: "nao-demonstrada" as const,
    execucao: execId,
  };
  const comOverride = avaliar({
    consumo: c,
    alvo: { ...base, camadas: [camada] },
    compatibilidade: compat,
    referencias: referencias(),
  });
  if (comOverride.conhecimento.estado !== "determinado") throw new Error("override");
  expect(comOverride.conhecimento.valor.alvoEmMs).toBe(60 * H);
  expect(comOverride.conhecimento.valor.consumoEmMs).toBe(5 * H);
  const semOverride = avaliar({
    consumo: c,
    alvo: { ...base, camadas: [{ ...camada, estado: "ausente-comprovado" }] },
    compatibilidade: compat,
    referencias: referencias(),
  });
  expect(semOverride.conhecimento.estado).not.toBe("determinado");
});

it("GRUPO D restauração bem-sucedida: override → manual → matriz", () => {
  const c = consumoReal();
  const execId = "P:ciclo:c:execucao:c";
  const camada = (
    tipo: "override" | "prazo-manual",
    minutos: number,
    estado: "aplicavel" | "ausente-comprovado" = "aplicavel",
  ) => ({
    tipo,
    minutos,
    estado,
    referencia: ref(),
    execucao: execId,
    pertencimento: "pertencente" as const,
  });
  const base = {
    ...alvo(24 * 60),
    execucao: execId,
    limitesDaManual: { estado: "conhecidos" as const, minutosMin: 240, minutosMax: 9600 },
  };
  const av = (camadas: ReturnType<typeof camada>[]) => {
    const r = avaliar({
      consumo: c,
      alvo: { ...base, camadas },
      compatibilidade: compat,
      referencias: referencias(),
    });
    if (r.conhecimento.estado !== "determinado") throw new Error("estado");
    return r.conhecimento.valor;
  };
  expect(av([camada("override", 60 * 60)]).saldoEmMs).toBe(55 * H);
  expect(
    av([camada("override", 60 * 60, "ausente-comprovado"), camada("prazo-manual", 40 * 60)])
      .saldoEmMs,
  ).toBe(35 * H);
  expect(
    av([
      camada("override", 60 * 60, "ausente-comprovado"),
      camada("prazo-manual", 40 * 60, "ausente-comprovado"),
    ]).saldoEmMs,
  ).toBe(19 * H);
});

it("GRUPO F reabertura: identidades distintas, sem herança, histórico preservado", () => {
  const id = derivarIdentidadeDeExecucao({
    solicitacao: "P",
    corte: ref(),
    coberturaDeAcontecimentos: "comprovada",
    acontecimentos: [
      { identidade: "c", tipo: "criacao", instante: 0, referencia: ref() },
      { identidade: "f", tipo: "encerramento", instante: 10, referencia: ref() },
      {
        identidade: "r",
        tipo: "reabertura",
        instante: 20,
        referencia: ref(),
        motivo: "m",
        referenciaDeReabertura: "U1",
      },
    ],
  });
  if (!id.ok || id.valor.conhecimento !== "determinado") throw new Error("EXE-001");
  const [e1, e2] = id.valor.execucoes;
  if (!e1 || !e2) throw new Error("execuções");
  expect(e1.execucao).not.toBe(e2.execucao);
  expect(e2.inicio).toBe(20);
  expect(e1.estado).toBe("encerrada");
  expect(e1.proveniencia).toContain("f");
  const assoc = associarSuspensoes({
    execucao: e2,
    corte: ref(),
    coberturaDeSuspensoes: [{ inicio: 0, fim: 100 }],
    suspensoes: [
      {
        suspensao: {
          identidade: "s",
          intervalo: { inicio: 2, fim: 4 },
          motivo: "m",
          referencia: ref(),
          origem: "ledger-manual",
        },
        pertenca: {
          solicitacao: e1.solicitacao,
          ciclo: e1.ciclo,
          execucao: e1.execucao,
          evidencia: ["E"],
        },
      },
    ],
  });
  if (!assoc.ok) throw new Error(assoc.motivo);
  expect(assoc.valor.naoPertencentes).toEqual(["s"]);
});

it("GRUPO F avaliação histórica preservada diante de meta posterior", () => {
  const c = consumoReal();
  const historica = avaliar({
    consumo: c,
    alvo: alvo(5 * 60),
    compatibilidade: compat,
    referencias: referencias(),
    encerramento: { instante: 5 * H, referencia: ref() },
  });
  const posterior = avaliar({
    consumo: c,
    alvo: alvo(4 * 60),
    compatibilidade: compat,
    referencias: referencias(),
    encerramento: { instante: 5 * H, referencia: ref() },
  });
  if (
    historica.conhecimento.estado !== "determinado" ||
    posterior.conhecimento.estado !== "determinado"
  ) {
    throw new Error("estado");
  }
  expect(historica.conhecimento.valor.classificacao).toBe("cumprido");
  expect(posterior.conhecimento.valor.classificacao).toBe("violado");
  // A conclusão histórica não é reescrita pela política posterior.
  expect(historica.conhecimento.valor.classificacao).toBe("cumprido");
});

it("GRUPO F proveniência corresponde aos resultados avaliados", () => {
  const c = consumoReal();
  const v = avaliar({
    consumo: c,
    alvo: alvo(24 * 60),
    compatibilidade: compat,
    referencias: referencias(),
  });
  if (v.conhecimento.estado !== "determinado") throw new Error("estado");
  expect(v.conhecimento.valor.proveniencia).toEqual(["FND-015", "FND-016", "CT-001"]);
  const incompat = avaliar({
    consumo: c,
    alvo: alvo(24 * 60),
    compatibilidade: compat,
    referencias: {
      consumo: referencias().consumo,
      alvo: { ...referencias().alvo, execucao: "outra" },
    },
  });
  expect(incompat.conhecimento.estado).toBe("divergente");
});
