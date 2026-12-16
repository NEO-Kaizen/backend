import { expect, it } from "vitest";
import type { Janela } from "../../src/modules/sla/engine/contracts/foundation.ts";
import type {
  LoteDeObservacoes,
  Normalizacao,
  ObservacaoOperacional,
  Precedencia,
} from "../../src/modules/sla/engine/contracts/operationalFacts.ts";
import type {
  ConsultaStatus,
  ContextoTemporalStatus,
  LinhaStatus,
} from "../../src/modules/sla/engine/contracts/statusMetadata.ts";
import type {
  EntradaTrajeto,
  EvidenciaTrajeto,
  Trajeto,
} from "../../src/modules/sla/engine/contracts/statusTrajectory.ts";
import type { ProvenienciaDeSustentacao } from "../../src/modules/sla/engine/contracts/provenance.ts";
import { normalizarFatos } from "../../src/modules/sla/engine/domain/normalizeFacts.ts";
import { interpretarStatus } from "../../src/modules/sla/engine/domain/interpretStatus.ts";
import { reconstruirTrajeto } from "../../src/modules/sla/engine/domain/reconstructStatusTrajectory.ts";
import {
  provenienciaDaNormalizacao,
  provenienciaDeInterpretacao,
  provenienciaDeSustentacao,
  transportarProveniencia,
} from "../../src/modules/sla/engine/domain/transportProvenance.ts";

/**
 * SLA-IMP-FND-010-C02 · complementação da etapa C.
 *
 * Cadeia: acontecimentos → 03 → mudanças de 06; 05 → 010-A (sustentação) →
 * 010-B (transporte) → qualificação da entrada de 06; 06 reconstrói.
 * Oráculo literal escrito à mão. As qualificações externas são identificadas.
 */

const janela: Janela = { inicio: 0, fim: 6 };
const ref = (asOf = 5, revisao = "1") => ({
  origem: "controle",
  revisao,
  asOf,
  precisao: "ms" as const,
  fusoDeclarado: "UTC",
});

// ------------------------------------------------------------------ 03

function obs03(
  registro: string,
  identidade: string,
  instante: number,
  origem: string,
  destino: string,
  referencia = ref(),
): ObservacaoOperacional {
  return {
    registro,
    fato: {
      identidade,
      referencia,
      conteudo: {
        solicitacao: "P",
        escritor: "W1",
        tipo: "transicao",
        origem,
        destino,
        efetivo: instante,
      },
    },
  };
}
function elo03(antes: string, depois: string, evidencia = "ORD", referencia = ref()): Precedencia {
  return { antes, depois, evidencia, referencia };
}
type LotePresente = Extract<LoteDeObservacoes, { estado: "presente" }>;
function lote03(
  observacoes: ObservacaoOperacional[],
  precedencias: Precedencia[] = [],
): LotePresente {
  return {
    solicitacao: "P",
    corte: ref(),
    janela,
    fonte: "F1",
    estado: "presente",
    observacoes,
    precedencias,
    cobertura: { evidencia: "COB", referencia: ref(), conhecida: [janela], completa: [janela] },
  };
}
function normalizar(entrada: LoteDeObservacoes): Normalizacao {
  const r = normalizarFatos(entrada);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}
function fatosDeterminados(n: Normalizacao) {
  if (n.conhecimento.estado !== "determinado") throw new Error("03: " + n.conhecimento.estado);
  return n.conhecimento.valor;
}

// ------------------------------------------------------------------ 05

