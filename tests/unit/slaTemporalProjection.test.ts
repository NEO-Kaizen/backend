import { expect, it } from "vitest";
import { projetarMarco } from "../../src/modules/sla/slaTemporalProjection.ts";
const inicio = Date.UTC(2030, 0, 7, 8);
const h = 3600000;
const calendario = {
  identidade: "C",
  versao: "v",
  timezone: "UTC",
  grade: [
    { diaDaSemana: 1, inicio: "08:00", fim: "12:00" },
    { diaDaSemana: 1, inicio: "13:00", fim: "17:00" },
  ],
  feriados: [],
};
it("igualdade ao fim do turno permanece até a retomada e o primeiro ms útil viola", () => {
  expect(projetarMarco(inicio, inicio + 8 * h, 4 * h, calendario, "e")).toEqual({
    prova: "e",
    classificacao: "no-limite",
    instante: inicio + 4 * h,
    validaAte: inicio + 5 * h,
  });
  expect(projetarMarco(inicio + 4 * h, inicio + 8 * h, 0, calendario, "e")).toMatchObject({
    classificacao: "violado",
    instante: inicio + 5 * h + 1,
  });
});
it("não extrapola cobertura, saldo negativo, autoridade ou horizonte", () => {
  expect(projetarMarco(inicio, inicio + h, h + 1, calendario, "e")).toBeUndefined();
  expect(projetarMarco(inicio, inicio + h, -1, calendario, "e")).toBeUndefined();
  expect(
    projetarMarco(inicio, inicio + h, 1, { ...calendario, timezone: "inexistente" }, "e"),
  ).toBeUndefined();
  expect(projetarMarco(inicio, inicio + h, 1, calendario, "")).toBeUndefined();
});
