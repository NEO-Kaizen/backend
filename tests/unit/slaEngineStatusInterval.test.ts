import { expect, it } from "vitest";
import type {
  ConsultaStatus,
  LinhaStatus,
} from "../../src/modules/sla/engine/contracts/statusMetadata.ts";
import { interpretarStatus } from "../../src/modules/sla/engine/domain/interpretStatus.ts";

/**
 * SLA-IMP-FND-008 · qualificação intervalar da interpretação de Status.
 *
 * O oráculo é uma tabela literal de intervalos escrita à mão. O algoritmo de
 * produção não é reproduzido aqui. `extensao` reúne as regiões sustentadas,
 * `componente` é a que contém o instante, `suporte` é o maior subintervalo
 * uniforme e `uniforme` só é falso quando a variação é demonstrada.
 */

const ref = (asOf = 10, revisao = "r1") => ({
  asOf,
  revisao,
  origem: "ensaio",
  precisao: "ms" as const,
  fusoDeclarado: "UTC",
});

function linha(
  identidade: string,
  dados: Partial<LinhaStatus["conteudo"]> = {},
  referencia = ref(),
): LinhaStatus {
  return {
    identidade,
    referencia,
    conteudo: {
      grade: "G",
      status: "S",
      nome: "Serviço",
      modoTemporal: "consume",
      etapa: "assignment",
      nextStageId: 2,
      inicio: { instante: 0, incluido: true },
      fim: { instante: 8, incluido: false },
      ...dados,
    },
  };
}

const triage = { etapa: "assignment", nextStageId: 2 } as const;
const mapping = { etapa: "assignment", nextStageId: 3 } as const;

function consulta(
  linhas: LinhaStatus[],
  instante = 4,
  status = "S",
  corte = ref(),
  observacaoAsOf = corte.asOf,
): ConsultaStatus {
  return {
    corte,
    observacao: {
      identidade: "obs-" + instante,
      referencia: ref(observacaoAsOf),
      conteudo: { instante, status, nome: "Serviço" },
    },
    catalogo: { estado: "presente", grade: "G", linhas },
  };
}

