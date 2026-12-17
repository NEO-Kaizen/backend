import { expect, it, vi } from "vitest";
import type { Knex } from "knex";
import {
  registrarAvaliacao,
  recuperarAvaliacoes,
  consolidarAvaliacao,
} from "../../src/modules/sla/slaEvaluation.service.ts";
import type { EntradaDeAvaliacao } from "../../src/modules/sla/slaEvaluation.repository.ts";

const entrada: EntradaDeAvaliacao = {
  requestId: 1,
  execucaoRef: "E",
  knowledgeState: "insuficiente",
  publicavel: false,
  corte: 100,
  instanteAvaliacao: 110,
  proveniencia: { origem: "ensaio" },
};

it("PER rejeita identidade, tempo e resultados publicáveis incompletos antes do banco", async () => {
  const db = vi.fn() as unknown as Knex;
  for (const e of [
    { ...entrada, requestId: 0 },
    { ...entrada, execucaoRef: " " },
    { ...entrada, corte: Number.MAX_SAFE_INTEGER },
    { ...entrada, publicavel: true },
    { ...entrada, knowledgeState: "determinado" as const, publicavel: true },
  ]) {
    expect(await registrarAvaliacao(db, e)).toMatchObject({ ok: false });
  }
  expect(await recuperarAvaliacoes(db, 1, { inicio: 51, fim: 50 })).toMatchObject({ ok: false });
  expect(await consolidarAvaliacao(db, "", 120)).toMatchObject({ ok: false });
  expect(db).not.toHaveBeenCalled();
});

it("PER não confunde outra violação de unicidade com disputa pela corrente", async () => {
  const erro = { code: "23505", constraint: "sla_evaluations_pkey" };
  const db = { transaction: vi.fn().mockRejectedValue(erro) } as unknown as Knex;
  await expect(registrarAvaliacao(db, entrada)).rejects.toBe(erro);
});
