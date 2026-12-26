import { afterAll, beforeAll, expect, it } from "vitest";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";
import {
  demandCurrentUpdate,
  recordCurrentOutcome,
  selectDueRequests,
} from "../../src/modules/sla/slaCurrentProgress.repository.ts";
import {
  captureValidityWitness,
  saveCurrentResult,
} from "../../src/modules/sla/slaCurrentResult.repository.ts";
import { insertVersion } from "../../src/modules/sla/sla.repository.ts";

const A = 991003;
const B = 991004;
const agora = Date.now();

beforeAll(async () => {
  await resetTestDb();
  const [requester] = await testDb("requesters")
    .insert({
      full_name: "Solicitante Demanda",
      corporate_email: "demanda@example.invalid",
      area: "TI",
      department: "TI",
      manager_name: "Gestor",
    })
    .returning("requester_id");
  const categoria = await testDb("categories").first("category_id");
  if (!requester || !categoria) throw new Error("Referência de teste ausente");
  for (const id of [A, B])
    await testDb("requests").insert({
      request_id: id,
      protocol: "DEMANDA-" + id,
      requester_id: requester.requester_id,
      category_id: categoria.category_id,
      status_id: 1,
      priority_id: 1,
      title: "Demanda",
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
      created_at: new Date(agora - 1000),
    });
});

afterAll(async () => {
  await testDb("requests").whereIn("request_id", [A, B]).del();
  await closeTestDb();
});

const desfecho = (demandGeneration: string) =>
  recordCurrentOutcome(testDb, {
    requestId: A,
    now: agora,
    outcome: "reused",
    verificationIntervalMs: 30_000,
    failureBaseMs: 30_000,
    failureMaxMs: 300_000,
    demandGeneration,
  });

it("antecipa elegibilidade futura e consolida demandas sucessivas", async () => {
  await recordCurrentOutcome(testDb, {
    requestId: A,
    now: agora,
    outcome: "failed",
    verificationIntervalMs: 30_000,
    failureBaseMs: 60_000,
    failureMaxMs: 60_000,
    error: "controlada",
  });
  expect(
    (await selectDueRequests(testDb, { now: agora + 1, limit: 10 })).selected.map(
      (x) => x.requestId,
    ),
  ).not.toContain(A);

  await demandCurrentUpdate(testDb, { now: agora + 2, requestIds: [A] });
  await demandCurrentUpdate(testDb, { now: agora + 3, requestIds: [A] });
  const selecionada = (
    await selectDueRequests(testDb, { now: agora + 4, limit: 10 })
  ).selected.find((x) => x.requestId === A);
  expect(selecionada?.requestedAt).toBe(agora + 3);
});

it("reverte a demanda junto com a transação de negócio", async () => {
  const antes = await testDb("sla_current_producer_progress")
    .where({ request_id: A })
    .first("requested_at");
  await expect(
    testDb.transaction(async (trx) => {
      await demandCurrentUpdate(trx, { now: agora + 100, requestIds: [A] });
      throw new Error("rollback");
    }),
  ).rejects.toThrow("rollback");
  expect(
    (await testDb("sla_current_producer_progress").where({ request_id: A }).first("requested_at"))
      ?.requested_at,
  ).toEqual(antes?.requested_at);
});

it("não perde demanda chegada durante o processamento", async () => {
  const capturada = String(
    (
      await testDb("sla_current_producer_progress")
        .where({ request_id: A })
        .first("demand_generation")
    )?.demand_generation,
  );
  await desfecho(capturada);
  expect(
    (await testDb("sla_current_producer_progress").where({ request_id: A }).first("requested_at"))
      ?.requested_at,
  ).toBeNull();

  await demandCurrentUpdate(testDb, { now: agora + 200, requestIds: [A] });
  const renovada = String(
    (
      await testDb("sla_current_producer_progress")
        .where({ request_id: A })
        .first("demand_generation")
    )?.demand_generation,
  );
  expect(renovada).not.toBe(capturada);
  await desfecho(capturada);
  expect(
    (await testDb("sla_current_producer_progress").where({ request_id: A }).first("requested_at"))
      ?.requested_at,
  ).not.toBeNull();

  await desfecho(renovada);
  expect(
    (await testDb("sla_current_producer_progress").where({ request_id: A }).first("requested_at"))
      ?.requested_at,
  ).toBeNull();
});

it("evento coletivo alcança apenas versões afetadas", async () => {
  const ativa = Number(
    (await testDb("sla_policy_versions").where({ state: "active" }).first("policy_version_id"))
      ?.policy_version_id,
  );
  const outra = await testDb.transaction((trx) =>
    insertVersion(trx, { versionNumber: 9999, justification: "teste", createdBy: "teste" }),
  );
  for (const [requestId, policyVersionId] of [
    [A, ativa],
    [B, Number(outra.policy_version_id)],
  ] as const) {
    const witness = await captureValidityWitness(testDb, requestId);
    expect(
      (
        await saveCurrentResult(testDb, {
          requestId,
          executionRef: "exec-" + requestId,
          policyVersionId,
          knowledgeState: "determinado",
          publicavel: true,
          classification: "em-curso",
          corte: agora - 100,
          evaluatedAt: agora - 100,
          validUntil: agora + 60_000,
          witness,
        })
      ).ok,
    ).toBe(true);
  }
  await testDb("sla_current_producer_progress").whereIn("request_id", [A, B]).del();

  await demandCurrentUpdate(testDb, { now: agora + 300, policyVersionIds: [ativa] });
  const linhas = await testDb("sla_current_producer_progress")
    .whereIn("request_id", [A, B])
    .orderBy("request_id")
    .select("request_id", "requested_at");
  expect(linhas).toMatchObject([{ request_id: String(A) }]);
});
