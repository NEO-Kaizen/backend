import { expect, it } from "vitest";
import type {
  AtivacaoQualificada,
  AtestadoHistorico,
  EntradaVinculo,
  EvidenciaVersao,
  EventoDeOrigem,
} from "../../src/modules/sla/engine/contracts/policyBinding.ts";
import { resolverVinculo } from "../../src/modules/sla/engine/domain/resolvePolicyBinding.ts";
import type {
  EntradaAlvo,
  MetaCandidata,
} from "../../src/modules/sla/engine/contracts/targetResolution.ts";
import {
  resolverAlvo,
  resolverMetaEfetiva,
  calcularSaldoCondicionado,
} from "../../src/modules/sla/engine/domain/resolveTarget.ts";
import type { EntradaCooperacao } from "../../src/modules/sla/engine/contracts/temporalCooperation.ts";
import type {
  ConsultaStatus,
  LinhaStatus,
} from "../../src/modules/sla/engine/contracts/statusMetadata.ts";
import type { CalendarioQualificado } from "../../src/modules/sla/engine/contracts/calendar.ts";
import type { EvidenciaTrajeto } from "../../src/modules/sla/engine/contracts/statusTrajectory.ts";
import { interpretarStatus } from "../../src/modules/sla/engine/domain/interpretStatus.ts";
import { reconstruirTrajeto } from "../../src/modules/sla/engine/domain/reconstructStatusTrajectory.ts";
import { cooperar } from "../../src/modules/sla/engine/domain/temporalCooperation.ts";

const ref = (asOf = 12, revisao = "1") => ({
  origem: "controle",
  revisao,
  asOf,
  precisao: "ms" as const,
  fusoDeclarado: "UTC",
});

function meta(id: string, over: Partial<MetaCandidata> = {}): MetaCandidata {
  return {
    identidade: id,
    versaoDaPolitica: "Z",
    etapa: "triage",
    prioridade: 2,
    minutos: 480,
    referencia: ref(),
    aplicabilidade: "aplicavel",
    ...over,
  };
}

function entrada(over: Partial<EntradaAlvo> = {}): EntradaAlvo {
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
    metas: [meta("m1")],
    completudeDasMetas: "comprovada",
    coberturaDeSubstitutos: "comprovada",
    ...over,
  };
}

