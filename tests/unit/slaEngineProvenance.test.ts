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
  LinhaStatus,
} from "../../src/modules/sla/engine/contracts/statusMetadata.ts";
import type {
  EntradaTrajeto,
  EvidenciaTrajeto,
} from "../../src/modules/sla/engine/contracts/statusTrajectory.ts";
import { normalizarFatos } from "../../src/modules/sla/engine/domain/normalizeFacts.ts";
import { interpretarStatus } from "../../src/modules/sla/engine/domain/interpretStatus.ts";
import { reconstruirTrajeto } from "../../src/modules/sla/engine/domain/reconstructStatusTrajectory.ts";
import {
  provenienciaDaNormalizacao,
  provenienciaDeInterpretacao,
  provenienciaDePrecedencia,
  transportarProveniencia,
} from "../../src/modules/sla/engine/domain/transportProvenance.ts";

const janela: Janela = { inicio: 0, fim: 6 };
const ref = (asOf = 5, revisao = "1", origem = "controle") => ({
  origem,
  revisao,
  asOf,
  precisao: "ms" as const,
  fusoDeclarado: "UTC",
});

function obs03(
  registro: string,
  identidade: string,
  instante: number,
  origem: string,
  destino: string,
  escritor = "W1",
  contexto = "C1",
  referencia = ref(),
): ObservacaoOperacional {
  return {
    registro,
    fato: {
      identidade,
      referencia,
      conteudo: {
        solicitacao: "P",
        escritor,
        contexto,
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

function linha05(
  id: string,
  inicio: number,
  fim: number,
  next: number,
  status = next === 2 ? "A" : "B",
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

function avaliar05(c: ConsultaStatus) {
  const r = interpretarStatus(c);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

function interpretar(c: ConsultaStatus) {
  const valor = avaliar05(c);
  if (valor.conhecimento.estado !== "determinado") throw new Error(valor.conhecimento.estado);
  return valor.conhecimento.valor;
}

type Dado = EvidenciaTrajeto["conteudo"];
type SemPedido<T> = T extends unknown ? Omit<T, "solicitacao"> : never;

function evidencia06(identidade: string, x: SemPedido<Dado>): EvidenciaTrajeto {
  return { identidade, referencia: ref(), conteudo: { solicitacao: "P", ...x } };
}

const mudanca06 = (id: string, evento: string, instante: number, origem: string, destino: string) =>
  evidencia06(id, { tipo: "mudanca", acontecimento: evento, instante, origem, destino });

const meta06 = (id: string, status: string, vigencia: Janela, contexto: "triage" | "mapping") =>
  evidencia06(id, {
    tipo: "interpretacao",
    status,
    vigencia,
    estavel: true,
    valor: { modo: "consume", etapa: "assignment", contexto },
  });

function trajeto06(evidencias: EvidenciaTrajeto[]) {
  const entrada: EntradaTrajeto = { solicitacao: "P", corte: ref(), janela, evidencias };
  const r = reconstruirTrajeto(entrada);
  if (!r.ok) throw new Error(r.motivo);
  if (r.valor.conhecimento.estado !== "determinado") throw new Error(r.valor.conhecimento.estado);
  return r.valor.conhecimento.valor;
}

const linhas = [linha05("lA0", 0, 2, 2), linha05("lB", 2, 4, 3), linha05("lA4", 4, 6, 2)];

// ------------------------------------------------------------------ A · elementar

it("PRV-A01 proveniência elementar: identidade, referência, escritor, contexto e revisão", () => {
  const n = normalizar(
    lote03([
      obs03("r2", "ev-2", 2, "A", "B", "W1", "C1", ref(5, "r1")),
      obs03("r4", "ev-4", 4, "B", "A", "W2", "C2", ref(5, "r2")),
    ]),
  );
  const r = provenienciaDaNormalizacao(n, [
    ["ev-2", "ato-2"],
    ["ev-4", "ato-4"],
  ]);
  if (!r.ok) throw new Error(r.motivo);
  expect(r.valor.estado).toBe("determinado");
  expect(
    r.valor.mudancas.map((m) => [
      m.identidade,
      m.acontecimento,
      m.escritor,
      m.contexto,
      m.referencia.revisao,
    ]),
  ).toEqual([
    ["ev-2", "ato-2", "W1", "C1", "r1"],
    ["ev-4", "ato-4", "W2", "C2", "r2"],
  ]);
  expect(r.valor.naoTransportadas).toEqual([]);
});

it("PRV-A02 rótulos distintos de precedência são preservados", () => {
  const n = normalizar(
    lote03(
      [obs03("r2", "ev-2", 2, "A", "B"), obs03("r4", "ev-4", 4, "B", "A")],
      [elo03("ev-2", "ev-4", "ORD-1"), elo03("ev-4", "ev-2", "ORD-2", ref(5, "r2"))],
    ),
  );
  expect(
    n.diretas.map(provenienciaDePrecedencia).map((p) => [p.rotulo, p.referencia.revisao]),
  ).toEqual([
    ["ORD-1", "1"],
    ["ORD-2", "r2"],
  ]);
});

// ------------------------------------------------------------------ B · identidade

it("PRV-B01 referência inequívoca, versão distinta de acontecimento e conteúdo equivalente", () => {
  const n = normalizar(
    lote03([obs03("r2", "ev-2", 2, "A", "B"), obs03("r2b", "ev-2b", 2, "A", "B")]),
  );
  const r = provenienciaDaNormalizacao(n, [
    ["ev-2", "ato-2"],
    ["ev-2b", "ato-2"],
  ]);
  if (!r.ok) throw new Error(r.motivo);
  // Duas versões do mesmo acontecimento não são fundidas.
  expect(r.valor.mudancas.map((m) => [m.identidade, m.acontecimento])).toEqual([
    ["ev-2", "ato-2"],
    ["ev-2b", "ato-2"],
  ]);
  expect(r.valor.mudancas[0]?.referencia).toEqual(ref());
});

it("PRV-B02 referência ausente é registrada, não inventada", () => {
  const n = normalizar(lote03([obs03("r2", "ev-2", 2, "A", "B")]));
  const r = provenienciaDaNormalizacao(n, []);
  if (!r.ok) throw new Error(r.motivo);
  expect(r.valor.mudancas).toEqual([]);
  expect(r.valor.naoTransportadas).toEqual(["mudanca:ev-2"]);
});

it("PRV-B03 identidade histórica ambígua interrompe o transporte", () => {
  const n = normalizar(lote03([obs03("r2", "ev-2", 2, "A", "B")]));
  expect(
    provenienciaDaNormalizacao(n, [
      ["ev-2", "ato-2"],
      ["ev-2", "ato-2b"],
    ]),
  ).toEqual({ ok: false, motivo: "identidade histórica ambígua: ev-2" });
});

// ------------------------------------------------------------------ C · sustentação

it("PRV-C01 uma prova, múltiplas concordantes e redundantes", () => {
  const um = interpretar(consulta05("A", 0, [linha05("a", 0, 8, 2)]));
  expect(provenienciaDeInterpretacao(um, "meta-a").provas).toEqual(["a"]);
  const varios = interpretar(consulta05("A", 0, [linha05("a", 0, 8, 2), linha05("b", 0, 8, 2)]));
  const p = provenienciaDeInterpretacao(varios, "meta-b");
  expect(p.provas).toEqual(["a", "b"]);
  expect(p.classificacao).toEqual({ etapa: "assignment", contexto: "triage" });
});

it("PRV-C02 provas incompatíveis não produzem proveniência", () => {
  const r = interpretarStatus(
    consulta05("A", 0, [linha05("a", 0, 8, 2), linha05("b", 0, 8, 3, "A")]),
  );
  expect(r.ok && r.valor.conhecimento.estado).toBe("divergente");
});

// ------------------------------------------------------------------ E · estados

it("PRV-E01 estados de 03 preservados: determinado, ausente, insuficiente, divergente, parcial", () => {
  const mapa: [string, string][] = [["ev-2", "ato-2"]];
  expect(
    provenienciaDaNormalizacao(normalizar(lote03([obs03("r2", "ev-2", 2, "A", "B")])), mapa),
  ).toMatchObject({ ok: true, valor: { estado: "determinado" } });
  const ausente = normalizar({
    solicitacao: "P",
    corte: ref(),
    janela,
    fonte: "F1",
    estado: "ausente",
  });
  expect(provenienciaDaNormalizacao(ausente, mapa)).toMatchObject({
    ok: true,
    valor: { estado: "ausente", mudancas: [] },
  });
  const insuficiente = normalizar({
    ...lote03([obs03("r2", "ev-2", 2, "A", "B")]),
    cobertura: { evidencia: "COB", referencia: ref(), conhecida: [], completa: [] },
  });
  expect(provenienciaDaNormalizacao(insuficiente, mapa)).toMatchObject({
    ok: true,
    valor: { estado: "insuficiente" },
  });
  const divergente = normalizar(
    lote03([obs03("r2", "ev-2", 2, "A", "B"), obs03("r2b", "ev-2", 3, "A", "B")]),
  );
  expect(provenienciaDaNormalizacao(divergente, mapa)).toMatchObject({
    ok: true,
    valor: { estado: "divergente" },
  });
  const parcial = normalizar({
    ...lote03([obs03("r2", "ev-2", 2, "A", "B")]),
    cobertura: {
      evidencia: "COB",
      referencia: ref(),
      conhecida: [janela],
      completa: [{ inicio: 0, fim: 5 }],
    },
  });
  expect(provenienciaDaNormalizacao(parcial, mapa)).toMatchObject({
    ok: true,
    valor: { estado: "parcial" },
  });
  // Operação inválida não é convertida em proveniência.
  const invalido = normalizarFatos({
    ...lote03([obs03("r2", "ev-2", 2, "A", "B")]),
    observacoes: [obs03("r2", "ev-2", 2, "A", "B"), obs03("r2", "ev-2", 3, "A", "B")],
  });
  expect(invalido.ok).toBe(false);
});

it("PRV-E02 estados de 05 preservados", () => {
  const base = consulta05("A", 0, [linha05("a", 0, 8, 2)]);
  expect(
    avaliar05({ ...base, catalogo: { estado: "ausente", fonte: "arquivo", referencia: ref() } })
      .conhecimento.estado,
  ).toBe("ausente");
  expect(avaliar05(consulta05("A", 0, [])).conhecimento.estado).toBe("insuficiente");
  expect(
    avaliar05(consulta05("A", 0, [linha05("a", 0, 8, 2), linha05("b", 0, 8, 3, "A")])).conhecimento
      .estado,
  ).toBe("divergente");
  expect(
    interpretarStatus(consulta05("A", 0, [linha05("a", 0, 8, 2), linha05("a", 0, 8, 3)])).ok,
  ).toBe(false);
});

// ------------------------------------------------------------------ F · propriedades

it("PRV-F01 determinismo, permutação e imutabilidade", () => {
  const lote = lote03(
    [obs03("r2", "ev-2", 2, "A", "B"), obs03("r4", "ev-4", 4, "B", "A")],
    [elo03("ev-2", "ev-4")],
  );
  const copia = structuredClone(lote);
  const mapa: [string, string][] = [
    ["ev-2", "ato-2"],
    ["ev-4", "ato-4"],
  ];
  const a = provenienciaDaNormalizacao(normalizar(lote), mapa);
  const b = provenienciaDaNormalizacao(
    normalizar({ ...lote, observacoes: [...lote.observacoes].reverse() }),
    mapa,
  );
  expect(b).toEqual(a);
  expect(lote).toEqual(copia);
});

it("PRV-F02 recuperabilidade e não fabricação na associação com a trajetória", () => {
  const n = normalizar(
    lote03(
      [obs03("r2", "ev-2", 2, "A", "B"), obs03("r4", "ev-4", 4, "B", "A")],
      [elo03("ev-2", "ev-4")],
    ),
  );
  const pm = provenienciaDaNormalizacao(n, [
    ["ev-2", "ato-2"],
    ["ev-4", "ato-4"],
  ]);
  if (!pm.ok) throw new Error(pm.motivo);
  const i0 = interpretar(consulta05("A", 0, linhas));
  const i2 = interpretar(consulta05("B", 2, linhas));
  const i4 = interpretar(consulta05("A", 4, linhas));
  const pi = [
    provenienciaDeInterpretacao(i0, "meta-obs-A-0"),
    provenienciaDeInterpretacao(i2, "meta-obs-B-2"),
    provenienciaDeInterpretacao(i4, "meta-obs-A-4"),
  ];
  const trajeto = trajeto06([
    evidencia06("inicial", { tipo: "inicial", antesDe: 0, status: "A" }),
    evidencia06("historico", {
      tipo: "historico",
      janela,
      completo: true,
      destinoNoInstante: true,
    }),
    mudanca06("ev-2", "ato-2", 2, "A", "B"),
    mudanca06("ev-4", "ato-4", 4, "B", "A"),
    evidencia06("ordem-0", { tipo: "precedencia", antes: "ato-2", depois: "ato-4" }),
    meta06("meta-obs-A-0", "A", { inicio: 0, fim: 2 }, "triage"),
    meta06("meta-obs-B-2", "B", { inicio: 2, fim: 4 }, "mapping"),
    meta06("meta-obs-A-4", "A", { inicio: 4, fim: 6 }, "triage"),
  ]);
  const transporte = transportarProveniencia(trajeto, {
    mudancas: pm.valor.mudancas,
    precedencias: n.diretas.map(provenienciaDePrecedencia),
    interpretacoes: pi,
  });
  expect(transporte.naoTransportadas).toEqual([]);
  // Toda identidade transportada existe na fonte: sem fabricação.
  const fontes = new Set(n.aceitas.map((o) => o.fato.identidade));
  for (const m of transporte.mudancas) expect(fontes.has(m.identidade)).toBe(true);
  // A conclusão de 06 permanece associada às provas transportadas.
  for (const trecho of trajeto.trechos)
    for (const prova of trecho.provas) {
      expect(transporte.interpretacoes.some((i) => i.evidencia === prova)).toBe(true);
    }
});

it("PRV-F03 adição futura preservada; substituição admissível altera", () => {
  const base = lote03([obs03("r2", "ev-2", 2, "A", "B")]);
  const mapa: [string, string][] = [["ev-2", "ato-2"]];
  const atual = provenienciaDaNormalizacao(normalizar(base), mapa);
  const futura = {
    ...obs03("rF", "ev-F", 5, "B", "A", "WX", "CX"),
    fato: {
      ...obs03("rF", "ev-F", 5, "B", "A").fato,
      referencia: ref(6),
    },
  };
  const comFutura = provenienciaDaNormalizacao(
    normalizar({ ...base, observacoes: [...base.observacoes, futura] }),
    mapa,
  );
  expect(comFutura).toEqual(atual);
  // Substituição de evidência admissível muda o conteúdo transportado.
  const substituida = lote03([obs03("r2", "ev-2", 2, "A", "B", "W2", "C2", ref(5, "r2"))]);
  expect(provenienciaDaNormalizacao(normalizar(substituida), mapa)).not.toEqual(atual);
});

it("PRV-F04 frente B não foi executada: o suporte permanece em 05, sem transporte de provas por região", () => {
  const r = interpretar(consulta05("A", 0, [linha05("a", 0, 8, 2)]));
  expect(r.suporte).toEqual({ inicio: 0, fim: 8 });
  expect(r.extensao).toEqual([{ inicio: 0, fim: 8 }]);
  // O pacote de proveniência de 05 transporta apenas as provas do instante.
  const p = provenienciaDeInterpretacao(r, "meta-obs-A-0");
  expect(Object.keys(p).sort()).toEqual([
    "classificacao",
    "evidencia",
    "identidade",
    "provas",
    "referencia",
    "status",
  ]);
  expect("extensao" in p).toBe(false);
  expect("suporte" in p).toBe(false);
});
