import { expect, it } from "vitest";
import {
  janela,
  referencia,
  somarDuracoes,
  type Janela,
} from "../../src/modules/sla/engine/contracts/foundation.ts";
import type {
  EntradaMedida,
  Fonte,
  Janelas,
  Vinculo,
} from "../../src/modules/sla/engine/contracts/temporalMeasure.ts";
import { medir } from "../../src/modules/sla/engine/domain/measure.ts";
import type {
  LoteDeObservacoes,
  ObservacaoOperacional,
} from "../../src/modules/sla/engine/contracts/operationalFacts.ts";
import { normalizarFatos } from "../../src/modules/sla/engine/domain/normalizeFacts.ts";
import type {
  ConsultaStatus,
  LinhaStatus,
} from "../../src/modules/sla/engine/contracts/statusMetadata.ts";
import { interpretarStatus } from "../../src/modules/sla/engine/domain/interpretStatus.ts";
import type {
  EntradaTrajeto,
  EvidenciaTrajeto,
} from "../../src/modules/sla/engine/contracts/statusTrajectory.ts";
import { reconstruirTrajeto } from "../../src/modules/sla/engine/domain/reconstructStatusTrajectory.ts";
import type { RepresentacaoHistorica } from "../../src/modules/sla/engine/contracts/identityDiagnosis.ts";
import { diagnosticar } from "../../src/modules/sla/engine/domain/diagnoseIdentity.ts";

/**
 * SLA-IMP-FND-012 · compatibilização de conhecimento e corte.
 * Demonstração com componentes reais. Decisões N5/N6 registradas na documentação.
 */

const janela06: Janela = { inicio: 0, fim: 6 };
const ref = (asOf = 5, revisao = "1", origem = "controle") => ({
  origem,
  revisao,
  asOf,
  precisao: "ms" as const,
  fusoDeclarado: "UTC",
});

// ------------------------------------------------------------------ 02

