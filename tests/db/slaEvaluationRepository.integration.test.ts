import {
  activateVersionRow,
  getNextVersionNumber,
  insertVersion,
} from "../../src/modules/sla/sla.repository.ts";
import { afterAll, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { Knex } from "knex";
import { closeTestDb, insertUser, testDb } from "../helpers/testDb.ts";
import { type EntradaDeAvaliacao } from "../../src/modules/sla/slaEvaluation.repository.ts";

import {
  registrarAvaliacao as registrar,
  recuperarAvaliacoes as listar,
  consolidarAvaliacao as consolidar,
} from "../../src/modules/sla/slaEvaluation.service.ts";
import type { Operacao } from "../../src/modules/sla/engine/contracts/foundation.ts";
vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});
afterAll(async () => {
  await closeTestDb();
});

async function valoresObrigatorios(
  db: Knex,
  tabela: string,
  fixos: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const cols = (await db("information_schema.columns")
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
      const r = await db.raw(
        "SELECT e.enumlabel FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid WHERE t.typname=? ORDER BY e.enumsortorder LIMIT 1",
        [c.udt_name],
      );
      valores[c.column_name] = r.rows[0]?.enumlabel ?? "teste";
    } else if (c.data_type === "integer" || c.data_type === "bigint") valores[c.column_name] = 1;
    else if (c.data_type === "numeric") valores[c.column_name] = 0;
    else if (c.data_type === "boolean") valores[c.column_name] = false;
    else if (c.data_type === "date") valores[c.column_name] = "2030-01-01";
    else if (c.data_type.includes("timestamp")) valores[c.column_name] = new Date(0);
    else if (c.data_type === "uuid") valores[c.column_name] = randomUUID();
    else valores[c.column_name] = "teste";
  }
  return valores;
}

