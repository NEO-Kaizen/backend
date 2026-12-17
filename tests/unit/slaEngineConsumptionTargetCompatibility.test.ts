import { expect, it } from "vitest";
import type { Referencia } from "../../src/modules/sla/engine/contracts/foundation.ts";
import type {
  DeclaracaoDeCompatibilidade,
  EntradaCompatibilidade,
  EvidenciaDaCompatibilidade,
  ReferenciasDaAvaliacao,
} from "../../src/modules/sla/engine/contracts/consumptionTargetCompatibility.ts";
import { validarCompatibilidade } from "../../src/modules/sla/engine/domain/validateConsumptionTargetCompatibility.ts";
import { derivarIdentidadeDeExecucao } from "../../src/modules/sla/engine/domain/deriveExecutionIdentity.ts";
import { resolverMetaEfetiva } from "../../src/modules/sla/engine/domain/resolveTarget.ts";
import { interpretarStatus } from "../../src/modules/sla/engine/domain/interpretStatus.ts";
import { reconstruirTrajeto } from "../../src/modules/sla/engine/domain/reconstructStatusTrajectory.ts";
import { cooperar } from "../../src/modules/sla/engine/domain/temporalCooperation.ts";
import type { EntradaCooperacao } from "../../src/modules/sla/engine/contracts/temporalCooperation.ts";
import type { CalendarioQualificado } from "../../src/modules/sla/engine/contracts/calendar.ts";
import type {
  ConsultaStatus,
  LinhaStatus,
} from "../../src/modules/sla/engine/contracts/statusMetadata.ts";
import type { EvidenciaTrajeto } from "../../src/modules/sla/engine/contracts/statusTrajectory.ts";

