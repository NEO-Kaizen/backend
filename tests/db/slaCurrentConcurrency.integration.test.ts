import { afterAll, beforeAll, expect, it } from "vitest";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";
import {
  captureValidityWitness,
  saveCurrentResult,
} from "../../src/modules/sla/slaCurrentResult.repository.ts";
import {
  demandCurrentUpdate,
  recordCurrentOutcome,
} from "../../src/modules/sla/slaCurrentProgress.repository.ts";

let requester: string;
let categoria: number;
let sequencia = 0;

beforeAll(async () => {
  await resetTestDb();
  const [r] = await testDb("requesters")
    .insert({
      full_name: "Solicitante Concorrência",
      corporate_email: "concorrencia@example.invalid",
      area: "TI",
      department: "TI",
      manager_name: "Gestor",
    })
    .returning("requester_id");
  const c = await testDb("categories").first("category_id");
  if (!r || !c) throw new Error("Referência ausente");
  requester = r.requester_id;
  categoria = c.category_id;
});

afterAll(async () => {
  await closeTestDb();
});

async function solicitar(protocolo: string, requestId: number) {
  await testDb("requests").insert({
    request_id: requestId,
    protocol: protocolo,
    requester_id: requester,
    category_id: categoria,
    status_id: 1,
    priority_id: 1,
    title: "Concorrência",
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
    created_at: new Date(Date.now() - 1000),
  });
  return requestId;
}

it("confirmação tardia de auditoria altera o testemunho", async () => {
  const protocolo = "CONC-AUD-" + ++sequencia;
  const requestId = await solicitar(protocolo, 992001);
  const antes = await captureValidityWitness(testDb, requestId);

  let liberar!: () => void;
  const espera = new Promise<void>((resolve) => {
    liberar = resolve;
  });
  let inseriu!: () => void;
  const inserido = new Promise<void>((resolve) => {
    inseriu = resolve;
  });
  const tardia = testDb.transaction(async (trx) => {
    await trx("audit_history").insert({
      entity_type: "request",
      entity_id: protocolo,
      action_type: "request.update",
      user_id: null,
      occurred_at: new Date(),
    });
    inseriu();
    await espera;
  });
  await inserido;
  await testDb("audit_history").insert({
    entity_type: "request",
    entity_id: protocolo,
    action_type: "request.update",
    user_id: null,
    occurred_at: new Date(),
  });
  const durante = await captureValidityWitness(testDb, requestId);
  liberar();
  await tardia;
  const depois = await captureValidityWitness(testDb, requestId);

  expect((durante.audit as { count: number }).count).toBe(1);
  expect((depois.audit as { count: number }).count).toBe(2);
  expect(depois).not.toEqual(durante);
  expect(depois).not.toEqual(antes);
});

it("alteração que não muda os máximos de pausa ainda altera o testemunho", async () => {
  const protocolo = "CONC-PAUSA-" + ++sequencia;
  const requestId = await solicitar(protocolo, 992002);
  const p1 = crypto.randomUUID();
  const p2 = crypto.randomUUID();
  await testDb("sla_pauses").insert([
    {
      pause_id: p1,
      request_id: requestId,
      reason: "requester",
      justification: "1",
      dependency_description: "d",
      started_at: new Date(1),
      ended_at: new Date(10),
      created_at: new Date(1),
    },
    {
      pause_id: p2,
      request_id: requestId,
      reason: "requester",
      justification: "2",
      dependency_description: "d",
      started_at: new Date(2),
      ended_at: new Date(20),
      created_at: new Date(2),
    },
  ]);
  const antes = await captureValidityWitness(testDb, requestId);
  await testDb("sla_pauses")
    .where({ pause_id: p1 })
    .update({ ended_at: new Date(15) });
  const depois = await captureValidityWitness(testDb, requestId);
  expect(depois).not.toEqual(antes);
});