function valor<T>(r: Operacao<T>): T {
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

async function criarSolicitacao(
  db: Knex,
  protocolo: string,
  requisitanteId: string,
): Promise<number> {
  const categoria = (await db("categories").first("category_id")) as { category_id: number };
  const status = (await db("statuses").first("status_id")) as { status_id: number };
  const valores = await valoresObrigatorios(db, "requests", {
    protocol: protocolo,
    requester_id: requisitanteId,
    category_id: categoria.category_id,
    status_id: status.status_id,
    created_by: "fixture",
  });
  const [row] = (await db("requests").insert(valores, ["request_id"])) as {
    request_id: string | number;
  }[];
  if (!row) throw new Error("solicitação ausente");
  return Number(row.request_id);
}

// Os dois escritores precisam enxergar as mesmas solicitações já confirmadas.
async function comSolicitacoes(teste: (id: number, outroId: number) => Promise<void>) {
  const email = randomUUID() + "@teste.invalid";
  const usuario = await insertUser({ email });
  const sufixo = randomUUID().slice(0, 16);
  const protocolos = ["PA-" + sufixo, "PB-" + sufixo] as const;
  const ids: number[] = [];
  try {
    await testDb.transaction(async (trx) => {
      const dados = await valoresObrigatorios(trx, "requesters", {
        user_id: usuario.user_id,
        corporate_email: email,
      });
      const [req] = (await trx("requesters").insert(dados, ["requester_id"])) as {
        requester_id: string;
      }[];
      if (!req) throw new Error("requisitante ausente");
      for (const protocolo of protocolos)
        ids.push(await criarSolicitacao(trx, protocolo, req.requester_id));
    });
    const [id, outro] = ids;
    if (!id || !outro) throw new Error("solicitações ausentes");
    await teste(id, outro);
  } finally {
    await testDb.transaction(async (trx) => {
      await trx("requests").whereIn("request_id", ids).whereIn("protocol", protocolos).del();
      await trx("requesters").where({ user_id: usuario.user_id, corporate_email: email }).del();
      await trx("users").where({ user_id: usuario.user_id, email }).del();
    });
    expect(await testDb("sla_evaluations").whereIn("request_id", ids).first()).toBeUndefined();
    expect(await testDb("requests").whereIn("protocol", protocolos).first()).toBeUndefined();
    expect(await testDb("requesters").where({ corporate_email: email }).first()).toBeUndefined();
    expect(await testDb("users").where({ email }).first()).toBeUndefined();
  }
}
function entrada(requestId: number): EntradaDeAvaliacao {
  return {
    requestId,
    execucaoRef: "E1",
    cicloRef: "C1",
    knowledgeState: "insuficiente",
    publicavel: false,
    instanteAvaliacao: 100,
    corte: 50,
    proveniencia: { componentes: ["FND-015", "FND-016"], id: "fonte" },
    payload: { resultado: { lacunas: ["grade"], estado: "insuficiente" } },
  };
}

it("PER persistência, idempotência, substituição, histórico, consolidação e isolamento", () =>
  comSolicitacoes(async (requestId, outroId) => {
    const base = entrada(requestId);
    const v1 = await registrar(testDb, base);
    if (!v1.ok) throw new Error(v1.motivo);
    const id1 = v1.valor.evaluationId;
    const original = valor(await listar(testDb, requestId))[0];
    expect(original).toMatchObject({
      evaluation_id: id1,
      proveniencia: base.proveniencia,
      payload: base.payload,
      publicavel: false,
      superseded_by: null,
    });
    const repetida = await registrar(testDb, base);
    expect(repetida.ok && repetida.valor.idempotente).toBe(true);
    expect(repetida.ok && repetida.valor.evaluationId).toBe(id1);
    expect((await registrar(testDb, { ...base, corte: 40, instanteAvaliacao: 90 })).ok).toBe(false);
    expect(
      valor(
        await registrar(testDb, {
          ...base,
          proveniencia: { id: "fonte", componentes: ["FND-015", "FND-016"] },
        }),
      ),
    ).toEqual({ evaluationId: id1, idempotente: true });
    for (const alterada of [
      { cicloRef: "outro" },
      { payload: { resultado: { estado: "ausente" } } },
      { corte: 49, instanteAvaliacao: 150 },
      { instanteAvaliacao: 99 },
    ]) {
      expect(await registrar(testDb, { ...base, ...alterada })).toEqual({
        ok: false,
        motivo: "avaliação antiga ou concorrente",
      });
    }
    // Ativação e gravações posteriores pertencem à mesma transação descartável.
    const anteriores = await testDb("sla_policy_versions").orderBy("policy_version_id");
    const rollback = new Error("fim da política de ensaio");
    await expect(
      testDb.transaction(async (trx) => {
        const v = await insertVersion(trx, {
          versionNumber: await getNextVersionNumber(trx),
          createdBy: "fixture",
          justification: "PER",
        });
        const politica = await activateVersionRow(trx, v.policy_version_id, 1, {
          effectiveFrom: "1970-01-01",
          cutoverAt: new Date(0),
        });
        expect(politica.state).toBe("active");
        const prioridade = await trx("priorities").first("priority_id");
        const determinada: EntradaDeAvaliacao = {
          ...base,
          corte: 60,
          instanteAvaliacao: 110,
          policyVersionId: politica.policy_version_id,
          priorityId: prioridade.priority_id,
          stageKey: "assignment",
          context: "triage",
          payload: { classificacao: "cumprido", saldoEmMs: 3 },
          knowledgeState: "determinado",
          publicavel: true,
          classification: "cumprido",
          targetMs: 8,
          consumedMs: 5,
          balanceMs: 3,
          percentual: 62.5,
        };
        const nova = await registrar(trx, determinada);
        if (!nova.ok) throw new Error(nova.motivo);
        expect(nova.valor.substituida).toBe(id1);
        const historico = await listar(trx, requestId);
        if (!historico.ok) throw new Error(historico.motivo);
        expect(historico.valor).toHaveLength(2);
        const corrente = await listar(trx, requestId, { somenteCorrente: true });
        if (!corrente.ok) throw new Error(corrente.motivo);
        expect(corrente.valor[0]?.evaluation_id).toBe(nova.valor.evaluationId);
        expect(corrente.valor[0]?.superseded_by).toBeNull();
        const cons = await consolidar(trx, nova.valor.evaluationId, 120);
        expect(cons.ok && cons.valor).toBe(true);
        expect(historico.valor[1]).toEqual({ ...original, superseded_by: nova.valor.evaluationId });
        expect(corrente.valor).toHaveLength(1);
        expect(corrente.valor[0]).toMatchObject({
          target_ms: "8",
          consumed_ms: "5",
          balance_ms: "3",
          percentual: "62.500000",
          classification: "cumprido",
          publicavel: true,
          policy_version_id: determinada.policyVersionId,
          priority_id: determinada.priorityId,
          payload: determinada.payload,
          ciclo_ref: "C1",
          stage_key: "assignment",
          context: "triage",
        });
        expect(valor(await consolidar(trx, id1, 130))).toBe(false);
        expect(valor(await consolidar(trx, nova.valor.evaluationId, 130))).toBe(false);
        expect(valor(await registrar(trx, determinada))).toEqual({
          evaluationId: nova.valor.evaluationId,
          idempotente: true,
        });
        expect(valor(await listar(trx, requestId, { inicio: 110, fim: 111 }))).toEqual([
          { ...corrente.valor[0], consolidado_em: new Date(120) },
        ]);
        expect(valor(await listar(trx, requestId, { inicio: 100, fim: 110 }))).toEqual([
          historico.valor[1],
        ]);
        const posterior = valor(
          await registrar(trx, {
            ...determinada,
            instanteAvaliacao: 111,
            percentual: 100 / 3,
            targetMs: 9,
            consumedMs: 3,
            balanceMs: 6,
            payload: { saldoEmMs: 6 },
          }),
        );
        expect(posterior.substituida).toBe(nova.valor.evaluationId);
        expect(valor(await listar(trx, requestId))[1]).toEqual({
          ...corrente.valor[0],
          consolidado_em: new Date(120),
          superseded_by: posterior.evaluationId,
        });
        expect(
          valor(
            await registrar(trx, {
              ...determinada,
              instanteAvaliacao: 111,
              percentual: 100 / 3,
              targetMs: 9,
              consumedMs: 3,
              balanceMs: 6,
              payload: { saldoEmMs: 6 },
            }),
          ),
        ).toEqual({ evaluationId: posterior.evaluationId, idempotente: true });
        const outro = await registrar(trx, { ...base, requestId: outroId });
        if (!outro.ok) throw new Error(outro.motivo);
        const listaOutro = await listar(trx, outroId);
        if (!listaOutro.ok) throw new Error(listaOutro.motivo);
        expect(listaOutro.valor).toHaveLength(1);
        // Resultado não determinado não pode ser publicado.
        expect(
          (
            await registrar(trx, {
              ...base,
              requestId: outroId,
              execucaoRef: "E2",
              publicavel: true,
            })
          ).ok,
        ).toBe(false);
        expect(
          valor(await listar(trx, requestId, { somenteCorrente: true })).map(
            (r) => r.evaluation_id,
          ),
        ).toEqual([posterior.evaluationId]);
        expect(listaOutro.valor[0]?.evaluation_id).toEqual(outro.valor.evaluationId);
        throw rollback;
      }),
    ).rejects.toBe(rollback);
    expect(await testDb("sla_policy_versions").orderBy("policy_version_id")).toEqual(anteriores);
  }));

it("PER todos os estados negativos permanecem não publicáveis, inclusive no banco", () =>
  comSolicitacoes(async (id) => {
    for (const knowledgeState of ["ausente", "insuficiente", "divergente", "parcial"] as const) {
      const negativa = {
        ...entrada(id),
        execucaoRef: knowledgeState,
        knowledgeState,
        payload: { estado: knowledgeState },
      };
      expect(await registrar(testDb, { ...negativa, publicavel: true })).toEqual({
        ok: false,
        motivo: "resultado não determinado não é publicável",
      });
      const resultado = valor(await registrar(testDb, negativa));
      await expect(
        testDb("sla_evaluations")
          .where({ evaluation_id: resultado.evaluationId })
          .update({ publicavel: true }),
      ).rejects.toMatchObject({ code: "23514", constraint: "ck_sla_evaluations_publicavel" });
      const linhas = valor(
        await listar(testDb, id, { execucaoRef: knowledgeState, somenteCorrente: true }),
      );
      expect(linhas).toHaveLength(1);
      expect(linhas[0]).toMatchObject({
        evaluation_id: resultado.evaluationId,
        knowledge_state: knowledgeState,
        publicavel: false,
        payload: negativa.payload,
        classification: null,
      });
    }
    expect(valor(await listar(testDb, id, { somenteCorrente: true }))).toHaveLength(4);
  }));

it("PER rollback após promoção e FK inválida preservam a corrente e a transação externa", () =>
  comSolicitacoes(async (id) => {
    const inicial = entrada(id);
    valor(await registrar(testDb, inicial));
    const antes = valor(await listar(testDb, id));
    const desfazer = new Error("desfazer substituição");
    await expect(
      testDb.transaction(async (trx) => {
        await expect(
          registrar(trx, { ...inicial, corte: 70, policyVersionId: -1 }),
        ).rejects.toMatchObject({
          code: "23503",
          constraint: "sla_evaluations_policy_version_id_foreign",
        });
        expect(valor(await listar(trx, id))).toEqual(antes);
        const novo = valor(await registrar(trx, { ...inicial, corte: 70 }));
        expect(
          valor(await listar(trx, id, { somenteCorrente: true })).map((x) => x.evaluation_id),
        ).toEqual([novo.evaluationId]);
        expect(valor(await listar(testDb, id))).toEqual(antes);
        throw desfazer;
      }),
    ).rejects.toBe(desfazer);
    expect(valor(await listar(testDb, id))).toEqual(antes);
  }));

// A confirmação do primeiro escritor só é liberada depois que o PostgreSQL
// comprova a espera do segundo. Não depende de sleep nem da ordem do scheduler.
async function aguardarDisputa(trx: Knex.Transaction, pid: number) {
  const limite = performance.now() + 3000;
  do {
    const consulta = await trx.raw(
      "SELECT pg_backend_pid() = ANY(pg_blocking_pids(?)) AS bloqueado",
      [pid],
    );
    if (consulta.rows[0].bloqueado) return;
  } while (performance.now() < limite);
  throw new Error("PostgreSQL não confirmou disputa entre os escritores");
}

for (const isolamento of ["read committed", "repeatable read"] as const) {
  for (const substituir of [false, true]) {
    it(`PER concorrência real na ${substituir ? "substituição" : "primeira inserção"} em ${isolamento}`, () =>
      comSolicitacoes(async (id) => {
        const base = entrada(id);
        const anterior = substituir ? valor(await registrar(testDb, base)) : undefined;
        const antes = valor(await listar(testDb, id));
        const a = await testDb.transaction({ isolationLevel: isolamento });
        try {
          const b = await testDb.transaction({ isolationLevel: isolamento });
          try {
            const pidA = (await a.raw("SELECT pg_backend_pid() AS pid")).rows[0].pid;
            const pidB = (await b.raw("SELECT pg_backend_pid() AS pid")).rows[0].pid;
            expect(pidA).not.toBe(pidB);
            const candidato = {
              ...base,
              corte: 80,
              instanteAvaliacao: 150,
              payload: { autor: "A" },
            };
            const vencedor = valor(await registrar(a, candidato));
            expect(vencedor.substituida).toBe(anterior?.evaluationId);
            expect(valor(await listar(b, id))).toEqual(antes);
            const concorrente = registrar(b, { ...candidato, payload: { autor: "B" } });
            try {
              await aguardarDisputa(a, pidB);
              await a.commit();
            } catch (erro) {
              if (!a.isCompleted()) await a.rollback();
              await concorrente;
              throw erro;
            }
            const rejeitado = await concorrente;
            expect(rejeitado).toEqual({
              ok: false,
              motivo:
                isolamento === "read committed"
                  ? "avaliação antiga ou concorrente"
                  : "avaliação concorrente",
            });
            // Até a violação real de índice ou de isolamento fica contida no savepoint.
            expect((await b.raw("SELECT 1 AS valido")).rows).toEqual([{ valido: 1 }]);
            const independente = valor(
              await registrar(b, { ...base, execucaoRef: "independente" }),
            );
            await b.commit();
            const linhas = valor(await listar(testDb, id, { execucaoRef: "E1" }));
            expect(linhas).toHaveLength(substituir ? 2 : 1);
            expect(linhas[0]).toMatchObject({
              evaluation_id: vencedor.evaluationId,
              payload: { autor: "A" },
              superseded_by: null,
            });
            if (anterior)
              expect(linhas[1]).toEqual({ ...antes[0], superseded_by: vencedor.evaluationId });
            expect(
              valor(await listar(testDb, id, { execucaoRef: "independente" }))[0]?.evaluation_id,
            ).toBe(independente.evaluationId);
            expect(valor(await registrar(testDb, candidato))).toEqual({
              evaluationId: vencedor.evaluationId,
              idempotente: true,
            });
          } finally {
            if (!b.isCompleted()) await b.rollback();
          }
        } finally {
          if (!a.isCompleted()) await a.rollback();
        }
      }));
  }
}

it("PER migration real sobe e desce em schema isolado e preserva o objeto público", async () => {
  const url = new URL("../../migrations/20261215120000_create_sla_evaluations.js", import.meta.url);
  const migration = (await import(url.href)) as {
    up(trx: Knex.Transaction): Promise<void>;
    down(trx: Knex.Transaction): Promise<void>;
  };
  const schema = "per_" + randomUUID().replaceAll("-", "");
  const publico = async () =>
    (await testDb.raw("SELECT 'public.sla_evaluations'::regclass::oid AS id")).rows[0].id;
  const id = await publico();
  expect(
    await testDb("knex_migrations")
      .where({ name: "20261215120000_create_sla_evaluations.js" })
      .first(),
  ).toBeDefined();
  const desfazer = new Error("desfazer schema de teste");
  await expect(
    testDb.transaction(async (trx) => {
      await trx.raw("CREATE SCHEMA ??", [schema]);
      await trx.raw("SET LOCAL search_path TO ??, public", [schema]);
      await migration.up(trx);
      const local = await trx.raw(
        "SELECT 'sla_evaluations'::regclass::oid AS id, to_regclass(?)::oid AS esperado",
        [schema + ".sla_evaluations"],
      );
      expect(local.rows[0].id).not.toBe(id);
      expect(local.rows[0].id).toBe(local.rows[0].esperado);
      expect(
        await trx("pg_indexes")
          .where({ schemaname: schema, tablename: "sla_evaluations" })
          .orderBy("indexname")
          .pluck("indexname"),
      ).toEqual([
        "idx_sla_evaluations_historico",
        "sla_evaluations_pkey",
        "uk_sla_evaluations_corrente",
      ]);
      const fk = await trx.raw(
        "SELECT confrelid=conrelid AS interna FROM pg_constraint WHERE conrelid='sla_evaluations'::regclass AND conname='sla_evaluations_superseded_by_foreign'",
      );
      expect(fk.rows).toEqual([{ interna: true }]);
      await migration.down(trx);
      expect(
        await trx("pg_tables").where({ schemaname: schema, tablename: "sla_evaluations" }).first(),
      ).toBeUndefined();
      expect(await trx("pg_indexes").where({ schemaname: schema }).first()).toBeUndefined();
      throw desfazer;
    }),
  ).rejects.toBe(desfazer);
  expect(await testDb("pg_namespace").where({ nspname: schema }).first()).toBeUndefined();
  expect(await publico()).toBe(id);
});
