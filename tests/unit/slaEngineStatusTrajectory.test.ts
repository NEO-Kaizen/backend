import { expect, it } from "vitest";
import type {
  EntradaTrajeto,
  EvidenciaTrajeto,
} from "../../src/modules/sla/engine/contracts/statusTrajectory.ts";
import { reconstruirTrajeto } from "../../src/modules/sla/engine/domain/reconstructStatusTrajectory.ts";

type E = EvidenciaTrajeto;
type Dados = E["conteudo"];
type SemPedido<T> = T extends unknown ? Omit<T, "solicitacao"> : never;
const ref = (asOf = 5, revisao = "1") => ({
  origem: "controle",
  asOf,
  revisao,
  precisao: "ms" as const,
  fusoDeclarado: "UTC",
});
const janela = { inicio: 0, fim: 6 };
function prova(identidade: string, x: SemPedido<Dados>): E {
  return { identidade, referencia: ref(), conteudo: { solicitacao: "P", ...x } };
}
const inicial = prova("i", { tipo: "inicial", antesDe: 0, status: "A" });
function historico(completo = true, destinoNoInstante: boolean | null = true) {
  return prova("h", { tipo: "historico", janela, completo, destinoNoInstante });
}
const h = historico();
function mudar(id: string, instante: number, origem: string, destino: string) {
  return prova("ato-" + id, { tipo: "mudanca", acontecimento: id, instante, origem, destino });
}
function meta(
  status: string,
  contexto: "triage" | "mapping" = "triage",
  vigencia = janela,
  estavel = true,
  id = status,
) {
  return prova(id, {
    tipo: "interpretacao",
    status,
    vigencia,
    estavel,
    valor: { modo: "consume", etapa: "assignment", contexto },
  });
}
const a = meta("A");
const b = meta("B");
const z = mudar("z", 2, "A", "B");
const x = mudar("x", 4, "B", "A");
const ordem = prova("ordem", { tipo: "precedencia", antes: "z", depois: "x" });
const base = [inicial, h, a];
const retorno = [...base, b, z, x, ordem];
function lote(evidencias: E[]): EntradaTrajeto {
  return { solicitacao: "P", corte: ref(), janela, evidencias };
}
function avaliar(e: E[]) {
  const r = reconstruirTrajeto(lote(e));
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}
function resumo(e: E[]) {
  const k = avaliar(e).conhecimento;
  return k.estado === "insuficiente" ? k.lacunas[0] : k.estado;
}
function positivo(e: E[]) {
  const k = avaliar(e).conhecimento;
  if (k.estado !== "determinado") throw new Error(JSON.stringify(k));
  return k.valor;
}

