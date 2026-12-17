import { afterAll, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { Knex } from "knex";
import { closeTestDb, insertUser, testDb } from "../helpers/testDb.ts";
import type { Referencia } from "../../src/modules/sla/engine/contracts/foundation.ts";
import { adquirirContextoDaSolicitacao } from "../../src/modules/sla/slaRequestContext.ts";
import { adquirirFatosDeAuditoria } from "../../src/modules/sla/slaAuditSource.ts";
import { derivarIdentidadeDeExecucao } from "../../src/modules/sla/engine/domain/deriveExecutionIdentity.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});
afterAll(async () => {
  await closeTestDb();
});

const CORTE = Date.UTC(2030, 0, 1);
const ref = (asOf = CORTE): Referencia => ({
  origem: "fixture",
  revisao: "r",
  asOf,
  precisao: "ms",
  fusoDeclarado: "UTC",
});

/** Preenche colunas NOT NULL sem default por tipo, usando referências reais existentes. */
async function valoresObrigatorios(
  trx: Knex.Transaction,
  tabela: string,
  fixos: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const cols = (await trx("information_schema.columns")
    .where({ table_name: tabela, is_nullable: "NO" })
    .whereNull("column_default")
    .select("column_name", "data_type", "udt_name")) as {
    column_name: string;
    data_type: string;
    udt_name: string;
  }[];
  const valores: Record<string, unknown> = { ...fixos };
  for (const c of cols) {
    if (c.column_name in valores) continue;
    if (c.data_type === "USER-DEFINED") {
      const r = await trx.raw(
        "SELECT e.enumlabel FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid WHERE t.typname=? ORDER BY e.enumsortorder LIMIT 1",
        [c.udt_name],
      );
      valores[c.column_name] = r.rows[0]?.enumlabel ?? "teste";
    } else if (c.data_type === "integer" || c.data_type === "bigint") valores[c.column_name] = 1;
    else if (c.data_type === "numeric") valores[c.column_name] = 0;
    else if (c.data_type === "boolean") valores[c.column_name] = false;
    else if (c.data_type === "date") valores[c.column_name] = "2030-01-01";
    else if (c.data_type.includes("timestamp")) valores[c.column_name] = new Date(CORTE - 1_000);
    else if (c.data_type === "uuid") valores[c.column_name] = randomUUID();
    else valores[c.column_name] = "teste";
  }
  return valores;
}

async function criarRequisitante(trx: Knex.Transaction, usuarioId: number): Promise<string> {
  const requisitante = await valoresObrigatorios(trx, "requesters", { user_id: usuarioId });
  const [req] = (await trx("requesters").insert(requisitante, ["requester_id"])) as {
    requester_id: string;
  }[];
  return req!.requester_id;
}

async function criarSolicitacao(
  trx: Knex.Transaction,
  protocolo: string,
  requesterId: string,
): Promise<void> {
  const categoria = (await trx("categories").first("category_id")) as { category_id: number };
  const status = (await trx("statuses").first("status_id")) as { status_id: number };
  const valores = await valoresObrigatorios(trx, "requests", {
    protocol: protocolo,
    requester_id: requesterId,
    category_id: categoria.category_id,
    status_id: status.status_id,
    created_by: "fixture",
  });
  await trx("requests").insert(valores);
}

async function inserirAuditoria(trx: Knex.Transaction, protocolo: string): Promise<void> {
  await trx("audit_history").insert([
    {
      entity_type: "request",
      entity_id: protocolo,
      action_type: "request.status_change",
      request_protocol: protocolo,
      previous_value: JSON.stringify("1"),
      new_value: JSON.stringify("3"),
      occurred_at: new Date(10),
    },
    {
      entity_type: "request",
      entity_id: protocolo,
      action_type: "request.status_change",
      request_protocol: protocolo,
      previous_value: JSON.stringify("3"),
      new_value: JSON.stringify("4"),
      occurred_at: new Date(20),
    },
  ]);
}

it("REQ-01/15 fixture própria: contexto, auditoria e EXE-001 na mesma solicitação", async () => {
  const usuario = await insertUser({ email: `fixture-${randomUUID()}@teste` });
  const trx = await testDb.transaction();
  try {
    const requisitanteId = await criarRequisitante(trx, usuario.user_id);
    await criarSolicitacao(trx, "FIXTURE-REQ-1", requisitanteId);
    await inserirAuditoria(trx, "FIXTURE-REQ-1");
    await criarSolicitacao(trx, "FIXTURE-REQ-2", requisitanteId);
    await inserirAuditoria(trx, "FIXTURE-REQ-2");
    const db = trx as unknown as Knex;
    const contexto = await adquirirContextoDaSolicitacao(db, {
      solicitacao: "FIXTURE-REQ-1",
      corte: ref(),
      instanteDaAquisicao: CORTE,
    });
    const fatos = await adquirirFatosDeAuditoria(db, {
      solicitacao: "FIXTURE-REQ-1",
      corte: ref(),
      janela: { inicio: 0, fim: 100 },
      instanteDaAquisicao: CORTE,
    });
    const existente2 = await adquirirContextoDaSolicitacao(db, {
      solicitacao: "FIXTURE-REQ-2",
      corte: ref(),
      instanteDaAquisicao: CORTE,
    });
    const inexistente = await adquirirContextoDaSolicitacao(db, {
      solicitacao: "FIXTURE-REQ-3",
      corte: ref(),
      instanteDaAquisicao: CORTE,
    });
    if (!contexto.ok || !fatos.ok || !existente2.ok || !inexistente.ok)
      throw new Error("aquisição");
    expect(contexto.valor.conhecimento).toMatchObject({
      estado: "determinado",
      valor: { protocolo: "FIXTURE-REQ-1", solicitacao: "FIXTURE-REQ-1" },
    });
    expect(existente2.valor.conhecimento).toMatchObject({
      estado: "determinado",
      valor: { protocolo: "FIXTURE-REQ-2" },
    });
    expect(inexistente.valor.conhecimento).toEqual({ estado: "ausente", fonte: "requests" });
    if (fatos.valor.lote.estado === "presente") {
      expect(
        fatos.valor.lote.observacoes.every((o) => o.fato.conteudo.solicitacao === "FIXTURE-REQ-1"),
      ).toBe(true);
    }
    if (fatos.valor.lote.estado !== "presente") throw new Error("lote");
    expect(fatos.valor.lote.observacoes).toHaveLength(2);
    if (contexto.valor.conhecimento.estado !== "determinado") throw new Error("contexto");
    const v = contexto.valor.conhecimento.valor;
    const identidade = derivarIdentidadeDeExecucao({
      solicitacao: v.solicitacao,
      corte: ref(),
      coberturaDeAcontecimentos: "comprovada",
      acontecimentos: [
        { identidade: "c", tipo: "criacao", instante: v.criadaEm, referencia: ref() },
      ],
    });
    expect(identidade.ok && identidade.valor.execucoes).toHaveLength(1);
  } finally {
    await trx.rollback();
    await testDb("users").where({ user_id: usuario.user_id }).del();
  }
});
