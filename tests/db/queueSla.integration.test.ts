import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { Attestation } from "../../src/modules/queue/queueSla.repository.ts";
import { app } from "../../src/app.ts";
import { connectQueueSla } from "../../src/modules/queue/queueSla.service.ts";
import {
  startTestServer,
  TestClient,
  cleanupTestUploads,
  type TestServer,
} from "../helpers/http.ts";
import {
  closeTestDb,
  testDb,
  resetTestDb,
  insertUser,
  DEFAULT_TEST_PASSWORD,
} from "../helpers/testDb.ts";
import db from "../../src/database/conection.ts";
import type { Knex } from "knex";
const schema = vi.hoisted(() => "rf01_" + crypto.randomUUID().replaceAll("-", ""));
vi.mock("../../src/database/conection.ts", async () => {
  const { TEST_DB_CONFIG } = await import("../helpers/testDb.ts");
  const { default: knex } = await import("knex");
  return {
    default: knex({
      client: "pg",
      connection: { ...TEST_DB_CONFIG, options: "-c search_path=" + schema + ",public" },
    }),
  };
});
// Política, grade e cobertura do percurso físico RES-001.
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
import { type EntradaOperacional } from "../../src/modules/sla/slaOperationalEvaluation.ts";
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
            ? [
                {
                  date: "2030-01-07",
                  name: "Feriado de teste",
                  scope: "national",
                  scopeValue: null,
                  description: "Fixture",
                },
              ]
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
const criacao = dia(7, 12);
function evidencias(instante: number): EntradaOperacional {
  const ref = { ...corte, asOf: instante };
  const janela = { inicio: criacao, fim: instante };
  return {
    solicitacao: protocolo,
    corte: ref,
    instanteDaAquisicao: instante,
    configuracao: {
      lerGrade,
      criacao: {
        criacao: {
          identidade: "c",
          referencia: ref,
          conteudo: { natureza: "ordinaria", solicitacao: protocolo, instante: criacao },
        },
        historico: {
          estado: "presente",
          versoes: [antiga],
          atestados: [
            {
              identidade: "h",
              referencia: ref,
              conteudo: {
                solicitacao: protocolo,
                criacao: "c",
                instante: criacao,
                abrangencia: "integral",
              },
            },
          ],
        },
      },
    },
    provas: {
      identidade: "ensaio",
      referencia: ref,
      conteudo: {
        solicitacao: protocolo,
        ciclo,
        execucao,
        versao: antiga.conteudo.versao,
        identidade: {
          acontecimentos: [
            { identidade: "c", tipo: "criacao", instante: criacao, referencia: ref },
          ],
          coberturaDeAcontecimentos: "comprovada",
        },
        statusInicial: "1",
        destinoNoInstante: true,
        auditoria: { referencia: ref, evidencia: "hist", conhecida: [janela], completa: [janela] },
        registros: [],
        precedencias: [],
        coberturaDeSuspensoes: [janela],
        pausas: [],
        prioridade: { id: 1, evento: "c" },
        completudeDasMetas: "comprovada",
        coberturaDeSubstitutos: "comprovada",
        produtores: { id: "comp", grupo: "g", procedencia: "ensaio", evidencias: ["p"] },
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
const protocolo = "TESTE-0001";
const ciclo = protocolo + ":ciclo:c";
const execucao = ciclo + ":execucao:c";
let antiga: AtivacaoQualificada;
let server: TestServer;
let viewer: number;
beforeAll(async () => {
  await resetTestDb();
  await testDb.raw("CREATE SCHEMA ??", [schema]);
  await db.transaction(async (trx) => {
    expect((await trx.raw("select current_schema() as s")).rows[0].s).toBe(schema);
    for (const table of ["requests", "requesters", "audit_history"])
      await trx.raw("CREATE TABLE ?? (LIKE public.?? INCLUDING ALL)", [table, table]);
    for (const name of [
      "20261205120000_create_sla_policy_schema",
      "20261205120300_adjust_sla_holidays_name_and_scope",
      "20261204120000_create_sla_pauses",
      "20261215120000_create_sla_evaluations",
      "20261215160000_create_sla_evaluation_queue",
      "20261215180000_create_sla_publication_state",
    ]) {
      const migration = await import(
        new URL("../../migrations/" + name + ".js", import.meta.url).href
      );
      await migration.up(trx);
    }
    antiga = await publicar(trx, 1, 240);
  });
  await seedQueue();
  viewer = Number(
    (await insertUser({ email: "gestor@neo.com", profileName: "Visualizador" })).user_id,
  );
  await insertUser({ email: "analista@neo.com", profileName: "Analista" });
  server = await startTestServer();
});
afterAll(async () => {
  await server?.close();
  await cleanupTestUploads();
  await db.destroy();
  await testDb.raw("DROP SCHEMA ?? CASCADE", [schema]);
  expect(await testDb("pg_namespace").where({ nspname: schema }).first()).toBeUndefined();
  await closeTestDb();
});
const REQUESTS = [
  { protocol: protocolo, label: "Alfa", department: "TI", createdAt: new Date(criacao) },
];
async function seedQueue(): Promise<void> {
  const status = await db("statuses").where({ status_id: 1 }).first("status_id");
  const category = await db("categories").first("category_id");

  if (!status || !category) throw new Error("Dados de referência ausentes no banco de teste.");

  for (const [index, item] of REQUESTS.entries()) {
    const [requester] = (await db("requesters")
      .insert({
        full_name: `Solicitante ${index + 1}`,
        corporate_email: `solicitante${index + 1}@neo.com`,
        area: "TI",
        department: item.department,
        manager_name: "Gestor de Teste",
      })
      .returning("requester_id")) as Array<{ requester_id: string }>;

    if (!requester) throw new Error("Falha ao inserir solicitante de teste.");

    await db("requests").insert({
      request_id: 9001 + index,
      protocol: item.protocol,
      requester_id: requester.requester_id,
      category_id: category.category_id,
      status_id: status.status_id,
      priority_id: 1,
      title: `Titulo ${item.label}`,
      request_type: "Automação",
      process_name: `Processo ${item.label}`,
      need_description: `Necessidade ${item.label}`,
      problem_opportunity: `Problema ${item.label}`,
      expected_result: `Resultado ${item.label}`,
      justification: "Justificativa do teste.",
      process_description: "Descrição operacional.",
      process_steps: "Passo 1; passo 2.",
      systems_used: "Sistema de teste",
      execution_frequency: "Diário",
      approximate_volume: "100/dia",
      people_involved: 2,
      average_duration: "1h",
      estimated_monthly_effort: 10,
      has_manual_controls: false,
      main_risks: "Riscos de teste.",
      client_impact: "Impacto de teste.",
      operational_impact: "Médio",
      desired_deadline: "2099-12-31",
      perceived_criticality: "Alta",
      created_by: "teste@neo.com",
      created_at: item.createdAt,
    });
  }
}
async function login(email: string) {
  const client = new TestClient(server.baseUrl);
  expect(
    (await client.post("/auth/login", { email, password: DEFAULT_TEST_PASSWORD })).status,
  ).toBe(200);
  return client;
}
it("RF01 operacional: PER real, previsão, atraso automático, evento RF14 e comunicação", async () => {
  const client = await login("gestor@neo.com");
  const analyst = await login("analista@neo.com");
  const query = async () => {
    const response = await client.get("/queue?page=1&pageSize=1");
    expect(response.status).toBe(200);
    return response.body;
  };
  const metrics = async () => (await client.get("/queue/metrics")).body;
  const start = dia(8, 17);
  const interval = 60001;
  let now = start - interval;
  const timers = new Map<() => Promise<void>, number>();
  const errors: unknown[] = [];
  let preparations = 0;
  const notices: { user: number; receipt: string }[] = [];
  async function advance(to: number) {
    for (;;) {
      const task = [...timers].sort((a, b) => a[1] - b[1])[0];
      if (!task || task[1] > to) break;
      timers.delete(task[0]);
      now = task[1];
      await task[0]();
      if (errors.length) throw errors[0];
    }
    now = to;
  }
  const pause = randomUUID();
  let pausedAt: number | undefined;
  let attest: (proof: Attestation) => Attestation[] = (proof) => [proof];
  const bridge = connectQueueSla(app, {
    clock: {
      agora: () => now,
      agendar: (ms, fn) => {
        timers.set(fn, now + ms);
        return () => {
          timers.delete(fn);
        };
      },
    },
    notify: async (user, notice) => {
      expect(notice.sincronizada).toBe(false);
      expect(notice.solicitacoes).toEqual(["9001"]);
      notices.push({ user, receipt: notice.recibo });
    },
    report: (error) => errors.push(error),
    intervalMs: interval,
    worker: "rf01",
    strategies: {
      antecedenciaEmMs: 200,
      prioridades: { atual: 30, seguinte: 20, externa: 10 },
      reconciliar: true,
      recursos: "normal",
    },
    selection: { horizonteEmMs: 3600000, janelaDeConsolidacaoEmMs: 0, limiteDeEsperaEmMs: 1000 },
    limits: {
      maxConcorrencia: 2,
      tamanhoDoLote: 2,
      intervaloEntreLotesEmMs: 0,
      reservaInterativa: 1,
      esperaMaximaEmMs: 60000,
      duracaoLeaseEmMs: 30000,
    },
    pages: (user) =>
      user === viewer ? { visualizadas: [protocolo], proximaPagina: [] } : undefined,
    yieldResources: () => false,
    evidence: async (trx, states, t) => {
      const row = await trx("sla_pauses").where({ pause_id: pause }).first();
      return states
        .filter(
          (s) =>
            s.protocol === protocolo &&
            s.createdAt === criacao &&
            s.status === 1 &&
            s.priority === 1 &&
            !s.reopenRef,
        )
        .flatMap((state) =>
          attest({
            state,
            asOf: t,
            cycle: ciclo,
            execution: execucao,
            policyVersion: Number(antiga.conteudo.versao),
            technology: "T",
            calendar: "J",
            revision: row ? "R2" : "R1",
            validUntil: dia(8, 19),
            conditions: ["A"],
            eligibility: "elegivel",
            shifts: [{ inicio: dia(8, 16), fim: dia(8, 21) }],
            events: row
              ? [
                  {
                    tipo: "pausa",
                    identidade: pause,
                    solicitacao: protocolo,
                    instante: row.started_at.getTime(),
                    disponivelEm: row.created_at.getTime(),
                  },
                ]
              : [],
            priority: 1,
            globalImpact: false,
          }),
        );
    },
    prepare: async (_lease, verified) => {
      preparations++;
      const e = evidencias(verified.acionamento.corte);
      if (!pausedAt) return e;
      const proof = e.provas!;
      return {
        ...e,
        provas: {
          ...proof,
          conteudo: {
            ...proof.conteudo,
            pausas: [
              {
                id: pause,
                pertenca: {
                  solicitacao: protocolo,
                  ciclo,
                  execucao,
                  evidencia: ["registro-de-pertenca"],
                },
              },
            ],
          },
        },
      };
    },
  });
  try {
    expect(await query()).toMatchObject({ data: [{ monitoring: { isSlaOverdue: null } }] });
    expect(await db("sla_evaluation_work").where({ pending: true })).toMatchObject([
      { interactive: true, priority: "30" },
    ]);
    await advance(start);
    const first = await db("sla_evaluations").first();
    expect(first).toMatchObject({
      classification: "no-limite",
      publicavel: true,
      consumed_ms: "14400000",
      proveniencia: { reuso: { previsao: { instante: start + 1, classificacao: "violado" } } },
    });
    // Releituras sem mudança e com avaliação válida não criam trabalho,
    // não recompõem e não persistem outra avaliação.
    const trabalho = () =>
      db("sla_evaluation_work")
        .where({ request_id: 9001 })
        .first("generation", "completed_generation", "pending");
    const antesDaReleitura = await trabalho();
    const avaliacoesAntes = (await db("sla_evaluations").count("* as n").first())?.n;
    for (let n = 0; n < 2; n++)
      expect(await query()).toMatchObject({ data: [{ monitoring: { isSlaOverdue: false } }] });
    expect(await trabalho()).toEqual(antesDaReleitura);
    expect((await db("sla_evaluations").count("* as n").first())?.n).toBe(avaliacoesAntes);
    expect(await metrics()).toMatchObject({ slaOverdueRequests: 0, slaIndeterminateRequests: 0 });
    expect((await analyst.get("/queue/metrics")).body).toMatchObject({
      totalRequests: 0,
      slaOverdueRequests: 0,
    });
    expect(preparations).toBe(1);
    const position = async () =>
      (await db("sla_publication_state").where({ user_id: viewer }).first()).progress;
    const before = (await position()).marcas["9001"].versao;
    await advance(start + interval);
    expect((await position()).marcas["9001"].versao).not.toBe(before);
    expect(notices).toHaveLength(1);
    bridge.release(viewer);
    await bridge.resume(viewer);
    expect(notices).toHaveLength(2);
    expect(notices[0]?.receipt).toBe(notices[1]?.receipt);
    expect(await bridge.confirm(viewer, notices[0]!.receipt)).toBe(true);
    await advance(start + interval + 60000);
    expect(notices.map((n) => n.user)).toEqual([viewer, viewer, viewer]);
    expect(await bridge.confirm(viewer, notices[2]!.receipt)).toBe(true);
    expect(await query()).toMatchObject({ data: [{ monitoring: { isSlaOverdue: true } }] });
    expect(await metrics()).toMatchObject({ slaOverdueRequests: 1 });
    expect(preparations).toBe(1);
    expect(await db("sla_evaluations")).toHaveLength(1);
    pausedAt = now;
    await db("sla_pauses").insert({
      pause_id: pause,
      request_id: 9001,
      reason: "requester",
      justification: "documento",
      dependency_description: "documentação",
      started_at: new Date(dia(8, 12) + 900000),
      ended_at: new Date(dia(8, 12) + 2700000),
      created_at: new Date(now),
    });
    expect(await bridge.changed(9001, protocolo)).toMatchObject({ pendente: 1 });
    expect((await position()).marcas["9001"]).toBeUndefined();
    expect(await metrics()).toMatchObject({ slaIndeterminateRequests: 1, slaOverdueRequests: 0 });
    await advance(start + interval * 2);
    expect(await metrics()).toMatchObject({ slaOverdueRequests: 0, slaIndeterminateRequests: 0 });
    expect(preparations).toBe(2);
    const current = await db("sla_evaluations").whereNull("superseded_by").first();
    expect(current).toMatchObject({ classification: "em-curso", consumed_ms: "12720002" });
    expect(
      await db("sla_evaluations").where({ superseded_by: current.evaluation_id }),
    ).toHaveLength(1);
    for (const invalidate of [
      (proof: Attestation) => [proof, { ...proof, execution: "outra" }],
      (proof: Attestation) => [{ ...proof, asOf: now - 1 }],
      (proof: Attestation) => [{ ...proof, validUntil: now - 1 }],
      (proof: Attestation) => [{ ...proof, state: { ...proof.state, priority: 2 } }],
      (proof: Attestation) => [{ ...proof, state: { ...proof.state, reopenRef: "outra" } }],
    ]) {
      attest = invalidate;
      expect(await query()).toMatchObject({ data: [{ monitoring: { isSlaOverdue: null } }] });
      expect(await db("sla_evaluation_work").where({ pending: true })).toHaveLength(0);
    }
    attest = (proof) => [proof];
    expect(await query()).toMatchObject({ data: [{ monitoring: { isSlaOverdue: false } }] });
    await db("requests").where({ request_id: 9001 }).update({ priority_id: 2 });
    expect(await query()).toMatchObject({ data: [{ monitoring: { isSlaOverdue: null } }] });
    expect(errors).toEqual([]);
  } finally {
    bridge.close();
  }
  expect(timers.size).toBe(0);
  expect(app.locals.queuePublication).toBeUndefined();
});
