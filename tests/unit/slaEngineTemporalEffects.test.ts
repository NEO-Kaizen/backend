import { expect, it } from "vitest";
import type { Janela } from "../../src/modules/sla/engine/contracts/foundation.ts";
import type {
  EntradaEfeitos,
  SuspensaoQualificada,
  TrechoQualificado,
} from "../../src/modules/sla/engine/contracts/temporalEffects.ts";
import { produzirEfeitos } from "../../src/modules/sla/engine/domain/temporalEffects.ts";

const ref = (asOf = 10, revisao = "r1") => ({
  origem: "ensaio",
  revisao,
  asOf,
  precisao: "ms" as const,
  fusoDeclarado: "UTC",
});
const janela: Janela = { inicio: 0, fim: 10 };

function trecho(
  id: string,
  inicio: number,
  fim: number,
  modo: TrechoQualificado["modo"],
  extras: Partial<TrechoQualificado> = {},
): TrechoQualificado {
  return {
    identidade: id,
    intervalo: { inicio, fim },
    status: "S",
    classificacao: { etapa: "assignment", contexto: "triage" as const },
    modo,
    provas: [id],
    ...extras,
  };
}

function susp(
  id: string,
  inicio: number,
  fim: number,
  extras: Partial<SuspensaoQualificada> = {},
): SuspensaoQualificada {
  return {
    identidade: id,
    intervalo: { inicio, fim },
    motivo: "terceiro",
    referencia: ref(),
    origem: "ledger-manual",
    ...extras,
  };
}

/** Cobertura de suspensões atestada é premissa externa explícita do cenário. */
function entrada(
  trechos: TrechoQualificado[],
  suspensoes: SuspensaoQualificada[] = [],
  extras: Partial<EntradaEfeitos> = {},
): EntradaEfeitos {
  return { janela, corte: ref(), trechos, suspensoes, coberturaDeSuspensoes: [janela], ...extras };
}

