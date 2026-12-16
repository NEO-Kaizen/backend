import { expect, it } from "vitest";
import type { Janela } from "../../src/modules/sla/engine/contracts/foundation.ts";
import type { CalendarioQualificado } from "../../src/modules/sla/engine/contracts/calendar.ts";
import type {
  ConsultaStatus,
  LinhaStatus,
} from "../../src/modules/sla/engine/contracts/statusMetadata.ts";
import type {
  EntradaTrajeto,
  EvidenciaTrajeto,
} from "../../src/modules/sla/engine/contracts/statusTrajectory.ts";
import type { SuspensaoQualificada } from "../../src/modules/sla/engine/contracts/temporalEffects.ts";
import type { EntradaCooperacao } from "../../src/modules/sla/engine/contracts/temporalCooperation.ts";
import { interpretarStatus } from "../../src/modules/sla/engine/domain/interpretStatus.ts";
import { reconstruirTrajeto } from "../../src/modules/sla/engine/domain/reconstructStatusTrajectory.ts";
import { cooperar } from "../../src/modules/sla/engine/domain/temporalCooperation.ts";

const H = 3_600_000;
const ref = (asOf = 6 * H - 1) => ({
  origem: "ensaio",
  revisao: "r1",
  asOf,
  precisao: "ms" as const,
  fusoDeclarado: "UTC",
});
const janela: Janela = { inicio: 0, fim: 6 * H };
const janelaDeMedida: Janela = { inicio: 0, fim: 5 * H };

function linha(id: string, inicio: number, fim: number): LinhaStatus {
  return {
    identidade: id,
    referencia: ref(),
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
    corte: ref(),
    observacao: {
      identidade: "obs-" + instante,
      referencia: ref(),
      conteudo: { status: "A", instante },
    },
    catalogo: { estado: "presente", grade: "G", linhas },
  };
}
function contexto05(): EntradaCooperacao["interpretacoes"][number] {
  const r = interpretarStatus(consulta05(0, [linha("a", 0, 6 * H)]));
  if (!r.ok) throw new Error(r.motivo);
  if (r.valor.conhecimento.estado !== "determinado") throw new Error(r.valor.conhecimento.estado);
  return { evidencia: "meta-0", contexto: r.valor.conhecimento.valor };
}

type Dado = EvidenciaTrajeto["conteudo"];
type SemPedido<T> = T extends unknown ? Omit<T, "solicitacao"> : never;
const ev = (identidade: string, x: SemPedido<Dado>): EvidenciaTrajeto => ({
  identidade,
  referencia: ref(),
  conteudo: { solicitacao: "P", ...x },
});

function trajeto() {
  const entrada: EntradaTrajeto = {
    solicitacao: "P",
    corte: ref(),
    janela,
    evidencias: [
      ev("inicial", { tipo: "inicial", antesDe: 0, status: "A" }),
      ev("historico", { tipo: "historico", janela, completo: true, destinoNoInstante: true }),
      ev("meta-0", {
        tipo: "interpretacao",
        status: "A",
        vigencia: janela,
        estavel: true,
        valor: { modo: "consume", etapa: "assignment", contexto: "triage" },
      }),
    ],
  };
  const r = reconstruirTrajeto(entrada);
  if (!r.ok) throw new Error(r.motivo);
  if (r.valor.conhecimento.estado !== "determinado") throw new Error(r.valor.conhecimento.estado);
  return r.valor.conhecimento.valor;
}

const calendario = (
  timezone = "UTC",
  grade?: CalendarioQualificado["grade"],
): CalendarioQualificado => ({
  identidade: "CAL",
  versao: "v1",
  timezone,
  grade:
    grade ?? [1, 2, 3, 4, 5, 6, 7].map((d) => ({ diaDaSemana: d, inicio: "00:00", fim: "23:59" })),
  feriados: [],
});

function susp(
  id: string,
  inicio: number,
  fim: number,
  extras: Partial<SuspensaoQualificada> = {},
): SuspensaoQualificada {
  return {
    identidade: id,
    intervalo: { inicio, fim },
    motivo: "terceiro",
    referencia: ref(),
    origem: "ledger-manual",
    ...extras,
  };
}

