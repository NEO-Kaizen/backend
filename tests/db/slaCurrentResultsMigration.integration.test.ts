import { afterAll, beforeAll, expect, it } from "vitest";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";
// @ts-expect-error migration JS sem declaração de tipos
import * as migration from "../../migrations/20261220120000_sla_current_results_one_per_request.js";

let requester: string;
let categoria: number;
let migrated = true;

beforeAll(async () => {
  await resetTestDb();
  migrated = true;
  const [r] = await testDb("requesters")
    .insert({
      full_name: "Solicitante Migração",
      corporate_email: "migracao@example.invalid",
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
  // Garante que o schema termina no estado migrado, sem reaplicação indevida.
  if (!migrated) {
    await migration.up(testDb);
    migrated = true;
  }
  await closeTestDb();
});

async function solicitar(requestId: number) {
  await testDb("requests").insert({
    request_id: requestId,
    protocol: "MIG-" + requestId,
    requester_id: requester,
    category_id: categoria,
    status_id: 1,
    priority_id: 1,
    title: "Migração",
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
}

it("consolida pré-existentes por maior corte/desempate e impede duas linhas após up; down restaura estrutura", async () => {
  const requestId = 993001;
  await solicitar(requestId);

  // down restaura estrutura antiga (unicidade por request+execution), sem recuperar dados.
  await migration.down(testDb);
  migrated = false;

  const base = {
    request_id: requestId,
    knowledge_state: "determinado",
    publicavel: true,
    classification: "em-curso",
    target_ms: null,
    consumed_ms: null,
    balance_ms: null,
    percentual: null,
    valid_until: new Date(Date.now() + 60_000),
    witness: { k: "v" },
    reasons: JSON.stringify([]),
    provenance: JSON.stringify({}),
  };

  // Múltiplos resultados preexistentes para a mesma solicitação (estrutura antiga permite).
  await testDb("sla_current_results").insert([
    {
      ...base,
      current_id: "00000000-0000-0000-0000-000000000001",
      execution_ref: "exec-antiga",
      cycle_ref: "c1",
      corte: new Date(1000),
      evaluated_at: new Date(1000),
    },
    {
      ...base,
      current_id: "00000000-0000-0000-0000-000000000002",
      execution_ref: "exec-maior-corte",
      cycle_ref: "c2",
      corte: new Date(2000),
      evaluated_at: new Date(1500),
    },
    {
      // mesmo corte que o vencedor, evaluated_at maior perde? não: vencedor tem corte 2000.
      ...base,
      current_id: "00000000-0000-0000-0000-000000000003",
      execution_ref: "exec-desempate",
      cycle_ref: "c3",
      corte: new Date(1000),
      evaluated_at: new Date(3000), // maior evaluated_at, mas corte menor => não vence
    },
    {
      // empate de corte/evaluated_at: vence pelo current_id lexicograficamente maior
      ...base,
      current_id: "00000000-0000-0000-0000-000000000004",
      execution_ref: "exec-empate-menor",
      cycle_ref: "c4",
      corte: new Date(2000),
      evaluated_at: new Date(1500),
    },
    {
      ...base,
      current_id: "00000000-0000-0000-0000-000000000005",
      execution_ref: "exec-empate-maior-id",
      cycle_ref: "c5",
      corte: new Date(2000),
      evaluated_at: new Date(1500),
    },
  ]);
  expect(await testDb("sla_current_results").where({ request_id: requestId })).toHaveLength(5);

  // up consolida e aplica unicidade por request_id.
  await migration.up(testDb);
  migrated = true;

  const restantes = await testDb("sla_current_results").where({ request_id: requestId });
  expect(restantes).toHaveLength(1);
  // Maior corte = 2000; empate em corte+evaluated_at => maior current_id.
  expect(restantes[0]?.current_id).toBe("00000000-0000-0000-0000-000000000005");
  expect(restantes[0]?.execution_ref).toBe("exec-empate-maior-id");
  expect(new Date(restantes[0]!.corte as Date).getTime()).toBe(2000);
  expect(new Date(restantes[0]!.evaluated_at as Date).getTime()).toBe(1500);

  // Impossível persistir duas linhas para a mesma solicitação após migration.
  await expect(
    testDb("sla_current_results").insert({
      ...base,
      current_id: "00000000-0000-0000-0000-000000000099",
      execution_ref: "outra-exec",
      corte: new Date(3000),
      evaluated_at: new Date(3000),
    }),
  ).rejects.toThrow();

  // down restaura estrutura (permite novamente duas execuções diferentes) — sem recuperar eliminadas.
  await migration.down(testDb);
  migrated = false;
  await testDb("sla_current_results").insert({
    ...base,
    current_id: "00000000-0000-0000-0000-000000000098",
    execution_ref: "pos-down-a",
    corte: new Date(4000),
    evaluated_at: new Date(4000),
  });
  await testDb("sla_current_results").insert({
    ...base,
    current_id: "00000000-0000-0000-0000-000000000097",
    execution_ref: "pos-down-b",
    corte: new Date(5000),
    evaluated_at: new Date(5000),
  });
  expect(await testDb("sla_current_results").where({ request_id: requestId })).toHaveLength(3); // 1 remanescente + 2 novas
  // Não afirma recuperação dos registros eliminados; apenas estrutura restaurada.

  // Retorna ao estado migrado para não afetar outros testes/ambiente.
  await migration.up(testDb);
  migrated = true;
  const final = await testDb("sla_current_results").where({ request_id: requestId });
  expect(final).toHaveLength(1);
  expect(final[0]?.execution_ref).toBe("pos-down-b"); // maior corte entre os presentes
});