const j = (inicio: number, fim: number) => ({ inicio, fim });
const plena = [j(0, 8)];
function fonte(id: string, janelas: Janelas, cobertura = plena as Janelas, asOf = 8): Fonte {
  return {
    estado: "determinado",
    valor: {
      identidade: id,
      referencia: ref(asOf, id),
      conteudo: { solicitacao: "S", ciclo: "C", cobertura, janelas },
    },
  };
}
function vinculo(abrangencia: Janelas = plena, asOf = 8): Vinculo {
  return {
    id: "V",
    grupo: "conjunto",
    procedencia: "ensaio",
    solicitacao: "S",
    ciclo: "C",
    corte: "R",
    asOf,
    finalidade: "medida-temporal",
    fontes: { ativos: "A", uteis: "U", suspensos: "P" },
    abrangencia,
    conclusao: "compativel",
    evidencias: ["E"],
  };
}
function entrada02(inicioDaAnalise = 0, asOf = 8, cobertura: Janelas = plena): EntradaMedida {
  return {
    solicitacao: "S",
    ciclo: "C",
    inicioDaAnalise,
    asOf,
    referenciaDoCorte: { id: "R", referencia: ref(asOf, "0") },
    vinculosDeCompatibilidade: [vinculo(cobertura, asOf)],
    ativos: fonte("A", cobertura, cobertura, asOf),
    uteis: fonte("U", cobertura, cobertura, asOf),
    suspensos: fonte("P", [], cobertura, asOf),
  };
}
function resultado02(x: EntradaMedida) {
  const r = medir(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}
function integral02(x: EntradaMedida) {
  const r = resultado02(x);
  if (r.estado !== "determinado") throw new Error(r.estado);
  return r.valor;
}

// ------------------------------------------------------------------ 03

function obs03(registro: string, identidade: string, t: number): ObservacaoOperacional {
  return {
    registro,
    fato: {
      identidade,
      referencia: ref(),
      conteudo: {
        solicitacao: "P",
        escritor: "W1",
        tipo: "transicao",
        origem: "A",
        destino: "B",
        efetivo: t,
      },
    },
  };
}
type LotePresente = Extract<LoteDeObservacoes, { estado: "presente" }>;
function lote03(
  observacoes: ObservacaoOperacional[],
  cobertura: Janela[] = [janela06],
): LotePresente {
  return {
    solicitacao: "P",
    corte: ref(),
    janela: janela06,
    fonte: "F1",
    estado: "presente",
    observacoes,
    precedencias: [],
    cobertura: { evidencia: "COB", referencia: ref(), conhecida: [janela06], completa: cobertura },
  };
}
function avaliar03(x: LoteDeObservacoes) {
  const r = normalizarFatos(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

// ------------------------------------------------------------------ 06

type Dado = EvidenciaTrajeto["conteudo"];
type SemPedido<T> = T extends unknown ? Omit<T, "solicitacao"> : never;
function ev06(identidade: string, x: SemPedido<Dado>, asOf = 5): EvidenciaTrajeto {
  return { identidade, referencia: ref(asOf), conteudo: { solicitacao: "P", ...x } };
}
function lote06(evidencias: EvidenciaTrajeto[]): EntradaTrajeto {
  return { solicitacao: "P", corte: ref(), janela: janela06, evidencias };
}
function conhecimento06(evidencias: EvidenciaTrajeto[]) {
  const r = reconstruirTrajeto(lote06(evidencias));
  if (!r.ok) throw new Error(r.motivo);
  return r.valor.conhecimento;
}
const base06: EvidenciaTrajeto[] = [
  ev06("inicial", { tipo: "inicial", antesDe: 0, status: "A" }),
  ev06("historico", {
    tipo: "historico",
    janela: janela06,
    completo: true,
    destinoNoInstante: true,
  }),
  ev06("meta-A", {
    tipo: "interpretacao",
    status: "A",
    vigencia: janela06,
    estavel: true,
    valor: { modo: "consume", etapa: "assignment", contexto: "triage" },
  }),
];

// ------------------------------------------------------------------ 08

function linha08(id: string, inicio: number, fim: number): LinhaStatus {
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
function consulta08(t: number, linhas: LinhaStatus[]): ConsultaStatus {
  return {
    corte: ref(),
    observacao: {
      identidade: "obs-" + t,
      referencia: ref(),
      conteudo: { status: "A", instante: t },
    },
    catalogo: { estado: "presente", grade: "G", linhas },
  };
}
function interpretar08(c: ConsultaStatus) {
  const r = interpretarStatus(c);
  if (!r.ok) throw new Error(r.motivo);
  if (r.valor.conhecimento.estado !== "determinado") throw new Error(r.valor.conhecimento.estado);
  return r.valor.conhecimento.valor;
}

// ------------------------------------------------------------------ 011

function rep(id: string, dados: Partial<RepresentacaoHistorica> = {}): RepresentacaoHistorica {
  return {
    solicitacao: "P",
    registro: "reg-" + id,
    representacao: "rep-" + id,
    status: "5",
    assinatura: "conteudo-" + id,
    disponibilidade: ref(),
    ...dados,
  };
}
function diagnosticar11(representacoes: RepresentacaoHistorica[]) {
  const r = diagnosticar({ solicitacao: "P", corte: ref(), representacoes });
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

// ================================================================ CON

it("CON-01 determinação fundamentada pela medida real", () => {
  const v = integral02(entrada02());
  expect(v.duracao).toBe(8);
  expect(v.proveniencia.fontes.ativos.identidade).toBe("A");
  expect(v.intervalosEfetivos).toEqual([{ inicio: 0, fim: 8 }]);
});

it("CON-02 divergência relevante da fonte ativa impede determinação", () => {
  const divergente: Fonte = { estado: "divergente", evidencias: ["A", "A2"] };
  const r = resultado02({ ...entrada02(), ativos: divergente });
  expect(r.estado).toBe("divergente");
});

it("CON-03 irrelevância demonstrada: agregado divergente não substitui a avaliação da dependência", () => {
  const a = rep("a", {
    registro: "X",
    representacao: "R1",
    acontecimento: "ato-1",
    assinatura: "um",
  });
  const b = rep("b", {
    registro: "X",
    representacao: "R2",
    acontecimento: "ato-1",
    assinatura: "dois",
  });
  const c = rep("c", { acontecimento: "ato-9", assinatura: "igual" });
  const d = rep("d", { acontecimento: "ato-9", assinatura: "igual" });
  const v = diagnosticar11([a, b, c, d]);
  expect(v.estado).toBe("divergente");
  // O par c/d é independente da colisão X/R1/R2 e aparece como equivalente de acontecimento.
  expect(v.achados).toContainEqual({
    tipo: "mesmo-acontecimento-equivalente",
    registros: ["reg-c", "reg-d"],
  });
  expect(v.achados).toContainEqual({ tipo: "colisao", identificador: "X", usos: ["R1", "R2"] });
});

it("CON-04 relevância indeterminada não é tratada como irrelevância", () => {
  const v = diagnosticar11([rep("a"), rep("b")]);
  expect(v.estado).toBe("insuficiente");
  expect(v.achados).toEqual([{ tipo: "identidade-insuficiente", registros: ["reg-a", "reg-b"] }]);
});

it("CON-05 e CON-06 parcialidade real: parcela comprovada distinta de resultado integral", () => {
  const parcial = resultado02(entrada02(0, 8, [j(0, 5)]));
  expect(parcial.estado).toBe("parcial");
  if (parcial.estado !== "parcial") throw new Error("estado");
  expect(parcial.parcela.duracao).toBe(5);
  expect(parcial.cobertura).toEqual([{ inicio: 0, fim: 5 }]);
  expect(parcial.lacunas).toEqual(["cobertura comum incompleta"]);
  const integral = integral02(entrada02());
  expect(integral.duracao).toBe(8);
  expect(parcial.parcela.duracao).not.toBe(integral.duracao);
});

it("CON-07 insuficiência e divergência simultâneas são preservadas sem hierarquia imposta", () => {
  const a = rep("a", { acontecimento: "ato-1", assinatura: "um" });
  const b = rep("b", { acontecimento: "ato-1", assinatura: "dois" });
  const c = rep("c");
  const d = rep("d");
  const v = diagnosticar11([a, b, c, d]);
  const tipos = v.achados.map((x) => x.tipo);
  expect(tipos).toContain("mesmo-acontecimento-incompativel");
  expect(tipos).toContain("identidade-insuficiente");
  // Ambos permanecem nos achados; o agregado não os apaga.
  expect(v.estado).toBe("divergente");
});

it("CON-08 ausência comprovada distinta de ausência de evidência", () => {
  const ausente = avaliar03({
    solicitacao: "P",
    corte: ref(),
    janela: janela06,
    fonte: "F1",
    estado: "ausente",
  });
  expect(ausente.conhecimento.estado).toBe("ausente");
  const semCobertura = avaliar03({
    ...lote03([obs03("r2", "ev-2", 2)]),
    cobertura: { evidencia: "COB", referencia: ref(), conhecida: [], completa: [] },
  });
  expect(semCobertura.conhecimento.estado).toBe("insuficiente");
});

it("CON-09 invalidade estrutural não é conclusão de domínio", () => {
  const r = medir({ ...entrada02(), solicitacao: "" } as EntradaMedida);
  expect(r.ok).toBe(false);
});

it("CON-11 primeiro impedimento é preservado sem fabricar causas adicionais", () => {
  const k = conhecimento06(base06.filter((e) => e.identidade !== "historico"));
  expect(k.estado).toBe("insuficiente");
  if (k.estado !== "insuficiente") throw new Error("estado");
  expect(k.lacunas.length).toBe(1);
});

it("CON-12 composição não promove conhecimento não sustentado", () => {
  const semMeta = base06.filter((e) => e.identidade !== "meta-A");
  expect(conhecimento06(semMeta).estado).toBe("insuficiente");
  const comFutura = [...semMeta, ev06("futura", { tipo: "snapshot", instante: 3, status: "A" }, 6)];
  expect(conhecimento06(comFutura).estado).toBe("insuficiente");
});

// ================================================================ TEM

it("TEM-01 / TEM-02 / TEM-10: ocupação em [0,6) com corte 5 não autoriza duração após 5", () => {
  const t = conhecimento06([
    ...base06,
    ev06("foto-5", { tipo: "snapshot", instante: 5, status: "A" }),
  ]);
  expect(t.estado).toBe("determinado");
  if (t.estado !== "determinado") throw new Error("estado");
  expect(t.valor.sustentacao).toContain("foto-5");
  const medida = integral02(entrada02(0, 5));
  expect(medida.duracao).toBe(5);
  expect(medida.intervalosEfetivos).toEqual([{ inicio: 0, fim: 5 }]);
});

it("TEM-03 / TEM-09: acontecimento anterior disponibilizado depois não é conhecido; futuro não interfere", () => {
  const tardia = ev06("tardia", { tipo: "snapshot", instante: 4, status: "A" }, 6);
  const r = reconstruirTrajeto(lote06([...base06, tardia]));
  if (!r.ok) throw new Error(r.motivo);
  expect(r.valor.excluidas).toEqual(["tardia"]);
  expect(r.valor.conhecimento).toEqual(conhecimento06(base06));
});

it("TEM-04: metadado prospectivo conhecido no corte pode exceder o corte; não é ocupação histórica", () => {
  const r = interpretar08(consulta08(5, [linha08("a", 4, 8)]));
  expect(r.suporte).toEqual({ inicio: 4, fim: 8 });
  expect(r.suporte.fim).toBeGreaterThan(r.corte.asOf);
  // A trajetória em [0,6) não representa ocupação no ponto 6.
  const t = conhecimento06(base06);
  expect(t.estado).toBe("determinado");
  if (t.estado === "determinado") expect(t.valor.trechos.at(-1)?.intervalo.fim).toBe(6);
});

it("TEM-05: janela vazia tem regras locais distintas", () => {
  const pontual = integral02(entrada02(0, 0));
  expect(pontual.duracao).toBe(0);
  expect(
    conhecimento06(
      base06.map((e) =>
        e.identidade === "historico"
          ? ev06("historico", {
              tipo: "historico",
              janela: { inicio: 0, fim: 0 },
              completo: true,
              destinoNoInstante: true,
            })
          : e,
      ),
    ).estado,
  ).toBe("insuficiente");
});

it("TEM-06 / TEM-07: limites seguros e precisão declarada", () => {
  const m = Number.MAX_SAFE_INTEGER;
  expect(somarDuracoes(m, 1).ok).toBe(false);
  expect(janela({ inicio: 0, fim: m }).ok).toBe(true);
  expect(janela({ inicio: -1, fim: m }).ok).toBe(false);
  expect(janela({ inicio: m, fim: m }).ok).toBe(true);
  expect(
    referencia({ origem: "o", revisao: "r", asOf: 1, precisao: "s", fusoDeclarado: "UTC" }),
  ).toBe(false);
  expect(
    referencia({ origem: "o", revisao: "r", asOf: 1, precisao: "ms", fusoDeclarado: "UTC" }),
  ).toBe(true);
});

it("TEM-08: regiões sustentadas e não sustentadas são preservadas; 06 é conservador", () => {
  const r = interpretar08(consulta08(1, [linha08("a", 0, 2), linha08("b", 4, 6)]));
  expect(r.extensao).toEqual([
    { inicio: 0, fim: 2 },
    { inicio: 4, fim: 6 },
  ]);
  expect(r.sustentacao.excluidos.map((e) => [e.intervalo, e.motivo])).toEqual([
    [{ inicio: 2, fim: 4 }, "sem-evidencia"],
  ]);
  const conflito = [...base06, ev06("foto-x", { tipo: "snapshot", instante: 1, status: "B" })];
  expect(conhecimento06(conflito).estado).toBe("divergente");
});