const avaliar = (x: ConsultaStatus) => {
  const r = interpretarStatus(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
};

const qualificado = (x: ConsultaStatus) => {
  const k = avaliar(x).conhecimento;
  if (k.estado !== "determinado") throw new Error(JSON.stringify(k));
  return k.valor;
};

const qualificacao = (x: ConsultaStatus) => {
  const v = qualificado(x);
  return {
    extensao: v.extensao,
    componente: v.componente,
    suporte: v.suporte,
    uniforme: v.uniforme,
  };
};

const estado = (x: ConsultaStatus) => avaliar(x).conhecimento.estado;

// ------------------------------------------------------------------ A · elementar

it("SUP-A01 suporte elementar: interior, fronteira inicial e final", () => {
  const linhas = [
    linha("a", { inicio: { instante: 0, incluido: true }, fim: { instante: 8, incluido: false } }),
  ];
  const literal = {
    extensao: [{ inicio: 0, fim: 8 }],
    componente: { inicio: 0, fim: 8 },
    suporte: { inicio: 0, fim: 8 },
    uniforme: true,
  };
  for (const t of [0, 4, 7]) expect(qualificacao(consulta(linhas, t))).toEqual(literal);
  // Extremos semiabertos: 8 e -1 estão fora.
  for (const t of [8, -1]) expect(estado(consulta(linhas, t))).toBe("insuficiente");
});

it("SUP-A02 suporte vazio ou não demonstrado", () => {
  expect(estado(consulta([]))).toBe("insuficiente");
  // Intervalo efetivo vazio: (0,1) com ambos os extremos excluídos.
  const vazia = linha("v", {
    inicio: { instante: 0, incluido: false },
    fim: { instante: 1, incluido: false },
  });
  expect(estado(consulta([vazia], 0))).toBe("insuficiente");
});

// ------------------------------------------------------------------ B · múltiplas

it("SUP-B01 equivalentes, sobrepostas, contidas e adjacentes", () => {
  const casos: LinhaStatus[][] = [
    [
      linha("e1", {
        inicio: { instante: 0, incluido: true },
        fim: { instante: 4, incluido: false },
      }),
      linha("e2", {
        inicio: { instante: 4, incluido: true },
        fim: { instante: 8, incluido: false },
      }),
    ],
    [
      linha("s1", {
        inicio: { instante: 0, incluido: true },
        fim: { instante: 6, incluido: false },
      }),
      linha("s2", {
        inicio: { instante: 2, incluido: true },
        fim: { instante: 8, incluido: false },
      }),
    ],
    [
      linha("c1", {
        inicio: { instante: 0, incluido: true },
        fim: { instante: 8, incluido: false },
      }),
      linha("c2", {
        inicio: { instante: 2, incluido: true },
        fim: { instante: 4, incluido: false },
      }),
    ],
    [
      linha("j1", {
        inicio: { instante: 0, incluido: true },
        fim: { instante: 4, incluido: false },
      }),
      linha("j2", {
        inicio: { instante: 4, incluido: true },
        fim: { instante: 8, incluido: false },
      }),
    ],
  ];
  for (const linhas of casos) {
    expect(qualificacao(consulta(linhas, 1))).toEqual({
      extensao: [{ inicio: 0, fim: 8 }],
      componente: { inicio: 0, fim: 8 },
      suporte: { inicio: 0, fim: 8 },
      uniforme: true,
    });
  }
});

it("SUP-B02 descontínuas e evidência exterior ao recorte pertinente", () => {
  const linhas = [
    linha("x", { inicio: { instante: 0, incluido: true }, fim: { instante: 2, incluido: false } }),
    linha("y", { inicio: { instante: 4, incluido: true }, fim: { instante: 6, incluido: false } }),
  ];
  expect(qualificacao(consulta(linhas, 1))).toMatchObject({
    extensao: [
      { inicio: 0, fim: 2 },
      { inicio: 4, fim: 6 },
    ],
    componente: { inicio: 0, fim: 2 },
  });
  expect(qualificacao(consulta(linhas, 5)).componente).toEqual({ inicio: 4, fim: 6 });
  // Linha muito distante não altera a componente do instante consultado.
  const distante = linha("z", {
    inicio: { instante: 100, incluido: true },
    fim: { instante: 200, incluido: false },
  });
  expect(qualificacao(consulta([...linhas, distante], 1)).componente).toEqual({
    inicio: 0,
    fim: 2,
  });
  expect(qualificacao(consulta([...linhas, distante], 1)).extensao).toEqual([
    { inicio: 0, fim: 2 },
    { inicio: 4, fim: 6 },
    { inicio: 100, fim: 200 },
  ]);
});

it("SUP-B03 evidências incompatíveis", () => {
  const linhas = [
    linha("a", {
      ...mapping,
      inicio: { instante: 0, incluido: true },
      fim: { instante: 8, incluido: false },
    }),
    linha("b", {
      ...triage,
      inicio: { instante: 2, incluido: true },
      fim: { instante: 4, incluido: false },
    }),
  ];
  expect(estado(consulta(linhas, 3))).toBe("divergente");
  // Fora do conflito, a extensão exclui a região contraditória.
  expect(qualificacao(consulta(linhas, 1))).toMatchObject({
    extensao: [
      { inicio: 0, fim: 2 },
      { inicio: 4, fim: 8 },
    ],
    componente: { inicio: 0, fim: 2 },
  });
});

it("SUP-B04 evidência redundante", () => {
  const linhas = [linha("a"), linha("b")];
  const v = qualificado(consulta(linhas, 4));
  expect(v.provas.map((l) => l.identidade)).toEqual(["a", "b"]);
  expect([v.extensao, v.componente, v.suporte, v.uniforme]).toEqual([
    [{ inicio: 0, fim: 8 }],
    { inicio: 0, fim: 8 },
    { inicio: 0, fim: 8 },
    true,
  ]);
});

// ------------------------------------------------------------------ C · uniformidade

it("SUP-C01 variação de contexto e de etapa dentro da componente", () => {
  const contexto = [
    linha("p", {
      ...triage,
      inicio: { instante: 0, incluido: true },
      fim: { instante: 4, incluido: false },
    }),
    linha("q", {
      ...mapping,
      inicio: { instante: 4, incluido: true },
      fim: { instante: 8, incluido: false },
    }),
  ];
  expect(qualificacao(consulta(contexto, 2))).toEqual({
    extensao: [{ inicio: 0, fim: 8 }],
    componente: { inicio: 0, fim: 8 },
    suporte: { inicio: 0, fim: 4 },
    uniforme: false,
  });
  expect(qualificacao(consulta(contexto, 6)).suporte).toEqual({ inicio: 4, fim: 8 });
  const etapa = [
    linha("r", {
      ...triage,
      inicio: { instante: 0, incluido: true },
      fim: { instante: 4, incluido: false },
    }),
    linha("s", {
      etapa: "mapping",
      nextStageId: null,
      inicio: { instante: 4, incluido: true },
      fim: { instante: 8, incluido: false },
    }),
  ];
  expect(qualificacao(consulta(etapa, 2))).toMatchObject({
    suporte: { inicio: 0, fim: 4 },
    uniforme: false,
  });
});

it("SUP-C02 revisões equivalentes e revisões incompatíveis", () => {
  const equivalentes = [linha("a", {}, ref(9, "r1")), linha("b", {}, ref(10, "r2"))];
  expect(qualificacao(consulta(equivalentes, 4)).uniforme).toBe(true);
  const incompatíveis = [linha("a", { ...mapping }), linha("b", { ...triage })];
  expect(estado(consulta(incompatíveis, 4))).toBe("divergente");
});

it("SUP-C03 fronteira de vigência indeterminada", () => {
  const linhas = [
    linha("a"),
    linha("x", { inicio: { instante: 0, incluido: true }, fim: { instante: 4, incluido: null } }),
  ];
  // No extremo incerto, o conhecimento é insuficiente.
  expect(estado(consulta(linhas, 4))).toBe("insuficiente");
  // Fora dele, a fronteira não é cruzada e aparece como lacuna entre regiões.
  expect(qualificacao(consulta(linhas, 3))).toMatchObject({ componente: { inicio: 0, fim: 4 } });
  expect(qualificacao(consulta(linhas, 5))).toEqual({
    extensao: [
      { inicio: 0, fim: 4 },
      { inicio: 5, fim: 8 },
    ],
    componente: { inicio: 5, fim: 8 },
    suporte: { inicio: 5, fim: 8 },
    uniforme: true,
  });
});

// ------------------------------------------------------------------ D · estados

it("SUP-D01 ausência, insuficiência, divergência e operação inválida", () => {
  const base = consulta([linha("a")]);
  expect(
    avaliar({ ...base, catalogo: { estado: "ausente", fonte: "arquivo", referencia: ref() } })
      .conhecimento.estado,
  ).toBe("ausente");
  expect(estado(consulta([]))).toBe("insuficiente");
  expect(estado(consulta([linha("a", { ...mapping }), linha("b", { ...triage })]))).toBe(
    "divergente",
  );
  // Identidade repetida no catálogo: operação inválida.
  expect(interpretarStatus(consulta([linha("a"), linha("a", { nextStageId: 3 })])).ok).toBe(false);
  // A interpretação pontual não produz "parcial": os estados observados são os quatro.
  for (const x of [
    base,
    consulta([]),
    consulta([linha("a", { ...mapping }), linha("b", { ...triage })]),
  ]) {
    expect(["determinado", "ausente", "insuficiente", "divergente"]).toContain(estado(x));
  }
});

// ------------------------------------------------------------------ E · temporalidade

it("SUP-E01 evidência admissível no corte e evidência exclusivamente futura", () => {
  const noCorte = linha("a", {}, ref(10));
  expect(qualificacao(consulta([noCorte], 4, "S", ref(10))).componente).toEqual({
    inicio: 0,
    fim: 8,
  });
  const futura = linha("f", { nextStageId: 3 }, ref(11));
  const atual = avaliar(consulta([noCorte], 4, "S", ref(10)));
  const comFutura = avaliar(consulta([noCorte, futura], 4, "S", ref(10)));
  expect(comFutura.conhecimento).toEqual(atual.conhecimento);
  expect(comFutura.excluidas).toEqual(["f"]);
});

it("SUP-E02 adição, substituição e alteração do corte", () => {
  const base = linha("a", {
    inicio: { instante: 0, incluido: true },
    fim: { instante: 8, incluido: false },
  });
  const adicao = linha("f", { nextStageId: 3 }, ref(11));
  expect(qualificacao(consulta([base, adicao], 4, "S", ref(10)))).toEqual(
    qualificacao(consulta([base], 4, "S", ref(10))),
  );
  // Substituição de evidência admissível altera o resultado.
  const substituida = linha("a", {
    inicio: { instante: 0, incluido: true },
    fim: { instante: 4, incluido: false },
  });
  expect(qualificacao(consulta([substituida], 2, "S", ref(10))).componente).toEqual({
    inicio: 0,
    fim: 4,
  });
  // Alterar o corte altera a disponibilidade, sem converter nada automaticamente.
  expect(estado(consulta([base], 4, "S", ref(9)))).toBe("insuficiente");
});

it("SUP-E03 fronteiras e valores próximos aos limites seguros", () => {
  const m = Number.MAX_SAFE_INTEGER;
  const proxima = linha(
    "m",
    {
      inicio: { instante: m - 4, incluido: true },
      fim: { instante: m - 1, incluido: true },
    },
    ref(m),
  );
  expect(qualificacao(consulta([proxima], m - 2, "S", ref(m)))).toEqual({
    extensao: [{ inicio: m - 4, fim: m }],
    componente: { inicio: m - 4, fim: m },
    suporte: { inicio: m - 4, fim: m },
    uniforme: true,
  });
  // Extremo inicial excluído desloca a fronteira em um, sem estourar.
  const deslocada = linha(
    "d",
    {
      inicio: { instante: m - 4, incluido: false },
      fim: { instante: m - 1, incluido: false },
    },
    ref(m),
  );
  expect(qualificacao(consulta([deslocada], m - 2, "S", ref(m))).componente).toEqual({
    inicio: m - 3,
    fim: m - 1,
  });
});

// ------------------------------------------------------------------ F · propriedades

it("SUP-F01 determinismo, permutação e imutabilidade", () => {
  const linhas = [
    linha("a", { inicio: { instante: 0, incluido: true }, fim: { instante: 4, incluido: false } }),
    linha("b", { inicio: { instante: 4, incluido: true }, fim: { instante: 8, incluido: false } }),
  ];
  const entrada = consulta(linhas, 2);
  const copia = structuredClone(entrada);
  const k = avaliar(entrada).conhecimento;
  expect(avaliar(entrada).conhecimento).toEqual(k);
  expect(avaliar(consulta([...linhas].reverse(), 2)).conhecimento).toEqual(k);
  expect(entrada).toEqual(copia);
});

it("SUP-F02 proveniência, não extrapolação e compatibilidade pontual", () => {
  const linhas = [
    linha("a", { inicio: { instante: 0, incluido: true }, fim: { instante: 4, incluido: false } }),
    linha("b", { inicio: { instante: 4, incluido: true }, fim: { instante: 8, incluido: false } }),
  ];
  const v = qualificado(consulta(linhas, 2));
  // Proveniência: as provas são as linhas efetivamente fornecidas.
  expect(v.provas.map((l) => l.identidade)).toEqual(["a"]);
  // Não extrapolação: suporte ⊆ componente ⊆ extensão.
  expect(v.componente.inicio).toBeLessThanOrEqual(v.suporte.inicio);
  expect(v.suporte.fim).toBeLessThanOrEqual(v.componente.fim);
  expect(
    v.extensao.some((j) => j.inicio === v.componente.inicio && j.fim === v.componente.fim),
  ).toBe(true);
  // Cada ponto inteiro do suporte mantém a classificação pontual.
  for (let t = v.suporte.inicio; t < v.suporte.fim; t++) {
    const p = qualificado(consulta(linhas, t));
    expect([p.etapa, p.contexto, p.modo]).toEqual([v.etapa, v.contexto, v.modo]);
  }
});

it("SUP-F03 não interferência temporal no suporte", () => {
  const linhas = [linha("a")];
  const k = qualificacao(consulta(linhas, 4));
  const futuras = [
    linha("f", { nextStageId: 3 }, ref(11)),
    linha("g", { fim: { instante: 4, incluido: null } }, ref(11)),
  ];
  const r = avaliar(consulta([...linhas, ...futuras], 4));
  expect(r.conhecimento).toEqual(avaliar(consulta(linhas, 4)).conhecimento);
  expect(r.excluidas).toEqual(["f", "g"]);
  expect(k.uniforme).toBe(true);
});
