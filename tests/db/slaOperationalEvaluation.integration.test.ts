import { afterAll, expect, it, vi } from "vitest";
import type { Knex } from "knex";
import { closeTestDb, testDb } from "../helpers/testDb.ts";
import { makeSlaPolicyPayload } from "../helpers/factories.ts";
import {
  activateVersionRow,
  getNextVersionNumber,
  insertVersion,
  insertVersionBlocks,
  listPriorityIds,
} from "../../src/modules/sla/sla.repository.ts";
import { toSlaPolicyVersionWrite } from "../../src/modules/sla/sla.validation.ts";
import { type EntradaConfiguracao } from "../../src/modules/sla/slaConfigurationSource.ts";
import type { AtivacaoQualificada } from "../../src/modules/sla/engine/contracts/policyBinding.ts";
import { randomUUID } from "node:crypto";
import {
  avaliarOperacao,
  type EntradaOperacional,
} from "../../src/modules/sla/slaOperationalEvaluation.ts";
vi.mock("../../src/database/conection.ts", async () => ({
  default: (await import("../helpers/testDb.ts")).testDb,
}));
afterAll(closeTestDb);
const dia = (d: number, h = 3) => Date.UTC(2030, 0, d, h);
const corte = {
  origem: "ensaio",
  revisao: "R",
  asOf: dia(20),
  precisao: "ms",
  fusoDeclarado: "UTC",
} as const;

async function publicar(
  trx: Knex.Transaction,
  d: number,
  minutos: number,
): Promise<AtivacaoQualificada> {
  const numero = await getNextVersionNumber(trx);
  const v = await insertVersion(trx, {
    versionNumber: numero,
    justification: "ensaio",
    createdBy: "fixture",
  });
  const payload = makeSlaPolicyPayload();
  const write = toSlaPolicyVersionWrite(
    {
      ...payload,
      targets: payload.targets.map((m) => ({
        ...m,
        targetMinutes: d === 1 && m.priorityId === 2 ? 180 : minutos,
      })),
      calendar: {
        ...payload.calendar,
        holidays:
          d === 1
            ? [{ date: "2030-01-07", scope: "national", scopeValue: null, description: "Fixture" }]
            : [],
      },
    },
    await listPriorityIds(trx),
  );
  await insertVersionBlocks(trx, v.policy_version_id, write, "fixture");
  const ativadaEm = dia(d, 6);
  await activateVersionRow(trx, v.policy_version_id, 1, {
    cutoverAt: new Date(ativadaEm),
    effectiveFrom: new Date(dia(d)).toISOString().slice(0, 10),
  });
  return {
    identidade: "ativacao-" + numero,
    referencia: { ...corte, asOf: ativadaEm },
    conteudo: {
      versao: String(v.policy_version_id),
      numero,
      estado: "ativada",
      criadaEm: new Date(v.created_at).getTime(),
      ativadaEm,
      vigenciaDesde: dia(d),
      corteAplicacao: ativadaEm,
      limite:
        d === 1
          ? { tipo: "fim", instante: dia(9, 6) }
          : { tipo: "confirmadaAte", instante: corte.asOf },
    },
  };
}