function linha05(
  id: string,
  inicio: number,
  fim: number,
  next: number,
  status: string,
): LinhaStatus {
  return {
    identidade: id,
    referencia: ref(),
    conteudo: {
      status,
      grade: "G",
      modoTemporal: "consume",
      etapa: "assignment",
      nextStageId: next,
      inicio: { instante: inicio, incluido: true },
      fim: { instante: fim, incluido: false },
    },
  };
}
function consulta05(status: string, instante: number, linhas: LinhaStatus[]): ConsultaStatus {
  return {
    corte: ref(),
    observacao: {
      identidade: "obs-" + status + "-" + instante,
      referencia: ref(),
      conteudo: { status, instante },
    },
    catalogo: { estado: "presente", grade: "G", linhas },
  };
}
function interpretar(c: ConsultaStatus): ContextoTemporalStatus {
  const r = interpretarStatus(c);
  if (!r.ok) throw new Error(r.motivo);
  if (r.valor.conhecimento.estado !== "determinado") throw new Error(r.valor.conhecimento.estado);
  return r.valor.conhecimento.valor;
}
function valorDe05(r: ContextoTemporalStatus) {
  if (r.etapa === "assignment") {
    if (r.contexto !== "triage" && r.contexto !== "mapping") throw new Error("contexto");
    return { modo: "consume" as const, etapa: r.etapa, contexto: r.contexto };
  }
  return { modo: "consume" as const, etapa: r.etapa, contexto: null };
}

// ------------------------------------------------------------------ 06

type Dado = EvidenciaTrajeto["conteudo"];
type SemPedido<T> = T extends unknown ? Omit<T, "solicitacao"> : never;
function evidencia06(identidade: string, x: SemPedido<Dado>): EvidenciaTrajeto {
  return { identidade, referencia: ref(), conteudo: { solicitacao: "P", ...x } };
}
function lote06(evidencias: EvidenciaTrajeto[]): EntradaTrajeto {
  return { solicitacao: "P", corte: ref(), janela, evidencias };
}
function avaliar06(evidencias: EvidenciaTrajeto[]) {
  return reconstruirTrajeto(lote06(evidencias));
}
function conhecimento06(evidencias: EvidenciaTrajeto[]) {
  const r = avaliar06(evidencias);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor.conhecimento;
}
function positivo06(evidencias: EvidenciaTrajeto[]): Trajeto {
  const k = conhecimento06(evidencias);
  if (k.estado !== "determinado") throw new Error(JSON.stringify(k));
  return k.valor;
}

// ------------------------------------------------------------------ cenário

const grade = [
  linha05("a1", 0, 2, 2, "A"),
  linha05("b1", 2, 4, 3, "B"),
  linha05("a2", 4, 6, 2, "A"),
];
const eventos = new Map([
  ["ev-2", "ato-2"],
  ["ev-4", "ato-4"],
]);

function cenario() {
  const n = normalizar(
    lote03(
      [obs03("r2", "ev-2", 2, "A", "B"), obs03("r4", "ev-4", 4, "B", "A")],
      [elo03("ev-2", "ev-4")],
    ),
  );
  const r0 = interpretar(consulta05("A", 0, grade));
  const r2 = interpretar(consulta05("B", 2, grade));
  const r4 = interpretar(consulta05("A", 4, grade));

  // Mudanças de 06 efetivamente derivadas dos fatos normalizados por 03.
  const mudancas: EvidenciaTrajeto[] = fatosDeterminados(n).fatos.map((f) => {
    const c = f.conteudo;
    if (
      c.tipo !== "transicao" ||
      c.efetivo === undefined ||
      c.origem === undefined ||
      c.destino === undefined
    )
      throw new Error("transição incompleta");
    const acontecimento = eventos.get(f.identidade);
    if (!acontecimento) throw new Error("sem acontecimento");
    return {
      identidade: f.identidade,
      referencia: f.referencia,
      conteudo: {
        solicitacao: c.solicitacao,
        tipo: "mudanca",
        acontecimento,
        instante: c.efetivo,
        origem: c.origem,
        destino: c.destino,
      },
    };
  });
  const precedencias: EvidenciaTrajeto[] = fatosDeterminados(n).diretas.map((p, i) => {
    const antes = eventos.get(p.antes);
    const depois = eventos.get(p.depois);
    if (antes === undefined || depois === undefined) throw new Error("aresta sem acontecimento");
    return {
      identidade: "ordem-" + i,
      referencia: p.referencia,
      conteudo: {
        solicitacao: "P",
        tipo: "precedencia",
        antes,
        depois,
      },
    };
  });
  const interpretacoes: EvidenciaTrajeto[] = [r0, r2, r4].map((r) =>
    evidencia06("meta-" + r.observacao.identidade, {
      tipo: "interpretacao",
      status: r.observacao.conteudo.status,
      vigencia: r.suporte,
      estavel: r.uniforme,
      valor: valorDe05(r),
    }),
  );
  // Qualificações externas explícitas: estado anterior e atestado de completude.
  const inicial = evidencia06("inicial-" + r0.observacao.identidade, {
    tipo: "inicial",
    antesDe: 0,
    status: r0.observacao.conteudo.status,
  });
  const historico = evidencia06("historico", {
    tipo: "historico",
    janela,
    completo: true,
    destinoNoInstante: true,
  });
  const evidencias = [inicial, historico, ...mudancas, ...precedencias, ...interpretacoes];

  const sustentacoes: ProvenienciaDeSustentacao[] = [r0, r2, r4].map((r) =>
    provenienciaDeSustentacao(r, "meta-" + r.observacao.identidade),
  );
  const pm = provenienciaDaNormalizacao(n, [...eventos]);
  if (!pm.ok) throw new Error(pm.motivo);
  const pi = [r0, r2, r4].map((r) =>
    provenienciaDeInterpretacao(r, "meta-" + r.observacao.identidade),
  );
  return { n, r0, r2, r4, evidencias, sustentacoes, pm, pi, inicial, historico };
}