function cooperarCom(extras: Partial<EntradaCooperacao> = {}) {
  const entrada: EntradaCooperacao = {
    trajeto: trajeto(),
    interpretacoes: [contexto05()],
    suspensoes: [],
    coberturaDeSuspensoes: [janela],
    calendario: calendario(),
    janelaDeMedida,
    compatibilidade: { id: "V", grupo: "conjunto", procedencia: "ensaio", evidencias: ["E"] },
    ...extras,
  };
  const r = cooperar(entrada);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

it("COOP-01/03/13 medida real com recorte N6 e ocupação preservada", () => {
  const v = cooperarCom({ suspensoes: [susp("s", 2 * H, 3 * H)] });
  expect(v.conhecimento).toBe("determinado");
  expect(v.medida?.duracao).toBe(4 * H);
  expect(v.medida?.intervalosEfetivos).toEqual([
    { inicio: 0, fim: 2 * H },
    { inicio: 3 * H, fim: 5 * H },
  ]);
  expect(v.efeitos.atividade).toEqual([{ inicio: 0, fim: 6 * H }]);
  expect(v.atividade).toEqual([{ inicio: 0, fim: 5 * H }]);
  expect(v.util).toEqual([{ inicio: 0, fim: 5 * H }]);
  expect(v.suspensao).toEqual([{ inicio: 2 * H, fim: 3 * H }]);
  expect(v.proveniencia.trajeto.janela).toEqual(janela);
  expect(v.medida?.intervalosEfetivos.at(-1)?.fim).toBe(5 * H);
});

it("COOP-04/05/06 pausas e suspensões são unidas sem dupla exclusão e com identidades", () => {
  const v = cooperarCom({
    suspensoes: [
      susp("pausa-status", 2 * H, 3 * H, { origem: "status" }),
      susp("manual", 2.5 * H, 4 * H),
    ],
  });
  expect(v.suspensao).toEqual([{ inicio: 2 * H, fim: 4 * H }]);
  expect(v.medida?.duracao).toBe(3 * H);
  expect(v.efeitos.proveniencia.suspensoes).toEqual(["manual", "pausa-status"]);
});

it("COOP-07 suspensão fora da jornada não reduz a duração", () => {
  const grade = [{ diaDaSemana: 4, inicio: "03:00", fim: "05:00" }];
  const base = cooperarCom({ calendario: calendario("UTC", grade) });
  const comSuspensao = cooperarCom({
    calendario: calendario("UTC", grade),
    suspensoes: [susp("s", 0, H)],
  });
  expect(base.medida?.duracao).toBe(2 * H);
  expect(comSuspensao.medida?.duracao).toBe(2 * H);
});

it("COOP-08 suspensão aberta com continuidade usa o intervalo conhecido", () => {
  const v = cooperarCom({
    suspensoes: [susp("aberta", 2 * H, 10 * H, { aberta: true, conhecidaAte: 3 * H })],
  });
  expect(v.suspensao).toEqual([{ inicio: 2 * H, fim: 3 * H }]);
  expect(v.medida?.duracao).toBe(4 * H);
});

it("COOP-T12 pertencimento insuficiente não é aplicado ao ciclo", () => {
  const v = cooperarCom({
    ciclo: { identidade: "C1", janela },
    suspensoes: [susp("s", 2 * H, 3 * H)],
  });
  expect(v.efeitos.naoQualificado).toContain("ciclo-nao-qualificado:s");
  expect(v.medida?.duracao).toBe(5 * H);
});

it("COOP-T11 fuso inválido não produz jornada nem medida", () => {
  const v = cooperarCom({ calendario: calendario("Invalid/Zone") });
  expect(v.conhecimento).toBe("insuficiente");
  expect(v.medida).toBeUndefined();
  expect(v.limitacoes.join(" ")).toContain("jornada-nao-demonstrada");
});

it("COOP-14 proveniência dos trechos e perdas declaradas", () => {
  const v = cooperarCom();
  expect(v.proveniencia.trechos).toEqual([
    {
      identidade: "trecho:0-" + 6 * H + ":A",
      origem: { inicio: 0, fim: 6 * H },
      modo: "consume",
      provas: ["meta-0"],
    },
  ]);
  expect(v.proveniencia.perdas).toContain("entradaPor-nao-transportado");
  expect(v.proveniencia.qualificacoes).toContain("suporte-nao-e-vigencia-oficial");
});

it("COR-COOP-01/02 fonte parcial pertinente não é promovida a determinado", () => {
  // Suspensão real dentro da janela, mas sem ciclo qualificado: 14 fica parcial
  // e 02 ainda determina a medida. Antes da correção o agregado era "determinado".
  const v = cooperarCom({
    ciclo: { identidade: "C1", janela },
    suspensoes: [susp("s", 2 * H, 3 * H)],
  });
  expect(v.efeitos.estado).toBe("parcial");
  expect(v.estadoMedida).toBe("determinado");
  expect(v.medida).toBeDefined();
  expect(v.conhecimento).toBe("parcial");
  expect(v.limitacoes).toContain("agregado-parcial:efeitos");
});

it("COR-COOP-03 limitação exterior à janela não bloqueia, mas é registrada", () => {
  const v = cooperarCom({
    ciclo: { identidade: "C1", janela },
    suspensoes: [susp("s", 6 * H, 7 * H)],
  });
  expect(v.efeitos.naoQualificado).toContain("ciclo-nao-qualificado:s");
  expect(v.efeitos.estado).toBe("parcial");
  expect(v.medida?.duracao).toBe(5 * H);
  expect(v.conhecimento).toBe("determinado");
  expect(v.limitacoes).toContain("efeitos-parciais");
});

it("COR-COOP-04 relevância indeterminada não vira irrelevância", () => {
  const v = cooperarCom({ coberturaDeSuspensoes: [] });
  expect(v.efeitos.naoQualificado).toContain("cobertura-de-suspensoes-nao-comprovada");
  // Motivo global: preservar a limitação; nunca declarar determinado.
  expect(v.conhecimento).not.toBe("determinado");
});

it("COR-COOP-07/08 suspensão vazia: cobertura atestada distinta de ausência de evidência", () => {
  const atestada = cooperarCom({ suspensoes: [], coberturaDeSuspensoes: [janela] });
  expect(atestada.estadoMedida).toBe("determinado");
  expect(atestada.conhecimento).toBe("determinado");
  const semCobertura = cooperarCom({ suspensoes: [], coberturaDeSuspensoes: [] });
  expect(semCobertura.conhecimento).not.toBe("determinado");
  expect(semCobertura.efeitos.naoQualificado).toContain("cobertura-de-suspensoes-nao-comprovada");
});

it("COR-COOP-10 jornada comprovadamente não útil distingue de jornada ausente", () => {
  const grade = [{ diaDaSemana: 4, inicio: "23:00", fim: "23:59" }];
  const v = cooperarCom({ calendario: calendario("UTC", grade) });
  expect(v.jornada.estado).toBe("determinado");
  expect(v.util).toEqual([]);
  expect(v.medida?.duracao).toBe(0);
  expect(v.conhecimento).toBe("determinado");
  const ausente = cooperarCom({ calendario: calendario("Invalid/Zone") });
  expect(ausente.jornada.estado).toBe("insuficiente");
  expect(ausente.medida).toBeUndefined();
});

it("COR-COOP-13 invalidade estrutural distinta de conhecimento insuficiente", () => {
  const r = cooperar({
    trajeto: trajeto(),
    interpretacoes: [contexto05()],
    suspensoes: [],
    coberturaDeSuspensoes: [janela],
    calendario: calendario(),
    janelaDeMedida: { inicio: 5, fim: 0 },
    compatibilidade: { id: "V", grupo: "g", procedencia: "p", evidencias: ["E"] },
  });
  expect(r.ok).toBe(false);
});

it("COR-COOP-15 N6 literal: [0,6), corte 5, medida [0,5)", () => {
  const refLiteral = (asOf = 5) => ({
    origem: "o",
    revisao: "r",
    asOf,
    precisao: "ms" as const,
    fusoDeclarado: "UTC",
  });
  const j6: Janela = { inicio: 0, fim: 6 };
  const l = {
    identidade: "a",
    referencia: refLiteral(),
    conteudo: {
      status: "A",
      grade: "G",
      modoTemporal: "consume",
      etapa: "assignment" as const,
      nextStageId: 2,
      inicio: { instante: 0, incluido: true },
      fim: { instante: 6, incluido: false },
    },
  };
  const r05 = interpretarStatus({
    corte: refLiteral(),
    observacao: {
      identidade: "obs",
      referencia: refLiteral(),
      conteudo: { status: "A", instante: 0 },
    },
    catalogo: { estado: "presente", grade: "G", linhas: [l] },
  });
  if (!r05.ok || r05.valor.conhecimento.estado !== "determinado") throw new Error("05");
  const evl = (id: string, x: SemPedido<Dado>) => ({
    identidade: id,
    referencia: refLiteral(),
    conteudo: { solicitacao: "P", ...x },
  });
  const rt = reconstruirTrajeto({
    solicitacao: "P",
    corte: refLiteral(),
    janela: j6,
    evidencias: [
      evl("ini", { tipo: "inicial", antesDe: 0, status: "A" }),
      evl("h", { tipo: "historico", janela: j6, completo: true, destinoNoInstante: true }),
      evl("m", {
        tipo: "interpretacao",
        status: "A",
        vigencia: j6,
        estavel: true,
        valor: { modo: "consume", etapa: "assignment", contexto: "triage" },
      }),
    ],
  });
  if (!rt.ok || rt.valor.conhecimento.estado !== "determinado") throw new Error("06");
  const traj = rt.valor.conhecimento.valor;
  const cal = calendario("UTC");
  const base = {
    trajeto: traj,
    interpretacoes: [{ evidencia: "m", contexto: r05.valor.conhecimento.valor }],
    coberturaDeSuspensoes: [j6],
    calendario: cal,
    janelaDeMedida: { inicio: 0, fim: 5 },
    compatibilidade: { id: "V", grupo: "g", procedencia: "p", evidencias: ["E"] as [string] },
  };
  const sem = cooperar({ ...base, suspensoes: [] });
  const com = cooperar({ ...base, suspensoes: [susp("s", 2, 3, { referencia: refLiteral() })] });
  if (!sem.ok || !com.ok) throw new Error("cooperar");
  expect(sem.valor.medida?.duracao).toBe(5);
  expect(com.valor.medida?.duracao).toBe(4);
  expect(traj.trechos.some((t) => t.intervalo.inicio <= 5 && 5 < t.intervalo.fim)).toBe(true);
});

it("B: identidade qualificada da execução é transportada a partir de EXE-001", () => {
  const evid = (over: Record<string, unknown> = {}) => ({
    solicitacao: "P",
    corte: ref(100),
    coberturaDeAcontecimentos: "comprovada" as const,
    acontecimentos: [
      { identidade: "c", tipo: "criacao" as const, instante: 0, referencia: ref(100) },
      { identidade: "f", tipo: "encerramento" as const, instante: 10, referencia: ref(100) },
    ],
    ...over,
  });
  expect(cooperarCom({ identidade: evid() }).proveniencia.execucao).toEqual({
    identidade: "P:ciclo:c:execucao:c",
    pertencimento: "demonstrado",
    evidencias: ["c", "f"],
  });
  const fora = cooperarCom({
    identidade: evid({
      acontecimentos: [
        { identidade: "c", tipo: "criacao" as const, instante: 10 * H, referencia: ref(100) },
      ],
    }),
  });
  expect(fora.proveniencia.execucao.pertencimento).toBe("insuficiente");
  const contra = cooperarCom({ identidade: evid({ ultimaReabertura: 99 }) });
  expect(contra.proveniencia.execucao.pertencimento).toBe("contraditorio");
  expect(cooperarCom().proveniencia.execucao.pertencimento).toBe("insuficiente");
});
