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
  ResultadoTrajeto,
  Trajeto,
} from "../../src/modules/sla/engine/contracts/statusTrajectory.ts";
import { normalizarFatos } from "../../src/modules/sla/engine/domain/normalizeFacts.ts";
import { interpretarStatus } from "../../src/modules/sla/engine/domain/interpretStatus.ts";
import { reconstruirTrajeto } from "../../src/modules/sla/engine/domain/reconstructStatusTrajectory.ts";

/**
 * SLA-IMP-FND-007 · demonstração isolada de cooperação 03 → 05 → 06.
 *
 * As três funções reais de produção são exercitadas. O que cada uma não
 * produz é qualificado externamente e identificado como tal:
 * - 03 produz fatos normalizados, arestas diretas e impedimentos.
 * - 05 produz a classificação pontual de um Status consume e as provas.
 * - 06 recebe mudanças, estado anterior, atestado de completude, destino no
 *   instante, vigência e estabilidade dos metadados, e reconstrói trechos.
 *
 * O oráculo é uma tabela literal escrita à mão, independente do algoritmo de
 * reconstrução. Nenhum resultado esperado é copiado para as entradas.
 */

const janela: Janela = { inicio: 0, fim: 6 };
const ref = (asOf = 5, revisao = "1", origem = "controle") => ({
  origem,
  revisao,
  asOf,
  precisao: "ms" as const,
  fusoDeclarado: "UTC",
});

// ---------------------------------------------------------------- incremento 03