// A grade de ensaio é uma autoridade externa explícita. O catálogo corrente não a substitui.
const lerGrade: NonNullable<EntradaConfiguracao["lerGrade"]> = async (versao, corte) => ({
  identidade: "grade-" + versao,
  referencia: corte,
  conteudo: {
    versao,
    catalogo: {
      estado: "presente",
      grade: "G",
      linhas: [
        {
          identidade: "linha",
          referencia: corte,
          conteudo: {
            status: "1",
            grade: "G",
            modoTemporal: "consume",
            etapa: "assignment",
            nextStageId: 2,
            inicio: { instante: dia(1), incluido: true },
            fim: { instante: dia(20), incluido: false },
          },
        },

        {
          identidade: "linha-2",
          referencia: corte,
          conteudo: {
            status: "2",
            grade: "G",
            modoTemporal: "consume",
            etapa: "assignment",
            nextStageId: 2,
            inicio: { instante: dia(1), incluido: true },
            fim: { instante: dia(20), incluido: false },
          },
        },
      ],
    },
    modos: {
      referenciaDaGrade: "G",
      completudeDaGrade: "comprovada",
      grade: [
        {
          status: "1",
          modo: "consume",
          vigencia: { inicio: dia(1), fim: dia(20) },
          referencia: corte,
          revisao: "G",
          terminalidade: "nao-terminal",
          pausaOperacional: false,
        },

        {
          status: "2",
          modo: "consume",
          vigencia: { inicio: dia(1), fim: dia(20) },
          referencia: corte,
          revisao: "G",
          terminalidade: "nao-terminal",
          pausaOperacional: false,
        },
      ],
    },
  },
});
const CORTE = dia(10, 13);
const criacao = dia(7, 12);
const mudanca = dia(8, 12);
const fim = dia(8, 18);
const reabertura = dia(10, 12);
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

  const valores = await valoresObrigatorios(trx, "requests", {
    protocol: protocolo,
    requester_id: requisitanteId,
    category_id: categoria.category_id,
    status_id: 1,
    priority_id: 1,
    created_at: new Date(criacao),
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
      created_at: new Date(dia(8, 13)),
      ...over,
    },
    ["pause_id"],
  )) as { pause_id: string }[];
  if (!row) throw new Error("Pausa ausente");
  return row.pause_id;
}

