import { expect, it } from "vitest";
import type {
  ConsultaStatus,
  LinhaStatus,
} from "../../src/modules/sla/engine/contracts/statusMetadata.ts";
import { interpretarStatus } from "../../src/modules/sla/engine/domain/interpretStatus.ts";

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
      status: "custom",
      nome: "Mesmo",
      modoTemporal: "consume",
      etapa: "assignment",
      nextStageId: 2,
      inicio: { instante: 0, incluido: true },
      fim: { instante: 8, incluido: false },
      ...dados,
    },
  };
}
const a = linha("a");
const b = linha("b", { nextStageId: 3 });
function lote(linhas: LinhaStatus[], instante = 4, status = "custom") {
  return {
    corte: ref(),
    observacao: {
      identidade: "obs",
      referencia: ref(),
      conteudo: { instante, status, nome: "Mesmo" },
    },
    catalogo: { estado: "presente" as const, grade: "G", linhas },
  };
}
function avaliar(x: ConsultaStatus) {
  const r = interpretarStatus(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}
function resumo(x: ConsultaStatus) {
  const k = avaliar(x).conhecimento;
  if (k.estado === "determinado") return [k.valor.etapa, k.valor.contexto];
  return k.estado === "insuficiente" ? k.lacunas[0] : k.estado;
}

it("STA-01 tabela literal por etapa e destino, com duas ordens", () => {
  const tabela = [
    ["assignment", 2, ["assignment", "triage"]],
    ["assignment", 3, ["assignment", "mapping"]],
    ["triage", null, ["triage", null]],
    ["mapping", null, ["mapping", null]],
    ["development", null, ["development", null]],
    ["homologation", null, ["homologation", null]],
    ["assignment", null, "etapa ou destino sem interpretação"],
    ["assignment", 9, "etapa ou destino sem interpretação"],
    ["triage", 2, "etapa ou destino sem interpretação"],
    ["nova", null, "etapa ou destino sem interpretação"],
    [null, null, "etapa ou destino sem interpretação"],
  ] as const;
  const outra = linha("outra", { status: "vizinho", modoTemporal: "pause" });
  for (const [etapa, nextStageId, esperado] of tabela) {
    const l = linha("alvo", { etapa, nextStageId });
    for (const ordem of [
      [outra, l],
      [l, outra],
    ])
      expect(resumo(lote(ordem))).toEqual(esperado);
  }
});
it("STA-02 identidade personalizada, nomes iguais, renomeação e grade alheia", () => {
  const outra = linha("x", { grade: "outra", nextStageId: 3 });
  expect(resumo(lote([outra, linha("y", { nome: "Novo" })]))).toEqual(["assignment", "triage"]);
  expect(resumo(lote([a], 4, "desconhecido"))).toBe("sem linha vigente para o Status");
});
it("STA-03 nenhum core embutido", () => {
  for (const status of ["5", "6"]) {
    expect(resumo(lote([], 4, status))).toBe("sem linha vigente para o Status");
    expect(
      resumo(lote([linha("l", { status, etapa: "development", nextStageId: null })], 4, status)),
    ).toEqual(["development", null]);
  }
});
it("STA-04 revisão aplicável ao acontecimento, sem preferência pela atual", () => {
  const r = linha(
    "r",
    {
      inicio: { instante: 8, incluido: true },
      fim: { instante: 20, incluido: false },
      nextStageId: 3,
    },
    ref(10, "r2"),
  );
  expect(resumo(lote([r, a], 7))).toEqual(["assignment", "triage"]);
  expect(resumo(lote([r, a], 8))).toEqual(["assignment", "mapping"]);
  expect(resumo(lote([a], 8))).toBe("sem linha vigente para o Status");
  expect(resumo(lote([a], 0))).toEqual(["assignment", "triage"]);
});
it("STA-05 fronteira sem qualificação e fronteira irrelevante", () => {
  const x = linha("x", { fim: { instante: 4, incluido: null } });
  expect(resumo(lote([a, x]))).toBe("fronteira de vigência indefinida");
  expect(resumo(lote([a, x], 5))).toEqual(["assignment", "triage"]);
});
it("STA-06 modos conhecidos fora de consume não geram efeitos", () => {
  for (const m of ["pause", "wait", "close_cycle_wait", "close_cycle", "close_terminal", "none"]) {
    expect(resumo(lote([linha("x", { modoTemporal: m, etapa: null, nextStageId: null })]))).toBe(
      "modo fora do recorte: " + m,
    );
  }
});
it("STA-07 modo operacional não responde pelo SLA, desconhecido difere de inválido", () => {
  const x = linha("x", { modoTemporal: null });
  const dados = { ...x.conteudo, triageMode: "consume", mappingMode: "consume" };
  expect(resumo(lote([{ ...x, conteudo: dados }]))).toBe("modo temporal desconhecido");
  expect(resumo(lote([a, linha("y", { modoTemporal: "experimental" })]))).toBe(
    "modo temporal desconhecido",
  );
  expect(interpretarStatus(lote([linha("z", { modoTemporal: "" })])).ok).toBe(false);
});
it("STA-08 divergência demonstrada independe da ordem e de lacuna adicional", () => {
  const incerta = linha("0", { modoTemporal: null });
  for (const x of [
    b,
    linha("b", { modoTemporal: "pause" }),
    linha("b", { etapa: "triage", nextStageId: null }),
  ]) {
    for (const ls of [
      [a, x, incerta],
      [incerta, x, a],
    ]) {
      expect(avaliar(lote(ls)).conhecimento).toEqual({
        estado: "divergente",
        evidencias: ["a", "b"],
      });
    }
  }
});
it("STA-09 prova pontual completa, corroboração, pureza e determinismo", () => {
  const z = linha("z", { nome: "Outro" }, ref(9, "r2"));
  const x = lote([z, a]);
  const copia = structuredClone(x);
  const esperado = {
    estado: "determinado",
    valor: {
      observacao: copia.observacao,
      corte: copia.corte,
      modo: "consume",
      etapa: "assignment",
      contexto: "triage",
      provas: [a, z],
      // Evolução aditiva de 08: mesmas propriedades anteriores, mais a extensão
      // demonstrada. Ambas as provas cobrem [0,8) com a mesma classificação.
      extensao: [{ inicio: 0, fim: 8 }],
      componente: { inicio: 0, fim: 8 },
      suporte: { inicio: 0, fim: 8 },
      uniforme: true,
      // 10: partição por classificação e provas constantes; sem exclusões.
      sustentacao: {
        segmentos: [
          {
            intervalo: { inicio: 0, fim: 8 },
            classificacao: { etapa: "assignment", contexto: "triage" },
            provas: [a, z].map((l) => l.identidade),
          },
        ],
        excluidos: [],
      },
    },
  };
  expect(avaliar(x).conhecimento).toEqual(esperado);
  expect(avaliar(lote([a, z])).conhecimento).toEqual(esperado);
  expect(x).toEqual(copia);
});
it("STA-10 ausência explícita, prova futura da ausência e observação indisponível", () => {
  const x = lote([a]);
  const catalogo = { estado: "ausente" as const, fonte: "arquivo", referencia: ref() };
  expect(avaliar({ ...x, catalogo }).conhecimento).toEqual({ estado: "ausente", fonte: "arquivo" });
  expect(resumo({ ...x, catalogo: { ...catalogo, referencia: ref(11) } })).toBe(
    "ausência não demonstrada",
  );
  for (const t of [3, 11]) {
    expect(resumo({ ...x, observacao: { ...x.observacao, referencia: ref(t) } })).toBe(
      "observação não demonstrada",
    );
  }
});
it("STA-11 adições futuras não alteram o conhecimento nem as provas correntes", () => {
  const tardia = linha("0", { nextStageId: 3 }, ref(11, "r3"));
  const futura = linha("f", { modoTemporal: "wait" }, ref(12));
  for (const base of [[a], [], [a, b], [linha("x", { modoTemporal: null })]]) {
    const k = avaliar(lote(base)).conhecimento;
    for (const ls of [
      [tardia, ...base, futura],
      [futura, ...base, tardia],
    ]) {
      const r = avaliar(lote(ls));
      expect(r.conhecimento).toEqual(k);
      expect(r.excluidas).toEqual(["0", "f"]);
    }
  }
});
it("STA-12 estrutura inteira validada inclusive no futuro", () => {
  for (const x of [
    linha("a", {}, ref(11)),
    linha("x", { nextStageId: 1.5 }, ref(11)),
    linha("x", { inicio: { instante: 9, incluido: null } }, ref(11)),
    linha("obs"),
  ]) {
    expect(interpretarStatus(lote([a, x])).ok).toBe(false);
  }
});