function avaliar(x: EntradaAlvo) {
  const r = resolverAlvo(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}
function estado(x: EntradaAlvo) {
  return avaliar(x).conhecimento.estado;
}

// 04 real: criação em 4 vincula a versão Z.
function versao(id: string, numero: number, inicio: number, fim: number): AtivacaoQualificada {
  return {
    identidade: "ato-" + id,
    referencia: ref(),
    conteudo: {
      estado: "ativada",
      versao: id,
      numero,
      criadaEm: inicio - 1,
      ativadaEm: inicio,
      vigenciaDesde: inicio,
      corteAplicacao: inicio,
      limite: { tipo: "fim", instante: fim },
    },
  };
}
function prova(t: number): AtestadoHistorico {
  return {
    identidade: "prova",
    referencia: ref(),
    conteudo: {
      solicitacao: "P",
      criacao: "C",
      instante: t,
      abrangencia: "integral",
    },
  };
}
function lote04(t = 4): EntradaVinculo {
  const criacao: EventoDeOrigem = {
    identidade: "C",
    referencia: ref(),
    conteudo: {
      natureza: "ordinaria",
      solicitacao: "P",
      instante: t,
    },
  };
  const versoes: EvidenciaVersao[] = [versao("Z", 1, 1, 7), versao("A", 2, 7, 15)];
  return {
    solicitacao: "P",
    criacao,
    corte: ref(),
    historico: { estado: "presente", versoes, atestados: [prova(t)] },
  };
}

it("ALVO-01/15 meta ordinária correspondente e conversão exata", () => {
  const v = avaliar(entrada());
  expect(v.conhecimento).toMatchObject({
    estado: "determinado",
    valor: { alvoEmMs: 480 * 60_000, prioridade: 2, meta: { identidade: "m1" } },
  });
  expect(v.conhecimento.estado === "determinado" && v.conhecimento.valor.alvoEmMs).toBe(28_800_000);
});

it("ALVO-02 coopera com o vínculo real de FND-004", () => {
  const vinculo = resolverVinculo(lote04());
  if (!vinculo.ok || vinculo.valor.conhecimento.estado !== "determinado") throw new Error("04");
  const versaoAplicavel = vinculo.valor.conhecimento.valor.versao;
  const v = avaliar(
    entrada({
      vinculo: {
        versaoDaPolitica: versaoAplicavel,
        etapa: "triage",
        prioridade: 2,
        prioridadeQualificada: true,
        referencia: ref(),
      },
    }),
  );
  expect(versaoAplicavel).toBe("Z");
  expect(v.conhecimento.estado).toBe("determinado");
});

it("ALVO-03 versão mais recente exterior não é escolhida", () => {
  const v = avaliar(
    entrada({ metas: [meta("m1"), meta("futura", { versaoDaPolitica: "A", minutos: 60 })] }),
  );
  expect(v.candidatas).toEqual(["m1"]);
  expect(v.conhecimento.estado === "determinado" && v.conhecimento.valor.meta?.identidade).toBe(
    "m1",
  );
});

it("ALVO-04/05 prioridade aplicável qualificada ou ausente", () => {
  expect(estado(entrada())).toBe("determinado");
  const sem = avaliar(
    entrada({ vinculo: { versaoDaPolitica: "Z", etapa: "triage", referencia: ref() } }),
  );
  expect(sem.conhecimento).toEqual({
    estado: "insuficiente",
    lacunas: ["prioridade aplicável não qualificada"],
  });
});

it("ALVO-06 prioridade atual não substitui a aplicável", () => {
  const v = avaliar(
    entrada({ metas: [meta("m2"), meta("atual", { prioridade: 3, minutos: 60 })] }),
  );
  expect(v.candidatas).toEqual(["m2"]);
  expect(v.conhecimento.estado === "determinado" && v.conhecimento.valor.prioridade).toBe(2);
});

it("ALVO-07/08/09 contexto exterior, ausência comprovada e ausência de evidência", () => {
  const exterior = avaliar(entrada({ metas: [meta("m1", { etapa: "mapping" })] }));
  expect(exterior.conhecimento).toEqual({ estado: "ausente", fonte: "metas" });
  const semMetas = avaliar(entrada({ metas: [] }));
  expect(semMetas.conhecimento).toEqual({ estado: "ausente", fonte: "metas" });
  const incompleto = avaliar(entrada({ metas: [], completudeDasMetas: "nao-demonstrada" }));
  expect(incompleto.conhecimento.estado).toBe("insuficiente");
});

it("ALVO-10/11 metas incompatíveis e candidatas concordantes não são consolidadas", () => {
  const incompativeis = avaliar(entrada({ metas: [meta("m1"), meta("m2", { minutos: 240 })] }));
  expect(incompativeis.conhecimento).toEqual({ estado: "divergente", evidencias: ["m1", "m2"] });
  const concordantes = avaliar(entrada({ metas: [meta("m1"), meta("m2")] }));
  expect(concordantes.conhecimento.estado).toBe("divergente");
});

it("ALVO-12/13 substitutos desconhecidos ou aplicáveis preservam a limitação", () => {
  for (const s of [
    { tipo: "override" as const, minutos: 60, estado: "desconhecido" as const, referencia: ref() },
    { tipo: "prazo-manual" as const, minutos: 60, estado: "aplicavel" as const, referencia: ref() },
  ]) {
    const v = avaliar(entrada({ substitutos: [s] }));
    expect(v.conhecimento.estado).toBe("insuficiente");
    expect(v.limitacoes.join(" ")).toContain("substituto");
  }
  const ausente = avaliar(
    entrada({
      substitutos: [
        { tipo: "override", minutos: 60, estado: "ausente-comprovado", referencia: ref() },
      ],
    }),
  );
  expect(ausente.conhecimento.estado).toBe("determinado");
});

it("ALVO-16/17 meta não positiva é inválida; limite de representação é insuficiência", () => {
  expect(resolverAlvo(entrada({ metas: [meta("m1", { minutos: 0 })] })).ok).toBe(false);
  const enorme = avaliar(entrada({ metas: [meta("m1", { minutos: Number.MAX_SAFE_INTEGER })] }));
  expect(enorme.conhecimento.estado).toBe("insuficiente");
});

it("ALVO-18 proveniência da meta preservada", () => {
  const v = avaliar(entrada());
  if (v.conhecimento.estado !== "determinado") throw new Error("estado");
  expect(v.conhecimento.valor.meta?.referencia).toEqual(ref());
  expect(v.entrada.metas[0]?.identidade).toBe("m1");
});

// ------------------------------------------------------------------ Etapa B

const H = 3_600_000;
const janela = { inicio: 0, fim: 6 * H };
function linha05(id: string, inicio: number, fim: number): LinhaStatus {
  return {
    identidade: id,
    referencia: ref(6 * H - 1),
    conteudo: {
      status: "A",
      grade: "G",
      modoTemporal: "consume",
      etapa: "assignment",
      nextStageId: 2,
      inicio: { instante: inicio, incluido: true },
      fim: { instante: fim, incluido: false },
    },
  };
}
function consulta05(instante: number, linhas: LinhaStatus[]): ConsultaStatus {
  return {
    corte: ref(6 * H - 1),
    observacao: {
      identidade: "obs-" + instante,
      referencia: ref(6 * H - 1),
      conteudo: { status: "A", instante },
    },
    catalogo: { estado: "presente", grade: "G", linhas },
  };
}
function consumoReal(suspender = false): ReturnType<typeof cooperar> {
  const r05 = interpretarStatus(consulta05(0, [linha05("a", 0, 6 * H)]));
  if (!r05.ok || r05.valor.conhecimento.estado !== "determinado") throw new Error("05");
  type Dado = EvidenciaTrajeto["conteudo"];
  type SemPedido<T> = T extends unknown ? Omit<T, "solicitacao"> : never;
  const ev = (id: string, x: SemPedido<Dado>): EvidenciaTrajeto => ({
    identidade: id,
    referencia: ref(6 * H - 1),
    conteudo: { solicitacao: "P", ...x },
  });
  const rt = reconstruirTrajeto({
    solicitacao: "P",
    corte: ref(6 * H - 1),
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
    grade: [1, 2, 3, 4, 5, 6, 7].map((d) => ({ diaDaSemana: d, inicio: "00:00", fim: "23:59" })),
    feriados: [],
  };
  const entrada15: EntradaCooperacao = {
    trajeto: rt.valor.conhecimento.valor,
    interpretacoes: [{ evidencia: "m", contexto: r05.valor.conhecimento.valor }],
    suspensoes: suspender
      ? [
          {
            identidade: "s",
            intervalo: { inicio: 2 * H, fim: 3 * H },
            motivo: "terceiro",
            referencia: ref(6 * H - 1),
            origem: "ledger-manual",
          },
        ]
      : [],
    coberturaDeSuspensoes: [janela],
    calendario,
    janelaDeMedida: { inicio: 0, fim: 5 * H },
    compatibilidade: { id: "V", grupo: "g", procedencia: "p", evidencias: ["E"] },
  };
  return cooperar(entrada15);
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
};

it("CALC-01/02/03 saldo inferior, igual e superior", () => {
  const c = consumoReal();
  if (!c.ok || c.valor.medida === undefined) throw new Error("consumo");
  const base = entrada({ metas: [meta("m1", { minutos: 300 })] }); // 5h
  const igual = calcularSaldoCondicionado(base, c.valor, compat);
  if (!igual.ok) throw new Error(igual.motivo);
  expect(igual.valor).toMatchObject({
    conhecimento: "determinado",
    alvoEmMs: 5 * H,
    consumoEmMs: 5 * H,
    saldoEmMs: 0,
    comparacao: "igual",
  });
  const menor = calcularSaldoCondicionado(
    entrada({ metas: [meta("m1", { minutos: 240 })] }),
    c.valor,
    compat,
  );
  if (!menor.ok) throw new Error(menor.motivo);
  expect(menor.valor).toMatchObject({ saldoEmMs: -H, comparacao: "superior" });
  const maior = calcularSaldoCondicionado(
    entrada({ metas: [meta("m1", { minutos: 360 })] }),
    c.valor,
    compat,
  );
  if (!maior.ok) throw new Error(maior.motivo);
  expect(maior.valor).toMatchObject({ saldoEmMs: H, comparacao: "inferior" });
});

it("CALC-05/06 consumo parcial não produz saldo integral", () => {
  const c = consumoReal();
  if (!c.ok) throw new Error("consumo");
  const parcial = { ...c.valor, conhecimento: "parcial" as const };
  const r = calcularSaldoCondicionado(entrada(), parcial, compat);
  if (!r.ok) throw new Error(r.motivo);
  expect(r.valor.conhecimento).toBe("parcial");
  expect(r.valor.saldoEmMs).toBeUndefined();
});

it("CALC-11/12 incompatibilidade estrutural não é aceita por declaração", () => {
  const c = consumoReal();
  if (!c.ok) throw new Error("consumo");
  const outro = {
    ...c.valor,
    proveniencia: {
      ...c.valor.proveniencia,
      trajeto: { ...c.valor.proveniencia.trajeto, solicitacao: "Q" },
    },
  };
  const r = calcularSaldoCondicionado(entrada(), outro, compat);
  if (!r.ok) throw new Error(r.motivo);
  expect(r.valor.conhecimento).toBe("divergente");
  const declaradaInsuficiente = calcularSaldoCondicionado(entrada(), c.valor, {
    ...compat,
    unidade: false,
  });
  if (!declaradaInsuficiente.ok) throw new Error(declaradaInsuficiente.motivo);
  expect(declaradaInsuficiente.valor.conhecimento).toBe("insuficiente");
});

it("CALC-15/16 alvo e consumo são independentes", () => {
  const c = consumoReal();
  if (!c.ok) throw new Error("consumo");
  const alvoAntes = avaliar(entrada());
  const r = calcularSaldoCondicionado(entrada(), c.valor, compat);
  if (!r.ok) throw new Error(r.motivo);
  expect(avaliar(entrada())).toEqual(alvoAntes);
  // O alvo não depende da duração consumida: mesma meta, consumo diferente.
  const outro = {
    ...c.valor,
    medida: c.valor.medida ? { ...c.valor.medida, duracao: 1 } : undefined,
  };
  const r2 = calcularSaldoCondicionado(entrada(), outro, compat);
  if (!r2.ok) throw new Error(r2.motivo);
  expect(r2.valor.alvoEmMs).toBe(r.valor.alvoEmMs);
});

it("COR-TGT-01/04 candidata desconhecida pertinente impede determinação", () => {
  const v = avaliar(
    entrada({ metas: [meta("m1"), meta("m2", { aplicabilidade: "desconhecida" })] }),
  );
  expect(v.conhecimento.estado).toBe("insuficiente");
  expect(v.candidatas).toEqual(["m1", "m2"]);
  const perm = avaliar(
    entrada({ metas: [meta("m2", { aplicabilidade: "desconhecida" }), meta("m1")] }),
  );
  expect(perm.conhecimento.estado).toBe("insuficiente");
});

it("COR-TGT-02 candidata comprovadamente exterior não bloqueia", () => {
  const v = avaliar(entrada({ metas: [meta("m1"), meta("m2", { aplicabilidade: "exterior" })] }));
  expect(v.conhecimento.estado).toBe("determinado");
});

it("COR-TGT-12 prioridade presente sem qualificação não determina", () => {
  const v = avaliar(
    entrada({
      vinculo: { versaoDaPolitica: "Z", etapa: "triage", prioridade: 2, referencia: ref() },
    }),
  );
  expect(v.conhecimento).toEqual({
    estado: "insuficiente",
    lacunas: ["aplicabilidade da prioridade não qualificada"],
  });
});

it("COR-TGT-08 cobertura de substitutos não demonstrada é insuficiência", () => {
  const v = avaliar(entrada({ coberturaDeSubstitutos: "nao-demonstrada" }));
  expect(v.conhecimento.estado).toBe("insuficiente");
  expect(v.limitacoes).toContain("cobertura-de-substitutos-nao-demonstrada");
});

it("COR-TGT-17 mutação discriminante do vínculo real altera a meta", () => {
  const z = resolverVinculo(lote04(4));
  const a = resolverVinculo(lote04(8));
  if (
    !z.ok ||
    !a.ok ||
    z.valor.conhecimento.estado !== "determinado" ||
    a.valor.conhecimento.estado !== "determinado"
  )
    throw new Error("04");
  const vz = z.valor.conhecimento.valor.versao;
  const va = a.valor.conhecimento.valor.versao;
  expect([vz, va]).toEqual(["Z", "A"]);
  const metas = [
    meta("mZ", { versaoDaPolitica: "Z", minutos: 480 }),
    meta("mA", { versaoDaPolitica: "A", minutos: 600 }),
  ];
  const comZ = avaliar(
    entrada({
      metas,
      vinculo: {
        versaoDaPolitica: vz,
        etapa: "triage",
        prioridade: 2,
        prioridadeQualificada: true,
        referencia: ref(),
      },
    }),
  );
  const comA = avaliar(
    entrada({
      metas,
      vinculo: {
        versaoDaPolitica: va,
        etapa: "triage",
        prioridade: 2,
        prioridadeQualificada: true,
        referencia: ref(),
      },
    }),
  );
  expect(comZ.conhecimento.estado === "determinado" && comZ.conhecimento.valor.alvoEmMs).toBe(
    28_800_000,
  );
  expect(comA.conhecimento.estado === "determinado" && comA.conhecimento.valor.alvoEmMs).toBe(
    36_000_000,
  );
});

it("COR-TGT-18 mutação discriminante do consumo altera o saldo com alvo constante", () => {
  const c5 = consumoReal(false);
  const c4 = consumoReal(true);
  if (!c5.ok || !c4.ok || c5.valor.medida === undefined || c4.valor.medida === undefined)
    throw new Error("consumo");
  expect([c5.valor.medida.duracao, c4.valor.medida.duracao]).toEqual([5 * H, 4 * H]);
  const alvo = entrada({ metas: [meta("m1", { minutos: 480 })] });
  const r5 = calcularSaldoCondicionado(alvo, c5.valor, compat);
  const r4 = calcularSaldoCondicionado(alvo, c4.valor, compat);
  if (!r5.ok || !r4.ok) throw new Error("saldo");
  expect([r5.valor.saldoEmMs, r4.valor.saldoEmMs]).toEqual([3 * H, 4 * H]);
  expect(r5.valor.proveniencia).toMatchObject({ versao: "Z", prioridade: 2, meta: "m1" });
});

it("TGT-09/07/12/13/14 hierarquia e restauração sem congelar a matriz", () => {
  const camada = (
    tipo: "override" | "prazo-manual",
    minutos: number,
    estado: "aplicavel" | "ausente-comprovado" | "desconhecido",
  ) => ({
    tipo,
    minutos,
    estado,
    referencia: ref(),
    execucao: "S:ciclo:c:execucao:c",
    pertencimento: "pertencente" as const,
  });
  const resolver = (
    camadas: ReturnType<typeof camada>[],
    contexto?: string,
    limitesDaManual?:
      | { estado: "conhecidos"; minutosMin: number; minutosMax: number }
      | { estado: "nao-aplicaveis" }
      | { estado: "desconhecidos" },
  ) => {
    const r = resolverMetaEfetiva({
      alvo: entrada(),
      execucao: "S:ciclo:c:execucao:c",
      camadas,
      ...(contexto ? { contexto } : {}),
      ...(limitesDaManual ? { limitesDaManual } : {}),
    });
    if (!r.ok) throw new Error(r.motivo);
    return r.valor.conhecimento.estado === "determinado"
      ? r.valor.conhecimento.valor
      : r.valor.conhecimento;
  };
  expect(resolver([])).toMatchObject({ camada: "matriz", alvoEmMs: 480 * 60_000 });
  expect(
    resolver([camada("prazo-manual", 2400, "aplicavel")], undefined, {
      estado: "conhecidos",
      minutosMin: 240,
      minutosMax: 9600,
    }),
  ).toMatchObject({ camada: "prazo-manual", alvoEmMs: 2400 * 60_000 });
  expect(
    resolver([camada("prazo-manual", 2400, "aplicavel"), camada("override", 3600, "aplicavel")]),
  ).toMatchObject({ camada: "override", alvoEmMs: 3600 * 60_000 });
  // Override aplicável torna a manual desconhecida irrelevante para a conclusão.
  expect(
    resolver([camada("prazo-manual", 2400, "desconhecido"), camada("override", 3600, "aplicavel")]),
  ).toMatchObject({ camada: "override" });
  // Camada superior desconhecida impede seleção inferior.
  expect(
    resolver([camada("prazo-manual", 2400, "aplicavel"), camada("override", 3600, "desconhecido")]),
  ).toMatchObject({ estado: "insuficiente" });
  // Restauração por recomposição, não por valor congelado.
  expect(
    resolver([camada("prazo-manual", 2400, "aplicavel")], undefined, {
      estado: "conhecidos",
      minutosMin: 240,
      minutosMax: 9600,
    }),
  ).toMatchObject({ camada: "prazo-manual" });
  expect(resolver([])).toMatchObject({ camada: "matriz" });
});

it("TGT-08/10 limites da manual e exceção de distribuição", () => {
  const camada = (tipo: "override" | "prazo-manual", minutos: number) => ({
    tipo,
    minutos,
    estado: "aplicavel" as const,
    referencia: ref(),
    execucao: "S:ciclo:c:execucao:c",
    pertencimento: "pertencente" as const,
  });
  const r = resolverMetaEfetiva({
    alvo: entrada(),
    execucao: "S:ciclo:c:execucao:c",
    camadas: [camada("prazo-manual", 120)],
    limitesDaManual: { estado: "conhecidos", minutosMin: 240, minutosMax: 9600 },
  });
  if (!r.ok) throw new Error(r.motivo);
  expect(r.valor.conhecimento.estado).toBe("divergente");
  const fora = resolverMetaEfetiva({
    alvo: entrada(),
    execucao: "S:ciclo:c:execucao:c",
    camadas: [camada("prazo-manual", 240)],
    limitesDaManual: { estado: "conhecidos", minutosMin: 240, minutosMax: 9600 },
  });
  if (!fora.ok || fora.valor.conhecimento.estado !== "determinado") throw new Error("limite exato");
  expect(fora.valor.conhecimento.valor.alvoEmMs).toBe(240 * 60_000);
  const dist = resolverMetaEfetiva({
    alvo: entrada(),
    execucao: "S:ciclo:c:execucao:c",
    camadas: [camada("override", 3600)],
    contexto: "distribuicao",
  });
  if (!dist.ok || dist.valor.conhecimento.estado !== "determinado") throw new Error("dist");
  expect(dist.valor.conhecimento.valor.camada).toBe("matriz");
  expect(dist.valor.limitacoes).toContain("override-excluido-em-distribuicao");
});

it("TGT-04/05/06 alteração de meta preserva consumo real e identidade", () => {
  const c = consumoReal(false);
  if (!c.ok || c.valor.medida === undefined) throw new Error("consumo");
  const consumoEmMs = c.valor.medida.duracao;
  const avaliarMeta = (minutos: number) => {
    const r = calcularSaldoCondicionado(
      entrada({ metas: [meta("m1", { minutos })] }),
      c.valor,
      compat,
    );
    if (!r.ok) throw new Error(r.motivo);
    return r.valor;
  };
  const inicial = avaliarMeta(24 * 60);
  const reduzida = avaliarMeta(12 * 60);
  const ampliada = avaliarMeta(36 * 60);
  const abaixo = avaliarMeta(4 * 60);
  expect(inicial.consumoEmMs).toBe(consumoEmMs);
  expect(reduzida.consumoEmMs).toBe(consumoEmMs);
  expect(ampliada.consumoEmMs).toBe(consumoEmMs);
  expect(inicial.saldoEmMs).toBe(24 * H - consumoEmMs);
  expect(reduzida.saldoEmMs).toBe(12 * H - consumoEmMs);
  expect(ampliada.saldoEmMs).toBe(36 * H - consumoEmMs);
  expect(abaixo.saldoEmMs).toBe(4 * H - consumoEmMs);
  expect(abaixo.saldoEmMs).toBeLessThan(0);
  expect(abaixo.comparacao).toBe("superior");
});

it("COR-02 limites da manual efetivamente exigidos e qualificados", () => {
  const camada = (minutos: number) => ({
    tipo: "prazo-manual" as const,
    minutos,
    estado: "aplicavel" as const,
    referencia: ref(),
    execucao: "S:ciclo:c:execucao:c",
    pertencimento: "pertencente" as const,
  });
  const resolver = (
    minutos: number,
    limitesDaManual?: import("../../src/modules/sla/engine/contracts/targetResolution.ts").LimitesDaManual,
    contexto?: string,
  ) => {
    const r = resolverMetaEfetiva({
      alvo: entrada(),
      execucao: "S:ciclo:c:execucao:c",
      camadas: [camada(minutos)],
      ...(limitesDaManual ? { limitesDaManual } : {}),
      ...(contexto ? { contexto } : {}),
    });
    if (!r.ok) throw new Error(r.motivo);
    return r.valor.conhecimento.estado === "determinado"
      ? r.valor.conhecimento.valor.alvoEmMs
      : r.valor.conhecimento.estado;
  };
  const conhecidos = { estado: "conhecidos" as const, minutosMin: 240, minutosMax: 9600 };
  expect(resolver(240, conhecidos)).toBe(240 * 60_000);
  expect(resolver(9600, conhecidos)).toBe(9600 * 60_000);
  expect(resolver(239, conhecidos)).toBe("divergente");
  expect(resolver(9601, conhecidos)).toBe("divergente");
  expect(resolver(2400)).toBe("insuficiente");
  expect(resolver(2400, { estado: "desconhecidos" })).toBe("insuficiente");
  expect(resolver(2400, { estado: "nao-aplicaveis" }, "desenvolvimento")).toBe("insuficiente");
  expect(resolver(2400, conhecidos)).toBe(2400 * 60_000);
  // Manual insuficiente não impede override válido e independente.
  const comOverride = resolverMetaEfetiva({
    alvo: entrada(),
    execucao: "S:ciclo:c:execucao:c",
    camadas: [
      camada(2400),
      {
        tipo: "override",
        minutos: 3600,
        estado: "aplicavel",
        referencia: ref(),
        execucao: "S:ciclo:c:execucao:c",
        pertencimento: "pertencente",
      },
    ],
  });
  if (!comOverride.ok || comOverride.valor.conhecimento.estado !== "determinado")
    throw new Error("override");
  expect(comOverride.valor.conhecimento.valor.camada).toBe("override");
});

it("COR-03 restauração na sequência 24 → 12 mantendo override", () => {
  const camada = (
    tipo: "override" | "prazo-manual",
    minutos: number,
    estado: "aplicavel" | "ausente-comprovado" = "aplicavel",
  ) => ({
    tipo,
    minutos,
    estado,
    referencia: ref(),
    execucao: "S:ciclo:c:execucao:c",
    pertencimento: "pertencente" as const,
  });
  const resolver = (matrizMinutos: number, camadas: ReturnType<typeof camada>[]) => {
    const r = resolverMetaEfetiva({
      alvo: entrada({ metas: [meta("m1", { minutos: matrizMinutos })] }),
      execucao: "S:ciclo:c:execucao:c",
      camadas,
      limitesDaManual: { estado: "conhecidos", minutosMin: 240, minutosMax: 9600 },
    });
    if (!r.ok || r.valor.conhecimento.estado !== "determinado") throw new Error("meta");
    return r.valor.conhecimento.valor;
  };
  const inicial = resolver(1440, [camada("prazo-manual", 2400), camada("override", 3600)]);
  expect(inicial.alvoEmMs).toBe(3600 * 60_000);
  const alterada = resolver(720, [camada("prazo-manual", 2400), camada("override", 3600)]);
  expect(alterada.alvoEmMs).toBe(3600 * 60_000);
  const semOverride = resolver(720, [
    camada("prazo-manual", 2400),
    camada("override", 3600, "ausente-comprovado"),
  ]);
  expect(semOverride.alvoEmMs).toBe(2400 * 60_000);
  const semManual = resolver(720, [
    camada("prazo-manual", 2400, "ausente-comprovado"),
    camada("override", 3600, "ausente-comprovado"),
  ]);
  expect(semManual.alvoEmMs).toBe(720 * 60_000);
  expect(semManual.camada).toBe("matriz");
  expect(semManual.matrizEmMs).toBe(720 * 60_000);
});

it("C pertencimento: exterior não aplica; desconhecido não é ausência", () => {
  const resolver = (
    pertencimento: "pertencente" | "exterior" | "desconhecido",
    execucao: string,
  ) => {
    const r = resolverMetaEfetiva({
      alvo: entrada(),
      execucao: "S:ciclo:c:execucao:c",
      camadas: [
        {
          tipo: "prazo-manual",
          minutos: 2400,
          estado: "aplicavel",
          referencia: ref(),
          execucao,
          pertencimento,
        },
      ],
      limitesDaManual: { estado: "conhecidos", minutosMin: 240, minutosMax: 9600 },
    });
    if (!r.ok) throw new Error(r.motivo);
    return r.valor.conhecimento.estado === "determinado"
      ? r.valor.conhecimento.valor.camada
      : r.valor.conhecimento.estado;
  };
  expect(resolver("pertencente", "S:ciclo:c:execucao:c")).toBe("prazo-manual");
  expect(resolver("pertencente", "S:ciclo:c:execucao:outra")).toBe("matriz");
  expect(resolver("exterior", "S:ciclo:c:execucao:c")).toBe("matriz");
  expect(resolver("desconhecido", "S:ciclo:c:execucao:c")).toBe("insuficiente");
});

it("B override determina com matriz insuficiente e irrelevante; após remoção, insuficiência", () => {
  const override = {
    tipo: "override" as const,
    minutos: 3600,
    estado: "aplicavel" as const,
    referencia: ref(),
    execucao: "S:ciclo:c:execucao:c",
    pertencimento: "pertencente" as const,
  };
  const com = resolverMetaEfetiva({
    alvo: entrada({ metas: [] }),
    execucao: "S:ciclo:c:execucao:c",
    camadas: [override],
  });
  if (!com.ok || com.valor.conhecimento.estado !== "determinado") throw new Error("override");
  expect(com.valor.conhecimento.valor.camada).toBe("override");
  expect(com.valor.conhecimento.valor.matrizEmMs).toBeUndefined();
  const sem = resolverMetaEfetiva({
    alvo: entrada({ metas: [], completudeDasMetas: "nao-demonstrada" }),
    execucao: "S:ciclo:c:execucao:c",
    camadas: [{ ...override, estado: "ausente-comprovado" }],
  });
  if (!sem.ok) throw new Error(sem.motivo);
  expect(sem.valor.conhecimento.estado).not.toBe("determinado");
});
