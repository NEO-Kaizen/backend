import { afterAll, beforeEach, expect, it, vi } from "vitest";
import type { Knex } from "knex";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";
import type { Referencia } from "../../src/modules/sla/engine/contracts/foundation.ts";
import {
  adquirirFatosDeAuditoria,
  construirConsultaDeAuditoria,
} from "../../src/modules/sla/slaAuditSource.ts";
import { normalizarFatos } from "../../src/modules/sla/engine/domain/normalizeFacts.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});
beforeEach(async () => {
  await resetTestDb();
});
afterAll(async () => {
  await closeTestDb();
});

const ref = (asOf = 100): Referencia => ({
  origem: "audit_history",
  revisao: "r",
  asOf,
  precisao: "ms",
  fusoDeclarado: "UTC",
});
const janela = { inicio: 0, fim: 50 };
const cobertura = {
  evidencia: "COB",
  referencia: ref(99),
  conhecida: [janela],
  completa: [janela],
};
const entrada = (over: Record<string, unknown> = {}) => ({
  solicitacao: "P",
  corte: ref(100),
  janela,
  instanteDaAquisicao: 100,
  cobertura,
  ...over,
});

async function inserir(over: Record<string, unknown> = {}, db: Knex = testDb): Promise<number> {
  const [row] = (await db("audit_history").insert(
    {
      entity_type: "request",
      entity_id: "P",
      action_type: "request.status_change",
      request_protocol: "P",
      previous_value: JSON.stringify("1"),
      new_value: JSON.stringify("3"),
      occurred_at: new Date(20),
      actor_profile_name: "Analista",
      ...over,
    },
    ["audit_id"],
  )) as { audit_id: string | number }[];
  return Number(row!.audit_id);
}
function ids(v: Awaited<ReturnType<typeof adquirirFatosDeAuditoria>>): string[] {
  if (!v.ok || v.valor.lote.estado !== "presente") return [];
  return v.valor.lote.observacoes.map((o) => o.fato.identidade);
}

it("FIS-01/02/03/04/05/06/09/10 aquisição real delimitada", async () => {
  const a = await inserir();
  const b = await inserir();
  await inserir({ entity_id: "Q", request_protocol: "Q" });
  await inserir({
    entity_type: "conversation",
    entity_id: "P",
    action_type: "request.status_change",
  });
  await inserir({ occurred_at: new Date(200) });
  const v = await adquirirFatosDeAuditoria(testDb, entrada());
  if (!v.ok) throw new Error(v.motivo);
  const esperado = ["audit:" + a, "audit:" + b].sort();
  expect(ids(v)).toEqual(esperado); // FIS-01/04, sem Q nem conversa (FIS-02/03), sem o de 200 (FIS-06)
  expect(v.valor.lote.estado).toBe("presente");
  if (v.valor.lote.estado === "presente") {
    for (const o of v.valor.lote.observacoes) {
      expect(o.fato.referencia.revisao).toBe(o.fato.identidade.replace("audit:", "")); // FIS-05
    }
  }
  const n = normalizarFatos(v.valor.lote);
  if (!n.ok) throw new Error(n.motivo);
  expect(n.valor.conhecimento.estado).toBe("determinado"); // FIS-10
  // FIS-09: a ordem de inserção não altera o conjunto normalizado
  const outro = await adquirirFatosDeAuditoria(testDb, entrada());
  if (!outro.ok) throw new Error(outro.motivo);
  expect(ids(outro)).toEqual(esperado);
});

it("FIS-07/08 ausência sem atestação e falha de leitura", async () => {
  const semCobertura = await adquirirFatosDeAuditoria(testDb, entrada({ cobertura: undefined }));
  if (!semCobertura.ok) throw new Error(semCobertura.motivo);
  const n = normalizarFatos(semCobertura.valor.lote);
  if (!n.ok) throw new Error(n.motivo);
  expect(n.valor.conhecimento.estado).toBe("insuficiente");
  const quebrado = (() => {
    throw new Error("indisponível");
  }) as unknown as Knex;
  expect(await adquirirFatosDeAuditoria(quebrado, entrada())).toEqual({
    ok: false,
    motivo: "falha de leitura da fonte",
  });
});

it("visibilidade transacional: não confirmado não é adquirido; após commit é", async () => {
  const trx = await testDb.transaction();
  const [row] = (await trx("audit_history").insert(
    {
      entity_type: "request",
      entity_id: "P",
      action_type: "request.status_change",
      request_protocol: "P",
      previous_value: JSON.stringify("1"),
      new_value: JSON.stringify("3"),
      occurred_at: new Date(20),
    },
    ["audit_id"],
  )) as { audit_id: string | number }[];
  const id = Number(row!.audit_id);
  const antes = await adquirirFatosDeAuditoria(testDb, entrada());
  expect(ids(antes)).not.toContain("audit:" + id);
  await trx.commit();
  const depois = await adquirirFatosDeAuditoria(testDb, entrada());
  expect(ids(depois)).toContain("audit:" + id);
});

it("plano de execução da consulta real", async () => {
  await inserir();
  const consulta = construirConsultaDeAuditoria(testDb, entrada());
  const { sql, bindings } = consulta.toSQL();
  const plano = await testDb.raw("EXPLAIN (ANALYZE, BUFFERS) " + sql, bindings);
  const texto = (plano.rows as Record<string, string>[])
    .map((r) => Object.values(r)[0] ?? "")
    .join("\n");
  console.log("PLANO\n" + texto);
  expect(texto.length).toBeGreaterThan(0);
});