function avaliar(x: EntradaEfeitos) {
  const r = produzirEfeitos(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

it("EF-01/02/03 atividade, pausa e espera são camadas distintas", () => {
  const v = avaliar(
    entrada(
      [
        trecho("a", 0, 2, "consume"),
        trecho("p", 2, 4, "pause"),
        trecho("b", 4, 6, "consume"),
        trecho("w", 6, 10, "wait"),
      ],
      [],
      { ciclo: { identidade: "C1", janela } },
    ),
  );
  expect(v.atividade).toEqual([
    { inicio: 0, fim: 2 },
    { inicio: 4, fim: 6 },
  ]);
  expect(v.pausa).toEqual([{ inicio: 2, fim: 4 }]);
  expect(v.espera).toEqual([{ inicio: 6, fim: 10 }]);
  expect(v.ciclo).toEqual([janela]);
  expect(v.encerramentos).toEqual([]);
});

it("EF-04/05/06 encerramentos são representados conforme o modo", () => {
  const e4 = avaliar(entrada([trecho("x", 4, 10, "close_cycle_wait")]));
  expect(e4.espera).toEqual([{ inicio: 4, fim: 10 }]);
  expect(e4.encerramentos.map((x) => [x.tipo, x.intervalo, x.modo])).toEqual([
    ["encerramento-ciclo", { inicio: 4, fim: 10 }, "close_cycle_wait"],
  ]);
  const e5 = avaliar(entrada([trecho("y", 4, 10, "close_cycle")]));
  expect(e5.espera).toEqual([]);
  expect(e5.encerramentos[0]?.tipo).toBe("encerramento-ciclo");
  const e6 = avaliar(entrada([trecho("z", 4, 10, "close_terminal")]));
  expect(e6.encerramentos[0]?.tipo).toBe("encerramento-terminal");
});

it("EF-07 suspensão explícita reduz a atividade efetiva", () => {
  const v = avaliar(entrada([trecho("a", 0, 10, "consume")], [susp("s1", 3, 5)]));
  expect(v.suspensao).toEqual([{ inicio: 3, fim: 5 }]);
  expect(v.atividade).toEqual([janela]);
  expect(v.atividadeEfetiva).toEqual([
    { inicio: 0, fim: 3 },
    { inicio: 5, fim: 10 },
  ]);
  expect(v.estado).toBe("determinado");
});

it("EF-08/09 sobrepostas e adjacentes são unidas sem dupla exclusão", () => {
  const v = avaliar(entrada([trecho("a", 0, 10, "consume")], [susp("s1", 2, 5), susp("s2", 4, 7)]));
  expect(v.suspensao).toEqual([{ inicio: 2, fim: 7 }]);
  expect(v.atividadeEfetiva).toEqual([
    { inicio: 0, fim: 2 },
    { inicio: 7, fim: 10 },
  ]);
  expect(v.proveniencia.suspensoes).toEqual(["s1", "s2"]);
  const adj = avaliar(
    entrada([trecho("a", 0, 10, "consume")], [susp("s1", 2, 4), susp("s2", 4, 6)]),
  );
  expect(adj.suspensao).toEqual([{ inicio: 2, fim: 6 }]);
});

it("EF-10 pausa de Status e suspensão simultâneas permanecem separadas", () => {
  const v = avaliar(
    entrada(
      [trecho("a", 0, 2, "consume"), trecho("p", 2, 6, "pause"), trecho("b", 6, 10, "consume")],
      [susp("s1", 3, 5)],
    ),
  );
  expect(v.pausa).toEqual([{ inicio: 2, fim: 6 }]);
  expect(v.suspensao).toEqual([{ inicio: 3, fim: 5 }]);
  expect(v.atividadeEfetiva).toEqual([
    { inicio: 0, fim: 2 },
    { inicio: 6, fim: 10 },
  ]);
});

it("EF-11 suspensão aberta com continuidade usa o intervalo conhecido", () => {
  const v = avaliar(
    entrada(
      [trecho("a", 0, 10, "consume")],
      [susp("s1", 3, 10, { aberta: true, conhecidaAte: 10 })],
    ),
  );
  expect(v.suspensao).toEqual([{ inicio: 3, fim: 10 }]);
  expect(v.atividadeEfetiva).toEqual([{ inicio: 0, fim: 3 }]);
});

it("EF-12 suspensão aberta sem continuidade não recebe término inventado", () => {
  const v = avaliar(
    entrada([trecho("a", 0, 10, "consume")], [susp("s1", 3, 10, { aberta: true })]),
  );
  expect(v.suspensao).toEqual([]);
  expect(v.naoQualificado).toContain("aberta-sem-continuidade:s1");
  expect(v.estado).toBe("parcial");
});

it("EF-13 suspensão atravessa mudança de Status sem duplicar exclusão", () => {
  const v = avaliar(
    entrada(
      [
        trecho("a1", 0, 5, "consume", { status: "A" }),
        trecho("a2", 5, 10, "consume", { status: "B" }),
      ],
      [susp("s1", 3, 7)],
    ),
  );
  expect(v.atividade).toEqual([janela]);
  expect(v.atividadeEfetiva).toEqual([
    { inicio: 0, fim: 3 },
    { inicio: 7, fim: 10 },
  ]);
});

it("EF-14 pertencimento ao ciclo é qualificado, nunca inferido por interseção", () => {
  const v = avaliar(
    entrada(
      [trecho("a", 0, 10, "consume")],
      [susp("s1", 3, 7, { ciclo: "C1" }), susp("s2", 4, 8, { ciclo: "C2" })],
      { ciclo: { identidade: "C1", janela } },
    ),
  );
  expect(v.suspensao).toEqual([{ inicio: 3, fim: 7 }]);
  expect(v.naoQualificado).toContain("ciclo-incompativel:s2");
});

it("EF-15 pertencimento insuficiente é explicitado", () => {
  const v = avaliar(
    entrada([trecho("a", 0, 10, "consume")], [susp("s1", 3, 7)], {
      ciclo: { identidade: "C1", janela },
    }),
  );
  expect(v.suspensao).toEqual([]);
  expect(v.naoQualificado).toContain("ciclo-nao-qualificado:s1");
  expect(v.estado).toBe("parcial");
});

it("EF-16 histórico incompleto preserva cobertura parcial", () => {
  const v = avaliar(entrada([trecho("a", 0, 5, "consume")]));
  expect(v.cobertura).toEqual([{ inicio: 0, fim: 5 }]);
  expect(v.estado).toBe("parcial");
});

it("EF-17 divergência pertinente é diagnosticada", () => {
  // Dois trechos consume sobrepostos com classificações diferentes: agora há
  // incompatibilidade material, região conflitante e nenhum efeito determinado nela.
  const v = avaliar(
    entrada([
      trecho("a", 0, 6, "consume"),
      trecho("b", 4, 10, "consume", {
        status: "T",
        classificacao: { etapa: "assignment", contexto: "mapping" },
      }),
    ]),
  );
  expect(v.estado).toBe("divergente");
  expect(v.regioesConflitantes).toEqual([{ inicio: 4, fim: 6 }]);
  expect(v.atividade).toEqual([
    { inicio: 0, fim: 4 },
    { inicio: 6, fim: 10 },
  ]);
});

it("EF-18 lista vazia de suspensões não é ausência comprovada", () => {
  const semAtestado = avaliar(
    entrada([trecho("a", 0, 10, "consume")], [], {
      coberturaDeSuspensoes: undefined,
    }),
  );
  expect(semAtestado.naoQualificado).toContain("cobertura-de-suspensoes-nao-comprovada");
  expect(semAtestado.estado).toBe("parcial");
  const comAtestado = avaliar(entrada([trecho("a", 0, 10, "consume")]));
  expect(comAtestado.naoQualificado).not.toContain("cobertura-de-suspensoes-nao-comprovada");
  expect(comAtestado.estado).toBe("determinado");
});

it("EF-19 identidade e proveniência preservadas após composição", () => {
  const v = avaliar(entrada([trecho("a", 0, 10, "consume")], [susp("s2", 2, 5), susp("s1", 4, 7)]));
  expect(v.proveniencia).toEqual({ modos: ["consume"], suspensoes: ["s1", "s2"], ciclo: null });
  expect(v.atividade[0]).toEqual({ inicio: 0, fim: 10 });
});

it("EF-20 fronteiras, corte e informação futura", () => {
  const v = avaliar(
    entrada(
      [
        trecho("a", 0, 5, "consume"),
        trecho("b", 5, 10, "consume"),
        trecho("fora", 10, 14, "consume"),
      ],
      [susp("f", 2, 3, { referencia: ref(11) })],
    ),
  );
  expect(v.atividade).toEqual([{ inicio: 0, fim: 10 }]);
  expect(v.cobertura).toEqual([{ inicio: 0, fim: 10 }]);
  expect(v.naoQualificado).toContain("futura:f");
  expect(v.suspensao).toEqual([]);
});

it("COR-EF-01 contraexemplo consume × pause é diagnosticado, não determinado", () => {
  const v = avaliar(entrada([trecho("t1", 0, 6, "consume"), trecho("t2", 4, 10, "pause")]));
  expect(v.estado).toBe("divergente");
  expect(v.regioesConflitantes).toEqual([{ inicio: 4, fim: 6 }]);
  expect(v.incompatibilidades).toEqual([
    {
      tipo: "modo",
      registros: ["t1", "t2"],
      regiao: { inicio: 4, fim: 6 },
      efeitosComprometidos: ["atividade", "pausa"],
    },
  ]);
  expect(v.atividade).toEqual([{ inicio: 0, fim: 4 }]);
  expect(v.pausa).toEqual([{ inicio: 6, fim: 10 }]);
  expect(v.atividadeEfetiva).toEqual([{ inicio: 0, fim: 4 }]);
});

it("COR-EF-02 dois consumidores incompatíveis são diagnosticados", () => {
  const v = avaliar(
    entrada([
      trecho("a", 0, 6, "consume"),
      trecho("b", 4, 10, "consume", {
        classificacao: { etapa: "assignment", contexto: "mapping" },
      }),
    ]),
  );
  expect(v.estado).toBe("divergente");
  expect(v.incompatibilidades[0]?.tipo).toBe("classificacao");
  expect(v.regioesConflitantes).toEqual([{ inicio: 4, fim: 6 }]);
  expect(v.atividade).toEqual([
    { inicio: 0, fim: 4 },
    { inicio: 6, fim: 10 },
  ]);
});

it("COR-EF-03 evidências concordantes continuam legítimas", () => {
  const v = avaliar(entrada([trecho("a", 0, 6, "consume"), trecho("b", 4, 10, "consume")]));
  expect(v.estado).toBe("determinado");
  expect(v.incompatibilidades).toEqual([]);
  expect(v.atividade).toEqual([{ inicio: 0, fim: 10 }]);
});

it("COR-EF-04 compatibilidade não demonstrada é insuficiência, não divergência", () => {
  const v = avaliar(
    entrada([
      trecho("a", 0, 6, "consume", { status: "A" }),
      trecho("b", 4, 10, "consume", { status: "B" }),
    ]),
  );
  expect(v.estado).toBe("parcial");
  expect(v.incompatibilidades).toEqual([
    {
      tipo: "identidade",
      registros: ["a", "b"],
      regiao: { inicio: 4, fim: 6 },
      efeitosComprometidos: [],
    },
  ]);
  expect(v.regioesConflitantes).toEqual([]);
});

it("COR-EF-05 adjacentes não são conflito", () => {
  const v = avaliar(entrada([trecho("a", 0, 5, "consume"), trecho("b", 5, 10, "pause")]));
  expect(v.estado).toBe("determinado");
  expect(v.incompatibilidades).toEqual([]);
});

it("COR-EF-11 região conflitante e identidades são preservadas; permutação não arbitra", () => {
  const base = [trecho("t1", 0, 6, "consume"), trecho("t2", 4, 10, "pause")];
  const direto = avaliar(entrada(base));
  const inverso = avaliar(entrada([...base].reverse()));
  expect(inverso.incompatibilidades).toEqual(direto.incompatibilidades);
  expect(inverso.regioesConflitantes).toEqual(direto.regioesConflitantes);
  expect(direto.incompatibilidades[0]?.registros).toEqual(["t1", "t2"]);
});
