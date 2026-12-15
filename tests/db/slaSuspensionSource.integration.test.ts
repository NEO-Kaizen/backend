import { afterAll, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { Knex } from "knex";
import { closeTestDb, testDb } from "../helpers/testDb.ts";
import type { Referencia } from "../../src/modules/sla/engine/contracts/foundation.ts";
import { adquirirSuspensoes } from "../../src/modules/sla/slaSuspensionSource.ts";
import { associarSuspensoes } from "../../src/modules/sla/engine/domain/associateExecutionSuspensions.ts";
import { derivarIdentidadeDeExecucao } from "../../src/modules/sla/engine/domain/deriveExecutionIdentity.ts";
import { produzirEfeitos } from "../../src/modules/sla/engine/domain/temporalEffects.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});
afterAll(async () => {
  await closeTestDb();
});

const CORTE = 20;
const ref = (asOf = CORTE): Referencia => ({
  origem: "fixture",
  revisao: "r",
  asOf,
  precisao: "ms",
  fusoDeclarado: "UTC",
});

async function valoresObrigatorios(
  trx: Knex.Transaction,
  tabela: string,
  fixos: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const cols = (await trx("information_schema.columns")
    .where({ table_schema: "public", table_name: tabela, is_nullable: "NO" })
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

// RF14 ainda não integra esta base. Definição de 20261204120000_create_sla_pauses.js
// (homolog b846990), restrita ao schema transacional da fixture.
async function criarLedger(knex: Knex.Transaction): Promise<void> {
  await knex.raw(`CREATE TYPE "sla_pause_reason" AS ENUM ('requester', 'third_party')`);

  await knex.schema.createTable("sla_pauses", (table) => {
    table.uuid("pause_id").primary().defaultTo(knex.raw("gen_random_uuid()"));

    table
      .bigInteger("request_id")
      .notNullable()
      .references("request_id")
      .inTable("requests")
      .onDelete("CASCADE");

    table.specificType("reason", "sla_pause_reason").notNullable();
    table.text("justification").notNullable();
    table.text("dependency_description").notNullable();
    table.string("supplier_name", 150);
    table.string("external_protocol", 100);

    table
      .integer("status_id_at_pause")
      .references("status_id")
      .inTable("statuses")
      .onDelete("SET NULL");
    table.string("status_name_at_pause", 100);

    table.timestamp("started_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp("ended_at", { useTz: true });

    table.integer("created_by_user_id").references("user_id").inTable("users").onDelete("SET NULL");
    table.integer("ended_by_user_id").references("user_id").inTable("users").onDelete("SET NULL");

    table.text("resume_note");
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.check("ended_at IS NULL OR ended_at > started_at", [], "ck_sla_pauses_period");
    table.check(
      "reason <> 'third_party' OR (supplier_name IS NOT NULL AND btrim(supplier_name) <> '')",
      [],
      "ck_sla_pauses_third_party_supplier",
    );
    table.check("resume_note IS NULL OR ended_at IS NOT NULL", [], "ck_sla_pauses_resume_note");
    table.check(
      "status_id_at_pause IS NULL OR status_name_at_pause IS NOT NULL",
      [],
      "ck_sla_pauses_status_snapshot",
    );
  });

  await knex.raw(
    `CREATE UNIQUE INDEX "uk_sla_pauses_open" ON "sla_pauses" ("request_id") WHERE "ended_at" IS NULL`,
  );
  await knex.raw(
    `CREATE INDEX "idx_sla_pauses_request_started" ON "sla_pauses" ("request_id", "started_at" DESC)`,
  );
}

async function criarSolicitacao(
  trx: Knex.Transaction,
  protocolo: string,
  requisitanteId: string,
): Promise<string> {
  const categoria = (await trx("categories").first("category_id")) as { category_id: number };
  const status = (await trx("statuses").first("status_id")) as { status_id: number };
  const valores = await valoresObrigatorios(trx, "requests", {
    protocol: protocolo,
    requester_id: requisitanteId,
    category_id: categoria.category_id,
    status_id: status.status_id,
    created_by: "fixture",
  });
  const [row] = (await trx("requests").insert(valores, ["request_id"])) as { request_id: string }[];
  if (!row) throw new Error("Solicitação ausente");
  return row.request_id;
}

async function inserirPausa(
  trx: Knex.Transaction,
  requestId: string,
  over: Record<string, unknown> = {},
): Promise<string> {
  const [row] = (await trx("sla_pauses").insert(
    {
      request_id: requestId,
      reason: "third_party",
      justification: "Aguardando fornecedor",
      dependency_description: "Retorno do fornecedor",
      supplier_name: "Fornecedor",
      created_at: new Date(1),
      ...over,
    },
    ["pause_id"],
  )) as { pause_id: string }[];
  if (!row) throw new Error("Pausa ausente");
  return row.pause_id;
}

it("SUS-INT-01 a 07 e 09 a 14 • aquisição física, associação e efeitos", async () => {
  const id = randomUUID();
  const schema = "sus_" + id.replaceAll("-", "");
  const solicitacao = "S-" + id.slice(0, 10);
  const outro = "T-" + id.slice(0, 10);
  const email = id + "@teste.invalid";
  const rollback = new Error("Fim da fixture");
  await testDb
    .transaction(async (trx) => {
      if (!(await trx.schema.hasTable("sla_pauses"))) {
        await trx.raw("CREATE SCHEMA ??", [schema]);
        await trx.raw("SET LOCAL search_path TO ??, public", [schema]);
        await criarLedger(trx);
      }
      const perfil = await trx("profiles")
        .whereRaw("lower(name) = ?", ["analista"])
        .first("profile_id");
      if (!perfil) throw new Error("Perfil ausente");
      const [usuario] = await trx("users").insert(
        {
          full_name: "Fixture SLA",
          email,
          password_hash: randomUUID(),
          profile_id: perfil.profile_id,
          is_active: false,
          must_change_password: true,
          password_changed_at: new Date(0),
        },
        ["user_id"],
      );
      const valores = await valoresObrigatorios(trx, "requesters", {
        user_id: usuario.user_id,
        corporate_email: email,
      });
      const [req] = await trx("requesters").insert(valores, ["requester_id"]);
      const requestId = await criarSolicitacao(trx, solicitacao, req.requester_id);
      const outroId = await criarSolicitacao(trx, outro, req.requester_id);
      const vazio = await adquirirSuspensoes(trx, {
        solicitacao,
        corte: ref(),
        instanteDaAquisicao: CORTE,
      });
      expect(vazio).toMatchObject({
        ok: true,
        valor: { conhecimento: { estado: "insuficiente" } },
      });
      const p1 = await inserirPausa(trx, requestId, {
        started_at: new Date(2),
        ended_at: new Date(4),
      });
      const p2 = await inserirPausa(trx, requestId, {
        started_at: new Date(3),
        ended_at: new Date(5),
        reason: "requester",
        supplier_name: null,
      });
      const p3 = await inserirPausa(trx, requestId, {
        started_at: new Date(6),
        ended_at: null,
        supplier_name: null,
        reason: "requester",
      });
      await inserirPausa(trx, outroId, { started_at: new Date(2), ended_at: new Date(4) });

      await expect(
        trx.transaction((tx) => inserirPausa(tx, requestId, { started_at: new Date(7) })),
      ).rejects.toMatchObject({ code: "23505", constraint: "uk_sla_pauses_open" });

      const r = await adquirirSuspensoes(trx, {
        solicitacao,
        corte: ref(),
        instanteDaAquisicao: CORTE,
      });
      if (!r.ok) throw new Error(r.motivo);
      if (r.valor.conhecimento.estado !== "determinado")
        throw new Error(r.valor.conhecimento.estado);
      const adquiridas = r.valor.conhecimento.valor;
      expect(adquiridas.map((x) => x.suspensao.identidade).sort()).toEqual([p1, p2, p3].sort());
      expect(adquiridas.every((x) => x.evidencias.some((e) => e.startsWith("sla_pauses:")))).toBe(
        true,
      );
      expect(adquiridas.find((x) => x.suspensao.identidade === p3)?.suspensao.aberta).toBe(true);
      // Pertencimento ao ciclo não é fabricado; é qualificado pelo EXE-002.
      expect(adquiridas.every((x) => x.suspensao.ciclo === undefined)).toBe(true);
      expect(adquiridas.map((x) => x.evidencias)).toEqual(
        [p1, p2, p3].map((p) => ["sla_pauses:" + p, "requests:" + requestId]),
      );
      expect(adquiridas.map((x) => x.suspensao.intervalo)).toEqual([
        { inicio: 2, fim: 4 },
        { inicio: 3, fim: 5 },
        { inicio: 6, fim: CORTE },
      ]);
      expect(adquiridas.map((x) => x.estadoNoCorte)).toEqual(["encerrada", "encerrada", "aberta"]);
      const exec = derivarIdentidadeDeExecucao({
        solicitacao,
        corte: ref(),
        coberturaDeAcontecimentos: "comprovada",
        acontecimentos: [
          { identidade: "c", tipo: "criacao", instante: 0, referencia: ref() },
          { identidade: "f", tipo: "encerramento", instante: 10, referencia: ref() },
          {
            identidade: "r",
            tipo: "reabertura",
            instante: 12,
            referencia: ref(),
            motivo: "RF02",
            referenciaDeReabertura: id,
          },
        ],
      });
      if (!exec.ok || exec.valor.conhecimento !== "determinado") throw new Error("EXE-001");
      const [execucao, reaberta] = exec.valor.execucoes;
      if (!execucao || !reaberta) throw new Error("Execuções ausentes");
      const janela = { inicio: 0, fim: 10 };
      const base = { execucao, corte: ref(), coberturaDeSuspensoes: [janela] };
      expect(associarSuspensoes({ ...base, suspensoes: adquiridas })).toMatchObject({
        ok: true,
        valor: { conhecimento: "insuficiente", insuficientes: [p1, p2, p3].sort(), composicao: [] },
      });
      // Atestados sintéticos independentes da consulta, explicitamente por identidade.
      const provas = new Map([
        [p1, "evento-A"],
        [p2, "evento-B"],
        [p3, "evento-C"],
      ]);
      const suspensoes = adquiridas.map(({ suspensao }) => {
        const evento = provas.get(suspensao.identidade);
        if (!evento) throw new Error("Atestado ausente");
        return {
          suspensao,
          pertenca: {
            solicitacao,
            ciclo: execucao.ciclo,
            execucao: execucao.execucao,
            evidencia: [evento] as const,
          },
        };
      });
      expect(
        associarSuspensoes({
          ...base,
          execucao: reaberta,
          suspensoes,
          coberturaDeSuspensoes: [{ inicio: 12, fim: CORTE }],
        }),
      ).toMatchObject({
        ok: true,
        valor: { naoPertencentes: [p1, p2, p3].sort(), associadas: [], composicao: [] },
      });
      const associacao = associarSuspensoes({ ...base, suspensoes });
      if (!associacao.ok) throw new Error(associacao.motivo);
      expect(associacao.valor).toMatchObject({
        conhecimento: "parcial",
        insuficientes: [p3],
        composicao: [{ inicio: 2, fim: 5 }],
      });
      expect(associacao.valor.associadas.map((s) => s.identidade)).toEqual([p1, p2]);
      // A cobertura atestada para efeitos termina antes da pausa sem continuidade.
      const trecho = {
        identidade: "t",
        intervalo: janela,
        status: "S",
        classificacao: { etapa: "assignment", contexto: "triage" },
        modo: "consume",
        provas: ["t"],
      } as const;
      const confirmadas = associacao.valor.associadas.map((s) => ({ ...s, ciclo: execucao.ciclo }));
      const antesDaAberta = { inicio: 0, fim: 6 };
      expect(
        produzirEfeitos({
          janela: antesDaAberta,
          corte: ref(6),
          trechos: [{ ...trecho, intervalo: antesDaAberta }],
          suspensoes: confirmadas,
          ciclo: { identidade: execucao.ciclo, janela: antesDaAberta },
          coberturaDeSuspensoes: [antesDaAberta],
        }),
      ).toMatchObject({
        ok: true,
        valor: {
          estado: "determinado",
          suspensao: [{ inicio: 2, fim: 5 }],
          atividadeEfetiva: [
            { inicio: 0, fim: 2 },
            { inicio: 5, fim: 6 },
          ],
        },
      });
      const efeitos = produzirEfeitos({
        janela,
        corte: ref(10),
        trechos: [trecho],
        ciclo: { identidade: execucao.ciclo, janela },
        suspensoes: confirmadas,
        coberturaDeSuspensoes: [{ inicio: 0, fim: 6 }],
      });
      if (!efeitos.ok) throw new Error(efeitos.motivo);
      expect(efeitos.valor.suspensao).toEqual([{ inicio: 2, fim: 5 }]);
      expect(efeitos.valor.atividadeEfetiva).toEqual([
        { inicio: 0, fim: 2 },
        { inicio: 5, fim: 10 },
      ]);
      expect(efeitos.valor.estado).toBe("parcial");
      throw rollback;
    })
    .catch((erro: unknown) => {
      if (erro !== rollback) throw erro;
    });
  expect(await testDb("users").where({ email }).first()).toBeUndefined();
  expect(await testDb("requesters").where({ corporate_email: email }).first()).toBeUndefined();
  expect(
    await testDb("requests").whereIn("protocol", [solicitacao, outro]).first(),
  ).toBeUndefined();
  expect(await testDb("pg_namespace").where({ nspname: schema }).first()).toBeUndefined();
});