/**
 * Prepara a entrada final de 06 usando a proveniência transportada:
 * - omite a interpretação cuja sustentação não pôde ser transportada;
 * - deriva `estavel` da classificação dos segmentos transportados.
 * Não consome diretamente no componente: qualifica a entrada antes do acionamento.
 */
function prepararComTransporte(
  base: EvidenciaTrajeto[],
  transporte: ReturnType<typeof transportarProveniencia>,
): EvidenciaTrajeto[] {
  const saida: EvidenciaTrajeto[] = [];
  for (const e of base) {
    if (e.conteudo.tipo !== "interpretacao") {
      saida.push(e);
      continue;
    }
    const meta = e.conteudo;
    const s = transporte.sustentacoes.find((x) => x.evidencia === e.identidade);
    const omissa = transporte.naoTransportadas.some((x) => x.includes(e.identidade));
    if (!s || omissa) continue;
    const sobrepostas = s.segmentos.filter(
      (seg) => seg.intervalo.inicio < meta.vigencia.fim && meta.vigencia.inicio < seg.intervalo.fim,
    );
    if (!sobrepostas.length) continue;
    const classes = new Set(sobrepostas.map((seg) => JSON.stringify(seg.classificacao)));
    saida.push({ ...e, conteudo: { ...meta, estavel: meta.estavel && classes.size === 1 } });
  }
  return saida;
}

// ================================================================ casos

it("COOP-01 cadeia positiva: 03 → 05 → 010-A → 010-B → qualificação → 06", () => {
  const { n, r0, r2, r4, evidencias, sustentacoes, pm, pi } = cenario();
  expect(n.conhecimento.estado).toBe("determinado");

  // Primeira passagem: entradas preparadas por saídas reais de 03 e 05.
  const provisorio = positivo06(evidencias);
  expect(provisorio.trechos.map((x) => x.status)).toEqual(["A", "B", "A"]);

  // 010-B: transporte da sustentação produzida por 010-A.
  const transporte = transportarProveniencia(provisorio, {
    mudancas: pm.valor.mudancas,
    precedencias: [],
    interpretacoes: pi,
    sustentacoes,
  });
  expect(transporte.naoTransportadas).toEqual([]);

  // A informação transportada qualifica a entrada final.
  const final = prepararComTransporte(evidencias, transporte);
  const t = positivo06(final);

  // Oráculo literal independente.
  const esperado = ["A", "A", "B", "B", "A", "A"] as const;
  for (const [ponto, status] of esperado.entries()) {
    expect(
      t.trechos
        .filter(({ intervalo: j }) => j.inicio <= ponto && ponto < j.fim)
        .map((x) => x.status),
    ).toEqual([status]);
  }
  expect(t.trechos.map((x) => [x.intervalo.inicio, x.intervalo.fim])).toEqual([
    [0, 2],
    [2, 4],
    [4, 6],
  ]);
  // As provas por segmento vêm de 05, não do instante isolado.
  expect(sustentacoes.map((s) => [s.evidencia, s.segmentos.map((x) => x.provas)])).toEqual([
    ["meta-obs-A-0", [["a1"], ["a2"]]],
    ["meta-obs-B-2", [["b1"]]],
    ["meta-obs-A-4", [["a1"], ["a2"]]],
  ]);
  // Suporte e uniformidade são computacionais, não oficiais.
  expect([r0.suporte, r2.suporte, r4.suporte]).toEqual([
    { inicio: 0, fim: 2 },
    { inicio: 2, fim: 4 },
    { inicio: 4, fim: 6 },
  ]);
});

