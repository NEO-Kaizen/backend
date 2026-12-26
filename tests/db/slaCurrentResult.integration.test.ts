import { afterAll, beforeAll, expect, it } from "vitest";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";
import {
  captureValidityWitness,
  lookupCurrentResult,
  saveCurrentResult,
} from "../../src/modules/sla/slaCurrentResult.repository.ts";
import { processCurrentBatch } from "../../src/modules/sla/slaCurrentProducer.ts";

const protocolo = "CORRENTE-0001";
let requestId: number;
let policyVersionId: number | null = null;

beforeAll(async () => {
  await resetTestDb();
  await testDb("sla_current_results").del();
  const [requester] = await testDb("requesters")
    .insert({
      full_name: "Solicitante Corrente",
      corporate_email: "corrente@example.invalid",
      area: "TI",
      department: "TI",
      manager_name: "Gestor",
    })
    .returning("requester_id");
  const categoria = await testDb("categories").first("category_id");
  if (!requester || !categoria) throw new Error("Referência de teste ausente");
  const [request] = await testDb("requests")
    .insert({
      request_id: 991001,
      protocol: protocolo,
      requester_id: requester.requester_id,
      category_id: categoria.category_id,
      status_id: 1,
      priority_id: 1,
      title: "Corrente",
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
    })
    .returning(["request_id"]);
  if (!request) throw new Error("Solicitação não criada");
  requestId = Number(request.request_id);
  const policy = await testDb("sla_policy_versions")
    .where({ state: "active" })
    .first("policy_version_id");
  policyVersionId = policy ? Number(policy.policy_version_id) : null;
});

afterAll(async () => {
  await testDb("requests").where({ request_id: requestId }).del();
  await closeTestDb();
});