async function medir(trx: Knex.Transaction, entrada: EntradaOperacional, consultas = 4) {
  const sql: string[] = [];
  const ouvir = (q: { sql: string }) => sql.push(q.sql);
  // Captura também as consultas do savepoint aninhado via cliente raiz.
  testDb.on("query", ouvir);
  try {
    const r = await avaliarOperacao(trx, entrada);
    expect(
      sql.filter((q) => /^select/i.test(q.trim())),
      JSON.stringify(r.ok ? [r.valor.conhecimento, r.valor.limitacoes] : r),
    ).toHaveLength(consultas);
    expect(sql.filter((q) => /^show/i.test(q))).toHaveLength(1);
    if (!r.ok) throw new Error(r.motivo);
    return r.valor;
  } finally {
    testDb.removeListener("query", ouvir);
  }
}
it("percurso físico, mudança de prioridade, limite e novo ciclo com quatro leituras", async () => {
  const id = randomUUID();
  const schema = "op_" + id.replaceAll("-", "");
  const solicitacao = "S-" + id.slice(0, 10);
  const outro = "T-" + id.slice(0, 10);
  const email = id + "@teste.invalid";
  const versoesAntes = await testDb("sla_policy_versions").orderBy("policy_version_id").select("*");
  const rollback = new Error("Fim da fixture");
  await testDb
    .transaction(
      async (trx) => {
        const existeRF14 = await trx.schema.hasTable("sla_pauses");
        if (!existeRF14) {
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
        const antiga = await publicar(trx, 1, 240);
        const nova = await publicar(trx, 9, 360);
        const auditar = async (protocol: string) => {
          const [row] = await trx("audit_history").insert(
            {
              entity_type: "request",
              entity_id: protocol,
              request_protocol: protocol,
              action_type: "request.status_change",
              previous_value: JSON.stringify("Anterior"),
              new_value: JSON.stringify("Atual"),
              occurred_at: new Date(mudanca),
            },
            ["audit_id"],
          );
          return "audit:" + row.audit_id;
        };
        const fato = await auditar(solicitacao);
        await auditar(outro);
        const primeira = await inserirPausa(trx, requestId, {
          started_at: new Date(dia(8, 13)),
          ended_at: new Date(dia(8, 14) + 1800000),
        });
        const segunda = await inserirPausa(trx, requestId, {
          reason: "requester",
          supplier_name: null,
          started_at: new Date(dia(8, 14)),
          ended_at: new Date(dia(8, 15)),
        });
        await inserirPausa(trx, outroId, {
          started_at: new Date(dia(8, 12)),
          ended_at: new Date(fim),
        });
        const ciclo = solicitacao + ":ciclo:c";
        const execucao = ciclo + ":execucao:c";
        const novoCiclo = solicitacao + ":ciclo:r";
        const novaExecucao = novoCiclo + ":execucao:r";
        const mudar = dia(8, 17);
        function entrada(asOf: number, novo = false): EntradaOperacional {
          const ref = { ...corte, asOf };
          const janela = {
            inicio: novo ? reabertura : criacao,
            fim: novo ? asOf : Math.min(asOf, fim),
          };
          const acontecimentos = [
            { identidade: "c", tipo: "criacao", instante: criacao, referencia: ref },
            { identidade: "p", tipo: "prioridade", instante: mudar, referencia: ref },
            { identidade: "f", tipo: "encerramento", instante: fim, referencia: ref },
            {
              identidade: "r",
              tipo: "reabertura",
              instante: reabertura,
              referencia: ref,
              motivo: "RF02",
              referenciaDeReabertura: id,
            },
          ] as const;
          return {
            solicitacao,
            corte: ref,
            instanteDaAquisicao: asOf,
            configuracao: {
              lerGrade,
              criacao: {
                criacao: {
                  identidade: "c",
                  referencia: ref,
                  conteudo: { natureza: "ordinaria", solicitacao, instante: criacao },
                },
                historico: {
                  estado: "presente",
                  versoes: [nova, antiga],
                  atestados: [
                    {
                      identidade: "integral",
                      referencia: ref,
                      conteudo: {
                        solicitacao,
                        criacao: "c",
                        instante: criacao,
                        abrangencia: "integral",
                      },
                    },
                  ],
                },
              },
              reabertura: {
                identidade: "nova-politica",
                referencia: ref,
                conteudo: {
                  solicitacao,
                  ciclo: novoCiclo,
                  evento: "r",
                  instante: reabertura,
                  ativacao: nova,
                },
              },
            },
            provas: {
              identidade: "ensaio",
              referencia: ref,
              conteudo: {
                solicitacao,
                ciclo: novo ? novoCiclo : ciclo,
                execucao: novo ? novaExecucao : execucao,
                versao: (novo ? nova : antiga).conteudo.versao,
                identidade: {
                  acontecimentos: acontecimentos.filter((a) => a.instante <= asOf),
                  coberturaDeAcontecimentos: "comprovada",
                },
                statusInicial: novo ? "1" : "2",
                destinoNoInstante: true,
                auditoria: {
                  referencia: ref,
                  evidencia: "historico",
                  conhecida: [janela],
                  completa: [janela],
                },
                registros: novo
                  ? []
                  : [
                      {
                        fato,
                        ocorridoEm: mudanca,
                        registradoEm: mudanca + 10,
                        disponivelEm: mudanca + 30,
                        anterior: "Anterior",
                        novo: "Atual",
                        origem: "2",
                        destino: "1",
                      },
                    ],
                precedencias: [],
                coberturaDeSuspensoes: [{ inicio: criacao, fim: asOf }],
                pausas: [primeira, segunda].map((pausa) => ({
                  id: pausa,
                  pertenca: { solicitacao, ciclo, execucao, evidencia: ["vinculo-" + pausa] },
                })),
                prioridade: {
                  id: asOf < mudar ? 1 : 2,
                  evento: novo ? "r" : asOf < mudar ? "c" : "p",
                },
                completudeDasMetas: "comprovada",
                coberturaDeSubstitutos: "comprovada",
                produtores: {
                  id: "fontes",
                  grupo: "grupo",
                  procedencia: "fixture",
                  evidencias: ["prova"],
                },
                compatibilidade: {
                  autoridade: "ensaio",
                  solicitacao: true,
                  ciclo: true,
                  politica: true,
                  versao: true,
                  prioridade: true,
                  unidade: true,
                  calendario: true,
                  duracao: true,
                  corte: true,
                  proveniencia: true,
                },
              },
            },
          };
        }
        const antes = entrada(mudar - 1800000);
        if (!existeRF14) {
          // Apenas neste savepoint, reproduzir a visibilidade original sem o schema da fixture.
          const restaurar = new Error("restaurar search_path");
          await trx
            .transaction(async (tx) => {
              await tx.raw("SET LOCAL search_path TO public");
              expect(await avaliarOperacao(tx, antes)).toEqual({
                ok: false,
                motivo: "falha de leitura da fonte",
              });
              throw restaurar;
            })
            .catch((err: unknown) => {
              if (err !== restaurar) throw err;
            });
        }
        const parcial = await medir(trx, antes);
        // 07/01 feriado. Em 08/01, 12–13 e 16–16:30 UTC.
        expect(parcial.conhecimento).toMatchObject({
          estado: "determinado",
          valor: {
            consumoEmMs: 5400000,
            alvoEmMs: 14400000,
            saldoEmMs: 9000000,
            classificacao: "em-curso",
          },
        });
        expect(parcial.fatos?.fatos).toMatchObject([
          { identidade: fato, referencia: { asOf: mudanca + 30 }, conteudo: { efetivo: mudanca } },
        ]);
        await trx("requests").where({ protocol: solicitacao }).update({ priority_id: 2 });
        const depois = entrada(mudar + 1800000);
        const mudou = await medir(trx, depois);
        expect(mudou.conhecimento).toMatchObject({
          estado: "determinado",
          valor: { consumoEmMs: 9000000, alvoEmMs: 10800000, saldoEmMs: 1800000 },
        });
        const provas = depois.provas;
        if (!provas) throw new Error("provas");
        const testar = (alteracoes: Partial<typeof provas.conteudo>, n = 4) =>
          medir(
            trx,
            { ...depois, provas: { ...provas, conteudo: { ...provas.conteudo, ...alteracoes } } },
            n,
          );
        expect(
          (
            await testar({
              compatibilidade: { ...provas.conteudo.compatibilidade, calendario: false },
            })
          ).conhecimento.estado,
        ).toBe("insuficiente");
        expect((await testar({ pausas: [] })).conhecimento.estado).toBe("insuficiente");
        expect((await testar({ registros: [] }, 3)).conhecimento.estado).toBe("insuficiente");
        expect((await testar({ versao: nova.conteudo.versao }, 2)).conhecimento.estado).toBe(
          "divergente",
        );
        expect((await medir(trx, { ...depois, provas: undefined }, 1)).conhecimento.estado).toBe(
          "insuficiente",
        );
        expect(
          (await medir(trx, { ...depois, instanteDaAquisicao: CORTE }, 0)).conhecimento.estado,
        ).toBe("insuficiente");
        expect(
          (
            await testar(
              { registros: provas.conteudo.registros.map((r) => ({ ...r, disponivelEm: CORTE })) },
              3,
            )
          ).conhecimento.estado,
        ).toBe("insuficiente");
        expect(
          (
            await testar(
              {
                registros: provas.conteudo.registros.map((r) => ({
                  ...r,
                  registradoEm: mudanca - 1,
                })),
              },
              3,
            )
          ).conhecimento.estado,
        ).toBe("divergente");
        expect(
          (await testar({ coberturaDeSubstitutos: "nao-demonstrada" }, 1)).conhecimento.estado,
        ).toBe("insuficiente");
        expect(
          (await testar({ auditoria: { ...provas.conteudo.auditoria, completa: [] } }, 3))
            .conhecimento.estado,
        ).toBe("insuficiente");
        expect((await testar({ prioridade: { evento: "c", id: 1 } }, 1)).conhecimento.estado).toBe(
          "insuficiente",
        );
        expect((await testar({ solicitacao: outro }, 1)).conhecimento.estado).toBe("divergente");
        expect(
          (
            await testar({
              pausas: provas.conteudo.pausas.map((x) => ({
                ...x,
                pertenca: { ...x.pertenca, execucao: "outra" },
              })),
            })
          ).conhecimento.estado,
        ).toBe("divergente");
        const encerrada = await medir(trx, entrada(fim));
        expect(encerrada.fontes?.suspensoes).toEqual([primeira, segunda].sort());
        expect(encerrada.avaliacao?.entrada.consumo.jornada.feriadosAplicados).toHaveLength(1);
        expect(encerrada.avaliacao?.entrada.consumo.jornada.intervalos).toEqual([
          { inicio: dia(8, 12), fim: dia(8, 15) },
          { inicio: dia(8, 16), fim },
        ]);
        expect(encerrada.conhecimento).toMatchObject({
          estado: "determinado",
          valor: {
            consumoEmMs: 10800000,
            alvoEmMs: 10800000,
            saldoEmMs: 0,
            percentual: 100,
            classificacao: "cumprido",
          },
        });
        expect(encerrada.avaliacao?.entrada.consumo.suspensao).toEqual([
          { inicio: dia(8, 13), fim: dia(8, 15) },
        ]);
        await trx("requests")
          .where({ protocol: solicitacao })
          .update({ reopen_ref: id, last_reopened_at: new Date(reabertura) });
        const reaberta = await medir(trx, entrada(CORTE, true));
        expect(reaberta.conhecimento).toMatchObject({
          estado: "determinado",
          valor: {
            consumoEmMs: 3600000,
            alvoEmMs: 21600000,
            saldoEmMs: 18000000,
            classificacao: "em-curso",
          },
        });
        expect(reaberta.avaliacao?.entrada.consumo.suspensao).toEqual([]);
        expect(reaberta.avaliacao?.entrada.alvo).toMatchObject({
          ciclo: novoCiclo,
          execucao: novaExecucao,
          vinculo: { versaoDaPolitica: nova.conteudo.versao },
        });
        expect(reaberta.fontes?.suspensoes).toEqual([]);
        const anterior = await medir(trx, entrada(CORTE));
        expect(anterior.conhecimento).toEqual(encerrada.conhecimento);
        expect(anterior.avaliacao?.entrada.alvo.vinculo.versaoDaPolitica).toBe(
          antiga.conteudo.versao,
        );
        throw rollback;
      },
      { isolationLevel: "repeatable read" },
    )
    .catch((erro: unknown) => {
      if (erro !== rollback) throw erro;
    });
  expect(await testDb("pg_namespace").where({ nspname: schema }).first()).toBeUndefined();
  expect(
    await testDb("requests").whereIn("protocol", [solicitacao, outro]).first(),
  ).toBeUndefined();
  expect(
    await testDb("audit_history").whereIn("request_protocol", [solicitacao, outro]).first(),
  ).toBeUndefined();
  expect(await testDb("sla_policy_versions").orderBy("policy_version_id").select("*")).toEqual(
    versoesAntes,
  );
  expect(await testDb("requesters").where({ corporate_email: email }).first()).toBeUndefined();
  expect(await testDb("users").where({ email }).first()).toBeUndefined();
});

it("transação própria usa leitura repetível e recusa transação externa com read committed", async () => {
  const entrada = {
    solicitacao: "X-" + randomUUID().slice(0, 10),
    corte,
    instanteDaAquisicao: corte.asOf,
  };
  const sql: string[] = [];
  const ouvir = (q: { sql: string }) => sql.push(q.sql);
  testDb.on("query", ouvir);
  try {
    expect(await avaliarOperacao(testDb, entrada)).toMatchObject({
      ok: true,
      valor: { conhecimento: { estado: "ausente", fonte: "requests" } },
    });
    expect(sql[0]).toMatch(/BEGIN TRANSACTION ISOLATION LEVEL repeatable read READ ONLY/i);
    expect(sql.filter((x) => /^select/i.test(x))).toHaveLength(1);
  } finally {
    testDb.removeListener("query", ouvir);
  }
  await testDb.transaction(
    async (trx) => {
      expect(await avaliarOperacao(trx, entrada)).toEqual({
        ok: false,
        motivo: "isolamento insuficiente",
      });
    },
    { isolationLevel: "read committed" },
  );
});
