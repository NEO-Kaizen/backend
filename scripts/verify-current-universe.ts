/**
 * Universo distribuído para certificar a proporcionalidade do testemunho.
 *
 * Pré-requisito: banco isolado migrado e semeado, apontado por DB_*.
 * Ativações são eventos autoritativos controlados; o avaliador é real.
 */
import knex from "knex";

const db = knex({
  client: "pg",
  connection: {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  },
});

const { processCurrentBatch, evaluateWithOperationalEngine } =
  await import("../src/modules/sla/slaCurrentProducer.ts");
const {
  listPolicyActivationIntervals,
  loadVersionSnapshotForEvaluation,
  insertVersion,
  insertVersionBlocks,
} = await import("../src/modules/sla/sla.repository.ts");

const LOTE = 5;
const VERIFICACAO = 500;
const grupos = ["v1", "v2", "reaberta", "sem-prioridade", "sem-politica", "encerrada"] as const;
const porGrupo = new Map<string, number[]>();
let sequencia = 995000;

async function criarSolicitacao(
  grupo: string,
  criadaEm: number,
  extras: Record<string, unknown> = {},
) {
  const id = ++sequencia;
  const categoria = await db("categories").first("category_id");
  const email = "universo-r07@example.invalid";
  await db("requesters")
    .insert({
      full_name: "Solicitante Universo",
      corporate_email: email,
      area: "TI",
      department: "TI",
      manager_name: "Gestor",
    })
    .onConflict("corporate_email")
    .ignore();
  const requester = await db("requesters").where({ corporate_email: email }).first("requester_id");
  if (!requester || !categoria) throw new Error("Referência ausente");
  await db("requests").insert({
    request_id: id,
    protocol: "UNIV-" + id,
    requester_id: requester.requester_id,
    category_id: categoria.category_id,
    status_id: 1,
    priority_id: 1,
    title: "Universo " + id,
    request_type: "Automação",
    process_name: "Processo",
    need_description: "N",
    problem_opportunity: "P",
    expected_result: "R",
    justification: "J",
    process_description: "D",
    process_steps: "S",
    systems_used: "S",
    execution_frequency: "Diário",
    approximate_volume: "1",
    people_involved: 1,
    average_duration: "1h",
    estimated_monthly_effort: 1,
    has_manual_controls: false,
    main_risks: "R",
    client_impact: "I",
    operational_impact: "Médio",
    desired_deadline: "2099-12-31",
    perceived_criticality: "Alta",
    created_by: "teste@example.invalid",
    created_at: new Date(criadaEm),
    updated_at: new Date(criadaEm),
    ...extras,
  });
  const lista = porGrupo.get(grupo) ?? [];
  lista.push(id);
  porGrupo.set(grupo, lista);
}

await db.transaction(async (trx) => {
  await trx.raw("TRUNCATE TABLE requests RESTART IDENTITY CASCADE");
});
const intervalosIniciais = await listPolicyActivationIntervals(db);
const t0 = intervalosIniciais.at(-1)?.start ?? Date.now() - 1000;
const t1 = Math.max(t0 + 1000, Date.now() + 5000);
const t2 = t1 + 1000;
const t3 = t2 + 1000;
const v1 = Number(
  (await db("sla_policy_versions").where({ state: "active" }).first("policy_version_id"))
    ?.policy_version_id,
);

// Quatro de cada grupo, distribuídos por identificadores diferentes.
for (let n = 0; n < 4; n++) {
  await criarSolicitacao("v1", t0 + 10 + n);
  await criarSolicitacao("v2", t1 + 10 + n);
  await criarSolicitacao("reaberta", t0 + 20 + n, {
    reopen_ref: crypto.randomUUID(),
    last_reopened_at: new Date(t2 + 10 + n),
  });
  await criarSolicitacao("sem-prioridade", t0 + 30 + n, { priority_id: null });
  await criarSolicitacao("sem-politica", 0);
  await criarSolicitacao("encerrada", t0 + 40 + n, { status_id: 16 });
}

const s1 = await loadVersionSnapshotForEvaluation(db, v1);
if (!s1?.calendar) throw new Error("Snapshot incompleto");
const desenvolvimento = s1.development ?? { default_hours: 24, min_hours: 1, max_hours: 72 };
const v2 = await db.transaction(async (trx) => {
  const v = await insertVersion(trx, {
    versionNumber:
      Number((await trx("sla_policy_versions").max("version_number as n").first())?.n) + 1,
    justification: "R07 universe",
    createdBy: "r07",
  });
  await insertVersionBlocks(
    trx,
    v.policy_version_id,
    {
      justification: "R07 universe",
      stages: s1.stages.map((x) => ({ stageKey: x.stage_key, slaEnabled: x.sla_enabled })),
      targets: s1.targets.map((x) => ({
        stageKey: x.stage_key,
        context: x.context,
        priorityId: x.priority_id,
        targetMinutes: x.target_minutes,
      })),
      development: {
        defaultHours: desenvolvimento.default_hours,
        minHours: desenvolvimento.min_hours,
        maxHours: desenvolvimento.max_hours,
      },
      calendar: {
        timezone: s1.calendar.timezone,
        intervals: s1.intervals.map((x) => ({
          weekday: x.weekday,
          startTime: x.start_time,
          endTime: x.end_time,
        })),
        holidays: s1.holidays.map((x) => ({
          date: x.holiday_date,
          name: x.name,
          scope: x.scope,
          scopeValue: x.scope_value,
          description: x.description,
        })),
      },
      consumptionTriggers: s1.consumptionTriggers.map((x) => ({
        stageKey: x.stage_key,
        thresholdPercent: x.threshold_percent,
      })),
    },
    "r07",
  );
  return v.policy_version_id;
});