it("persiste, recupera, reutiliza e invalida sem compor ou avaliar", async () => {
  const now = Date.now();
  const witness = await captureValidityWitness(testDb, requestId);
  const salvo = await saveCurrentResult(testDb, {
    requestId,
    executionRef: "exec-1",
    policyVersionId: policyVersionId ?? undefined,
    priorityId: 1,
    classification: "em-curso",
    knowledgeState: "determinado",
    publicavel: true,
    targetMs: 100,
    consumedMs: 10,
    balanceMs: 90,
    percentual: 10,
    corte: now - 1000,
    evaluatedAt: now - 1000,
    validUntil: now + 60_000,
    witness,
    reasons: [],
    provenance: { origem: "teste" },
  });
  expect(salvo.ok).toBe(true);

  expect(
    await lookupCurrentResult(testDb, { requestId, executionRef: "exec-1", now }),
  ).toMatchObject({
    condition: "valid-determined",
    result: { classification: "em-curso" },
  });
  // Nova cardinalidade: uma linha por solicitação; consultar outra execução não localiza.
  expect(await lookupCurrentResult(testDb, { requestId, executionRef: "exec-outra", now })).toEqual(
    {
      condition: "missing",
    },
  );

  const prioridade = await testDb("priorities").whereNot({ priority_id: 1 }).first("priority_id");
  await testDb("requests")
    .where({ request_id: requestId })
    .update({ priority_id: prioridade.priority_id });
  const invalido = await lookupCurrentResult(testDb, { requestId, executionRef: "exec-1", now });
  expect(invalido).toMatchObject({ condition: "invalid", changed: ["request"] });

  await testDb("requests").where({ request_id: requestId }).update({ priority_id: 1 });
  await testDb("sla_current_results")
    .where({ request_id: requestId })
    .update({ valid_until: new Date(now - 1) });
  expect(
    await lookupCurrentResult(testDb, { requestId, executionRef: "exec-1", now }),
  ).toMatchObject({
    condition: "expired",
  });

  const witness2 = await captureValidityWitness(testDb, requestId);
  const indeterminado = await saveCurrentResult(testDb, {
    requestId,
    executionRef: "exec-1",
    policyVersionId: policyVersionId ?? undefined,
    knowledgeState: "insuficiente",
    publicavel: false,
    corte: now + 1000,
    evaluatedAt: now + 1000,
    validUntil: now + 120_000,
    witness: witness2,
    reasons: ["histórico insuficiente"],
  });
  expect(indeterminado.ok).toBe(true);
  expect(
    await lookupCurrentResult(testDb, { requestId, executionRef: "exec-1", now }),
  ).toMatchObject({
    condition: "valid-indeterminate",
  });

  const antigo = await saveCurrentResult(testDb, {
    requestId,
    executionRef: "exec-1",
    policyVersionId: policyVersionId ?? undefined,
    knowledgeState: "determinado",
    publicavel: true,
    classification: "em-curso",
    corte: now,
    evaluatedAt: now,
    validUntil: now + 60_000,
    witness: witness2,
  });
  expect(antigo).toMatchObject({ ok: false, motivo: "not-newer", requiresUpdate: true });

  await testDb("requests").where({ request_id: requestId }).update({ priority_id: 2 });
  const stale = await saveCurrentResult(testDb, {
    requestId,
    executionRef: "exec-1",
    policyVersionId: policyVersionId ?? undefined,
    knowledgeState: "determinado",
    publicavel: true,
    classification: "em-curso",
    corte: now + 2000,
    evaluatedAt: now + 2000,
    validUntil: now + 120_000,
    witness: witness2,
  });
  expect(stale).toMatchObject({ ok: false, motivo: "stale-witness", requiresUpdate: true });

  const witness3 = await captureValidityWitness(testDb, requestId);
  const comum = {
    requestId,
    executionRef: "exec-1",
    policyVersionId: policyVersionId ?? undefined,
    knowledgeState: "determinado" as const,
    publicavel: true,
    classification: "em-curso",
    corte: now + 5000,
    evaluatedAt: now + 5000,
    validUntil: now + 120_000,
    witness: witness3,
  };
  const concorrentes = await Promise.all([
    saveCurrentResult(testDb, comum),
    saveCurrentResult(testDb, comum),
  ]);
  expect(concorrentes.filter((x) => x.ok)).toHaveLength(1);
  expect(await testDb("sla_current_results").where({ request_id: requestId })).toHaveLength(1);

  const reuso = await processCurrentBatch(testDb, {
    now: now + 6000,
    limit: 10,
    evaluate: async () => {
      throw new Error("não deveria avaliar resultado válido");
    },
  });
  expect(reuso).toMatchObject({ checked: 1, reused: 1, produced: 0, failed: 0 });

  // Devolve a prioridade e invalida explicitamente o testemunho; a rotação já
  // agendou a próxima verificação, então o ciclo seguinte ocorre depois dela.
  await testDb("requests")
    .where({ request_id: requestId })
    .update({ priority_id: 1, updated_at: new Date() });
  const produzido = await processCurrentBatch(testDb, {
    now: now + 40_000,
    limit: 10,
    evaluate: async () => ({
      requestId,
      executionRef: "exec-1",
      knowledgeState: "determinado" as const,
      publicavel: true,
      classification: "em-curso",
      corte: now + 41_000,
      evaluatedAt: now + 41_000,
      validUntil: now + 120_000,
      witness: await captureValidityWitness(testDb, requestId),
      reasons: [],
    }),
  });
  expect(produzido).toMatchObject({ checked: 1, reused: 0, produced: 1, rejected: 0, failed: 0 });

  await testDb("requests")
    .where({ request_id: requestId })
    .update({ reopen_ref: crypto.randomUUID(), last_reopened_at: new Date(now + 10_000) });
  const aposReabertura = await lookupCurrentResult(testDb, {
    requestId,
    executionRef: "exec-1",
    now,
  });
  expect(aposReabertura).toMatchObject({ condition: "invalid", changed: ["request"] });
});