it("COOP-02 mudança de sustentação sem mudança de classificação é preservada", () => {
  const linhas = [linha05("x1", 0, 4, 2, "A"), linha05("x2", 4, 6, 2, "A")];
  const r = interpretar(consulta05("A", 2, linhas));
  expect(r.uniforme).toBe(true);
  expect(r.suporte).toEqual({ inicio: 0, fim: 6 });
  expect(r.sustentacao.segmentos.map((s) => [s.intervalo, s.provas])).toEqual([
    [{ inicio: 0, fim: 4 }, ["x1"]],
    [{ inicio: 4, fim: 6 }, ["x2"]],
  ]);
});

it("NEG-01 remoção de sustentação impede declarar a cooperação fundamentada", () => {
  const { evidencias, sustentacoes, pm, pi } = cenario();
  const provisorio = positivo06(evidencias);
  // Remove a sustentação de uma interpretação necessária.
  const parciais = sustentacoes.filter((s) => s.evidencia !== "meta-obs-B-2");
  const transporte = transportarProveniencia(provisorio, {
    mudancas: pm.valor.mudancas,
    precedencias: [],
    interpretacoes: pi,
    sustentacoes: parciais,
  });
  expect(transporte.naoTransportadas.length).toBeGreaterThan(0);
  const final = prepararComTransporte(evidencias, transporte);
  expect(conhecimento06(final).estado).toBe("insuficiente");
});

it("NEG-02 associação incompatível é rejeitada ou explicitada", () => {
  const { evidencias, sustentacoes, pm, pi } = cenario();
  const provisorio = positivo06(evidencias);
  const trocada = sustentacoes.map((s) =>
    s.evidencia === "meta-obs-A-0"
      ? {
          ...s,
          segmentos: s.segmentos.map((x) => ({
            ...x,
            classificacao: { etapa: "assignment", contexto: "mapping" } as const,
          })),
        }
      : s,
  );
  const transporte = transportarProveniencia(provisorio, {
    mudancas: pm.valor.mudancas,
    precedencias: [],
    interpretacoes: pi,
    sustentacoes: trocada,
  });
  expect(transporte.naoTransportadas).toContain("classificacao-incompativel:meta-obs-A-0");
  const final = prepararComTransporte(evidencias, transporte);
  expect(conhecimento06(final).estado).toBe("insuficiente");
});

it("NEG-03 qualificação externa indispensável não é substituída pelo suporte computacional", () => {
  const { evidencias } = cenario();
  // Sem o atestado de completude histórica, o suporte de 05 não basta.
  const semHistorico = evidencias.filter((e) => e.conteudo.tipo !== "historico");
  expect(conhecimento06(semHistorico).estado).toBe("insuficiente");
  const semDestino = evidencias.map((e) =>
    e.conteudo.tipo === "historico"
      ? evidencia06("historico", {
          tipo: "historico",
          janela,
          completo: true,
          destinoNoInstante: false,
        })
      : e,
  );
  expect(conhecimento06(semDestino).estado).toBe("insuficiente");
});
