import { expect, it, vi } from "vitest";
import type {
  LoteDeObservacoes,
  ObservacaoOperacional,
  Par,
  Precedencia,
} from "../../src/modules/sla/engine/contracts/operationalFacts.ts";
import { normalizarFatos } from "../../src/modules/sla/engine/domain/normalizeFacts.ts";

const referencia = {
  origem: "auditoria",
  revisao: "1",
  asOf: 9,
  precisao: "ms" as const,
  fusoDeclarado: "UTC",
};
const janela = { inicio: 0, fim: 10 };
const contexto = { solicitacao: "P", corte: referencia, fonte: "lote", janela };
const cobertura = { evidencia: "C", referencia, conhecida: [janela], completa: [janela] };
type Conteudo = ObservacaoOperacional["fato"]["conteudo"];

function obs(
  id: string,
  conteudo: Conteudo = { solicitacao: "P", tipo: "evento", acao: "X", efetivo: 4 },
  registro = "r" + id,
  revisao = "1",
): ObservacaoOperacional {
  return { registro, fato: { identidade: id, referencia: { ...referencia, revisao }, conteudo } };
}
function elo(antes: string, depois: string, evidencia = antes + depois): Precedencia {
  return { antes, depois, evidencia, referencia };
}
function lote(observacoes: ObservacaoOperacional[] = [], precedencias: Precedencia[] = []) {
  return { ...contexto, estado: "presente" as const, observacoes, precedencias, cobertura };
}
function obter(x: LoteDeObservacoes) {
  const r = normalizarFatos(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}
function dados(x: LoteDeObservacoes) {
  const k = obter(x).conhecimento;
  if (k.estado !== "determinado") throw new Error(k.estado);
  return k.valor;
}
const abc = () => ["A", "B", "C"].map((id) => obs(id));
const ab = () => elo("A", "B");
const bc = () => elo("B", "C");

it("FAT-T01 vazio atestado", () => {
  expect(dados(lote())).toEqual({ fatos: [], diretas: [], obrigatorias: [], incomparaveis: [] });
});
it("FAT-T02 fonte ausente", () => {
  expect(obter({ ...contexto, estado: "ausente" }).conhecimento).toEqual({
    estado: "ausente",
    fonte: "lote",
  });
});
it("FAT-T03 registros não provam completude", () => {
  for (const xs of [[], abc()]) {
    const r = obter({ ...lote(xs), cobertura: undefined });
    expect([r.conhecimento.estado, r.aceitas.length, r.lacunasTemporais]).toEqual([
      "insuficiente",
      xs.length,
      [janela],
    ]);
  }
});
it("FAT-T04 ida e volta entre cortes", () => {
  const transicao = (id: string, origem: string, destino: string) =>
    obs(id, { tipo: "transicao", solicitacao: "P", origem, destino, efetivo: 3 });
  const m = dados(lote([transicao("B", "B", "A"), transicao("A", "A", "B")], [ab()]));
  expect(m.fatos.map((f) => f.conteudo)).toMatchObject([
    { origem: "A", destino: "B" },
    { origem: "B", destino: "A" },
  ]);
});
it("FAT-T05 valores idênticos preservam identidades", () => {
  expect(dados(lote(abc())).fatos.map((f) => f.identidade)).toEqual(["A", "B", "C"]);
});
it("FAT-T06 representações equivalentes preservam registros", () => {
  const r = obter(lote([obs("A"), obs("A", undefined, "outro")]));
  expect([r.ordemConhecida?.fatos.length, r.aceitas.map((o) => o.registro)]).toEqual([
    1,
    ["outro", "rA"],
  ]);
});
it("FAT-T07 sem vencedor em colisão material", () => {
  const x = [
    obs("A"),
    obs("A", { tipo: "evento", acao: "Y", solicitacao: "P", efetivo: 4 }, "outro"),
  ];
  const r = obter(lote(x));
  expect([r.conhecimento.estado, r.aceitas, r.lote]).toEqual([
    "divergente",
    [],
    lote([x[1]!, x[0]!]),
  ]);
  expect(obter(lote([...x].reverse()))).toEqual(r);
});
it("FAT-T08 revisões com identidades próprias", () => {
  expect(
    dados(lote([obs("A1"), obs("A2", undefined, "r2", "2")])).fatos.map(
      (f) => f.referencia.revisao,
    ),
  ).toEqual(["1", "2"]);
});
it("FAT-T09 simultâneos com precedência contrária à apresentação", () => {
  expect(dados(lote([obs("A"), obs("B")], [elo("B", "A")])).obrigatorias).toEqual([["B", "A"]]);
});
it("FAT-T10 simultâneos sem precedência", () => {
  expect(dados(lote([obs("A"), obs("B")])).incomparaveis).toEqual([["A", "B"]]);
});
it("FAT-T11 cadeia, sem fabricar evidência direta", () => {
  const m = dados(lote(abc(), [ab(), bc()]));
  expect([m.obrigatorias, m.diretas.length]).toEqual([
    [
      ["A", "B"],
      ["A", "C"],
      ["B", "C"],
    ],
    2,
  ]);
});
it("FAT-T12 evidências redundantes", () => {
  const m = dados(lote(abc(), [ab(), bc(), elo("A", "C"), elo("A", "B", "outra")]));
  expect([m.diretas.length, m.obrigatorias.length]).toEqual([4, 3]);
});
it("FAT-T13 autorreferência", () => {
  expect(obter(lote(abc(), [elo("B", "B")])).conhecimento.estado).toBe("divergente");
});
it("FAT-T14 ciclo de três", () => {
  expect(obter(lote(abc(), [ab(), bc(), elo("C", "A")])).conhecimento.estado).toBe("divergente");
});
it("FAT-T15 predecessor desconhecido", () => {
  const r = obter(lote(abc(), [elo("X", "A"), bc()]));
  expect([r.conhecimento.estado, r.pendentes, r.ordemConhecida?.obrigatorias]).toEqual([
    "insuficiente",
    [elo("X", "A")],
    [["B", "C"]],
  ]);
});
it("FAT-T16 componentes independentes", () => {
  expect(dados(lote([...abc(), obs("D")], [ab(), elo("C", "D")])).incomparaveis).toEqual([
    ["A", "C"],
    ["A", "D"],
    ["B", "C"],
    ["B", "D"],
  ]);
});
it("FAT-T17 snapshots distintos não produzem transição nem causalidade", () => {
  const xs = ["X", "Y"].map((estado, observado) =>
    obs(estado, { tipo: "snapshot", estado, observado, solicitacao: "P" }),
  );
  const m = dados(lote(xs));
  expect([m.fatos.map((f) => f.conteudo.tipo), m.obrigatorias]).toEqual([
    ["snapshot", "snapshot"],
    [],
  ]);
});
it("FAT-T18 composto com dois escritores", () => {
  const xs = ["humano", "sistema"].map((escritor) =>
    obs(escritor, {
      tipo: "evento",
      escritor,
      composto: "T",
      efetivo: 1,
      acao: "X",
      solicitacao: "P",
    }),
  );
  expect(dados(lote(xs))).toMatchObject({
    fatos: xs.map((o) => o.fato),
    incomparaveis: [["humano", "sistema"]],
  });
});
it("FAT-T19 reutilização com revisão incompatível", () => {
  expect(obter(lote([obs("A"), obs("A", undefined, "r2", "2")])).conhecimento.estado).toBe(
    "divergente",
  );
});
it("FAT-T20 pontos no corte, exteriores e referência futura", () => {
  const xs = [-1, 0, 9, 10].map((efetivo) =>
    obs(String(efetivo), { tipo: "evento", efetivo, acao: "X", solicitacao: "P" }),
  );
  const a = obs("A");
  const futuro = { ...a, fato: { ...a.fato, referencia: { ...referencia, asOf: 10 } } };
  const r = obter(lote([...xs, futuro], [elo("10", "9")]));
  expect([
    r.exteriores,
    r.ordemConhecida?.fatos.map((f) => f.identidade),
    r.diretas,
    r.conhecimento.estado,
  ]).toEqual([["r-1", "r10", "rA"], ["0", "9"], [], "determinado"]);
});
it("FAT-T21 completude descontínua", () => {
  const completa = [
    { inicio: 0, fim: 2 },
    { inicio: 5, fim: 10 },
  ];
  const r = obter({ ...lote(abc()), cobertura: { ...cobertura, completa } });
  expect(r).toMatchObject({
    conhecida: [janela],
    completa,
    lacunasTemporais: [{ inicio: 2, fim: 5 }],
    conhecimento: { estado: "parcial", cobertura: completa },
  });
});
it("FAT-T22 permutação das observações", () => {
  expect(obter(lote(abc().reverse(), [ab()]))).toEqual(obter(lote(abc(), [ab()])));
});
it("FAT-T23 permutação das relações", () => {
  expect(obter(lote(abc(), [bc(), ab()]))).toEqual(obter(lote(abc(), [ab(), bc()])));
});
it("FAT-T24 entradas e relógio", () => {
  const x = lote(abc().reverse(), [bc(), ab()]);
  const copia = structuredClone(x);
  const r = obter(x);
  vi.useFakeTimers();
  try {
    vi.setSystemTime(100000);
    expect(obter(x)).toEqual(r);
    expect(x).toEqual(copia);
  } finally {
    vi.useRealTimers();
  }
});

it("não preenche instante ausente com asOf", () => {
  const x = obs("S", { tipo: "snapshot", estado: "X", solicitacao: "P" });
  expect(obter(lote([x]))).toMatchObject({
    semInstante: ["rS"],
    conhecimento: { estado: "insuficiente" },
  });
});
it("rejeita estrutura, registro duplicado e completude sem cobertura", () => {
  for (const x of [
    null,
    lote([obs("A"), obs("A")]),
    { ...lote(), cobertura: { ...cobertura, conhecida: [] } },
    { ...lote(), janela: { inicio: 0, fim: 11 } },
    lote([], [{ ...ab(), evidencia: "" }]),
  ]) {
    expect(normalizarFatos(x as LoteDeObservacoes).ok).toBe(false);
  }
});
it("evidência antiga não certifica o futuro e relação futura fica na trilha", () => {
  const r = obter({
    ...lote(abc(), [{ ...ab(), referencia: { ...referencia, asOf: 10 } }]),
    cobertura: { ...cobertura, referencia: { ...referencia, asOf: 4 } },
  });
  expect([r.completa, r.diretas, r.lacunasTemporais]).toEqual([
    [{ inicio: 0, fim: 5 }],
    [],
    [{ inicio: 5, fim: 10 }],
  ]);
});

it("oráculo independente de todas as relações sem laços sobre três identidades", () => {
  const pares: Par[] = [
    ["A", "B"],
    ["A", "C"],
    ["B", "A"],
    ["B", "C"],
    ["C", "A"],
    ["C", "B"],
  ];
  const ordens = ["ABC", "ACB", "BAC", "BCA", "CAB", "CBA"];
  const contagem = [0, 0, 0]; // nenhuma, única, múltiplas
  for (let mask = 0; mask < 64; mask++) {
    const arcos = pares.filter((_, i) => mask & (1 << i));
    const possiveis = ordens.filter((s) => arcos.every(([a, b]) => s.indexOf(a) < s.indexOf(b)));
    const obrigatorias = pares.filter(([a, b]) =>
      possiveis.every((s) => s.indexOf(a) < s.indexOf(b)),
    );
    const incomparaveis = pares.filter(
      ([a, b]) =>
        a < b &&
        possiveis.some((s) => s.indexOf(a) < s.indexOf(b)) &&
        possiveis.some((s) => s.indexOf(a) > s.indexOf(b)),
    );
    const classe = Math.min(2, possiveis.length);
    contagem[classe] = (contagem[classe] ?? 0) + 1;
    const k = obter(
      lote(
        abc(),
        arcos.map(([a, b]) => elo(a, b)),
      ),
    ).conhecimento;
    if (!possiveis.length) expect(k.estado).toBe("divergente");
    else expect(k).toMatchObject({ estado: "determinado", valor: { obrigatorias, incomparaveis } });
  }
  expect(contagem).toEqual([39, 12, 13]);
});

it("distingue colisão temporal de evidência ainda não disponível", () => {
  const externo = obs("A", { tipo: "evento", solicitacao: "P", acao: "X", efetivo: -1 }, "antigo");
  const futuro = { ...externo, fato: { ...externo.fato, referencia: { ...referencia, asOf: 10 } } };
  expect(obter(lote([obs("A"), externo])).conhecimento.estado).toBe("divergente");
  expect(dados(lote([obs("A"), futuro])).fatos.map((f) => f.identidade)).toEqual(["A"]);
});
it("cobertura conhecida sem atestado de completude preserva só a ordem observada", () => {
  const r = obter({ ...lote(abc(), [ab()]), cobertura: { ...cobertura, completa: [] } });
  expect([r.conhecimento.estado, r.conhecida, r.completa, r.ordemConhecida?.obrigatorias]).toEqual([
    "insuficiente",
    [janela],
    [],
    [["A", "B"]],
  ]);
});
it("recusa mistura de solicitações e preserva observações sem escritor declarado", () => {
  const outro = obs("A", { tipo: "evento", solicitacao: "Q", acao: "X", efetivo: 2 });
  expect(obter(lote([outro])).conhecimento.estado).toBe("divergente");
  expect(dados(lote([obs("B")])).fatos[0]?.conteudo.escritor).toBeUndefined();
});

const futura = { ...referencia, asOf: 10 };
function posterior(id: string, efetivo = 3, acao = "X", revisao = "1"): ObservacaoOperacional {
  const o = obs(id, { tipo: "evento", solicitacao: "P", acao, efetivo }, "futuro-" + id, revisao);
  return { ...o, fato: { ...o.fato, referencia: { ...futura, revisao } } };
}

it("FAT-COR-T01 mantém o predecessor desconhecido pendente", () => {
  const r = obter(lote([obs("A")], [elo("X", "A")]));
  expect([r.conhecimento.estado, r.pendentes]).toEqual(["insuficiente", [elo("X", "A")]]);
});

it("FAT-COR-T02 evidência em 10 de X efetivo em 3 não resolve X → A no corte 9", () => {
  const r = obter(lote([obs("A"), posterior("X")], [elo("X", "A")]));
  expect([r.conhecimento.estado, r.pendentes]).toEqual(["insuficiente", [elo("X", "A")]]);
});

function eloFuturo(antes: string, depois: string): Precedencia {
  return { ...elo(antes, depois), referencia: futura };
}

// Apenas lote e exteriores podem refletir a inclusão de evidências excluídas.
function corrente(x: LoteDeObservacoes) {
  const r = obter(x);
  return {
    conhecimento: r.conhecimento,
    ordemConhecida: r.ordemConhecida,
    aceitas: r.aceitas,
    diretas: r.diretas,
    pendentes: r.pendentes,
    semInstante: r.semInstante,
    conhecida: r.conhecida,
    completa: r.completa,
    lacunasTemporais: r.lacunasTemporais,
  };
}

it("FAT-COR-T03 sucessor exclusivamente futuro permanece pendente", () => {
  const r = obter(lote([obs("A"), posterior("X", 6)], [elo("A", "X")]));
  expect([r.conhecimento.estado, r.pendentes]).toEqual(["insuficiente", [elo("A", "X")]]);
});

it("FAT-COR-T04 exterioridade provada no corte exclui o elo sem gerar pendência", () => {
  const x = obs("X", { tipo: "evento", solicitacao: "P", acao: "X", efetivo: -1 });
  const r = obter(lote([obs("A"), x], [elo("X", "A")]));
  expect([r.conhecimento.estado, r.exteriores, r.pendentes, r.diretas]).toEqual([
    "determinado",
    ["rX"],
    [],
    [],
  ]);
});

it("FAT-COR-T05 instante exterior documentado só no futuro não prova exterioridade", () => {
  const r = obter(lote([obs("A"), posterior("X", -1)], [elo("X", "A")]));
  expect([r.conhecimento.estado, r.pendentes, r.exteriores]).toEqual([
    "insuficiente",
    [elo("X", "A")],
    ["futuro-X"],
  ]);
});

it("FAT-COR-T06 representação futura de conteúdo equivalente não altera multiplicidade", () => {
  const r = obter(lote([obs("A"), posterior("A", 4)]));
  expect([r.conhecimento.estado, r.aceitas, r.ordemConhecida?.fatos]).toEqual([
    "determinado",
    [obs("A")],
    [obs("A").fato],
  ]);
});

it("FAT-COR-T07 revisão futura diferente não conflita no presente", () => {
  const r = obter(lote([obs("A"), posterior("A", 2, "Y", "2")]));
  expect([r.conhecimento.estado, r.aceitas, r.exteriores]).toEqual([
    "determinado",
    [obs("A")],
    ["futuro-A"],
  ]);
});

it("FAT-COR-T08 relações futuras não entram na ordem nem nas pendências", () => {
  const r = obter(lote([obs("A"), obs("B")], [eloFuturo("A", "B"), eloFuturo("X", "B")]));
  expect([
    r.diretas,
    r.pendentes,
    r.ordemConhecida?.obrigatorias,
    r.ordemConhecida?.incomparaveis,
  ]).toEqual([[], [], [], [["A", "B"]]]);
});

it("FAT-COR-T09 cadeia futura não antecipa transitividade", () => {
  const m = dados(lote(abc(), [ab(), eloFuturo("B", "C")]));
  expect([m.diretas, m.obrigatorias, m.incomparaveis]).toEqual([
    [ab()],
    [["A", "B"]],
    [
      ["A", "C"],
      ["B", "C"],
    ],
  ]);
});

it("FAT-COR-T10 ciclo futuro não invalida a ordem atual", () => {
  const m = dados(lote(abc(), [ab(), bc(), eloFuturo("C", "A")]));
  expect(m.obrigatorias).toEqual([
    ["A", "B"],
    ["A", "C"],
    ["B", "C"],
  ]);
});

it("FAT-COR-T11 declaração futura não fornece cobertura nem completude", () => {
  const base = { ...lote(abc()), cobertura: undefined };
  const x = { ...base, cobertura: { ...cobertura, referencia: futura } };
  expect(corrente(x)).toEqual(corrente(base));
  expect(corrente(x)).toMatchObject({
    conhecimento: { estado: "insuficiente" },
    conhecida: [],
    completa: [],
    lacunasTemporais: [janela],
  });
});

it("FAT-COR-T12 completude não resolve elo pendente nem cria caminho por X futuro", () => {
  const r = obter(lote([obs("A"), obs("B"), posterior("X")], [elo("A", "X"), elo("X", "B")]));
  expect(r).toMatchObject({
    conhecimento: { estado: "insuficiente" },
    completa: [janela],
    lacunasTemporais: [],
    pendentes: [elo("A", "X"), elo("X", "B")],
    ordemConhecida: { obrigatorias: [], incomparaveis: [["A", "B"]] },
  });
});

it("FAT-COR-T13 referência exatamente no corte admite fato, elo e cobertura", () => {
  const m = dados(lote([obs("A"), obs("X")], [elo("X", "A")]));
  expect([m.fatos.map((f) => f.identidade), m.obrigatorias]).toEqual([["A", "X"], [["X", "A"]]]);
});

it("FAT-COR-T14 evidência futura continua sujeita à validação estrutural", () => {
  expect(normalizarFatos(lote([obs("A"), posterior("X", 3, "")]))).toEqual({
    ok: false,
    motivo: "lote inválido",
  });
});

it("FAT-COR-T15 permutações de observações e relações mistas", () => {
  const xs = [obs("A"), obs("B"), posterior("X")];
  const ps = [elo("X", "A"), ab(), eloFuturo("B", "A")];
  const esperado = corrente(lote([obs("A"), obs("B")], [elo("X", "A"), ab()]));
  for (const fatos of [xs, [...xs].reverse()])
    for (const elos of [ps, [...ps].reverse()]) {
      expect(corrente(lote(fatos, elos))).toEqual(esperado);
    }
});

it("FAT-COR-T16 preserva a projeção corrente inclusive em divergência, parcial e insuficiência", () => {
  const parcial = { ...cobertura, completa: [{ inicio: 1, fim: 6 }] };
  const semTempo = obs("S", { tipo: "snapshot", solicitacao: "P", estado: "Y" });
  const colisao = obs("A", undefined, "r2", "2");
  for (const base of [
    lote(abc(), [ab()]),
    lote(abc(), [ab(), elo("B", "A")]),
    lote([...abc(), colisao]),
    lote(abc(), [elo("X", "A")]),
    lote([...abc(), semTempo]),
    { ...lote(abc(), [ab()]), cobertura: parcial },
  ]) {
    const ampliado = {
      ...base,
      observacoes: [...base.observacoes, posterior("X"), posterior("A", 2, "Y", "2")],
      precedencias: [...base.precedencias, eloFuturo("B", "C"), eloFuturo("X", "A")],
    };
    const esperado = corrente(structuredClone(base));
    expect(corrente(ampliado)).toEqual(esperado);
    expect(obter(ampliado).exteriores).toEqual(["futuro-A", "futuro-X"]);
  }
});
