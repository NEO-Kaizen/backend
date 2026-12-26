import { expect, it, vi } from "vitest";
import type {
  AtivacaoQualificada,
  AtestadoHistorico,
  EntradaVinculo,
  EventoDeOrigem,
  EvidenciaVersao,
} from "../../src/modules/sla/engine/contracts/policyBinding.ts";
import { resolverVinculo } from "../../src/modules/sla/engine/domain/resolvePolicyBinding.ts";

const ref = (asOf = 12) => ({
  origem: "controle",
  revisao: "1",
  asOf,
  precisao: "ms" as const,
  fusoDeclarado: "UTC",
});
function versao(id: string, numero: number, inicio: number, fim: number): AtivacaoQualificada {
  return {
    identidade: "ato-" + id,
    referencia: ref(),
    conteudo: {
      estado: "ativada",
      versao: id,
      numero,
      criadaEm: inicio - 1,
      ativadaEm: inicio,
      vigenciaDesde: inicio,
      corteAplicacao: inicio,
      limite: { tipo: "fim", instante: fim },
    },
  };
}
const antiga = versao("Z", 1, 1, 7);
const nova = versao("A", 2, 7, 15);
function alterar(p: Partial<AtivacaoQualificada["conteudo"]>): AtivacaoQualificada {
  return { ...antiga, conteudo: { ...antiga.conteudo, ...p } };
}
function prova(t: number, abrangencia: "integral" | "incompleta" = "integral"): AtestadoHistorico {
  return {
    identidade: "prova-" + abrangencia,
    referencia: ref(),
    conteudo: {
      solicitacao: "P",
      criacao: "C",
      instante: t,
      abrangencia,
    },
  };
}
function lote(t = 4, versoes: EvidenciaVersao[] = [antiga], atestados = [prova(t)]) {
  const criacao: EventoDeOrigem = {
    identidade: "C",
    referencia: ref(),
    conteudo: {
      natureza: "ordinaria",
      solicitacao: "P",
      instante: t,
    },
  };
  return {
    solicitacao: "P",
    criacao,
    corte: ref(),
    historico: { estado: "presente" as const, versoes, atestados },
  };
}
function avaliar(x: EntradaVinculo) {
  const r = resolverVinculo(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}
function resposta(x: EntradaVinculo) {
  const k = avaliar(x).conhecimento;
  return k.estado === "determinado" ? k.valor.versao : k.estado;
}
const futura = { ...nova, identidade: "posterior", referencia: ref(13) };
const incerta = alterar({ limite: null });

it("VIN-T01 vincula a criação e conserva provas", () => {
  const x = lote();
  const esperado = structuredClone({
    estado: "determinado",
    valor: {
      solicitacao: "P",
      criacao: x.criacao,
      corte: ref(),
      versao: "Z",
      fundamento: "vigência inequívoca na criação ordinária",
      ativacoes: [antiga],
      atestados: [prova(4)],
    },
  });
  expect(avaliar(x).conhecimento).toEqual(esperado);
});
it("ativações históricas disjuntas da mesma versão não divergem", () => {
  const primeira = versao("Z", 1, 1, 7);
  const segunda = {
    ...versao("Z", 1, 8, 15),
    identidade: "ato-Z-reativacao",
    referencia: ref(8),
    conteudo: { ...versao("Z", 1, 8, 15).conteudo, criadaEm: primeira.conteudo.criadaEm },
  };
  expect(resposta(lote(4, [primeira, segunda]))).toBe("Z");
});

it("VIN-T02 ativação posterior não migra vínculo", () => {
  expect(resposta(lote(4, [antiga, nova]))).toBe("Z");
});
it("VIN-T03 nova criação sob outra versão", () => {
  const x = lote(9, [antiga, nova]);
  const criacao = { ...x.criacao, conteudo: { ...x.criacao.conteudo, solicitacao: "Q" } };
  const a = prova(9);
  expect(
    resposta({
      ...x,
      solicitacao: "Q",
      criacao,
      historico: {
        ...x.historico,
        atestados: [{ ...a, conteudo: { ...a.conteudo, solicitacao: "Q" } }],
      },
    }),
  ).toBe("A");
});
it("VIN-T04 rascunho não ativa", () => {
  expect(
    resposta(
      lote(4, [
        {
          identidade: "D",
          referencia: ref(),
          conteudo: {
            estado: "rascunho",
            versao: "V",
            numero: 5,
            criadaEm: 0,
          },
        },
      ]),
    ),
  ).toBe("insuficiente");
});
it("VIN-T05 ativação, vigência e corte de aplicação são distintos", () => {
  for (const v of [
    alterar({ ativadaEm: 5 }),
    alterar({ vigenciaDesde: 5 }),
    alterar({ corteAplicacao: 5 }),
  ]) {
    expect([resposta(lote(4, [v])), resposta(lote(6, [v]))]).toEqual(["insuficiente", "Z"]);
  }
});
it("VIN-T06 a versão vigente no exame não substitui a histórica", () => {
  expect(resposta(lote(3, [nova, antiga]))).toBe("Z");
});
it("VIN-T07 candidato único sem histórico suficiente", () => {
  for (const ps of [[], [prova(4, "incompleta")], [prova(3)]]) {
    expect(resposta(lote(4, [antiga], ps))).toBe("insuficiente");
  }
});
it("VIN-T08 alternativas possíveis não demonstram conflito nem término", () => {
  for (const ps of [[prova(9, "incompleta")], [prova(9)]]) {
    expect(resposta(lote(9, [incerta, nova], ps))).toBe("insuficiente");
  }
});
it("VIN-T09 aplicabilidades provadas simultâneas são contraditórias", () => {
  expect(
    avaliar(lote(9, [alterar({ limite: { tipo: "fim", instante: 11 } }), nova])).conhecimento,
  ).toEqual({ estado: "divergente", evidencias: ["ato-A", "ato-Z"] });
});
it("VIN-T10 fonte ausente não equivale a conjunto vazio", () => {
  const x = lote(4, []);
  expect(resposta(x)).toBe("insuficiente");
  expect(
    avaliar({ ...x, historico: { estado: "ausente", fonte: "arquivo", referencia: ref() } })
      .conhecimento,
  ).toEqual({ estado: "ausente", fonte: "arquivo" });
});
it("VIN-T11 prova futura da criação", () => {
  const x = lote();
  expect(resposta({ ...x, criacao: { ...x.criacao, referencia: ref(13) } })).toBe("insuficiente");
});
it("VIN-T12 única ativação futura", () => {
  expect(resposta(lote(9, [futura]))).toBe("insuficiente");
});
it("VIN-T13 revisão futura incompatível não contradiz o presente", () => {
  const revisao = {
    ...alterar({ numero: 99 }),
    identidade: "Z2",
    referencia: { ...ref(13), revisao: "2" },
  };
  expect(resposta(lote(4, [antiga, revisao]))).toBe("Z");
});
it("VIN-T14 suficiência futura", () => {
  expect(resposta(lote(4, [antiga], [{ ...prova(4), referencia: ref(13) }]))).toBe("insuficiente");
});
it("VIN-T15 disponibilidade exatamente no corte", () => {
  expect(avaliar(lote()).excluidas).toEqual([]);
  expect(resposta(lote())).toBe("Z");
});
it("VIN-T16 início e fim normativos têm fronteira reservada", () => {
  expect(resposta(lote(4, [alterar({ vigenciaDesde: 4 })]))).toBe("insuficiente");
  expect(resposta(lote(7))).toBe("insuficiente");
});
it("VIN-T17 empate sem precedência e coincidência com ativação ou corte", () => {
  for (const vs of [
    [antiga, nova],
    [alterar({ ativadaEm: 4 })],
    [alterar({ corteAplicacao: 4 })],
  ]) {
    expect(resposta(lote(vs.length === 2 ? 7 : 4, vs))).toBe("insuficiente");
  }
});
it("VIN-T18 reabertura fora do recorte", () => {
  const x = lote();
  expect(
    resposta({
      ...x,
      criacao: { ...x.criacao, conteudo: { ...x.criacao.conteudo, natureza: "reabertura" } },
    }),
  ).toBe("insuficiente");
});
it("VIN-T19 preexistência e retroatividade sem decisão", () => {
  const x = lote();
  for (const natureza of ["preexistente", "retroativa", "indefinida"] as const) {
    expect(
      resposta({ ...x, criacao: { ...x.criacao, conteudo: { ...x.criacao.conteudo, natureza } } }),
    ).toBe("insuficiente");
  }
});
it("VIN-T20 pedido incompatível", () => {
  expect(resposta({ ...lote(), solicitacao: "Q" })).toBe("divergente");
});
it("VIN-T21 forma, duplicidade, corroboração e contradição", () => {
  expect(resolverVinculo(lote(4, [alterar({ ativadaEm: -2 })])).ok).toBe(false);
  expect(resolverVinculo(lote(4, [antiga, antiga])).ok).toBe(false);
  const outra = { ...antiga, identidade: "outro" };
  expect(resposta(lote(4, [antiga, outra]))).toBe("Z");
  expect(
    resposta(lote(4, [antiga, { ...alterar({ vigenciaDesde: 2 }), identidade: "outro" }])),
  ).toBe("divergente");
  expect(resposta(lote(4, [antiga, versao("K", 1, 8, 10)]))).toBe("divergente");
});
it("VIN-T22 ordem das versões", () => {
  expect(avaliar(lote(4, [nova, antiga])).conhecimento).toEqual(
    avaliar(lote(4, [antiga, nova])).conhecimento,
  );
});
it("VIN-T23 permutação das evidências positivas e incompatíveis", () => {
  for (const b of ["integral", "incompleta"] as const) {
    const ps = [prova(4), { ...prova(4, b), identidade: "segunda" }];
    const x = lote(4, [antiga], ps);
    expect(resposta(x)).toBe(b === "integral" ? "Z" : "divergente");
    expect(avaliar(x).conhecimento).toEqual(
      avaliar(lote(4, [antiga], [...ps].reverse())).conhecimento,
    );
  }
});
it("VIN-T24 IDs e números não arbitram", () => {
  expect(resposta(lote(4, [versao("primeira", 99, 1, 7), versao("ultima", 1, 7, 15)]))).toBe(
    "primeira",
  );
});
it("VIN-T25 não altera entradas nem depende do relógio", () => {
  const x = lote(4, [nova, antiga]);
  const copia = structuredClone(x);
  const k = structuredClone(avaliar(x).conhecimento);
  vi.useFakeTimers();
  try {
    vi.setSystemTime(987654321);
    expect(avaliar(x).conhecimento).toEqual(k);
    expect(x).toEqual(copia);
  } finally {
    vi.useRealTimers();
  }
});
it("VIN-T26 adições futuras preservam o conhecimento e alteram a trilha", () => {
  for (const x of [lote(), lote(4, [antiga], []), lote(9, [nova, versao("B", 8, 2, 11)])]) {
    const k = avaliar(structuredClone(x)).conhecimento;
    const r = avaliar(
      lote(
        x.criacao.conteudo.instante,
        [futura, ...x.historico.versoes],
        [
          ...x.historico.atestados,
          { ...prova(x.criacao.conteudo.instante), identidade: "tardia", referencia: ref(13) },
        ],
      ),
    );
    expect(r.conhecimento).toEqual(k);
    expect(r.excluidas).toEqual(["posterior", "tardia"]);
  }
});

it("horizonte de prova não é fim de vigência", () => {
  const v = alterar({ limite: { tipo: "confirmadaAte", instante: 4 } });
  expect([resposta(lote(4, [v])), resposta(lote(5, [v]))]).toEqual(["Z", "insuficiente"]);
});
it("oráculo por atribuição literal, ordens e prova de cobertura", () => {
  const tabela = [
    "insuficiente",
    "insuficiente",
    "Z",
    "Z",
    "Z",
    "Z",
    "Z",
    "insuficiente",
    "A",
    "A",
    "A",
    "A",
    "A",
  ];
  let total = 0;
  for (const [t, id] of tabela.entries())
    for (const vs of [
      [antiga, nova],
      [nova, antiga],
    ]) {
      for (const estado of ["integral", "incompleta", "futura"] as const) {
        const esperado = estado === "integral" ? id : "insuficiente";
        const a = estado === "futura" ? { ...prova(t), referencia: ref(13) } : prova(t, estado);
        expect(resposta(lote(t, vs, [a]))).toBe(esperado);
        total++;
      }
    }
  expect(total).toBe(78);
});