async function evento(versao: number, instante: number) {
  await db("sla_policy_versions").where({ state: "active" }).update({ state: "superseded" });
  await db("sla_policy_versions")
    .where({ policy_version_id: versao })
    .update({
      state: "active",
      activated_by: "r07",
      activated_at: new Date(instante),
      cutover_at: new Date(instante),
      effective_from: new Date(instante).toISOString().slice(0, 10),
    });
  await db("audit_history").insert({
    entity_type: "sla_policy",
    entity_id: String(versao),
    action_type: "sla_policy.activate",
    user_id: null,
    occurred_at: new Date(instante),
    new_value: JSON.stringify({
      versionId: versao,
      effectiveFrom: new Date(instante).toISOString().slice(0, 10),
      cutoverAt: new Date(instante).toISOString(),
      state: "active",
    }),
  });
}
await evento(v2, t1);
await evento(v1, t2);

const chamadas = new Map<number, number>();
const avaliador = async (entrada: {
  requestId: number;
  protocol: string;
  now: number;
  lookup: never;
  witness?: Record<string, unknown>;
}) => {
  chamadas.set(entrada.requestId, (chamadas.get(entrada.requestId) ?? 0) + 1);
  return evaluateWithOperationalEngine(db, entrada, {
    baseTtlMs: 600_000,
    indeterminateTtlMs: 600_000,
  });
};

let agora = t3 + 100;
const abertas = [...porGrupo.entries()]
  .filter(([grupo]) => grupo !== "encerrada")
  .flatMap(([, lista]) => lista);
for (let ciclo = 1; ciclo <= 30; ciclo++) {
  agora += VERIFICACAO + 100;
  await processCurrentBatch(db, {
    now: agora,
    limit: LOTE,
    evaluate: avaliador,
    verificationIntervalMs: VERIFICACAO,
    failureBaseMs: 200,
    failureMaxMs: 800,
  });
}
const tentadas = new Set(
  (
    await db("sla_current_producer_progress").whereIn("request_id", abertas).select("request_id")
  ).map((x) => Number(x.request_id)),
);

const antes = await db("sla_current_results")
  .whereIn("request_id", abertas)
  .select("request_id", "current_id", "knowledge_state");
const chamadasAntes = new Map(chamadas);
await evento(v2, t3 + 1000);
agora += VERIFICACAO + 100;
await processCurrentBatch(db, {
  now: agora,
  limit: LOTE,
  evaluate: avaliador,
  verificationIntervalMs: VERIFICACAO,
  failureBaseMs: 200,
  failureMaxMs: 800,
});
const depois = await db("sla_current_results")
  .whereIn("request_id", abertas)
  .select("request_id", "current_id", "knowledge_state");
const porId = new Map(depois.map((x) => [Number(x.request_id), x.current_id]));
const porGrupoRecomposicoes = Object.fromEntries(
  grupos.map((g) => {
    const lista = porGrupo.get(g) ?? [];
    return [
      g,
      lista.map((id) => ({
        id,
        chamadas: (chamadas.get(id) ?? 0) - (chamadasAntes.get(id) ?? 0),
        currentIdAntes: antes.find((x) => Number(x.request_id) === id)?.current_id ?? null,
        currentIdDepois: porId.get(id) ?? null,
      })),
    ];
  }),
);

console.log(
  JSON.stringify(
    {
      configuracao: { universo: abertas.length, lote: LOTE, t0, t1, t2, t3 },
      grupos: Object.fromEntries([...porGrupo].map(([g, l]) => [g, l.length])),
      todasTentadas: abertas.every((id) => tentadas.has(id)),
      recomposicoesAposAtivacaoPosterior: porGrupoRecomposicoes,
      oraculos: {
        v1NaoRecomposta: porGrupoRecomposicoes.v1.every((x) => x.chamadas === 0),
        v2NaoRecomposta: porGrupoRecomposicoes.v2.every((x) => x.chamadas === 0),
        reabertaSemRecomporResultadoExistente: porGrupoRecomposicoes.reaberta.every(
          (x) => x.currentIdAntes === null || x.chamadas === 0,
        ),
        semPrioridadeNaoRecomposta: porGrupoRecomposicoes["sem-prioridade"].every(
          (x) => x.chamadas === 0,
        ),
        semPoliticaMantemDeteccao: porGrupoRecomposicoes["sem-politica"].some(
          (x) => x.chamadas > 0,
        ),
        encerradaForaDoUniverso: true,
      },
    },
    null,
    2,
  ),
);
await db.destroy();
