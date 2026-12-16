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
} from "../../src/modules/sla/engine/contracts/statusTrajectory.ts";
import { normalizarFatos } from "../../src/modules/sla/engine/domain/normalizeFacts.ts";
import { interpretarStatus } from "../../src/modules/sla/engine/domain/interpretStatus.ts";
import { reconstruirTrajeto } from "../../src/modules/sla/engine/domain/reconstructStatusTrajectory.ts";
import {
  provenienciaDaNormalizacao,
  provenienciaDeInterpretacao,
  provenienciaDePrecedencia,
  provenienciaDeSustentacao,
  transportarProveniencia,
} from "../../src/modules/sla/engine/domain/transportProvenance.ts";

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

// ------------------------------------------------------------------ 05

function linha05(
  id: string,
  inicio: number,
  fim: number,
  next: number,
  status = next === 2 ? "A" : "B",
  extras: Partial<LinhaStatus["conteudo"]> = {},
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
      ...extras,
    },
  };
}
function consulta05(
  status: string,
  instante: number,
  linhas: LinhaStatus[],
  asOf = 5,
): ConsultaStatus {
  return {
    corte: ref(asOf),
    observacao: {
      identidade: "obs-" + status + "-" + instante,
      referencia: ref(asOf),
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

// ------------------------------------------------------------------ 06

type Dado = EvidenciaTrajeto["conteudo"];
type SemPedido<T> = T extends unknown ? Omit<T, "solicitacao"> : never;
function evidencia06(identidade: string, x: SemPedido<Dado>, asOf = 5): EvidenciaTrajeto {
  return { identidade, referencia: ref(asOf), conteudo: { solicitacao: "P", ...x } };
}
function lote06(evidencias: EvidenciaTrajeto[]): EntradaTrajeto {
  return { solicitacao: "P", corte: ref(), janela, evidencias };
}
function conhecimento06(evidencias: EvidenciaTrajeto[]) {
  const r = reconstruirTrajeto(lote06(evidencias));
  if (!r.ok) throw new Error(r.motivo);
  return r.valor.conhecimento;
}
function positivo06(evidencias: EvidenciaTrajeto[]) {
  const k = conhecimento06(evidencias);
  if (k.estado !== "determinado") throw new Error(JSON.stringify(k));
  return k.valor;
}
function ocupantes(t: ReturnType<typeof positivo06>, ponto: number): string[] {
  return t.trechos
    .filter(({ intervalo: j }) => j.inicio <= ponto && ponto < j.fim)
    .map((x) => x.status);
}

// ================================================================ A · produção

it("SEG-A01 segmento elementar e partição sem exclusões", () => {
  const r = interpretar(consulta05("A", 0, [linha05("a", 0, 8, 2)]));
  expect(r.sustentacao).toEqual({
    segmentos: [
      {
        intervalo: { inicio: 0, fim: 8 },
        classificacao: { etapa: "assignment", contexto: "triage" },
        provas: ["a"],
      },
    ],
    excluidos: [],
  });
});

it("SEG-A02 mesma classificação com provas distintas não é fundida", () => {
  const r = interpretar(consulta05("A", 0, [linha05("a", 0, 4, 2), linha05("b", 4, 8, 2)]));
  expect(r.sustentacao.segmentos.map((s) => [s.intervalo, s.provas])).toEqual([
    [{ inicio: 0, fim: 4 }, ["a"]],
    [{ inicio: 4, fim: 8 }, ["b"]],
  ]);
});

it("SEG-A03 provas sobrepostas e redundantes são preservadas por segmento", () => {
  const r = interpretar(consulta05("A", 0, [linha05("a", 0, 8, 2), linha05("b", 2, 4, 2)]));
  expect(r.sustentacao.segmentos.map((s) => [s.intervalo, s.provas])).toEqual([
    [{ inicio: 0, fim: 2 }, ["a"]],
    [{ inicio: 2, fim: 4 }, ["a", "b"]],
    [{ inicio: 4, fim: 8 }, ["a"]],
  ]);
  const redundante = interpretar(
    consulta05("A", 3, [linha05("a", 0, 8, 2), linha05("b", 0, 8, 2)]),
  );
  expect(redundante.sustentacao.segmentos).toEqual([
    {
      intervalo: { inicio: 0, fim: 8 },
      classificacao: { etapa: "assignment", contexto: "triage" },
      provas: ["a", "b"],
    },
  ]);
});

it("SEG-A04 contradição é região excluída com motivo", () => {
  const r = interpretar(
    consulta05("A", 0, [linha05("m", 0, 6, 3, "A"), linha05("n", 2, 4, 2, "A")]),
  );
  expect(r.sustentacao.excluidos).toEqual([
    { intervalo: { inicio: 2, fim: 4 }, motivo: "evidencia-contraditoria" },
  ]);
  expect(r.sustentacao.segmentos.map((s) => s.intervalo)).toEqual([
    { inicio: 0, fim: 2 },
    { inicio: 4, fim: 6 },
  ]);
});

it("SEG-A05 fronteira indeterminada nunca é cruzada", () => {
  const r = interpretar(
    consulta05("A", 0, [
      linha05("a", 0, 8, 2),
      linha05("x", 0, 4, 2, "A", { fim: { instante: 4, incluido: null } }),
    ]),
  );
  expect(r.sustentacao.excluidos).toEqual([
    { intervalo: { inicio: 4, fim: 5 }, motivo: "fronteira-indeterminada" },
  ]);
  expect(r.sustentacao.segmentos.map((s) => s.intervalo)).toEqual([
    { inicio: 0, fim: 4 },
    { inicio: 5, fim: 8 },
  ]);
});

it("SEG-A06 modo exterior e classificação não demonstrada têm motivos distintos", () => {
  const exterior = interpretar(
    consulta05("A", 0, [
      linha05("a", 0, 8, 2),
      linha05("p", 2, 4, 2, "A", { modoTemporal: "pause", etapa: null, nextStageId: null }),
    ]),
  );
  expect(exterior.sustentacao.excluidos).toEqual([
    { intervalo: { inicio: 2, fim: 4 }, motivo: "modo-exterior" },
  ]);
  const semClasse = interpretar(
    consulta05("A", 0, [linha05("a", 0, 8, 2), linha05("q", 2, 4, 9, "A")]),
  );
  expect(semClasse.sustentacao.excluidos).toEqual([
    { intervalo: { inicio: 2, fim: 4 }, motivo: "classificacao-nao-demonstrada" },
  ]);
});

it("SEG-A07 ausência de evidência é lacuna, não inexistência de informação", () => {
  const r = interpretar(consulta05("A", 1, [linha05("a", 0, 2, 2), linha05("b", 4, 6, 2)]));
  expect(r.sustentacao.excluidos).toEqual([
    { intervalo: { inicio: 2, fim: 4 }, motivo: "sem-evidencia" },
  ]);
  expect(r.extensao).toEqual([
    { inicio: 0, fim: 2 },
    { inicio: 4, fim: 6 },
  ]);
});

it("SEG-A08 invariantes: partição do horizonte, provas existentes, componente sustentada", () => {
  const linhas = [linha05("a", 0, 2, 2), linha05("b", 4, 6, 2)];
  const r = interpretar(consulta05("A", 1, linhas));
  const todos = [
    ...r.sustentacao.segmentos.map((s) => ({ j: s.intervalo, tipo: "s" as const })),
    ...r.sustentacao.excluidos.map((e) => ({ j: e.intervalo, tipo: "e" as const })),
  ].sort((x, y) => x.j.inicio - y.j.inicio);
  expect(todos[0]?.j.inicio).toBe(0);
  expect(todos.at(-1)?.j.fim).toBe(6);
  for (let i = 1; i < todos.length; i++) expect(todos[i]?.j.inicio).toBe(todos[i - 1]?.j.fim);
  const grade = new Set(linhas.map((l) => l.identidade));
  for (const s of r.sustentacao.segmentos) {
    expect(s.provas.length).toBeGreaterThan(0);
    for (const p of s.provas) expect(grade.has(p)).toBe(true);
  }
  expect(
    r.extensao.some((j) => j.inicio === r.componente.inicio && j.fim === r.componente.fim),
  ).toBe(true);
});

it("SEG-A09 indeterminação não aparece em nenhum segmento transportável", () => {
  const r = interpretar(
    consulta05("A", 0, [
      linha05("a", 0, 8, 2),
      linha05("x", 0, 4, 2, "A", { fim: { instante: 4, incluido: null } }),
    ]),
  );
  for (const s of r.sustentacao.segmentos)
    expect(4 >= s.intervalo.inicio && 4 < s.intervalo.fim).toBe(false);
});

it("SEG-A10 adição futura e permutação preservam a partição", () => {
  const linhas = [linha05("a", 0, 4, 2), linha05("b", 4, 8, 2)];
  const k = interpretar(consulta05("A", 0, linhas)).sustentacao;
  expect(interpretar(consulta05("A", 0, [...linhas].reverse())).sustentacao).toEqual(k);
  const futura = { ...linha05("f", 0, 8, 3, "A"), referencia: ref(6) };
  expect(interpretar(consulta05("A", 0, [...linhas, futura])).sustentacao).toEqual(k);
});

// ================================================================ B · transporte

function cenarioTransporte() {
  const n = normalizar(
    lote03(
      [obs03("r2", "ev-2", 2, "A", "B"), obs03("r4", "ev-4", 4, "B", "A")],
      [elo03("ev-2", "ev-4")],
    ),
  );
  const linhas = [linha05("lA0", 0, 2, 2), linha05("lB", 2, 4, 3), linha05("lA4", 4, 6, 2)];
  const r0 = interpretar(consulta05("A", 0, linhas));
  const r2 = interpretar(consulta05("B", 2, linhas));
  const r4 = interpretar(consulta05("A", 4, linhas));
  const evidencias: EvidenciaTrajeto[] = [
    evidencia06("inicial", { tipo: "inicial", antesDe: 0, status: "A" }),
    evidencia06("historico", {
      tipo: "historico",
      janela,
      completo: true,
      destinoNoInstante: true,
    }),
    evidencia06("ev-2", {
      tipo: "mudanca",
      acontecimento: "ato-2",
      instante: 2,
      origem: "A",
      destino: "B",
    }),
    evidencia06("ev-4", {
      tipo: "mudanca",
      acontecimento: "ato-4",
      instante: 4,
      origem: "B",
      destino: "A",
    }),
    evidencia06("ordem-0", { tipo: "precedencia", antes: "ato-2", depois: "ato-4" }),
    evidencia06("meta-obs-A-0", {
      tipo: "interpretacao",
      status: "A",
      vigencia: r0.suporte,
      estavel: r0.uniforme,
      valor: { modo: "consume", etapa: "assignment", contexto: "triage" },
    }),
    evidencia06("meta-obs-B-2", {
      tipo: "interpretacao",
      status: "B",
      vigencia: r2.suporte,
      estavel: r2.uniforme,
      valor: { modo: "consume", etapa: "assignment", contexto: "mapping" },
    }),
    evidencia06("meta-obs-A-4", {
      tipo: "interpretacao",
      status: "A",
      vigencia: r4.suporte,
      estavel: r4.uniforme,
      valor: { modo: "consume", etapa: "assignment", contexto: "triage" },
    }),
  ];
  return { n, r0, r2, r4, evidencias };
}

it("SEG-B01 transporte da sustentação preserva segmentos e não omite", () => {
  const { n, r0, r2, r4, evidencias } = cenarioTransporte();
  const trajeto = positivo06(evidencias);
  const sustentacoes = [
    provenienciaDeSustentacao(r0, "meta-obs-A-0"),
    provenienciaDeSustentacao(r2, "meta-obs-B-2"),
    provenienciaDeSustentacao(r4, "meta-obs-A-4"),
  ];
  const pm = provenienciaDaNormalizacao(n, [
    ["ev-2", "ato-2"],
    ["ev-4", "ato-4"],
  ]);
  if (!pm.ok) throw new Error(pm.motivo);
  const transporte = transportarProveniencia(trajeto, {
    mudancas: pm.valor.mudancas,
    precedencias: n.diretas.map(provenienciaDePrecedencia),
    interpretacoes: [
      provenienciaDeInterpretacao(r0, "meta-obs-A-0"),
      provenienciaDeInterpretacao(r2, "meta-obs-B-2"),
      provenienciaDeInterpretacao(r4, "meta-obs-A-4"),
    ],
    sustentacoes,
  });
  expect(transporte.naoTransportadas).toEqual([]);
  expect(
    transporte.sustentacoes.map((s) => [
      s.evidencia,
      s.status,
      s.segmentos.map((x) => x.intervalo),
    ]),
  ).toEqual([
    [
      "meta-obs-A-0",
      "A",
      [
        { inicio: 0, fim: 2 },
        { inicio: 4, fim: 6 },
      ],
    ],
    ["meta-obs-B-2", "B", [{ inicio: 2, fim: 4 }]],
    [
      "meta-obs-A-4",
      "A",
      [
        { inicio: 0, fim: 2 },
        { inicio: 4, fim: 6 },
      ],
    ],
  ]);
  // 03 participou: o lote foi normalizado.
  expect(n.conhecimento.estado).toBe("determinado");
});

it("SEG-B02 o transporte registra sustentação incompleta, provas vazias e classificação incompatível", () => {
  const { r0, evidencias } = cenarioTransporte();
  const trajeto = positivo06(evidencias);
  const incompleta = {
    ...provenienciaDeSustentacao(r0, "meta-obs-A-0"),
    segmentos: [{ intervalo: { inicio: 0, fim: 1 }, classificacao: r0, provas: ["lA0"] }],
  };
  expect(
    transportarProveniencia(trajeto, {
      mudancas: [],
      precedencias: [],
      interpretacoes: [],
      sustentacoes: [incompleta],
    }).naoTransportadas,
  ).toContain("sustentacao-incompleta:meta-obs-A-0");
  const vazia = {
    ...provenienciaDeSustentacao(r0, "meta-obs-A-0"),
    segmentos: [{ intervalo: { inicio: 0, fim: 2 }, classificacao: r0, provas: [] }],
  };
  expect(
    transportarProveniencia(trajeto, {
      mudancas: [],
      precedencias: [],
      interpretacoes: [],
      sustentacoes: [vazia],
    }).naoTransportadas,
  ).toContain("provas-vazias:meta-obs-A-0");
  const trocada = {
    ...provenienciaDeSustentacao(r0, "meta-obs-A-0"),
    segmentos: [
      {
        intervalo: { inicio: 0, fim: 2 },
        classificacao: { etapa: "assignment", contexto: "mapping" } as const,
        provas: ["lA0"],
      },
    ],
  };
  expect(
    transportarProveniencia(trajeto, {
      mudancas: [],
      precedencias: [],
      interpretacoes: [],
      sustentacoes: [trocada],
    }).naoTransportadas,
  ).toContain("classificacao-incompativel:meta-obs-A-0");
});

it("SEG-B03 sem sustentação fornecida o transporte de 09 permanece compatível", () => {
  const { evidencias } = cenarioTransporte();
  const trajeto = positivo06(evidencias);
  const transporte = transportarProveniencia(trajeto, {
    mudancas: [],
    precedencias: [],
    interpretacoes: [],
  });
  expect(transporte.sustentacoes).toEqual([]);
  expect(transporte.naoTransportadas.filter((x) => x.startsWith("sustentacao"))).toEqual([]);
});

// ================================================================ C · cooperação

it("SEG-C01 cooperação: suporte e uniformidade reais substituem as qualificações sintéticas de 07", () => {
  const { r0, r2, r4, evidencias } = cenarioTransporte();
  const t = positivo06(evidencias);
  const esperado = ["A", "A", "B", "B", "A", "A"] as const;
  for (const [ponto, status] of esperado.entries()) expect(ocupantes(t, ponto)).toEqual([status]);
  // Valores usados externamente em 07: [0,2), [2,4), [4,6) e estavel=true.
  expect([r0.suporte, r2.suporte, r4.suporte]).toEqual([
    { inicio: 0, fim: 2 },
    { inicio: 2, fim: 4 },
    { inicio: 4, fim: 6 },
  ]);
  expect([r0.uniforme, r2.uniforme, r4.uniforme]).toEqual([true, true, true]);
});

it("SEG-C02 variação demonstrada invalida a qualificação sintética de estabilidade integral", () => {
  const grade = [linha05("p", 0, 4, 2), linha05("q", 4, 8, 3, "A")];
  const r = interpretar(consulta05("A", 2, grade));
  expect(r.componente).toEqual({ inicio: 0, fim: 8 });
  expect(r.suporte).toEqual({ inicio: 0, fim: 4 });
  expect(r.uniforme).toBe(false);
  const base: EvidenciaTrajeto[] = [
    evidencia06("inicial", { tipo: "inicial", antesDe: 0, status: "A" }),
    evidencia06("historico", {
      tipo: "historico",
      janela,
      completo: true,
      destinoNoInstante: true,
    }),
  ];
  // A qualificação sintética "vigência [0,8), estável" seria aceita e produziria
  // um trecho A de 0 a 8, apesar da mudança de classificação em 4.
  const sintetica = [
    ...base,
    evidencia06("meta", {
      tipo: "interpretacao",
      status: "A",
      vigencia: { inicio: 0, fim: 8 },
      estavel: true,
      valor: { modo: "consume", etapa: "assignment", contexto: "triage" },
    }),
  ];
  expect(positivo06(sintetica).trechos.map((x) => [x.intervalo, x.status])).toEqual([
    [{ inicio: 0, fim: 6 }, "A"],
  ]);
  // Com o suporte real: ou se limita ao suporte, ou bloqueia por não uniforme.
  const limitada = [
    ...base,
    evidencia06("meta", {
      tipo: "interpretacao",
      status: "A",
      vigencia: r.suporte,
      estavel: true,
      valor: { modo: "consume", etapa: "assignment", contexto: "triage" },
    }),
  ];
  expect(conhecimento06(limitada).estado).toBe("insuficiente");
  const honesta = [
    ...base,
    evidencia06("meta", {
      tipo: "interpretacao",
      status: "A",
      vigencia: r.suporte,
      estavel: r.uniforme,
      valor: { modo: "consume", etapa: "assignment", contexto: "triage" },
    }),
  ];
  expect(conhecimento06(honesta).estado).toBe("insuficiente");
});

it("SEG-C03 provas pontuais não são atribuídas à extensão inteira", () => {
  const linhas = [linha05("a", 0, 2, 2), linha05("b", 2, 4, 2), linha05("c", 4, 6, 2)];
  const r = interpretar(consulta05("A", 1, linhas));
  expect(r.provas.map((l) => l.identidade)).toEqual(["a"]);
  expect(r.sustentacao.segmentos.map((s) => [s.intervalo, s.provas])).toEqual([
    [{ inicio: 0, fim: 2 }, ["a"]],
    [{ inicio: 2, fim: 4 }, ["b"]],
    [{ inicio: 4, fim: 6 }, ["c"]],
  ]);
  // O transporte preserva as três provas; nenhuma região exterior recebe "a".
  const transporte = transportarProveniencia(
    positivo06([
      evidencia06("inicial", { tipo: "inicial", antesDe: 0, status: "A" }),
      evidencia06("historico", {
        tipo: "historico",
        janela,
        completo: true,
        destinoNoInstante: true,
      }),
      evidencia06("meta-obs-A-1", {
        tipo: "interpretacao",
        status: "A",
        vigencia: r.suporte,
        estavel: r.uniforme,
        valor: { modo: "consume", etapa: "assignment", contexto: "triage" },
      }),
    ]),
    {
      mudancas: [],
      precedencias: [],
      interpretacoes: [],
      sustentacoes: [provenienciaDeSustentacao(r, "meta-obs-A-1")],
    },
  );
  const segmentos = transporte.sustentacoes[0]?.segmentos ?? [];
  expect(segmentos.map((s) => s.provas)).toEqual([["a"], ["b"], ["c"]]);
  for (const s of segmentos) {
    if (s.intervalo.inicio >= 2) expect(s.provas).not.toContain("a");
  }
});
