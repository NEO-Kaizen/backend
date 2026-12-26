import { expect, it } from "vitest";
import type { Referencia } from "../../src/modules/sla/engine/contracts/foundation.ts";
import type {
  AcontecimentoDeExecucao,
  EntradaIdentidade,
} from "../../src/modules/sla/engine/contracts/executionIdentity.ts";
import { derivarIdentidadeDeExecucao } from "../../src/modules/sla/engine/domain/deriveExecutionIdentity.ts";

const ref = (asOf = 100, revisao = "1"): Referencia => ({
  origem: "ensaio",
  revisao,
  asOf,
  precisao: "ms",
  fusoDeclarado: "UTC",
});
const ev = (
  id: string,
  tipo: AcontecimentoDeExecucao["tipo"],
  instante: number,
  extras: Partial<AcontecimentoDeExecucao> = {},
): AcontecimentoDeExecucao => ({ identidade: id, tipo, instante, referencia: ref(), ...extras });
function entrada(
  acontecimentos: AcontecimentoDeExecucao[],
  extras: Partial<EntradaIdentidade> = {},
): EntradaIdentidade {
  return {
    solicitacao: "S",
    corte: ref(100),
    acontecimentos,
    coberturaDeAcontecimentos: "comprovada",
    ...extras,
  };
}
function avaliar(x: EntradaIdentidade) {
  const r = derivarIdentidadeDeExecucao(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

it("EXE-01 criação original determina a identidade inicial", () => {
  const v = avaliar(entrada([ev("c", "criacao", 0)]));
  expect(v.conhecimento).toBe("determinado");
  expect(v.execucoes[0]).toMatchObject({
    ciclo: "S:ciclo:c",
    execucao: "S:ciclo:c:execucao:c",
    inicio: 0,
    estado: "aberta",
    obrigacao: null,
  });
});

it("EXE-02..05 continuidade preserva identidade", () => {
  const v = avaliar(
    entrada([
      ev("c", "criacao", 0),
      ev("pr", "prioridade", 2),
      ev("me", "meta", 3),
      ev("pa", "pausa", 4),
      ev("re", "retomada", 5),
    ]),
  );
  expect(v.execucoes).toHaveLength(1);
  expect(v.execucoes[0]?.proveniencia).toEqual(["c", "pr", "me", "pa", "re"]);
  expect(v.conhecimento).toBe("determinado");
});

it("EXE-06/07 encerramento e cancelamento consolidam", () => {
  for (const tipo of ["encerramento", "cancelamento"] as const) {
    const v = avaliar(entrada([ev("c", "criacao", 0), ev("f", tipo, 5)]));
    expect(v.execucoes[0]).toMatchObject({ estado: "encerrada", fim: 5 });
    expect(v.execucoes[0]?.execucao).toBe("S:ciclo:c:execucao:c");
  }
});

it("EXE-08 reabertura válida identifica novo ciclo", () => {
  const v = avaliar(
    entrada([
      ev("c", "criacao", 0),
      ev("f", "encerramento", 5),
      ev("r", "reabertura", 6, { motivo: "RF02", referenciaDeReabertura: "UUID-1" }),
    ]),
  );
  expect(v.execucoes.map((x) => x.ciclo)).toEqual(["S:ciclo:c", "S:ciclo:r"]);
  expect(v.execucoes[1]?.estado).toBe("aberta");
});

it("EXE-09 reaberturas sucessivas preservam ciclos", () => {
  const v = avaliar(
    entrada([
      ev("c", "criacao", 0),
      ev("f1", "encerramento", 2),
      ev("r1", "reabertura", 3, { motivo: "m", referenciaDeReabertura: "U1" }),
      ev("f2", "encerramento", 5),
      ev("r2", "reabertura", 6, { motivo: "m", referenciaDeReabertura: "U2" }),
    ]),
  );
  expect(v.execucoes.map((x) => [x.ciclo, x.estado])).toEqual([
    ["S:ciclo:c", "encerrada"],
    ["S:ciclo:r1", "encerrada"],
    ["S:ciclo:r2", "aberta"],
  ]);
});

it("EXE-10/11 nova obrigação e retorno geram execuções distintas", () => {
  const v = avaliar(
    entrada([
      ev("c", "criacao", 0, { obrigacao: "O1" }),
      ev("m", "meta", 3, { obrigacao: "O2" }),
      ev("p", "prioridade", 5, { obrigacao: "O1" }),
    ]),
  );
  expect(v.execucoes.map((x) => [x.execucao, x.obrigacao])).toEqual([
    ["S:ciclo:c:execucao:c", "O1"],
    ["S:ciclo:c:execucao:m", "O2"],
    ["S:ciclo:c:execucao:p", "O1"],
  ]);
});

it("EXE-12 solicitações distintas não são confundidas", () => {
  const a = avaliar(entrada([ev("c", "criacao", 0)]));
  const b = avaliar({ ...entrada([ev("c", "criacao", 0)]), solicitacao: "T" });
  expect(a.execucoes[0]?.execucao).not.toBe(b.execucoes[0]?.execucao);
});

it("EXE-13/18 reabertura insuficiente não é conclusiva", () => {
  for (const extras of [{ motivo: "m" }, { referenciaDeReabertura: "U1" }]) {
    const v = avaliar(
      entrada([
        ev("c", "criacao", 0),
        ev("f", "encerramento", 2),
        ev("r", "reabertura", 3, extras),
      ]),
    );
    expect(v.conhecimento).toBe("insuficiente");
    expect(v.limitacoes).toContain("reabertura-sem-qualificacao:r");
  }
});

it("EXE-14/15 referências contraditórias e determinismo", () => {
  const v = avaliar(
    entrada(
      [
        ev("c", "criacao", 0),
        ev("f", "encerramento", 2),
        ev("r", "reabertura", 3, { motivo: "m", referenciaDeReabertura: "U1" }),
      ],
      { referenciaDeReabertura: "U2", ultimaReabertura: 4 },
    ),
  );
  expect(v.conhecimento).toBe("divergente");
  const eventos = [
    ev("c", "criacao", 0),
    ev("f", "encerramento", 2),
    ev("r", "reabertura", 3, { motivo: "m", referenciaDeReabertura: "U1" }),
  ];
  expect(avaliar(entrada([...eventos].reverse()))).toEqual(avaliar(entrada(eventos)));
});

it("EXE-16/17 recorte futuro e referências históricas", () => {
  const base = avaliar(entrada([ev("c", "criacao", 0)]));
  const futuro = {
    ...ev("z", "reabertura", 50, { motivo: "m", referenciaDeReabertura: "U" }),
    referencia: ref(200),
  };
  const v = avaliar(entrada([ev("c", "criacao", 0), futuro]));
  expect(v.execucoes).toEqual(base.execucoes);
  expect(v.excluidas).toEqual(["z"]);
  const hist = avaliar(
    entrada([
      ev("c", "criacao", 0, { referencia: ref(10, "r10") }),
      ev("f", "encerramento", 2, { referencia: ref(11, "r11") }),
    ]),
  );
  expect(hist.execucoes[0]?.referencias.map((r) => r.revisao)).toEqual(["r10", "r11"]);
});

it("EXE-19/20 invalidade e proveniência", () => {
  expect(
    derivarIdentidadeDeExecucao({
      solicitacao: "S",
      corte: ref(),
      acontecimentos: [{ identidade: "", tipo: "criacao", instante: 0, referencia: ref() }],
      coberturaDeAcontecimentos: "comprovada",
    }).ok,
  ).toBe(false);
  const v = avaliar(entrada([ev("c", "criacao", 0), ev("p", "prioridade", 1)]));
  expect(v.execucoes[0]?.proveniencia).toEqual(["c", "p"]);
  expect(v.execucoes[0]?.referencias).toHaveLength(2);
});

it("COR-EXE-01/02 suficiência histórica distinta de cobertura não demonstrada", () => {
  expect(avaliar(entrada([ev("c", "criacao", 0)])).conhecimento).toBe("determinado");
  const semCobertura = avaliar(
    entrada([ev("c", "criacao", 0)], { coberturaDeAcontecimentos: "nao-demonstrada" }),
  );
  expect(semCobertura.conhecimento).toBe("parcial");
});

it("COR-EXE-03 recuperação posterior não desloca a identidade do ciclo conhecido", () => {
  const base = avaliar(
    entrada([
      ev("c", "criacao", 0),
      ev("f", "encerramento", 5),
      ev("r", "reabertura", 6, { motivo: "m", referenciaDeReabertura: "U1" }),
    ]),
  );
  const ampliado = avaliar(
    entrada([
      ev("c", "criacao", 0),
      ev("f0", "encerramento", 2),
      ev("r0", "reabertura", 3, { motivo: "m", referenciaDeReabertura: "U0" }),
      ev("f", "encerramento", 5),
      ev("r", "reabertura", 6, { motivo: "m", referenciaDeReabertura: "U1" }),
    ]),
  );
  const chave = (v: typeof base) => v.execucoes.find((x) => x.ciclo === "S:ciclo:r")?.execucao;
  expect(chave(base)).toBe("S:ciclo:r:execucao:r");
  expect(chave(ampliado)).toBe("S:ciclo:r:execucao:r");
  expect(ampliado.execucoes.length).toBeGreaterThan(base.execucoes.length);
});

it("COR-EXE-04/05 informação irrelevante e permutação preservam a identidade", () => {
  const base = avaliar(entrada([ev("c", "criacao", 0)]));
  expect(
    avaliar(entrada([ev("c", "criacao", 0), ev("p", "prioridade", 1)])).execucoes[0]?.execucao,
  ).toBe(base.execucoes[0]?.execucao);
  const eventos = [
    ev("c", "criacao", 0),
    ev("f", "encerramento", 2),
    ev("r", "reabertura", 3, { motivo: "m", referenciaDeReabertura: "U1" }),
    ev("p", "prioridade", 4),
  ];
  expect(avaliar(entrada([...eventos].reverse()))).toEqual(avaliar(entrada(eventos)));
});

it("COR-EXE-06/07/08 simultaneidade: sem precedência insuficiente; com precedência qualificada resolvida", () => {
  const base = [
    ev("c", "criacao", 0),
    ev("f", "encerramento", 5),
    ev("r", "reabertura", 5, { motivo: "m", referenciaDeReabertura: "U1" }),
  ];
  const semOrdem = avaliar(entrada(base));
  expect(semOrdem.conhecimento).toBe("insuficiente");
  expect(semOrdem.limitacoes).toContain("precedencia-nao-demonstrada:5:f,r");
  const comOrdem = avaliar(entrada(base, { precedenciasQualificadas: [["f", "r"]] }));
  expect(comOrdem.conhecimento).toBe("determinado");
  expect(comOrdem.execucoes.map((x) => x.ciclo)).toEqual(["S:ciclo:c", "S:ciclo:r"]);
  const simultaneosInertes = avaliar(
    entrada([ev("c", "criacao", 0), ev("p", "prioridade", 2), ev("m", "meta", 2)]),
  );
  expect(simultaneosInertes.execucoes).toHaveLength(1);
  expect(simultaneosInertes.limitacoes).toEqual([]);
});

it("COR-EXE-09 renomeação lexical preserva a conclusão semântica", () => {
  const a = avaliar(
    entrada([
      ev("c", "criacao", 0),
      ev("f", "encerramento", 2),
      ev("r", "reabertura", 3, { motivo: "m", referenciaDeReabertura: "U1" }),
    ]),
  );
  const b = avaliar(
    entrada([
      ev("z", "criacao", 0),
      ev("y", "encerramento", 2),
      ev("x", "reabertura", 3, { motivo: "m", referenciaDeReabertura: "U1" }),
    ]),
  );
  expect(a.execucoes.map((x) => x.estado)).toEqual(b.execucoes.map((x) => x.estado));
  expect(a.execucoes.length).toBe(b.execucoes.length);
  expect(a.execucoes[0]?.execucao).not.toBe(b.execucoes[0]?.execucao);
});

it("COR-EXE-10/12 operação administrativa posterior não altera a identidade consolidada", () => {
  const admin = avaliar(
    entrada([ev("c", "criacao", 0), ev("f", "encerramento", 5), ev("p", "prioridade", 6)]),
  );
  expect(admin.execucoes).toHaveLength(1);
  expect(admin.execucoes[0]).toMatchObject({
    execucao: "S:ciclo:c:execucao:c",
    estado: "encerrada",
    fim: 5,
  });
  expect(admin.limitacoes).toContain("operacao-administrativa:p");
  expect(admin.conhecimento).toBe("determinado");
  const retomada = avaliar(
    entrada([ev("c", "criacao", 0), ev("f", "encerramento", 5), ev("r", "retomada", 6)]),
  );
  expect(retomada.conhecimento).toBe("divergente");
  expect(retomada.limitacoes).toContain("retomada-apos-encerramento:r");
});

it("COR-EXE-13/14 registro posterior de fato anterior e referência futura", () => {
  const v = avaliar(
    entrada([ev("c", "criacao", 0), ev("p", "prioridade", 2, { referencia: ref(50) })]),
  );
  expect(v.execucoes[0]?.proveniencia).toEqual(["c", "p"]);
  const futuro = { ...ev("z", "prioridade", 1), referencia: ref(200) };
  const comFuturo = avaliar(entrada([ev("c", "criacao", 0), futuro]));
  expect(comFuturo.execucoes[0]?.proveniencia).toEqual(["c"]);
  expect(comFuturo.excluidas).toEqual(["z"]);
});

it("COR-EXE-15/16 contradição material e múltiplos ciclos", () => {
  const v = avaliar(
    entrada([
      ev("c", "criacao", 0),
      ev("f", "encerramento", 2),
      ev("r", "reabertura", 3, { motivo: "m", referenciaDeReabertura: "U1", obrigacao: "O1" }),
      ev("m", "meta", 4, { obrigacao: "O2" }),
      ev("p", "prioridade", 5, { obrigacao: "O1" }),
    ]),
  );
  expect(v.execucoes.map((x) => x.ciclo)).toEqual([
    "S:ciclo:c",
    "S:ciclo:r",
    "S:ciclo:r",
    "S:ciclo:r",
  ]);
  expect(v.execucoes.map((x) => x.execucao)).toEqual([
    "S:ciclo:c:execucao:c",
    "S:ciclo:r:execucao:r",
    "S:ciclo:r:execucao:m",
    "S:ciclo:r:execucao:p",
  ]);
});