it("TRA-01 oráculo literal por ponto e cobertura exata", () => {
  const casos: [E[], string[]][] = [
    [base, ["A", "A", "A", "A", "A", "A"]],
    [retorno, ["A", "A", "B", "B", "A", "A"]],
    [
      [...base, b, mudar("m", 0, "A", "B")],
      ["B", "B", "B", "B", "B", "B"],
    ],
    [
      [...base, b, mudar("m", 5, "A", "B")],
      ["A", "A", "A", "A", "A", "B"],
    ],
    [
      [...base, mudar("f", 6, "X", "Y"), mudar("p", -1, "X", "Z")],
      ["A", "A", "A", "A", "A", "A"],
    ],
  ];
  for (const [es, esperado] of casos)
    for (const ordem of [es, [...es].reverse()]) {
      const { trechos } = positivo(ordem);
      expect(
        trechos.every(
          ({ intervalo: j }, i) =>
            j.inicio >= 0 &&
            j.inicio < j.fim &&
            j.fim <= 6 &&
            j.inicio === (trechos[i - 1]?.intervalo.fim ?? 0),
        ),
      ).toBe(true);
      for (const [t, s] of esperado.entries()) {
        expect(
          trechos.filter(({ intervalo: j }) => j.inicio <= t && t < j.fim).map((l) => l.status),
        ).toEqual([s]);
      }
    }
});
it("TRA-02 retorno e identidades na mesma etapa", () => {
  const r = positivo(retorno);
  expect(r.mudancas).toEqual(["z", "x"]);
  expect(r.trechos.map((t) => [t.status, t.entradaPor, t.provas])).toEqual([
    ["A", "i", ["A"]],
    ["B", "ato-z", ["B"]],
    ["A", "ato-x", ["A"]],
  ]);
  expect(r.sustentacao).toEqual(["ato-x", "ato-z", "h", "i", "ordem"]);
});
it("TRA-03 mudança de contexto de distribuição", () => {
  expect(
    positivo([...base, meta("B", "mapping"), z]).trechos.map((t) => t.classificacao.contexto),
  ).toEqual(["triage", "mapping"]);
});
it("TRA-04 nem primeira mudança nem snapshot suprem estado anterior ou completude", () => {
  const foto = prova("foto", { tipo: "snapshot", instante: 0, status: "A" });
  expect(resumo([foto, h, a, b, z])).toBe("estado anterior não demonstrado");
  for (const es of [
    [inicial, a],
    [inicial, a, historico(false)],
    [inicial, foto, a],
  ])
    expect(resumo(es)).toBe("mudanças sem completude demonstrada");
  expect(resumo([...base, foto])).toBe("determinado");
  expect(resumo([...base, prova("s", { tipo: "snapshot", instante: 3, status: "B" })])).toBe(
    "divergente",
  );
});
it("TRA-05 conflitos não geram transições de reparo", () => {
  expect(avaliar([...base, mudar("q", 0, "X", "B")]).conhecimento).toEqual({
    estado: "divergente",
    evidencias: ["i", "ato-q"],
  });
  expect(resumo([...base, b, z, mudar("x", 4, "A", "B"), ordem])).toBe("divergente");
  expect(resumo([...base, b, z, { ...mudar("z", 3, "B", "A"), identidade: "outra" }])).toBe(
    "divergente",
  );
});
it("TRA-06 cronologia, simultaneidade e precedência", () => {
  expect(resumo([...base, b, z, x])).toBe("precedência insuficiente");
  expect(
    resumo([...base, b, z, x, prova("r", { tipo: "precedencia", antes: "x", depois: "z" })]),
  ).toBe("divergente");
  for (const es of [
    [z, mudar("x", 2, "B", "A")],
    [mudar("x", 2, "B", "A"), z, ordem],
  ])
    expect(resumo([...base, b, ...es])).toBe("mudanças simultâneas");
  expect(resumo([...base, b, z, ordem])).toBe("extremo causal fora da cadeia");
});
it("TRA-07 sem estabilidade, alteração de metadados e contradição sobreposta", () => {
  expect(resumo([inicial, h, meta("A", "triage", janela, false)])).toBe(
    "estabilidade não demonstrada",
  );
  const antiga = meta("A", "triage", { inicio: 0, fim: 3 });
  const nova = meta("A", "mapping", { inicio: 3, fim: 6 }, true, "nova");
  expect(resumo([inicial, h, antiga])).toBe("estabilidade não demonstrada");
  expect(resumo([inicial, h, antiga, nova])).toBe("interpretação não uniforme");
  expect(resumo([...base, nova])).toBe("divergente");
});
it("TRA-08 sem ponte por modo exterior, desconhecido ou contraditório", () => {
  for (const modo of [
    "pause",
    "wait",
    "close_cycle_wait",
    "close_cycle",
    "close_terminal",
    "none",
    "desconhecido",
    "contraditorio",
  ] as const) {
    const valor = modo === "contraditorio" ? { modo, par: ["p", "q"] as const } : { modo };
    const m = prova("m", {
      tipo: "interpretacao",
      vigencia: janela,
      status: "B",
      estavel: true,
      valor,
    });
    expect(resumo([...base, z, x, ordem, m])).toBe(
      modo === "contraditorio"
        ? "divergente"
        : modo === "desconhecido"
          ? "modo desconhecido"
          : "modo exterior: " + modo,
    );
  }
});
it("TRA-09 fronteira não confirmada, janela vazia e corte insuficiente", () => {
  for (const flag of [false, null])
    expect(resumo([inicial, historico(true, flag), a, b, z])).toBe(
      "fronteira de mudança não confirmada",
    );
  for (const fim of [0, 7]) {
    const r = reconstruirTrajeto({ ...lote(base), janela: { inicio: 0, fim } });
    expect(r.ok && r.valor.conhecimento.estado).toBe("insuficiente");
  }
});
it("TRA-10 determinismo, permutação e imutabilidade", () => {
  const copia = structuredClone(retorno);
  const k = structuredClone(avaliar(retorno).conhecimento);
  expect(avaliar(retorno).conhecimento).toEqual(k);
  expect(avaliar([...retorno].reverse()).conhecimento).toEqual(k);
  expect(retorno).toEqual(copia);
});
it("TRA-11 adições futuras preservam inclusive diagnósticos", () => {
  const futuras = [
    mudar("z", 1, "X", "Y"),
    meta("A", "mapping"),
    historico(),
    prova("i2", { tipo: "inicial", antesDe: 0, status: "X" }),
    ordem,
    b,
    historico(false),
  ].map((e, i) => ({ ...e, identidade: "f" + i, referencia: ref(6, "2") }));
  for (const es of [
    retorno,
    [inicial, a],
    [...base, z],
    [...base, b, z, x],
    [...base, mudar("q", 1, "X", "Y")],
  ]) {
    const k = avaliar(es).conhecimento;
    for (const lista of [
      [...es, ...futuras],
      [...[...futuras].reverse(), ...es],
    ]) {
      const r = avaliar(lista);
      expect(r.conhecimento).toEqual(k);
      expect(r.excluidas).toEqual(["f0", "f1", "f2", "f3", "f4", "f5", "f6"]);
    }
  }
});
it("TRA-12 rejeita forma inválida antes do corte e separa solicitações", () => {
  expect(reconstruirTrajeto(lote([...base, { ...a, referencia: ref(6) }])).ok).toBe(false);
  expect(
    reconstruirTrajeto(lote([...base, { ...mudar("q", 0.5, "A", "B"), referencia: ref(6) }])).ok,
  ).toBe(false);
  const outro = { ...z, conteudo: { ...z.conteudo, solicitacao: "Q" } };
  expect(resumo([...base, outro])).toBe("determinado");
});
