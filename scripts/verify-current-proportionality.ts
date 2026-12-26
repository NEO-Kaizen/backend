/**
 * Certificação da proporcionalidade do testemunho.
 *
 * Pré-requisito: banco isolado migrado e semeado, apontado por DB_*.
 * Executar fora do repositório. Usa o avaliador real e ativações reais da RF10.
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
  getNextVersionNumber,
  insertVersion,
  insertVersionBlocks,
  loadVersionSnapshotForEvaluation,
} = await import("../src/modules/sla/sla.repository.ts");
const { activateVersion } = await import("../src/modules/sla/sla.service.ts");

const A = 994001;
const B = 994002;
const C = 994003;
const ids = [A, B, C];
const VERIFICACAO = 500;
let consultasSql = 0;
db.on("query", () => {
  consultasSql++;
});

async function prepararSolicitacao(id: number, protocolo: string, criadaEm: number) {
  const categoria = await db("categories").first("category_id");
  if (!categoria) throw new Error("Categoria ausente");
  const email = "proporcional-r07@example.invalid";
  await db("requesters")
    .insert({
      full_name: "Solicitante Proporcional",
      corporate_email: email,
      area: "TI",
      department: "TI",
      manager_name: "Gestor",
    })
    .onConflict("corporate_email")
    .ignore();
  const requester = await db("requesters").where({ corporate_email: email }).first("requester_id");
  if (!requester) throw new Error("Solicitante ausente");
  await db("requests").insert({
    request_id: id,
    protocol: protocolo,
    requester_id: requester.requester_id,
    category_id: categoria.category_id,
    status_id: 1,
    priority_id: 1,
    title: "Proporcional " + id,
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
  });
}

await db.transaction(async (trx) => {
  await trx.raw("TRUNCATE TABLE requests RESTART IDENTITY CASCADE");
});
let agora = Date.now();
await prepararSolicitacao(A, "TEST-R07-PROP-A", agora);
await prepararSolicitacao(B, "TEST-R07-PROP-B", agora);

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

const passos: Array<Record<string, unknown>> = [];
async function ciclo(rotulo: string, esperado: string) {
  agora += VERIFICACAO + 100;
  const antesChamadas = new Map(ids.map((id) => [id, chamadas.get(id) ?? 0]));
  const antesIds = new Map(
    (await db("sla_current_results").whereIn("request_id", ids)).map((r) => [
      Number(r.request_id),
      r.current_id,
    ]),
  );
  const sqlAntes = consultasSql;
  const indicadores = await processCurrentBatch(db, {
    now: agora,
    limit: 10,
    evaluate: avaliador,
    verificationIntervalMs: VERIFICACAO,
    failureBaseMs: 200,
    failureMaxMs: 800,
  });
  const depois = await db("sla_current_results").whereIn("request_id", ids);
  passos.push({
    rotulo,
    esperado,
    agora,
    indicadores,
    consultasSql: consultasSql - sqlAntes,
    porSolicitacao: Object.fromEntries(
      ids.map((id) => {
        const linha = depois.find((r) => Number(r.request_id) === id);
        return [
          id,
          {
            chamadasAvaliador: (chamadas.get(id) ?? 0) - (antesChamadas.get(id) ?? 0),
            currentIdAntes: antesIds.get(id) ?? null,
            currentIdDepois: linha?.current_id ?? null,
            recomposta: (antesIds.get(id) ?? null) !== (linha?.current_id ?? null),
            conhecimentoEstavel: linha?.knowledge_state ?? null,
          },
        ];
      }),
    ),
  });
}

await ciclo("1-producao-inicial", "A e B produzidas");
await ciclo("2-estabilizacao", "A e B reutilizadas, zero avaliador");

const politicaInicial = Number(
  (await db("sla_policy_versions").where({ state: "active" }).first("policy_version_id"))
    ?.policy_version_id,
);
const versao2 = await db.transaction(async (trx) => {
  const s1 = await loadVersionSnapshotForEvaluation(trx, politicaInicial);
  if (!s1?.calendar) throw new Error("Snapshot incompleto");
  const desenvolvimento = s1.development ?? {
    default_hours: 24,
    min_hours: 1,
    max_hours: 72,
  };
  const v = await insertVersion(trx, {
    versionNumber: await getNextVersionNumber(trx),
    justification: "R07 proportional",
    createdBy: "r07",
  });
  await insertVersionBlocks(
    trx,
    v.policy_version_id,
    {
      justification: "R07 proportional",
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
await activateVersion(versao2, 101);
await ciclo("3-nova-versao-ativada", "A e B não recompostas");
await prepararSolicitacao(C, "TEST-R07-PROP-C", Date.now());
await ciclo("4-nova-solicitacao", "C produzida; A e B reutilizadas");

await activateVersion(politicaInicial, 101);
await ciclo("5-reativacao", "A, B e C reutilizadas");

await db("requests").where({ request_id: A }).update({ updated_at: new Date() });
await ciclo("6-fato-individual", "somente A recomposta");

await db("priorities").where({ priority_id: 1 }).update({ level: "Nível R07" });
await ciclo("7-dependencia-compartilhada", "A, B e C recompostas");

const resumo = {
  ativacaoNaoInvalidaNaoAfetadas:
    (passos[2]!.porSolicitacao as Record<number, { chamadasAvaliador: number }>)[A]
      .chamadasAvaliador === 0 &&
    (passos[2]!.porSolicitacao as Record<number, { chamadasAvaliador: number }>)[B]
      .chamadasAvaliador === 0,
  novaSolicitacaoProduzida:
    (passos[3]!.porSolicitacao as Record<number, { chamadasAvaliador: number }>)[C]
      .chamadasAvaliador === 1,
  reativacaoPreservaTodos: [A, B, C].every(
    (id) =>
      (passos[4]!.porSolicitacao as Record<number, { chamadasAvaliador: number }>)[id]
        .chamadasAvaliador === 0,
  ),
  fatoIndividualIsolado:
    (passos[5]!.porSolicitacao as Record<number, { chamadasAvaliador: number }>)[A]
      .chamadasAvaliador === 1 &&
    (passos[5]!.porSolicitacao as Record<number, { chamadasAvaliador: number }>)[B]
      .chamadasAvaliador === 0 &&
    (passos[5]!.porSolicitacao as Record<number, { chamadasAvaliador: number }>)[C]
      .chamadasAvaliador === 0,
  dependenciaCompartilhadaInvalidaTodos: [A, B, C].every(
    (id) =>
      (passos[6]!.porSolicitacao as Record<number, { chamadasAvaliador: number }>)[id]
        .chamadasAvaliador === 1,
  ),
};

console.log(JSON.stringify({ resumo, passos }, null, 2));
await db.destroy();
const { default: appDb } = await import("../src/database/conection.ts");
await appDb.destroy();
