/**
 * Certificação das fronteiras autoritativas RF10/RF14 com banco e avaliador
 * reais. Pré-requisito: banco isolado migrado e semeado, apontado por DB_*.
 * Executar fora do diretório do repositório.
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

const { evaluateWithOperationalEngine } = await import("../src/modules/sla/slaCurrentProducer.ts");
const { adquirirSuspensoes } = await import("../src/modules/sla/slaSuspensionSource.ts");
const {
  getNextVersionNumber,
  insertVersion,
  insertVersionBlocks,
  loadVersionSnapshotForEvaluation,
} = await import("../src/modules/sla/sla.repository.ts");
const { activateVersion } = await import("../src/modules/sla/sla.service.ts");
const { lerAtivacoesDaPolitica, prepararOperacao } =
  await import("../src/modules/queue/queueSla.operational.ts");

const AGORA = Date.now();
const BASE = AGORA + 1000;
const A = 990301;
const B = 990302;
const C = 990303;
const D = 990304;
const E = 990305;

async function limpar() {
  await db("sla_current_results").whereIn("request_id", [A, B, C, D, E]).del();
  await db("sla_current_producer_progress").whereIn("request_id", [A, B, C, D, E]).del();
  await db("sla_pauses").whereIn("request_id", [A, B, C, D, E]).del();
  await db("requests").whereIn("request_id", [A, B, C, D, E]).del();
}
function dados(requester: string, categoria: number) {
  return {
    requester_id: requester,
    category_id: categoria,
    title: "Autoridades R04",
    status_id: 1,
    priority_id: 1,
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
    created_by: "autoridades-r04@example.invalid",
  };
}
async function inserirSolicitacao(
  id: number,
  protocolo: string,
  requester: string,
  categoria: number,
  criadaEm: number,
  prioridade: number | null = 1,
) {
  await db("requests").insert({
    ...dados(requester, categoria),
    request_id: id,
    protocol: protocolo,
    priority_id: prioridade,
    created_at: new Date(criadaEm),
    updated_at: new Date(criadaEm),
  });
}
async function avaliar(requestId: number, protocolo: string, now: number) {
  const r = await evaluateWithOperationalEngine(db, { requestId, protocol: protocolo, now });
  return r
    ? {
        conhecimento: r.knowledgeState,
        publicavel: r.publicavel,
        politica: r.policyVersionId ?? null,
        metaMs: r.targetMs ?? null,
        classificacao: r.classification ?? null,
        razoes: r.reasons ?? [],
        execucao: r.executionRef,
        previsao: r.provenance?.previsao ?? null,
      }
    : { semEntrada: true };
}
async function suspensoes(protocolo: string, asOf: number) {
  const r = await adquirirSuspensoes(db, {
    solicitacao: protocolo,
    corte: {
      origem: "sla_pauses",
      revisao: protocolo,
      asOf,
      precisao: "ms",
      fusoDeclarado: "UTC",
    },
    instanteDaAquisicao: asOf,
    cobertura: [{ inicio: AGORA - 60_000, fim: asOf }],
  });
  if (!r.ok) return { ok: false, motivo: r.motivo };
  const k = r.valor.conhecimento;
  return {
    ok: true,
    estado: k.estado,
    suspensoes:
      k.estado === "determinado"
        ? k.valor.map((x) => ({
            id: x.suspensao.identidade,
            aberta: x.suspensao.aberta,
            estadoNoCorte: x.estadoNoCorte,
            intervalo: x.suspensao.intervalo,
          }))
        : [],
    limitacoes: r.valor.limitacoes,
    naoQualificadas: r.valor.naoQualificadas,
  };
}

await limpar();
const categoria = await db("categories").first("category_id");
if (!categoria) throw new Error("Categoria ausente");
const email = "autoridades-r04@example.invalid";
await db("requesters")
  .insert({
    full_name: "Solicitante Autoridades R04",
    corporate_email: email,
    area: "TI",
    department: "TI",
    manager_name: "Gestor",
  })
  .onConflict("corporate_email")
  .ignore();
const requester = await db("requesters").where({ corporate_email: email }).first("requester_id");
if (!requester) throw new Error("Solicitante não criado");

await inserirSolicitacao(
  A,
  "TESTE-R04-AUT-A",
  requester.requester_id,
  categoria.category_id,
  AGORA,
);
await inserirSolicitacao(
  D,
  "TESTE-R04-AUT-D",
  requester.requester_id,
  categoria.category_id,
  AGORA,
  null,
);
await inserirSolicitacao(E, "TESTE-R04-AUT-E", requester.requester_id, categoria.category_id, 0);

const evidencia: Record<string, unknown> = {};
evidencia.rf10Criacao = await avaliar(A, "TESTE-R04-AUT-A", BASE + 100);
evidencia.semPrioridade = await avaliar(D, "TESTE-R04-AUT-D", BASE + 100);
evidencia.semVersaoNaCriacao = await avaliar(E, "TESTE-R04-AUT-E", BASE + 100);

const politicaInicial = Number(
  (await db("sla_policy_versions").where({ state: "active" }).first("policy_version_id"))
    ?.policy_version_id,
);
if (!Number.isSafeInteger(politicaInicial)) throw new Error("Política ativa ausente");
const versao2 = await db.transaction(async (trx) => {
  const s1 = await loadVersionSnapshotForEvaluation(trx, politicaInicial);
  if (!s1?.calendar) throw new Error("Snapshot 1 incompleto");
  const desenvolvimento = s1.development ?? {
    default_hours: 24,
    min_hours: 1,
    max_hours: 72,
  };
  const numero = await getNextVersionNumber(trx);
  const v = await insertVersion(trx, {
    versionNumber: numero,
    justification: "R04 authority scenario",
    createdBy: "r04",
  });
  await insertVersionBlocks(
    trx,
    v.policy_version_id,
    {
      justification: "R04 authority scenario",
      stages: s1.stages.map((x) => ({ stageKey: x.stage_key, slaEnabled: x.sla_enabled })),
      targets: s1.targets.map((x) => ({
        stageKey: x.stage_key,
        context: x.context,
        priorityId: x.priority_id,
        targetMinutes: x.target_minutes + 60,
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
        holidays: [
          ...s1.holidays.map((x) => ({
            date: x.holiday_date,
            name: x.name,
            scope: x.scope,
            scopeValue: x.scope_value,
            description: x.description,
          })),
          {
            date: "2030-01-01",
            name: "Feriado R04",
            scope: "national" as const,
            scopeValue: null,
            description: "Cenário de autoridade",
          },
        ],
      },
      consumptionTriggers: s1.consumptionTriggers.map((x) => ({
        stageKey: x.stage_key,
        thresholdPercent: x.threshold_percent,
      })),
    },
    "r04",
  );
  return v.policy_version_id;
});
await activateVersion(versao2, 101);

const criadaB = Date.now();
await inserirSolicitacao(
  B,
  "TESTE-R04-AUT-B",
  requester.requester_id,
  categoria.category_id,
  criadaB,
);
evidencia.rf10NovaAtivacao = {
  versao2,
  configuracao: await avaliar(B, "TESTE-R04-AUT-B", criadaB + 1000),
  criacaoPreservada: await avaliar(A, "TESTE-R04-AUT-A", criadaB + 1500),
};

await activateVersion(politicaInicial, 101);
const criadaC = Date.now();
await inserirSolicitacao(
  C,
  "TESTE-R04-AUT-C",
  requester.requester_id,
  categoria.category_id,
  criadaC,
);
evidencia.rf10Reativacao = {
  novaCriacao: await avaliar(C, "TESTE-R04-AUT-C", criadaC + 1000),
  versaoAnteriorPreservada: await avaliar(B, "TESTE-R04-AUT-B", criadaC + 1500),
  criacaoAposReativacao: await avaliar(A, "TESTE-R04-AUT-A", criadaC + 2000),
  ativacoesNoInstante: (
    await lerAtivacoesDaPolitica(db, {
      origem: "teste",
      revisao: "1",
      asOf: criadaC + 2000,
      precisao: "ms",
      fusoDeclarado: "UTC",
    })
  ).map((x) => x.ativacao.identidade),
  versoesNaEntrada: (
    await prepararOperacao(db, {
      solicitacao: "TESTE-R04-AUT-A",
      corte: criadaC + 2000,
      requestId: A,
    })
  ).configuracao?.criacao?.historico?.versoes?.map((v) => v.identidade),
};

const pausa = crypto.randomUUID();
const rf14: Record<string, unknown> = {};
rf14.semSuspensao = await suspensoes("TESTE-R04-AUT-A", BASE + 200);
await db("sla_pauses").insert({
  pause_id: pausa,
  request_id: A,
  reason: "requester",
  justification: "cenário R04",
  dependency_description: "documentação",
  started_at: new Date(BASE - 1000),
  ended_at: null,
  created_at: new Date(BASE - 900),
});
rf14.aberta = await suspensoes("TESTE-R04-AUT-A", BASE + 300);
await db("sla_pauses")
  .where({ pause_id: pausa })
  .update({ ended_at: new Date(BASE + 200) });
rf14.encerrada = await suspensoes("TESTE-R04-AUT-A", BASE + 400);
await db("sla_pauses")
  .where({ pause_id: pausa })
  .update({ ended_at: new Date(BASE + 1000) });
rf14.atravessandoOCorte = await suspensoes("TESTE-R04-AUT-A", BASE + 600);
await db("sla_pauses")
  .where({ pause_id: pausa })
  .update({ ended_at: new Date(BASE + 500) });
rf14.retomada = await suspensoes("TESTE-R04-AUT-A", BASE + 700);
evidencia.rf14 = rf14;

const s2 = await loadVersionSnapshotForEvaluation(db, versao2);
evidencia.rf10ConfiguracaoPreservada = {
  versao1: {
    timezone: (await loadVersionSnapshotForEvaluation(db, politicaInicial))?.calendar?.timezone,
    intervalos: (await loadVersionSnapshotForEvaluation(db, politicaInicial))?.intervals.length,
    feriados: (await loadVersionSnapshotForEvaluation(db, politicaInicial))?.holidays.length,
  },
  versao2: {
    timezone: s2?.calendar?.timezone,
    intervalos: s2?.intervals.length,
    feriados: s2?.holidays.length,
  },
};

console.log(JSON.stringify(evidencia, null, 2));
await db.destroy();
const { default: appDb } = await import("../src/database/conection.ts");
await appDb.destroy();