const ref = (asOf = 100): Referencia => ({
  origem: "o",
  revisao: "r",
  asOf,
  precisao: "ms",
  fusoDeclarado: "UTC",
});
const referencias = (over: Partial<ReferenciasDaAvaliacao> = {}): ReferenciasDaAvaliacao => ({
  solicitacao: "S",
  ciclo: "C1",
  execucao: "E1",
  politica: "POL",
  versao: "V1",
  instanteDeAvaliacao: 10,
  corte: ref(),
  unidade: "ms",
  precisao: "ms",
  ...over,
});
const ev = (
  origem: "consumo" | "alvo",
  over: Partial<EvidenciaDaCompatibilidade> = {},
): EvidenciaDaCompatibilidade => ({
  origem,
  referencia: referencias(),
  proveniencia: [origem + "-p"],
  conhecimento: "determinado",
  ...over,
});
const declaracao = (
  dimensoes: DeclaracaoDeCompatibilidade["dimensoes"],
): DeclaracaoDeCompatibilidade => ({ dimensoes, autoridade: "coord" });
function entrada(over: Partial<EntradaCompatibilidade> = {}): EntradaCompatibilidade {
  return { consumo: ev("consumo"), alvo: ev("alvo"), ...over };
}
function avaliar(x: EntradaCompatibilidade) {
  const r = validarCompatibilidade(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}
const dim = (x: EntradaCompatibilidade, d: string) =>
  avaliar(x).dimensoes.find((y) => y.dimensao === d)?.resultado;

it("CT-01 consumo e meta integralmente compatíveis", () => {
  const v = avaliar(entrada());
  expect(v.estado).toBe("determinado");
  expect(v.dimensoes.every((d) => d.resultado === "compativel")).toBe(true);
});

it("CT-02 instantes de processamento diferentes com declaração da mesma avaliação", () => {
  const x = entrada({
    alvo: ev("alvo", { referencia: referencias({ instanteDeAvaliacao: 11 }) }),
    declaracao: declaracao({ instante: "declarada" }),
  });
  expect(dim(x, "instante")).toBe("compativel");
  expect(avaliar(x).limitacoes).toContain("dimensao-resolvida-por-declaracao:instante");
});

it("CT-03/04/05 solicitação, ciclo e execução diferentes são incompatíveis", () => {
  expect(
    avaliar(entrada({ alvo: ev("alvo", { referencia: referencias({ solicitacao: "T" }) }) }))
      .estado,
  ).toBe("divergente");
  expect(
    dim(entrada({ alvo: ev("alvo", { referencia: referencias({ ciclo: "C2" }) }) }), "ciclo"),
  ).toBe("incompativel");
  expect(
    dim(entrada({ alvo: ev("alvo", { referencia: referencias({ execucao: "E2" }) }) }), "execucao"),
  ).toBe("incompativel");
});

it("CT-06/07 política/versão e instante incompatível", () => {
  expect(
    avaliar(entrada({ alvo: ev("alvo", { referencia: referencias({ versao: "V2" }) }) })).estado,
  ).toBe("divergente");
  const x = entrada({
    alvo: ev("alvo", { referencia: referencias({ instanteDeAvaliacao: 12 }) }),
    declaracao: declaracao({ instante: "incompativel" }),
  });
  expect(dim(x, "instante")).toBe("incompativel");
  expect(avaliar(x).estado).toBe("divergente");
});

it("CT-08 unidade ou precisão incompatível", () => {
  const invalida = {
    ...ev("alvo"),
    referencia: { ...referencias(), unidade: "s" },
  } as unknown as EvidenciaDaCompatibilidade;
  expect(validarCompatibilidade(entrada({ alvo: invalida })).ok).toBe(false);
  const declarada = entrada({
    alvo: ev("alvo", { referencia: referencias({ precisao: "ms" }) }),
    declaracao: declaracao({ unidade: "incompativel" }),
  });
  expect(dim(declarada, "unidade")).toBe("incompativel");
});

it("CT-09 identidade desconhecida não é incompatibilidade", () => {
  const x = entrada({
    consumo: ev("consumo", { referencia: referencias({ ciclo: undefined, execucao: undefined }) }),
    alvo: ev("alvo", { referencia: referencias({ ciclo: undefined, execucao: undefined }) }),
  });
  expect(dim(x, "ciclo")).toBe("insuficiente");
  expect(avaliar(x).estado).not.toBe("divergente");
});

it("CT-10/11/12 evidências contraditórias, consumo parcial e meta insuficiente", () => {
  expect(avaliar(entrada({ consumo: ev("consumo", { conhecimento: "divergente" }) })).estado).toBe(
    "divergente",
  );
  expect(avaliar(entrada({ consumo: ev("consumo", { conhecimento: "parcial" }) })).estado).toBe(
    "parcial",
  );
  expect(avaliar(entrada({ alvo: ev("alvo", { conhecimento: "insuficiente" }) })).estado).toBe(
    "parcial",
  );
});

it("CT-16 proveniência preservada", () => {
  const x = entrada({ declaracao: declaracao({ instante: "declarada" }) });
  expect(avaliar(x).proveniencia).toEqual({
    consumo: ["consumo-p"],
    alvo: ["alvo-p"],
    declaracao: "coord",
  });
});

it("CT-17 compatibilidade independe da relação aritmética entre C e T", () => {
  // A função não recebe valores de C ou T; saldos inferior, igual ou superior
  // compartilham as mesmas referências e produzem o mesmo resultado.
  const x = entrada();
  const saldos = [0 - 10, 0, 100];
  for (const _ of saldos) expect(avaliar(x).estado).toBe("determinado");
  expect(Object.keys(x)).toEqual(["consumo", "alvo"]);
});

it("CT-COOP EXE-001 → FND-015/016 → CT-001 com resultados reais", () => {
  const H = 3_600_000;
  const r = (asOf = 6 * H - 1) => ({
    origem: "o",
    revisao: "r",
    asOf,
    precisao: "ms" as const,
    fusoDeclarado: "UTC",
  });
  const janela = { inicio: 0, fim: 6 * H };
  // EXE-001 real
  const identidade = derivarIdentidadeDeExecucao({
    solicitacao: "P",
    corte: r(),
    coberturaDeAcontecimentos: "comprovada",
    acontecimentos: [
      { identidade: "c", tipo: "criacao", instante: 0, referencia: r() },
      { identidade: "f", tipo: "encerramento", instante: 5 * H, referencia: r() },
    ],
  });
  if (!identidade.ok || identidade.valor.conhecimento !== "determinado") throw new Error("EXE-001");
  const execucao = identidade.valor.execucoes[0]!;
  // FND-015 real
  const linha: LinhaStatus = {
    identidade: "a",
    referencia: r(),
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
    corte: r(),
    observacao: { identidade: "obs", referencia: r(), conteudo: { status: "A", instante: 0 } },
    catalogo: { estado: "presente", grade: "G", linhas: [linha] },
  };
  const i05 = interpretarStatus(c05);
  if (!i05.ok || i05.valor.conhecimento.estado !== "determinado") throw new Error("05");
  const ev = (id: string, x: Record<string, unknown>): EvidenciaTrajeto => ({
    identidade: id,
    referencia: r(),
    conteudo: { solicitacao: "P", ...x } as EvidenciaTrajeto["conteudo"],
  });
  const rt = reconstruirTrajeto({
    solicitacao: "P",
    corte: r(),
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
    interpretacoes: [{ evidencia: "m", contexto: i05.valor.conhecimento.valor }],
    suspensoes: [],
    coberturaDeSuspensoes: [janela],
    calendario,
    janelaDeMedida: { inicio: 0, fim: 5 * H },
    compatibilidade: { id: "V", grupo: "g", procedencia: "p", evidencias: ["E"] },
  };
  const consumo = cooperar(entrada15);
  if (!consumo.ok || consumo.valor.medida === undefined) throw new Error("015");
  // FND-016 real: mesma execução, duas metas (24h e 12h)
  const alvo = (minutos: number) => {
    const x = resolverMetaEfetiva({
      alvo: {
        solicitacao: "P",
        corte: r(),
        vinculo: {
          versaoDaPolitica: "Z",
          etapa: "triage",
          prioridade: 2,
          prioridadeQualificada: true,
          referencia: r(),
        },
        metas: [
          {
            identidade: "m1",
            versaoDaPolitica: "Z",
            etapa: "triage",
            prioridade: 2,
            minutos,
            referencia: r(),
            aplicabilidade: "aplicavel",
          },
        ],
        completudeDasMetas: "comprovada",
        coberturaDeSubstitutos: "comprovada",
      },
      execucao: execucao.execucao,
    });
    if (!x.ok || x.valor.conhecimento.estado !== "determinado") throw new Error("016");
    return x.valor.conhecimento.valor;
  };
  const alvo24 = alvo(24 * 60);
  const alvo12 = alvo(12 * 60);
  // A prioridade/meta mudou; consumo e identidade não.
  expect(alvo24.alvoEmMs).not.toBe(alvo12.alvoEmMs);
  expect(consumo.valor.medida.duracao).toBe(5 * H);
  expect(execucao.estado).toBe("encerrada");
  // CT-001 real
  const referencia = {
    solicitacao: execucao.solicitacao,
    ciclo: execucao.ciclo,
    execucao: execucao.execucao,
    politica: "POL",
    versao: "V1",
    instanteDeAvaliacao: 5 * H,
    corte: r(),
    unidade: "ms" as const,
    precisao: "ms" as const,
  };
  const evidencia = (origem: "consumo" | "alvo", provas: string[]) => ({
    origem,
    referencia,
    proveniencia: provas,
    conhecimento: "determinado" as const,
  });
  const compativel = validarCompatibilidade({
    consumo: evidencia("consumo", ["c"]),
    alvo: evidencia("alvo", ["t"]),
  });
  if (!compativel.ok) throw new Error(compativel.motivo);
  expect(compativel.valor.estado).toBe("determinado");
  expect(compativel.valor.proveniencia).toEqual({ consumo: ["c"], alvo: ["t"], declaracao: null });
  const outraExecucao = validarCompatibilidade({
    consumo: evidencia("consumo", ["c"]),
    alvo:
      evidencia("alvo", ["t2"]).origem === "alvo"
        ? {
            origem: "alvo",
            referencia: { ...referencia, execucao: "outra" },
            proveniencia: ["t2"],
            conhecimento: "determinado",
          }
        : evidencia("alvo", ["t2"]),
  });
  if (!outraExecucao.ok) throw new Error(outraExecucao.motivo);
  expect(outraExecucao.valor.estado).toBe("divergente");
  expect(alvo24.proveniencia.join(",")).toContain("matriz:");
});

it("C vinculação das referências aos resultados efetivamente avaliados", () => {
  const base = referencias();
  const evid = (
    origem: "consumo" | "alvo",
    execucao: string | null | undefined,
    referenciaExecucao = execucao,
  ) => ({
    origem,
    proveniencia: [origem],
    conhecimento: "determinado" as const,
    referencia: {
      ...base,
      ...(referenciaExecucao === null || referenciaExecucao === undefined
        ? {}
        : { execucao: referenciaExecucao }),
    },
    ...(execucao === undefined ? {} : { execucao }),
  });
  const estado = (
    ec: string | null | undefined,
    ea: string | null | undefined,
    rc = ec,
    ra = ea,
  ) => {
    const r = validarCompatibilidade({
      consumo: evid("consumo", ec, rc),
      alvo: evid("alvo", ea, ra),
    });
    if (!r.ok) throw new Error(r.motivo);
    return r.valor.estado;
  };
  expect(estado("E1", "E1")).toBe("determinado"); // C01
  expect(estado("E1", "E2")).toBe("divergente"); // C02
  expect(estado("E1", "E1", "E3", "E3")).toBe("divergente"); // C03
  expect(estado(null, "E1")).not.toBe("determinado"); // C04
  expect(estado("E1", "E1", "E2", "E2")).toBe("divergente"); // C05
  // C06: declaração positiva não supera a vinculação estrutural.
  const declarado = validarCompatibilidade({
    consumo: evid("consumo", "E1", "E2"),
    alvo: evid("alvo", "E1", "E2"),
    declaracao: declaracao({ execucao: "demonstrada" }),
  });
  if (!declarado.ok) throw new Error(declarado.motivo);
  expect(declarado.valor.estado).toBe("divergente");
  // C07: proveniência preservada.
  expect(avaliar(entrada()).proveniencia).toEqual({
    consumo: ["consumo-p"],
    alvo: ["alvo-p"],
    declaracao: null,
  });
});
