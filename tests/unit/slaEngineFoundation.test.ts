import { expect, it } from "vitest";
import {
  conhecimento,
  duracao,
  fato,
  instante,
  janela,
  referencia,
  somarDuracoes,
} from "../../src/modules/sla/engine/contracts/foundation.ts";

const max = Number.MAX_SAFE_INTEGER;
const ref = { origem: "A", revisao: "1", asOf: -1, precisao: "ms", fusoDeclarado: "UTC" };

it("aceita instantes seguros e restringe o sinal das durações", () => {
  for (const x of [-max, -1, 0, 1, max]) {
    expect(instante(x)).toBe(true);
    expect(duracao(x)).toBe(x >= 0);
  }
  for (const x of [0.1, NaN, Infinity, -Infinity, max + 1, -max - 1, "0", null, {}, true]) {
    expect(instante(x)).toBe(false);
    expect(duracao(x)).toBe(false);
  }
});

it("valida operandos e limites antes de somar ou admitir diferenças", () => {
  expect(somarDuracoes(max - 1, 1)).toEqual({ ok: true, valor: max });
  expect(somarDuracoes(max, 1).ok).toBe(false);
  expect(somarDuracoes(-1, 1).ok).toBe(false);
  expect(janela({ inicio: -max, fim: 0 }).ok).toBe(true);
  expect(janela({ inicio: -max, fim: 1 }).ok).toBe(false);
  expect(janela({ inicio: max, fim: max }).ok).toBe(true);
  for (const x of [null, [], {}, { inicio: 1, fim: 0 }, { inicio: 0.5, fim: 0.5 }]) {
    expect(janela(x).ok).toBe(false);
  }
});

it("exige proveniência, identidade, escala explícita e conteúdo válido", () => {
  expect(referencia(ref)).toBe(true);
  for (const erro of [
    { precisao: "s" },
    { precisao: undefined },
    { origem: "" },
    { revisao: " " },
    { asOf: Infinity },
    { fusoDeclarado: "" },
  ]) {
    expect(referencia({ ...ref, ...erro })).toBe(false);
  }
  const dado = Object.freeze({ identidade: "f1", referencia: ref, conteudo: 0 });
  expect(fato(dado, duracao)).toBe(true);
  expect(fato({ ...dado, identidade: "" }, duracao)).toBe(false);
  expect(fato({ ...dado, conteudo: -1 }, duracao)).toBe(false);
  expect(dado.referencia).toBe(ref);
});

it("separa cinco estados de conhecimento e rejeita evidência incompleta", () => {
  const parcial = {
    estado: "parcial",
    parcela: 0,
    cobertura: [{ inicio: 1, fim: 2 }],
    lacunas: ["B"],
  };
  for (const x of [
    { estado: "determinado", valor: 0 },
    { estado: "ausente", fonte: "A" },
    { estado: "insuficiente", lacunas: ["ordem"] },
    { estado: "divergente", evidencias: ["f1", "f2"] },
    parcial,
  ])
    expect(conhecimento(x, duracao)).toBe(true);
  for (const x of [
    { estado: "determinado" },
    { estado: "ausente" },
    { estado: "insuficiente", lacunas: [] },
    { estado: "divergente", evidencias: ["f1", "f1"] },
    { ...parcial, cobertura: [] },
    { ...parcial, cobertura: [{ inicio: 1, fim: 1 }] },
    { ...parcial, lacunas: [] },
    null,
  ])
    expect(conhecimento(x, duracao)).toBe(false);
});