function observacao03(
  registro: string,
  identidade: string,
  instante: number,
  origem: string,
  destino: string,
  asOf = 5,
): ObservacaoOperacional {
  return {
    registro,
    fato: {
      identidade,
      referencia: ref(asOf),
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

function precedencia03(antes: string, depois: string, evidencia = "ORD", asOf = 5): Precedencia {
  return { antes, depois, evidencia, referencia: ref(asOf) };
}

function cobertura03(conhecida: Janela[] = [janela], completa: Janela[] = [janela], asOf = 5) {
  return { evidencia: "COB", referencia: ref(asOf), conhecida, completa };
}

function lote03(
  observacoes: ObservacaoOperacional[],
  precedencias: Precedencia[] = [],
  cobertura = cobertura03(),
): LoteDeObservacoes {
  return {
    solicitacao: "P",
    corte: ref(),
    janela,
    fonte: "F1",
    estado: "presente",
    observacoes,
    precedencias,
    cobertura,
  };
}

function normalizar(entrada: LoteDeObservacoes): Normalizacao {
  const r = normalizarFatos(entrada);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

/** Campos semânticos correntes de 03; a trilha de exteriores é comparada à parte. */
function corrente03(n: Normalizacao) {
  return {
    conhecimento: n.conhecimento,
    ordemConhecida: n.ordemConhecida,
    aceitas: n.aceitas,
    diretas: n.diretas,
    pendentes: n.pendentes,
    semInstante: n.semInstante,
    conhecida: n.conhecida,
    completa: n.completa,
    lacunasTemporais: n.lacunasTemporais,
  };
}

function fatosDeterminados(n: Normalizacao) {
  if (n.conhecimento.estado !== "determinado") {
    throw new Error("03 não determinado: " + n.conhecimento.estado);
  }
  return n.conhecimento.valor;
}

// ---------------------------------------------------------------- incremento 05

type LinhaSpec = Readonly<{
  id: string;
  status: string;
  inicio: number;
  fim: number;
  etapa: string | null;
  next: number | null;
  modo?: string | null;
  nome?: string;
  asOf?: number;
  incInicio?: boolean | null;
  incFim?: boolean | null;
}>;

function linha05(s: LinhaSpec): LinhaStatus {
  return {
    identidade: s.id,
    referencia: ref(s.asOf ?? 5),
    conteudo: {
      status: s.status,
      nome: s.nome,
      grade: "G",
      inicio: { instante: s.inicio, incluido: s.incInicio === undefined ? true : s.incInicio },
      fim: { instante: s.fim, incluido: s.incFim === undefined ? false : s.incFim },
      modoTemporal: s.modo === undefined ? "consume" : s.modo,
      etapa: s.etapa,
      nextStageId: s.next,
    },
  };
}

function consulta05(
  status: string,
  instante: number,
  linhas: LinhaStatus[],
  asOf = 5,
  observacaoAsOf = asOf,
): ConsultaStatus {
  return {
    observacao: {
      identidade: "obs-" + status + "-" + instante,
      referencia: ref(observacaoAsOf),
      conteudo: { status, instante },
    },
    corte: ref(asOf),
    catalogo: { estado: "presente", grade: "G", linhas },
  };
}

function avaliar05(c: ConsultaStatus) {
  const r = interpretarStatus(c);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

function interpretar(c: ConsultaStatus): ContextoTemporalStatus {
  const valor = avaliar05(c);
  if (valor.conhecimento.estado !== "determinado") {
    throw new Error("05 não determinado: " + valor.conhecimento.estado);
  }
  return valor.conhecimento.valor;
}

// ---------------------------------------------------------------- incremento 06

type Dado = EvidenciaTrajeto["conteudo"];
type SemPedido<T> = T extends unknown ? Omit<T, "solicitacao"> : never;
type Interpretacao = Extract<Dado, { tipo: "interpretacao" }>["valor"];

function evidencia06(identidade: string, x: SemPedido<Dado>, asOf = 5): EvidenciaTrajeto {
  return { identidade, referencia: ref(asOf), conteudo: { solicitacao: "P", ...x } };
}

function inicial06(status: string, antesDe = 0, id = "inicial"): EvidenciaTrajeto {
  return evidencia06(id, { tipo: "inicial", antesDe, status });
}

function historico06(
  completo = true,
  destinoNoInstante: boolean | null = true,
  id = "historico",
  asOf = 5,
): EvidenciaTrajeto {
  return evidencia06(id, { tipo: "historico", janela, completo, destinoNoInstante }, asOf);
}

function valorDe05(r: ContextoTemporalStatus): Interpretacao {
  if (r.etapa === "assignment") {
    if (r.contexto !== "triage" && r.contexto !== "mapping") {
      throw new Error("contexto de assignment inesperado");
    }
    return { modo: "consume", etapa: r.etapa, contexto: r.contexto };
  }
  if (r.contexto !== null) throw new Error("contexto inesperado");
  return { modo: "consume", etapa: r.etapa, contexto: null };
}

/**
 * A classificação vem de 05. A vigência e a estabilidade são qualificações
 * externas: 05 não as produz. A vigência é ancorada na faixa da linha de grade
 * que sustentou a classificação; a estabilidade é uma premissa declarada.
 */
function metaDe05(r: ContextoTemporalStatus, vigencia: Janela, estavel = true): EvidenciaTrajeto {
  return evidencia06("meta-" + r.observacao.identidade, {
    tipo: "interpretacao",
    status: r.observacao.conteudo.status,
    vigencia,
    estavel,
    valor: valorDe05(r),
  });
}

function inicialDe05(r: ContextoTemporalStatus, antesDe = 0): EvidenciaTrajeto {
  return inicial06(r.observacao.conteudo.status, antesDe, "inicial-" + r.observacao.identidade);
}

function lote06(evidencias: EvidenciaTrajeto[]): EntradaTrajeto {
  return { solicitacao: "P", corte: ref(), janela, evidencias };
}

function avaliar06(evidencias: EvidenciaTrajeto[]): ResultadoTrajeto {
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

/** Oráculo literal por ponto, escrito independentemente do algoritmo. */
function ocupantes(trajeto: Trajeto, ponto: number): string[] {
  return trajeto.trechos
    .filter(({ intervalo: j }) => j.inicio <= ponto && ponto < j.fim)
    .map((x) => x.status);
}
function contextos(trajeto: Trajeto, ponto: number): Array<string | null> {
  return trajeto.trechos
    .filter(({ intervalo: j }) => j.inicio <= ponto && ponto < j.fim)
    .map((x) => x.classificacao.contexto);
}

// ------------------------------------------------- mapa explícito versão → acontecimento

/**
 * Qualificação externa: identidades de fato (versões) não são acontecimentos
 * históricos. O mapa abaixo é declarado pelo cenário, nunca inferido de 03.
 */
type MapaEventos = ReadonlyMap<string, string>;

function mudancasDe03(n: Normalizacao, eventos: MapaEventos): EvidenciaTrajeto[] {
  const fatos = fatosDeterminados(n).fatos;
  return fatos.map((f) => {
    const c = f.conteudo;
    if (
      c.tipo !== "transicao" ||
      c.efetivo === undefined ||
      c.origem === undefined ||
      c.destino === undefined
    ) {
      throw new Error("03 não produziu transição completa");
    }
    const acontecimento = eventos.get(f.identidade);
    if (acontecimento === undefined) throw new Error("versão sem acontecimento mapeado");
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
}

function precedenciasDe03(n: Normalizacao, eventos: MapaEventos): EvidenciaTrajeto[] {
  const diretas = fatosDeterminados(n).diretas;
  return diretas.map((p, i) => {
    const antes = eventos.get(p.antes);
    const depois = eventos.get(p.depois);
    if (antes === undefined || depois === undefined)
      throw new Error("aresta sem acontecimento mapeado");
    // O campo `evidencia` de 03 não existe no contrato de 06: perda registrada.
    return {
      identidade: "ordem-" + i,
      referencia: p.referencia,
      conteudo: { solicitacao: "P", tipo: "precedencia", antes, depois },
    };
  });
}

// ---------------------------------------------------------------- cenário positivo

const linhas = [
  linha05({ id: "lA0", status: "A", inicio: 0, fim: 2, etapa: "assignment", next: 2 }),
  linha05({ id: "lB", status: "B", inicio: 2, fim: 4, etapa: "assignment", next: 3 }),
  linha05({ id: "lA4", status: "A", inicio: 4, fim: 6, etapa: "assignment", next: 2 }),
];
const eventos: MapaEventos = new Map([
  ["ev-2", "ato-2"],
  ["ev-4", "ato-4"],
]);

function cenarioPositivo() {
  const n = normalizar(
    lote03(
      [observacao03("r2", "ev-2", 2, "A", "B"), observacao03("r4", "ev-4", 4, "B", "A")],
      [precedencia03("ev-2", "ev-4")],
    ),
  );
  const i0 = interpretar(consulta05("A", 0, linhas));
  const i2 = interpretar(consulta05("B", 2, linhas));
  const i4 = interpretar(consulta05("A", 4, linhas));
  const evidencias: EvidenciaTrajeto[] = [
    inicialDe05(i0),
    historico06(),
    ...mudancasDe03(n, eventos),
    ...precedenciasDe03(n, eventos),
    metaDe05(i0, { inicio: 0, fim: 2 }),
    metaDe05(i2, { inicio: 2, fim: 4 }),
    metaDe05(i4, { inicio: 4, fim: 6 }),
  ];
  return { n, i0, i2, i4, evidencias };
}

// ================================================================ casos

it("COP-01 cooperação efetiva: as três funções reais produzem o trajeto literal", () => {
  const { n, evidencias } = cenarioPositivo();
  expect(n.conhecimento.estado).toBe("determinado");
  const t = positivo06(evidencias);

  // Oráculo externo: ocupante e contexto por ponto, tabela escrita à mão.
  const esperadoStatus = ["A", "A", "B", "B", "A", "A"] as const;
  const esperadoContexto = ["triage", "triage", "mapping", "mapping", "triage", "triage"] as const;
  for (const [ponto, status] of esperadoStatus.entries()) {
    expect(ocupantes(t, ponto)).toEqual([status]);
    expect(contextos(t, ponto)).toEqual([esperadoContexto[ponto]]);
  }
  // Cobertura exata e contígua, sem trecho inventado.
  expect(t.trechos.map((x) => [x.intervalo.inicio, x.intervalo.fim])).toEqual([
    [0, 2],
    [2, 4],
    [4, 6],
  ]);
  expect(t.trechos.map((x) => [x.status, x.entradaPor, x.provas])).toEqual([
    ["A", "inicial-obs-A-0", ["meta-obs-A-0"]],
    ["B", "ev-2", ["meta-obs-B-2"]],
    ["A", "ev-4", ["meta-obs-A-4"]],
  ]);
  expect(t.mudancas).toEqual(["ato-2", "ato-4"]);
  expect(t.sustentacao).toEqual(["ev-2", "ev-4", "historico", "inicial-obs-A-0", "ordem-0"]);
});

it("COP-02 proveniência: identidades, referências e classificações preservadas", () => {
  const { n, i0, i2, i4, evidencias } = cenarioPositivo();
  const fatos = fatosDeterminados(n);
  const porId = new Map(fatos.fatos.map((f) => [f.identidade, f]));
  for (const e of evidencias.filter((x) => x.conteudo.tipo === "mudanca")) {
    const f = porId.get(e.identidade);
    expect(f).toBeDefined();
    expect(e.referencia).toEqual(f?.referencia);
    if (e.conteudo.tipo === "mudanca" && f?.conteudo.tipo === "transicao") {
      expect(e.conteudo.instante).toBe(f.conteudo.efetivo);
      expect(e.conteudo.origem).toBe(f.conteudo.origem);
      expect(e.conteudo.destino).toBe(f.conteudo.destino);
    }
  }
  // A classificação de 06 é exatamente a de 05; vigência e estabilidade são externas.
  for (const [r, vigencia] of [
    [i0, { inicio: 0, fim: 2 }],
    [i2, { inicio: 2, fim: 4 }],
    [i4, { inicio: 4, fim: 6 }],
  ] as const) {
    const meta = evidencias.find((e) => e.identidade === "meta-" + r.observacao.identidade);
    expect(meta?.conteudo.tipo).toBe("interpretacao");
    if (meta?.conteudo.tipo === "interpretacao") {
      expect(meta.conteudo.status).toBe(r.observacao.conteudo.status);
      expect(meta.conteudo.valor).toEqual(valorDe05(r));
      expect(meta.conteudo.vigencia).toEqual(vigencia);
      expect(meta.conteudo.estavel).toBe(true);
    }
    // As provas de 05 não atravessam o contrato de 06; ficam registradas fora dele.
    expect(r.provas.length).toBeGreaterThan(0);
  }
});

it("COP-03 retorno A→B→A com a mesma etapa e contextos distintos", () => {
  const t = positivo06(cenarioPositivo().evidencias);
  expect(t.trechos.map((x) => [x.status, x.classificacao.etapa, x.classificacao.contexto])).toEqual(
    [
      ["A", "assignment", "triage"],
      ["B", "assignment", "mapping"],
      ["A", "assignment", "triage"],
    ],
  );
  // Mudança de etapa (não apenas de contexto) também é preservada.
  const outraGrade = [
    linha05({ id: "m0", status: "A", inicio: 0, fim: 2, etapa: "assignment", next: 2 }),
    linha05({ id: "m1", status: "B", inicio: 2, fim: 4, etapa: "mapping", next: null }),
    linha05({ id: "m2", status: "A", inicio: 4, fim: 6, etapa: "assignment", next: 2 }),
  ];
  const n = normalizar(
    lote03(
      [observacao03("r2", "ev-2", 2, "A", "B"), observacao03("r4", "ev-4", 4, "B", "A")],
      [precedencia03("ev-2", "ev-4")],
    ),
  );
  const es = [
    inicial06("A"),
    historico06(),
    ...mudancasDe03(n, eventos),
    ...precedenciasDe03(n, eventos),
    metaDe05(interpretar(consulta05("A", 0, outraGrade)), { inicio: 0, fim: 2 }),
    metaDe05(interpretar(consulta05("B", 2, outraGrade)), { inicio: 2, fim: 4 }),
    metaDe05(interpretar(consulta05("A", 4, outraGrade)), { inicio: 4, fim: 6 }),
  ];
  expect(positivo06(es).trechos.map((x) => [x.status, x.classificacao.etapa])).toEqual([
    ["A", "assignment"],
    ["B", "mapping"],
    ["A", "assignment"],
  ]);
});

it("COP-04 completude e destino são externos: 03 pode determinar sem eles", () => {
  const { n, evidencias } = cenarioPositivo();
  expect(n.conhecimento.estado).toBe("determinado");
  const semHistorico = evidencias.filter((e) => e.conteudo.tipo !== "historico");
  expect(conhecimento06(semHistorico).estado).toBe("insuficiente");
  const semCompletude = evidencias.map((e) =>
    e.identidade === "historico" ? historico06(false) : e,
  );
  expect(conhecimento06(semCompletude).estado).toBe("insuficiente");
  const semDestino = evidencias.map((e) =>
    e.identidade === "historico" ? historico06(true, false) : e,
  );
  expect(conhecimento06(semDestino).estado).toBe("insuficiente");
});

it("COP-05 precedência ausente: 03 determinado não basta para 06", () => {
  const { n, evidencias } = cenarioPositivo();
  expect(n.conhecimento.estado).toBe("determinado");
  const semPrecedencia = evidencias.filter((e) => e.conteudo.tipo !== "precedencia");
  expect(conhecimento06(semPrecedencia).estado).toBe("insuficiente");
});

it("COP-06 estado inicial insuficiente e troca no início sem permanência inventada", () => {
  const { evidencias } = cenarioPositivo();
  const semInicial = evidencias.filter((e) => e.conteudo.tipo !== "inicial");
  expect(conhecimento06(semInicial).estado).toBe("insuficiente");

  // A troca ocorre em 0: o estado anterior A é provado fora da janela, sem
  // inventar permanência de A dentro de [0,6).
  const grade = [
    linha05({
      id: "antes",
      status: "A",
      inicio: -1,
      fim: 0,
      etapa: "assignment",
      next: 2,
      incFim: true,
    }),
    linha05({ id: "emB", status: "B", inicio: 0, fim: 6, etapa: "assignment", next: 3 }),
  ];
  const i0 = interpretar(consulta05("A", 0, grade));
  const iB = interpretar(consulta05("B", 0, grade));
  const n = normalizar(lote03([observacao03("r0", "ev-0", 0, "A", "B")]));
  const es = [
    inicialDe05(i0),
    historico06(),
    ...mudancasDe03(n, new Map([["ev-0", "ato-0"]])),
    metaDe05(iB, { inicio: 0, fim: 6 }),
  ];
  const t = positivo06(es);
  expect(t.trechos.map((x) => [x.intervalo.inicio, x.status])).toEqual([[0, "B"]]);
});

it("COP-07 estabilidade não demonstrada: 05 determinado, 06 impede", () => {
  const { evidencias } = cenarioPositivo();
  const instavel = evidencias.map((e) =>
    e.identidade === "meta-obs-A-0"
      ? metaDe05(interpretar(consulta05("A", 0, linhas)), { inicio: 0, fim: 2 }, false)
      : e,
  );
  expect(conhecimento06(instavel).estado).toBe("insuficiente");
});

it("COP-08 evidências contraditórias não produzem determinação", () => {
  const { evidencias } = cenarioPositivo();
  // Snapshot contraditório dentro do trecho B.
  const foto = evidencia06("foto", { tipo: "snapshot", instante: 3, status: "A" });
  expect(conhecimento06([...evidencias, foto]).estado).toBe("divergente");
  // Estado inicial oposto ao primeiro trecho.
  const inicialOposta = inicial06("B", 0, "outra-inicial");
  expect(conhecimento06([...evidencias, inicialOposta]).estado).toBe("divergente");
  // 05 também diverge quando duas provas sobrepostas se contradizem.
  const conflitantes = [
    linha05({ id: "c1", status: "B", inicio: 2, fim: 4, etapa: "assignment", next: 3 }),
    linha05({ id: "c2", status: "B", inicio: 2, fim: 4, etapa: "assignment", next: 2 }),
  ];
  expect(avaliar05(consulta05("B", 3, conflitantes)).conhecimento.estado).toBe("divergente");
});

it("COP-09 snapshot isolado não fabrica acontecimento nem transição", () => {
  const { evidencias } = cenarioPositivo();
  // Snapshot coerente apenas confirma; entra na sustentação.
  const coerente = evidencia06("foto-ok", { tipo: "snapshot", instante: 1, status: "A" });
  const t = positivo06([...evidencias, coerente]);
  expect(t.sustentacao).toContain("foto-ok");
  expect(t.mudancas).toEqual(["ato-2", "ato-4"]);
  // Snapshot sozinho não substitui estado anterior nem completude.
  expect(
    conhecimento06([
      coerente,
      historico06(),
      metaDe05(interpretar(consulta05("A", 0, linhas)), { inicio: 0, fim: 2 }),
    ]).estado,
  ).toBe("insuficiente");
  // Snapshot não cria transição: sem mudança, um snapshot divergente bloqueia.
  expect(
    conhecimento06([
      inicial06("A"),
      historico06(),
      metaDe05(interpretar(consulta05("A", 0, linhas)), { inicio: 0, fim: 6 }),
      evidencia06("foto-x", { tipo: "snapshot", instante: 3, status: "B" }),
    ]).estado,
  ).toBe("divergente");
});

it("COP-10 permutações de apresentação preservam o conhecimento", () => {
  const { evidencias } = cenarioPositivo();
  const k = conhecimento06(evidencias);
  expect(conhecimento06([...evidencias].reverse())).toEqual(k);
  // Permutação das entradas de 03: observações e arestas.
  const a = normalizar(
    lote03(
      [observacao03("r2", "ev-2", 2, "A", "B"), observacao03("r4", "ev-4", 4, "B", "A")],
      [precedencia03("ev-2", "ev-4")],
    ),
  );
  const b = normalizar(
    lote03(
      [observacao03("r4", "ev-4", 4, "B", "A"), observacao03("r2", "ev-2", 2, "A", "B")],
      [precedencia03("ev-2", "ev-4")],
    ),
  );
  expect(corrente03(b)).toEqual(corrente03(a));
  // Determinismo e imutabilidade da entrada.
  const copia = structuredClone(evidencias);
  expect(conhecimento06(evidencias)).toEqual(k);
  expect(evidencias).toEqual(copia);
});

it("COP-11 adições exclusivamente futuras não interferem em 03, 05 nem 06", () => {
  // 03: observação e aresta futuras ficam na trilha de exteriores, sem entrar
  // na ordem, nas pendências ou no conhecimento corrente.
  const base03 = lote03(
    [observacao03("r2", "ev-2", 2, "A", "B"), observacao03("r4", "ev-4", 4, "B", "A")],
    [precedencia03("ev-2", "ev-4")],
  );
  const futuro03 = normalizar(
    lote03(
      [
        observacao03("r2", "ev-2", 2, "A", "B"),
        observacao03("r4", "ev-4", 4, "B", "A"),
        observacao03("rF", "ev-F", 5, "B", "A", 6),
      ],
      [precedencia03("ev-2", "ev-4"), precedencia03("ev-2", "ev-F", "ORD-F", 6)],
    ),
  );
  expect(corrente03(futuro03)).toEqual(corrente03(normalizar(base03)));
  expect(futuro03.exteriores).toContain("rF");

  // 05: linha de grade futura é excluída; a classificação corrente não muda.
  const c = consulta05("B", 2, linhas);
  const futuraLinha = linha05({
    id: "lF",
    status: "B",
    inicio: 2,
    fim: 4,
    etapa: "assignment",
    next: 2,
    asOf: 6,
  });
  const rAtual = avaliar05(c);
  const rFuturo = avaliar05(consulta05("B", 2, [...linhas, futuraLinha]));
  expect(rFuturo.conhecimento).toEqual(rAtual.conhecimento);
  expect(rFuturo.excluidas).toEqual(["lF"]);
  // Observação futura não é usada: 05 bloqueia em vez de determinar.
  expect(avaliar05(consulta05("B", 2, linhas, 5, 6)).conhecimento.estado).toBe("insuficiente");

  // 06: inclusive snapshots futuros, coerentes e contraditórios.
  const { evidencias } = cenarioPositivo();
  const futuras = [
    evidencia06(
      "fut-mud",
      { tipo: "mudanca", acontecimento: "fut", instante: 5, origem: "A", destino: "X" },
      6,
    ),
    evidencia06("fut-snap-ok", { tipo: "snapshot", instante: 1, status: "A" }, 6),
    evidencia06("fut-snap-x", { tipo: "snapshot", instante: 3, status: "X" }, 6),
    evidencia06(
      "fut-meta",
      {
        tipo: "interpretacao",
        status: "A",
        vigencia: janela,
        estavel: true,
        valor: { modo: "consume", etapa: "assignment", contexto: "triage" },
      },
      6,
    ),
    evidencia06("fut-ini", { tipo: "inicial", antesDe: 0, status: "X" }, 6),
    evidencia06(
      "fut-hist",
      { tipo: "historico", janela, completo: false, destinoNoInstante: false },
      6,
    ),
    evidencia06("fut-ord", { tipo: "precedencia", antes: "fut", depois: "ato-4" }, 6),
  ];
  const k = conhecimento06(evidencias);
  for (const lista of [[...evidencias, ...futuras], [...futuras].reverse().concat(evidencias)]) {
    const r = avaliar06(lista);
    if (!r.ok) throw new Error(r.motivo);
    expect(r.valor.conhecimento).toEqual(k);
    expect(r.valor.excluidas).toEqual([
      "fut-hist",
      "fut-ini",
      "fut-meta",
      "fut-mud",
      "fut-ord",
      "fut-snap-ok",
      "fut-snap-x",
    ]);
  }
});

it("COP-12 revisão histórica, alias de grade e alias de Status", () => {
  const { n, evidencias } = cenarioPositivo();
  // Duas versões do mesmo acontecimento: 06 exige consolidação, não deduplica.
  const duplicada = [
    ...mudancasDe03(
      n,
      new Map([
        ["ev-2", "ato-2"],
        ["ev-4", "ato-4"],
      ]),
    ),
    evidencia06("ev-2b", {
      tipo: "mudanca",
      acontecimento: "ato-2",
      instante: 2,
      origem: "A",
      destino: "B",
    }),
  ];
  const esDuplicada = [...evidencias.filter((e) => e.conteudo.tipo !== "mudanca"), ...duplicada];
  expect(conhecimento06(esDuplicada).estado).toBe("insuficiente");

  // Renomear a linha (mesmo id de Status) não altera 05 nem 06.
  const renomeadas = [
    linha05({
      id: "lA0",
      status: "A",
      nome: "Atendimento",
      inicio: 0,
      fim: 2,
      etapa: "assignment",
      next: 2,
    }),
    linha05({
      id: "lB",
      status: "B",
      nome: "Triagem",
      inicio: 2,
      fim: 4,
      etapa: "assignment",
      next: 3,
    }),
    linha05({
      id: "lA4",
      status: "A",
      nome: "Atendimento",
      inicio: 4,
      fim: 6,
      etapa: "assignment",
      next: 2,
    }),
  ];
  expect(valorDe05(interpretar(consulta05("A", 0, renomeadas)))).toEqual(
    valorDe05(interpretar(consulta05("A", 0, linhas))),
  );
  // O nome é metadado preservado, não identidade de classificação.
  expect(interpretar(consulta05("A", 0, renomeadas)).provas[0]?.conteudo.nome).toBe("Atendimento");

  // Alias de Status (A2 com nome A): 05 classifica A2, mas a mudança histórica
  // fala em A; 06 não possui canonicalização e diverge.
  const alias = [
    linha05({
      id: "lA0",
      status: "A2",
      nome: "A",
      inicio: 0,
      fim: 2,
      etapa: "assignment",
      next: 2,
    }),
    linha05({ id: "lB", status: "B", inicio: 2, fim: 4, etapa: "assignment", next: 3 }),
    linha05({
      id: "lA4",
      status: "A2",
      nome: "A",
      inicio: 4,
      fim: 6,
      etapa: "assignment",
      next: 2,
    }),
  ];
  const iAlias = interpretar(consulta05("A2", 0, alias));
  const iAlias4 = interpretar(consulta05("A2", 4, alias));
  const substituir = new Map<string, EvidenciaTrajeto>([
    ["inicial-obs-A-0", inicialDe05(iAlias)],
    ["meta-obs-A-0", metaDe05(iAlias, { inicio: 0, fim: 2 })],
    ["meta-obs-A-4", metaDe05(iAlias4, { inicio: 4, fim: 6 })],
  ]);
  const esAlias = evidencias.map((e) => substituir.get(e.identidade) ?? e);
  expect(conhecimento06(esAlias).estado).toBe("divergente");
});

it("COP-13 fronteira incerta e modo externo impedem 05 sem fabricar interpretação", () => {
  const fronteira = [
    linha05({
      id: "f1",
      status: "B",
      inicio: 2,
      fim: 4,
      etapa: "assignment",
      next: 3,
      incInicio: null,
    }),
  ];
  expect(avaliar05(consulta05("B", 2, fronteira)).conhecimento.estado).toBe("insuficiente");
  const externo = [
    linha05({ id: "e1", status: "B", inicio: 2, fim: 4, etapa: null, next: null, modo: "pause" }),
  ];
  expect(avaliar05(consulta05("B", 3, externo)).conhecimento.estado).toBe("insuficiente");
});

it("COP-14 compatibilidade temporal: instante, disponibilidade, corte e janela", () => {
  const { evidencias } = cenarioPositivo();
  // Snapshots no ponto 5 são admitidos por 06; no ponto 6, não.
  const noCinco = evidencia06("s5", { tipo: "snapshot", instante: 5, status: "A" });
  const noSeis = evidencia06("s6", { tipo: "snapshot", instante: 6, status: "A" });
  expect(positivo06([...evidencias, noCinco]).sustentacao).toContain("s5");
  expect(positivo06(evidencias).sustentacao).not.toContain("s6");
  expect(avaliar06([...evidencias, noSeis]).ok).toBe(true);
  // Instante dentro da janela, mas referência após o corte: não é conhecido.
  const futuroNoCinco = evidencia06("s5f", { tipo: "snapshot", instante: 5, status: "A" }, 6);
  const r = avaliar06([...evidencias, futuroNoCinco]);
  if (!r.ok) throw new Error(r.motivo);
  expect(r.valor.excluidas).toContain("s5f");
  expect(r.valor.conhecimento).toEqual(conhecimento06(evidencias));
  // 03: instante no fim da janela é exterior, ainda que dentro do relógio do lote.
  const n = normalizar(lote03([observacao03("rFim", "ev-fim", 6, "A", "B")]));
  expect(n.exteriores).toContain("rFim");
  expect(n.aceitas).toEqual([]);
});

it("COP-15 preservação do conhecimento: parcial e insuficiente de 03 não viram fato", () => {
  // Cobertura temporal não cobre toda a janela: 03 é parcial, não determinado.
  const parcial = normalizar(
    lote03(
      [observacao03("r2", "ev-2", 2, "A", "B")],
      [],
      cobertura03([janela], [{ inicio: 0, fim: 5 }]),
    ),
  );
  expect(parcial.conhecimento.estado).toBe("parcial");
  expect(() => fatosDeterminados(parcial)).toThrow();
  // Sem cobertura alguma: insuficiente.
  const semCobertura = normalizar(
    lote03([observacao03("r2", "ev-2", 2, "A", "B")], [], {
      evidencia: "COB",
      referencia: ref(),
      conhecida: [],
      completa: [],
    }),
  );
  expect(semCobertura.conhecimento.estado).toBe("insuficiente");
  // Representações contraditórias da mesma identidade: divergente, sem novo fato.
  const conflito = normalizar(
    lote03([observacao03("r2", "ev-2", 2, "A", "B"), observacao03("r2b", "ev-2", 3, "A", "B")]),
  );
  expect(conflito.conhecimento.estado).toBe("divergente");
});

it("COP-16 delimitação: o resultado é trajeto de ocupação, não consumo nem incidência", () => {
  const t = positivo06(cenarioPositivo().evidencias);
  expect(
    t.trechos.every(({ intervalo: j }) => j.inicio >= 0 && j.inicio < j.fim && j.fim <= 6),
  ).toBe(true);
  // Não há duração, meta ou avaliação no contrato de trajetória.
  expect(Object.keys(t).sort()).toEqual([
    "corte",
    "janela",
    "mudancas",
    "solicitacao",
    "sustentacao",
    "trechos",
  ]);
  expect("duracao" in t).toBe(false);
  // O corte de conhecimento não autoriza medir as seis unidades como consumo.
  expect(t.trechos.reduce((soma, x) => soma + (x.intervalo.fim - x.intervalo.inicio), 0)).toBe(6);
});
