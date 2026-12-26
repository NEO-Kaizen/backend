import { expect, it, vi } from "vitest";
import { somarDuracoes, type Janela } from "../../src/modules/sla/engine/contracts/foundation.ts";
import type {
  EntradaMedida,
  Fonte,
  Janelas,
  Papel,
  Vinculo,
} from "../../src/modules/sla/engine/contracts/temporalMeasure.ts";
import { medir } from "../../src/modules/sla/engine/domain/measure.ts";

const j = (inicio: number, fim: number) => ({ inicio, fim });
const plena = [j(0, 8)];
const ref = (asOf: number, revisao: string) => ({
  origem: "controle",
  revisao,
  asOf,
  precisao: "ms" as const,
  fusoDeclarado: "UTC",
});

function fonte(id: string, janelas: Janelas, cobertura = plena as Janelas, asOf = 8) {
  return {
    estado: "determinado" as const,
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

function entrada(inicioDaAnalise = 0, asOf = 8, cobertura: Janelas = plena): EntradaMedida {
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

function resultado(x: EntradaMedida) {
  const r = medir(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

function integral(x: EntradaMedida) {
  const r = resultado(x);
  if (r.estado !== "determinado") throw new Error(r.estado);
  return r.valor;
}

const base = entrada();
const ausente: Fonte = { estado: "ausente", fonte: "P" };

it("mede sem meta, une suspensões e recorta séries coerentes", () => {
  const c = [j(0, 12)];
  const x = entrada(0, 10, c);
  const m = integral({
    ...x,
    uteis: fonte("U", [j(2, 9)], c),
    suspensos: fonte("P", [j(3, 6), j(5, 7)], c),
  });
  expect(m.intervalosEfetivos).toEqual([j(2, 3), j(7, 9)]);
  expect(m.duracao).toBe(3);
  expect(integral({ ...entrada(0, 5, c), suspensos: fonte("P", [j(9, 11)], c) }).duracao).toBe(5);
  const y = integral({
    ...entrada(0, 9, c),
    ativos: fonte("A", [j(0, 3), j(5, 9)], c),
    uteis: fonte("U", [j(1, 8)], c),
    suspensos: fonte("P", [j(2, 6)], c),
  });
  expect(y.intervalosEfetivos).toEqual([j(1, 2), j(6, 8)]);
  expect(y.duracao).toBe(3);
});

it("limita a composição aos vínculos conjuntos e não infere transitividade", () => {
  const v = vinculo();
  for (const lista of [
    [],
    [{ ...v, corte: "antigo" }],
    [
      { ...v, fontes: { ...v.fontes, ativos: "X" } },
      { ...v, id: "V2", fontes: { ...v.fontes, suspensos: "Y" } },
    ],
  ]) {
    expect(resultado({ ...base, vinculosDeCompatibilidade: lista }).estado).toBe("insuficiente");
  }
  expect(resultado({ ...base, ativos: fonte("A2", plena) }).estado).toBe("insuficiente");
  const a = vinculo([j(0, 3)]);
  const b = { ...vinculo([j(3, 8)]), id: "V2" };
  expect(integral({ ...base, vinculosDeCompatibilidade: [a, b] }).duracao).toBe(8);
  expect(
    resultado({ ...base, vinculosDeCompatibilidade: [a, { ...b, grupo: "outro" }] }).estado,
  ).toBe("insuficiente");
  expect(
    resultado({ ...base, vinculosDeCompatibilidade: [a, { ...b, conclusao: "conflito" }] }).estado,
  ).toBe("divergente");
});

it("mantém lacunas e proveniência na compatibilidade descontínua, inclusive para zero", () => {
  const cobertura = [j(0, 3), j(5, 8)];
  const v = vinculo(cobertura);
  const x = { ...base, vinculosDeCompatibilidade: [v] };
  expect(resultado(x)).toMatchObject({
    estado: "parcial",
    cobertura,
    parcela: {
      duracao: 6,
      intervalosEfetivos: cobertura,
      lacunasTemporais: [j(3, 5)],
      corte: x.referenciaDoCorte,
      proveniencia: { vinculos: [v] },
    },
  });
  expect(resultado({ ...x, uteis: fonte("U", []) })).toMatchObject({
    estado: "parcial",
    parcela: { duracao: 0, intervalosEfetivos: [], cobertura },
  });
  const p = fonte("P", [], [j(0, 3)]);
  expect(
    resultado({
      ...base,
      suspensos: { estado: "parcial", parcela: p.valor, cobertura: [j(0, 3)], lacunas: ["depois"] },
    }),
  ).toMatchObject({
    estado: "parcial",
    parcela: { duracao: 3, lacunasTemporais: [j(3, 8)] },
  });
  expect(resultado({ ...base, ativos: fonte("A", [], [j(4, 8)]), suspensos: p }).estado).toBe(
    "insuficiente",
  );
});

it("rejeita incidência exterior antes do recorte e preserva impedimentos simultâneos", () => {
  const x: EntradaMedida = {
    ...entrada(0, 5),
    ativos: fonte("A", [j(2, 10)]),
    uteis: ausente,
    suspensos: { estado: "insuficiente", lacunas: ["ordem"] },
  };
  expect(medir(x)).toEqual({ ok: false, motivo: "ativos: incidência fora da cobertura" });
  const y = { ...x, ativos: base.ativos };
  expect(resultado(y).estado).toBe("ausente");
  expect(resultado({ ...y, uteis: base.uteis }).estado).toBe("insuficiente");
  expect(resultado({ ...y, ciclo: "outro" }).estado).toBe("divergente");
  expect(medir({ ...x, ativos: fonte("A", [j(2.5, 4)]) }).ok).toBe(false);
  expect(medir(entrada(3, 2)).ok).toBe(false);
  expect(medir({ ...base, referenciaDoCorte: { id: "R", referencia: ref(4, "0") } }).ok).toBe(
    false,
  );
  expect(medir({ ...base, ativos: null } as unknown as EntradaMedida).ok).toBe(false);
  const f = fonte("A", plena);
  expect(
    medir({
      ...base,
      ativos: {
        ...f,
        valor: {
          ...f.valor,
          referencia: {
            ...f.valor.referencia,
            precisao: "s",
          },
        },
      },
    } as unknown as EntradaMedida).ok,
  ).toBe(false);
});

it("exige suporte pontual sem incluir a extremidade excluída", () => {
  const x = entrada(8, 8);
  expect(resultado(x).estado).toBe("insuficiente");
  const ponto = (id: string) => {
    const f = fonte(id, [], []);
    return { ...f, valor: { ...f.valor, conteudo: { ...f.valor.conteudo, pontos: [8] } } };
  };
  const y = { ...x, ativos: ponto("A"), uteis: ponto("U"), suspensos: ponto("P") };
  expect(resultado(y).estado).toBe("insuficiente");
  const v = { ...vinculo([]), pontos: [8] };
  const z = { ...y, vinculosDeCompatibilidade: [v] };
  expect(integral(z)).toMatchObject({
    duracao: 0,
    cobertura: [],
    lacunasTemporais: [],
    intervalosEfetivos: [],
    proveniencia: { fontes: { ativos: y.ativos.valor } },
  });
  expect(resultado({ ...z, ativos: ausente }).estado).toBe("ausente");
  expect(
    resultado({ ...z, vinculosDeCompatibilidade: [{ ...v, conclusao: "conflito" }] }).estado,
  ).toBe("divergente");
  expect(integral(entrada(0, 0)).duracao).toBe(0);
});

it("distingue proteção da primitiva e amplitude pública", () => {
  const m = Number.MAX_SAFE_INTEGER;
  for (const fim of [-1, 0]) {
    const pares = [j(-m, fim), j(1, 2)];
    const exato = pares.reduce((s, x) => s + BigInt(x.fim) - BigInt(x.inicio), 0n);
    const r = somarDuracoes(m + fim, 1);
    expect(r).toEqual(
      exato > BigInt(m)
        ? { ok: false, motivo: "duração ou soma insegura" }
        : { ok: true, valor: Number(exato) },
    );
  }
  expect(medir(entrada(-m, 2))).toEqual({ ok: false, motivo: "diferença insegura" });
  expect(integral(entrada(-m, 0, [j(-m, 0)])).duracao).toBe(m);
});

it("preserva entradas, corte e referências sob relógio e representações diferentes", () => {
  const copia = structuredClone(base);
  const m = integral(base);
  vi.useFakeTimers();
  try {
    vi.setSystemTime(123456789);
    expect(integral(base)).toEqual(m);
  } finally {
    vi.useRealTimers();
  }
  expect(base).toEqual(copia);
  expect(m.corte).toEqual(base.referenciaDoCorte);
  expect(m.proveniencia.fontes.ativos).toEqual(fonte("A", plena).valor);
  const x = { ...base, ativos: fonte("A", [j(4, 8), j(0, 4), j(0, 4)]) };
  expect(integral(x).intervalosEfetivos).toEqual(m.intervalosEfetivos);
  expect(integral(entrada(0, 3)).duracao + integral(entrada(3, 8)).duracao).toBe(m.duracao);
});

it("confere suporte externo, conflito explícito, precedência e ordem dos vínculos", () => {
  const a = vinculo([j(0, 4)]);
  const b = { ...vinculo([j(4, 8)]), id: "V2" };
  expect(integral({ ...base, vinculosDeCompatibilidade: [a, b] })).toEqual(
    integral({ ...base, vinculosDeCompatibilidade: [b, a] }),
  );
  expect(
    resultado({ ...base, vinculosDeCompatibilidade: [a, { ...b, procedencia: "outra" }] }).estado,
  ).toBe("insuficiente");
  expect(
    resultado({
      ...base,
      vinculosDeCompatibilidade: [a, { ...b, abrangencia: [j(0, 4)], conclusao: "conflito" }],
    }).estado,
  ).toBe("divergente");
  expect(
    resultado({
      ...base,
      ativos: ausente,
      uteis: { estado: "divergente", evidencias: ["u1", "u2"] },
    }).estado,
  ).toBe("divergente");
  const p = fonte("P", [], [j(0, 3)]);
  expect(
    medir({
      ...base,
      suspensos: { estado: "parcial", parcela: p.valor, cobertura: [j(0, 8)], lacunas: ["fim"] },
    }).ok,
  ).toBe(false);
  expect(medir({ ...base, vinculosDeCompatibilidade: [a, a] }).ok).toBe(false);
  const excesso = fonte("A", [j(2, 10)]);
  expect(medir({ ...entrada(0, 5), ativos: excesso }).ok).toBe(false);
  expect(integral({ ...entrada(0, 5), ativos: fonte("A", [j(2, 10)], [j(0, 12)]) }).duracao).toBe(
    3,
  );
  expect(resultado({ ...base, suspensos: ausente }).estado).toBe("ausente");
  expect(integral({ ...base, suspensos: fonte("P", plena) }).duracao).toBe(0);
});

// Oráculo independente. Agrupa células contíguas a partir dos bits esperados.
const pontos = [-2, -1, 0, 1];
function segmentos(bits: number): Janela[] {
  const saida: Janela[] = [];
  let inicio: number | undefined;
  for (let k = 0; k <= 4; k++) {
    if (bits & (1 << k)) inicio ??= k - 2;
    else if (inicio !== undefined) {
      saida.push(j(inicio, k - 2));
      inicio = undefined;
    }
  }
  return saida;
}
const listas = Array.from({ length: 16 }, (_, mask) =>
  pontos.filter((_, k) => mask & (1 << k)).map((p) => j(p, p + 1)),
);
const grade = [j(-2, 2)];

it("avalia todos os trios e cortes com cobertura integral", () => {
  let total = 0;
  for (const [a, ativos] of listas.entries())
    for (const [u, uteis] of listas.entries()) {
      const finais: number[] = [];
      for (const [s, suspensos] of listas.entries()) {
        let anterior = 0;
        for (let corte = -2; corte <= 2; corte++) {
          const x = entrada(-2, corte, grade);
          const mask = (1 << (corte + 2)) - 1;
          const bits = a & u & ~s & mask;
          const esperado = pontos.filter((_, k) => bits & (1 << k)).length;
          const limite = Math.min(ativos.length, uteis.length, corte + 2);
          const m = integral(
            structuredClone({
              ...x,
              ativos: fonte("A", ativos, grade, corte),
              uteis: fonte("U", uteis, grade, corte),
              suspensos: fonte("P", suspensos, grade, corte),
            }),
          );
          expect([m.cobertura, m.intervalosEfetivos, m.duracao, m.lacunasTemporais]).toEqual([
            segmentos(mask),
            segmentos(bits),
            esperado,
            [],
          ]);
          expect(m.duracao >= anterior && m.duracao <= limite).toBe(true);
          anterior = m.duracao;
          total++;
        }
        finais.push(anterior);
      }
      expect(finais.every((n, s) => finais.every((m, t) => (s & t) !== s || m <= n))).toBe(true);
    }
  expect(total).toBe(20480);
  // Combinação CPU-bound: passa isolada e serializada; o limite maior evita
  // timeout sob carga paralela sem mascarar falha funcional.
}, 15_000);

it("varia cada cobertura e a compatibilidade isoladamente", () => {
  let total = 0;
  for (const papel of ["ativos", "uteis", "suspensos", "compatibilidade"] as const) {
    for (const [mask, c] of listas.entries()) {
      const x = entrada(-2, 2, grade);
      const alvo =
        papel === "compatibilidade"
          ? { ...x, vinculosDeCompatibilidade: [vinculo(c, 2)] }
          : { ...x, [papel]: fonte(xId(papel), papel === "suspensos" ? [] : c, c, 2) };
      conferir(alvo, segmentos(mask), segmentos(mask), c.length, segmentos(15 ^ mask));
      total++;
    }
  }
  expect(total).toBe(64);
});

function xId(papel: Papel) {
  return { ativos: "A", uteis: "U", suspensos: "P" }[papel];
}

// As entradas destes ensaios têm fatos conhecidos e apenas vínculos aplicáveis.
function conferir(
  x: EntradaMedida,
  cobertura: Janelas,
  efetivos: Janelas,
  duracao: number,
  lacunas: Janelas,
) {
  const fato = (f: Fonte) => {
    if (f.estado === "determinado") return f.valor;
    if (f.estado === "parcial") return f.parcela;
    throw new Error(f.estado);
  };
  const medida = structuredClone({
    solicitacao: "S",
    ciclo: "C",
    corte: x.referenciaDoCorte,
    cobertura,
    intervalosEfetivos: efetivos,
    duracao,
    lacunasTemporais: lacunas,
    proveniencia: {
      fontes: { ativos: fato(x.ativos), uteis: fato(x.uteis), suspensos: fato(x.suspensos) },
      vinculos: x.vinculosDeCompatibilidade,
      alternativas: [prova("V", "conjunto", cobertura)],
      redundantes: [],
      exteriores: [],
    },
  });
  const esperado = lacunas.length
    ? {
        estado: "parcial",
        cobertura: medida.cobertura,
        parcela: medida,
        lacunas: ["cobertura comum incompleta"],
      }
    : { estado: "determinado", valor: medida };
  const r = resultado(structuredClone(x));
  if (!cobertura.length) expect(r.estado).toBe("insuficiente");
  else expect(r).toEqual(esperado);
}

for (const igual of [true, false]) {
  it("rejeita fatos de mesma identidade com referência " + (igual ? "igual" : "distinta"), () => {
    const u = fonte("A", plena);
    if (!igual) u.valor.referencia.revisao = "U2";
    expect(medir({ ...entrada(), uteis: u })).toEqual({ ok: false, motivo: "identidade repetida" });
  });
}

it("exige renovar o vínculo ao substituir o fato versionado", () => {
  const x = { ...entrada(), ativos: fonte("A2", [j(1, 4)]) };
  expect(resultado(x).estado).toBe("insuficiente");
  const v = vinculo();
  conferir(
    { ...x, vinculosDeCompatibilidade: [{ ...v, fontes: { ...v.fontes, ativos: "A2" } }] },
    plena,
    [j(1, 4)],
    3,
    [],
  );
});

it("caracteriza violação externa de identidade entre chamadas sem memória", () => {
  const a = integral(entrada());
  const f = fonte("A", []);
  f.valor.referencia.revisao = "outra";
  const b = integral({ ...entrada(), ativos: f });
  expect([a.duracao, b.duracao, b.proveniencia.fontes.ativos.referencia.revisao]).toEqual([
    8,
    0,
    "outra",
  ]);
});

it("compartilha proveniência mas separa a geometria de mutações externas indevidas", () => {
  const c = j(0, 8);
  const v = { ...vinculo([c]), evidencias: ["E"] as [string] };
  const x = { ...entrada(0, 8, [c]), ativos: fonte("A", [c], [c]), vinculosDeCompatibilidade: [v] };
  const copia = structuredClone(x);
  const m = integral(x);
  expect(x).toEqual(copia);
  expect(m.corte).toBe(x.referenciaDoCorte);
  expect(m.proveniencia.fontes.ativos).toBe(x.ativos.valor);
  expect(m.proveniencia.vinculos[0]).toBe(v);
  c.fim = 2;
  x.ativos.valor.referencia.revisao = "alterada";
  v.evidencias[0] = "posterior";
  expect([m.cobertura, m.intervalosEfetivos, m.duracao, m.lacunasTemporais]).toEqual([
    plena,
    plena,
    8,
    [],
  ]);
  expect([
    m.proveniencia.fontes.ativos.referencia.revisao,
    m.proveniencia.vinculos[0]?.evidencias,
  ]).toEqual(["alterada", ["posterior"]]);
});

function parcial(id: string, c: [Janela, ...Janela[]], incidencia: Janelas = c): Fonte {
  return {
    estado: "parcial",
    parcela: fonte(id, incidencia, c).valor,
    cobertura: c,
    lacunas: ["externa"],
  };
}

it("A: dois envelopes parciais", () => {
  conferir(
    { ...entrada(), ativos: parcial("A", [j(0, 6)]), uteis: parcial("U", [j(2, 8)]) },
    [j(2, 6)],
    [j(2, 6)],
    4,
    [j(0, 2), j(6, 8)],
  );
});

it("C: suspensão não cria lacuna", () => {
  conferir(
    {
      ...entrada(),
      ativos: parcial("A", [j(0, 3), j(4, 8)]),
      uteis: parcial("U", [j(1, 5), j(6, 8)]),
      suspensos: fonte("P", [j(6, 7)]),
    },
    [j(1, 3), j(4, 5), j(6, 8)],
    [j(1, 3), j(4, 5), j(7, 8)],
    4,
    [j(0, 1), j(3, 4), j(5, 6)],
  );
});

const cv = [j(0, 3), j(5, 8)];
it("D: cobertura de suspensões e compatibilidade parciais", () => {
  conferir(
    {
      ...entrada(),
      suspensos: parcial("P", [j(1, 7)], []),
      vinculosDeCompatibilidade: [vinculo(cv)],
    },
    [j(1, 3), j(5, 7)],
    [j(1, 3), j(5, 7)],
    4,
    [j(0, 1), j(3, 5), j(7, 8)],
  );
});

it("E: compatibilidade exterior à base comum", () => {
  expect(
    resultado({
      ...entrada(),
      ativos: parcial("A", [j(0, 5)]),
      uteis: parcial("U", [j(3, 8)]),
      vinculosDeCompatibilidade: [vinculo([j(0, 2), j(6, 8)])],
    }).estado,
  ).toBe("insuficiente");
});

it("F: contato sem interseção positiva", () => {
  expect(
    resultado({ ...entrada(), ativos: parcial("A", [j(0, 4)]), uteis: parcial("U", [j(4, 8)]) })
      .estado,
  ).toBe("insuficiente");
});

it("I: suspensão integral da parcela conhecida", () => {
  conferir(
    {
      ...entrada(),
      ativos: parcial("A", [j(0, 7)]),
      uteis: parcial("U", [j(1, 8)]),
      suspensos: parcial("P", [j(0, 3), j(4, 8)], [j(2, 3), j(4, 6)]),
      vinculosDeCompatibilidade: [vinculo([j(2, 6)])],
    },
    [j(2, 3), j(4, 6)],
    [],
    0,
    [j(0, 2), j(3, 4), j(6, 8)],
  );
});

it("intersecta três envelopes descontínuos e compatibilidade descontínua", () => {
  conferir(
    {
      ...entrada(),
      ativos: parcial("A", [j(0, 3), j(4, 8)]),
      uteis: parcial("U", [j(1, 4), j(5, 8)]),
      suspensos: parcial("P", [j(0, 2), j(4, 7)], []),
      vinculosDeCompatibilidade: [vinculo(cv)],
    },
    [j(1, 2), j(5, 7)],
    [j(1, 2), j(5, 7)],
    3,
    [j(0, 1), j(2, 5), j(7, 8)],
  );
});

for (const papel of ["ativos", "uteis"] as const) {
  it("separa cobertura e incidência de " + papel, () => {
    const x = { ...entrada(), vinculosDeCompatibilidade: [vinculo(cv)] };
    conferir({ ...x, [papel]: fonte(xId(papel), [j(1, 6)]) }, cv, [j(1, 3), j(5, 6)], 3, [j(3, 5)]);
    conferir({ ...x, [papel]: fonte(xId(papel), []) }, cv, [], 0, [j(3, 5)]);
  });
}

for (const [nome, a, b, estado] of [
  ["integral e contida", plena, [j(2, 4)], "parcial"],
  ["equivalentes", plena, plena, "parcial"],
  ["sobrepostas", [j(0, 5)], [j(3, 8)], "insuficiente"],
  ["disjuntas", [j(0, 3)], [j(5, 8)], "insuficiente"],
  ["exterior a B", [j(0, 6)], [j(6, 8)], "parcial"],
  ["parcialmente pertinente", [j(0, 6)], [j(4, 8)], "parcial"],
] as const) {
  it("VAL: grupos independentes em B parcial: " + nome, () => {
    const x = { ...entrada(), ativos: parcial("A", [j(0, 6)]) };
    const v = vinculo(a);
    const w = { ...vinculo(b), id: "V2", grupo: "G2" };
    for (const lista of [
      [v, w],
      [w, v],
    ]) {
      expect(resultado({ ...x, vinculosDeCompatibilidade: lista }).estado).toBe(estado);
    }
  });
}

it("preserva conflito exterior a B dentro de W", () => {
  expect(
    resultado({
      ...entrada(),
      ativos: parcial("A", [j(0, 6)]),
      vinculosDeCompatibilidade: [
        vinculo(),
        { ...vinculo([j(6, 8)]), id: "V2", conclusao: "conflito" },
      ],
    }).estado,
  ).toBe("divergente");
});

function prova(id: string, grupo: string, regiao: Janelas) {
  return {
    grupo,
    procedencia: "ensaio",
    regiao,
    ids: [id],
    suficientes: [id],
    dispensaveis: [] as string[],
  };
}

function positivo(id: string, grupo: string, abrangencia: Janelas): Vinculo {
  return { ...vinculo(abrangencia), id, grupo };
}

const g = (c: Janelas) => positivo("G1", "G", c);
const h = (c: Janelas) => positivo("H1", "H", c);
const pg = (c: Janelas) => prova("G1", "G", c);
const ph = (c: Janelas) => prova("H1", "H", c);
const comum = [j(0, 6)];
const meio = [j(2, 4)];
const interna = [j(1, 6)];
const ilhas = [j(1, 2), j(6, 7)];

// Nestas entradas A e U ocupam B e S é vazia. D, E, L e duração são literais.
type Exemplo = {
  nome: string;
  b: Janelas;
  lista: Vinculo[];
  d: Janelas;
  ms: number;
  l: Janelas;
  alternativas: ReturnType<typeof prova>[];
  redundantes?: ReturnType<typeof prova>[];
  exteriores?: string[];
};

const exemplos: Exemplo[] = [
  {
    nome: "01",
    b: plena,
    lista: [g(plena), h(meio)],
    d: plena,
    ms: 8,
    l: [],
    alternativas: [pg(plena)],
    redundantes: [ph(meio)],
  },
  {
    nome: "02",
    b: plena,
    lista: [g(plena), h(plena)],
    d: plena,
    ms: 8,
    l: [],
    alternativas: [pg(plena), ph(plena)],
  },
  {
    nome: "05",
    b: comum,
    lista: [g(plena), h([j(6, 8)])],
    d: comum,
    ms: 6,
    l: [j(6, 8)],
    alternativas: [pg(comum)],
    exteriores: ["H1"],
  },
  {
    nome: "06",
    b: comum,
    lista: [g([j(4, 8)])],
    d: [j(4, 6)],
    ms: 2,
    l: [j(0, 4), j(6, 8)],
    alternativas: [pg([j(4, 6)])],
  },
  {
    nome: "07",
    b: comum,
    lista: [g([j(0, 3)]), positivo("G2", "G", [j(3, 8)]), h(plena)],
    d: comum,
    ms: 6,
    l: [j(6, 8)],
    alternativas: [{ ...pg(comum), ids: ["G1", "G2"], suficientes: [] }, ph(comum)],
  },
  {
    nome: "08",
    b: plena,
    lista: [g(meio), h(interna)],
    d: interna,
    ms: 5,
    l: [j(0, 1), j(6, 8)],
    alternativas: [ph(interna)],
    redundantes: [pg(meio)],
  },
  {
    nome: "T01",
    b: plena,
    lista: [g(cv), h(ilhas)],
    d: cv,
    ms: 6,
    l: [j(3, 5)],
    alternativas: [pg(cv)],
    redundantes: [ph(ilhas)],
  },
  {
    nome: "T04",
    b: plena,
    lista: [g(plena), h([j(0, 3), j(3, 8)])],
    d: plena,
    ms: 8,
    l: [],
    alternativas: [pg(plena), ph(plena)],
  },
  {
    nome: "T05",
    b: interna,
    lista: [g(plena), h(meio)],
    d: interna,
    ms: 5,
    l: [j(0, 1), j(6, 8)],
    alternativas: [pg(interna)],
    redundantes: [ph(meio)],
  },
];

for (const e of exemplos) {
  it("COR " + e.nome + " com geometria e provas independentes", () => {
    const x = { ...entrada(), ativos: fonte("A", e.b, e.b), vinculosDeCompatibilidade: e.lista };
    const m = {
      cobertura: e.d,
      intervalosEfetivos: e.d,
      duracao: e.ms,
      lacunasTemporais: e.l,
      proveniencia: {
        vinculos: e.lista,
        alternativas: e.alternativas,
        redundantes: e.redundantes ?? [],
        exteriores: e.exteriores ?? [],
      },
    };
    const esperado = e.l.length
      ? { estado: "parcial", cobertura: e.d, parcela: m, lacunas: ["cobertura comum incompleta"] }
      : { estado: "determinado", valor: m };
    expect(resultado(structuredClone(x))).toMatchObject(esperado);
  });
}

for (const [nome, a, b] of [
  ["03", [j(0, 5)], [j(3, 8)]],
  ["04", [j(0, 3)], [j(5, 8)]],
  ["T02", comum, [j(5, 8)]],
  ["T03", cv, [j(2, 6)]],
] as const) {
  it("COR " + nome + " sem contenção", () => {
    expect(resultado({ ...entrada(), vinculosDeCompatibilidade: [g(a), h(b)] }).estado).toBe(
      "insuficiente",
    );
  });
}

for (const [nome, c, positivos] of [
  ["09", meio, []],
  ["10", [j(6, 8)], [g(plena)]],
  ["11", meio, [g(plena)]],
] as const) {
  it("COR " + nome + " preserva conflito em W", () => {
    const conflito = { ...h(c), conclusao: "conflito" as const };
    expect(
      resultado({
        ...entrada(),
        ativos: fonte("A", comum, comum),
        vinculosDeCompatibilidade: [...positivos, conflito],
      }),
    ).toEqual({ estado: "divergente", evidencias: ["R", "H1"] });
  });
}

it("COR 12 exige aplicabilidade pontual em cada alternativa", () => {
  const x = entrada(0, 0);
  const a = { ...g([]), asOf: 0, pontos: [0] };
  const b = { ...h(plena), asOf: 0 };
  const fim = { ...positivo("F", "F", [j(-1, 0)]), asOf: 0 };
  const m = integral({ ...x, vinculosDeCompatibilidade: [b, fim, a] });
  expect(m).toMatchObject({
    cobertura: [],
    intervalosEfetivos: [],
    duracao: 0,
    lacunasTemporais: [],
    proveniencia: {
      vinculos: [a, b],
      alternativas: [
        { ...pg([]), ponto: 0 },
        { ...ph([]), ponto: 0 },
      ],
      redundantes: [],
      exteriores: [],
    },
  });
  expect(resultado({ ...x, vinculosDeCompatibilidade: [fim] }).estado).toBe("insuficiente");
});

it("COR T06 conserva toda a saída nas seis permutações de três declarações", () => {
  const a = g([j(0, 3)]);
  const b = positivo("G2", "G", [j(3, 8)]);
  const c = h(plena);
  const avaliar = (lista: Vinculo[]) =>
    resultado({
      ...entrada(),
      ativos: fonte("A", comum, comum),
      suspensos: fonte("P", meio),
      vinculosDeCompatibilidade: lista,
    });
  const original = avaliar([a, b, c]);
  expect(original).toMatchObject({
    estado: "parcial",
    cobertura: comum,
    parcela: { duracao: 4, intervalosEfetivos: [j(0, 2), j(4, 6)], lacunasTemporais: [j(6, 8)] },
  });
  for (const lista of [
    [a, c, b],
    [b, a, c],
    [b, c, a],
    [c, a, b],
    [c, b, a],
  ]) {
    expect(avaliar(lista)).toEqual(original);
  }
});

it("COR T07 rejeita B vazio e positivos todos exteriores", () => {
  const x = { ...entrada(), ativos: fonte("A", comum, comum) };
  expect(resultado({ ...x, uteis: fonte("U", [], [j(6, 8)]) }).estado).toBe("insuficiente");
  expect(resultado({ ...x, vinculosDeCompatibilidade: [g([j(6, 7)]), h([j(7, 8)])] }).estado).toBe(
    "insuficiente",
  );
});

it("distingue dispensa individual, composição e procedências do mesmo grupo", () => {
  const outro = { ...positivo("V3", "G", plena), procedencia: "outra" };
  const m = integral({
    ...entrada(),
    vinculosDeCompatibilidade: [outro, g(plena), positivo("G2", "G", meio)],
  });
  expect(m.proveniencia.alternativas).toEqual([
    { ...pg(plena), ids: ["G1", "G2"], dispensaveis: ["G2"] },
    { ...prova("V3", "G", plena), procedencia: "outra" },
  ]);
});

it("valida até declarações exteriores e estabiliza a evidência de conflito", () => {
  const a = { ...g(meio), conclusao: "conflito" as const };
  const b = { ...h(plena), conclusao: "conflito" as const };
  for (const lista of [
    [a, b],
    [b, a],
  ]) {
    expect(resultado({ ...entrada(), vinculosDeCompatibilidade: lista })).toEqual({
      estado: "divergente",
      evidencias: ["R", "G1"],
    });
  }
  expect(medir({ ...entrada(), vinculosDeCompatibilidade: [a, h([j(10, 9)])] }).ok).toBe(false);
});