it("demanda no mesmo timestamp é distinguida pela geração", async () => {
  const protocolo = "CONC-DEM-" + ++sequencia;
  const requestId = await solicitar(protocolo, 992003);
  const agora = Date.now();
  await demandCurrentUpdate(testDb, { now: agora, requestIds: [requestId] });
  const g1 = String(
    (
      await testDb("sla_current_producer_progress")
        .where({ request_id: requestId })
        .first("demand_generation")
    )?.demand_generation,
  );
  await demandCurrentUpdate(testDb, { now: agora, requestIds: [requestId] });
  const linha = await testDb("sla_current_producer_progress")
    .where({ request_id: requestId })
    .first("demand_generation", "requested_at");
  const g2 = String(linha.demand_generation);
  expect(g2).not.toBe(g1);

  await recordCurrentOutcome(testDb, {
    requestId,
    now: agora,
    outcome: "reused",
    verificationIntervalMs: 1000,
    failureBaseMs: 1000,
    failureMaxMs: 1000,
    demandGeneration: g1,
  });
  expect(
    (
      await testDb("sla_current_producer_progress")
        .where({ request_id: requestId })
        .first("requested_at")
    )?.requested_at,
  ).not.toBeNull();

  await recordCurrentOutcome(testDb, {
    requestId,
    now: agora,
    outcome: "reused",
    verificationIntervalMs: 1000,
    failureBaseMs: 1000,
    failureMaxMs: 1000,
    demandGeneration: g2,
  });
  expect(
    (
      await testDb("sla_current_producer_progress")
        .where({ request_id: requestId })
        .first("requested_at")
    )?.requested_at,
  ).toBeNull();
});

it("gravação com testemunho anterior à suspensão é rejeitada", async () => {
  const protocolo = "CONC-SAVE-" + ++sequencia;
  const requestId = await solicitar(protocolo, 992004);
  const witness = await captureValidityWitness(testDb, requestId);
  await testDb("sla_pauses").insert({
    pause_id: crypto.randomUUID(),
    request_id: requestId,
    reason: "requester",
    justification: "concorrente",
    dependency_description: "d",
    started_at: new Date(Date.now() - 100),
    ended_at: null,
    created_at: new Date(Date.now() - 100),
  });
  const salvo = await saveCurrentResult(testDb, {
    requestId,
    executionRef: "exec-conc",
    knowledgeState: "determinado",
    publicavel: true,
    classification: "em-curso",
    corte: Date.now(),
    evaluatedAt: Date.now(),
    validUntil: Date.now() + 60_000,
    witness,
  });
  expect(salvo).toMatchObject({ ok: false, motivo: "stale-witness", requiresUpdate: true });
});

it("execução que deixou de ser aplicável não é gravada", async () => {
  const protocolo = "CONC-EXEC-" + ++sequencia;
  const requestId = await solicitar(protocolo, 992005);
  const witness = await captureValidityWitness(testDb, requestId);
  await testDb("requests")
    .where({ request_id: requestId })
    .update({ reopen_ref: crypto.randomUUID(), last_reopened_at: new Date() });
  const salvo = await saveCurrentResult(testDb, {
    requestId,
    executionRef: "exec-antes-da-reabertura",
    knowledgeState: "determinado",
    publicavel: true,
    classification: "em-curso",
    corte: Date.now(),
    evaluatedAt: Date.now(),
    validUntil: Date.now() + 60_000,
    witness,
  });
  expect(salvo).toMatchObject({ ok: false, motivo: "stale-witness", requiresUpdate: true });
});

it("mantém um único resultado por execução e permite execuções distintas", async () => {
  const protocolo = "CONC-UNI-" + ++sequencia;
  const requestId = await solicitar(protocolo, 992006);
  const witness = await captureValidityWitness(testDb, requestId);
  const agora = Date.now();
  const comum = {
    requestId,
    knowledgeState: "determinado" as const,
    publicavel: true,
    classification: "em-curso",
    evaluatedAt: agora,
    validUntil: agora + 60_000,
    witness,
  };
  expect(
    (await saveCurrentResult(testDb, { ...comum, executionRef: "exec-1", corte: agora })).ok,
  ).toBe(true);
  expect(
    (await saveCurrentResult(testDb, { ...comum, executionRef: "exec-2", corte: agora + 1 })).ok,
  ).toBe(true);
  expect(await testDb("sla_current_results").where({ request_id: requestId })).toHaveLength(2);
  expect(
    (await saveCurrentResult(testDb, { ...comum, executionRef: "exec-1", corte: agora + 2 })).ok,
  ).toBe(true);
  expect(await testDb("sla_current_results").where({ request_id: requestId })).toHaveLength(2);
});
