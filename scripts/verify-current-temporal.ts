/**
 * Cenário determinístico de comportamento temporal do produtor corrente.
 *
 * Pré-requisito: banco isolado migrado e semeado, apontado por DB_*.
 * Executar fora do diretório do repositório. Duas solicitações: A sofre as
 * alterações; B é o controle e deve permanecer reutilizada.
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
const { selectDueRequests } = await import("../src/modules/sla/slaCurrentProgress.repository.ts");

const VERIFICACAO_MS = 500;
const FALHA_BASE_MS = 200;
const FALHA_MAX_MS = 800;
const A = 990201;
const B = 990202;
const ids = [A, B];
const chamadas = new Map<number, number>();

function proximoDia(diaSemana: number, horaUtc: number): number {
  const d = new Date();
  d.setUTCHours(horaUtc, 0, 0, 0);
  let delta = (diaSemana - d.getUTCDay() + 7) % 7;
  if (delta === 0 && d.getTime() <= Date.now()) delta = 7;
  d.setUTCDate(d.getUTCDate() + delta);
  return d.getTime();
}

const duranteExpediente = proximoDia(1, 13); // segunda, 10h em America/Sao_Paulo
const foraDoExpediente = proximoDia(1, 23); // segunda, 20h em America/Sao_Paulo

async function limpar() {
  await db("sla_current_results").whereIn("request_id", ids).del();
  await db("sla_current_producer_progress").whereIn("request_id", ids).del();
  await db("requests").whereIn("request_id", ids).del();
  await db("sla_pauses").whereIn("request_id", ids).del();
}

async function inserir(requester: string, categoria: number) {
  const comum = {
    requester_id: requester,
    category_id: categoria,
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
    created_by: "cenario-r03@example.invalid",
    created_at: new Date(),
  };
  await db("requests").insert([
    { ...comum, request_id: A, protocol: "TESTE-R03-TEMP-A", title: "Temporal A" },
    { ...comum, request_id: B, protocol: "TESTE-R03-TEMP-B", title: "Temporal B" },
  ]);
}

const evaluate = async (entrada: {
  requestId: number;
  protocol: string;
  now: number;
  lookup: never;
  witness?: Record<string, unknown>;
}) => {
  chamadas.set(entrada.requestId, (chamadas.get(entrada.requestId) ?? 0) + 1);
  return evaluateWithOperationalEngine(db, entrada, {
    baseTtlMs: 60_000,
    indeterminateTtlMs: 60_000,
  });
};

const passos: Array<Record<string, unknown>> = [];
async function ciclo(rotulo: string, now: number) {
  const antes = new Map(
    (await db("sla_current_results").whereIn("request_id", ids).orderBy("corte", "desc")).map(
      (r) => [Number(r.request_id), r],
    ),
  );
  const chamadasAntes = new Map(ids.map((id) => [id, chamadas.get(id) ?? 0]));
  const selecao = await selectDueRequests(db, { now, limit: 10 });
  const indicadores = await processCurrentBatch(db, {
    now,
    limit: 10,
    evaluate,
    verificationIntervalMs: VERIFICACAO_MS,
    failureBaseMs: FALHA_BASE_MS,
    failureMaxMs: FALHA_MAX_MS,
  });
  const depois = new Map(
    (await db("sla_current_results").whereIn("request_id", ids).orderBy("corte", "desc")).map(
      (r) => [Number(r.request_id), r],
    ),
  );
  const detalhe = (id: number) => {
    const d = depois.get(id);
    return {
      selecionada: selecao.selected.some((x) => x.requestId === id),
      verificada: selecao.selected.some((x) => x.requestId === id),
      chamadasAvaliador: (chamadas.get(id) ?? 0) - (chamadasAntes.get(id) ?? 0),
      corte: d ? new Date(d.corte).getTime() : null,
      validadeAte: d ? new Date(d.valid_until).getTime() : null,
      conhecimento: d?.knowledge_state ?? null,
      classificacao: d?.classification ?? null,
      previsao: d?.provenance?.previsao ?? null,
      mudou:
        antes.get(id)?.current_id !== d?.current_id ||
        (antes.get(id)?.corte &&
          new Date(antes.get(id)!.corte).getTime() !== new Date(d!.corte).getTime()),
    };
  };
  passos.push({
    rotulo,
    now,
    selecionadas: selecao.selected.map((x) => x.requestId),
    elegiveis: selecao.eligible,
    abertas: selecao.open,
    reutilizadas: indicadores.reused,
    produzidas: indicadores.produced,
    indeterminadas: indicadores.indeterminate,
    falhas: indicadores.failed,
    adiadas: indicadores.deferred,
    A: detalhe(A),
    B: detalhe(B),
  });
}

await limpar();
await db.transaction(async (trx) => {
  await trx.raw("TRUNCATE TABLE requests RESTART IDENTITY CASCADE");
});
const categoria = await db("categories").first("category_id");
if (!categoria) throw new Error("Categoria ausente");
const email = "temporal-r03@example.invalid";
await db("requesters")
  .insert({
    full_name: "Solicitante Temporal R03",
    corporate_email: email,
    area: "TI",
    department: "TI",
    manager_name: "Gestor",
  })
  .onConflict("corporate_email")
  .ignore();
const requester = await db("requesters").where({ corporate_email: email }).first("requester_id");
if (!requester) throw new Error("Solicitante não criado");
await inserir(requester.requester_id, categoria.category_id);

const base = duranteExpediente;
await ciclo("1-expediente-producao", base);
await ciclo("2-ciclo-consecutivo-sem-alteracao", base + 100);
await ciclo("3-reverificacao-sem-recomposicao", base + 600);

await db("sla_current_results")
  .where({ request_id: A })
  .update({ valid_until: new Date(base + 700) });
await ciclo("4-travessia-de-validade", base + 800);

await db("sla_pauses").insert({
  pause_id: crypto.randomUUID(),
  request_id: A,
  reason: "requester",
  justification: "cenário temporal",
  dependency_description: "documentação",
  started_at: new Date(base + 500),
  ended_at: null,
  created_at: new Date(base + 500),
});
await ciclo("5-suspensao", base + 1400);

await db("sla_pauses")
  .where({ request_id: A })
  .update({ ended_at: new Date(base + 1500) });
await ciclo("6-retomada", base + 2000);

await ciclo("7-fora-do-expediente", foraDoExpediente);
await ciclo("8-fora-do-expediente-reverificacao", foraDoExpediente + 600);

console.log(
  JSON.stringify(
    {
      instantes: {
        duranteExpediente,
        foraDoExpediente,
        duranteIso: new Date(duranteExpediente).toISOString(),
        foraIso: new Date(foraDoExpediente).toISOString(),
      },
      passos,
      resumo: {
        controleBNaoRecomposto: passos
          .filter((p) =>
            [
              "2-ciclo-consecutivo-sem-alteracao",
              "3-reverificacao-sem-recomposicao",
              "4-travessia-de-validade",
              "5-suspensao",
              "6-retomada",
              "8-fora-do-expediente-reverificacao",
            ].includes(p.rotulo as string),
          )
          .every((p) => (p.B as { chamadasAvaliador: number }).chamadasAvaliador === 0),
        semRecalculoSemMudanca: passos
          .filter((p) =>
            [
              "2-ciclo-consecutivo-sem-alteracao",
              "3-reverificacao-sem-recomposicao",
              "8-fora-do-expediente-reverificacao",
            ].includes(p.rotulo as string),
          )
          .every(
            (p) =>
              (p.A as { chamadasAvaliador: number }).chamadasAvaliador === 0 &&
              (p.B as { chamadasAvaliador: number }).chamadasAvaliador === 0,
          ),
        ARecompostaQuandoNecessario: passos
          .filter((p) =>
            ["4-travessia-de-validade", "5-suspensao", "6-retomada"].includes(p.rotulo as string),
          )
          .every((p) => (p.A as { chamadasAvaliador: number }).chamadasAvaliador === 1),
        RecomposicaoAposGrandeIntervalo: passos
          .filter((p) => p.rotulo === "7-fora-do-expediente")
          .every(
            (p) =>
              (p.A as { chamadasAvaliador: number }).chamadasAvaliador === 1 &&
              (p.B as { chamadasAvaliador: number }).chamadasAvaliador === 1,
          ),
      },
    },
    null,
    2,
  ),
);
await db.destroy();
