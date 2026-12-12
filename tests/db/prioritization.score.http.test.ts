import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createPrioritizationFixture } from "../helpers/prioritizationFixture.ts";
import { expectErrorEnvelope, startTestServer, type TestServer } from "../helpers/http.ts";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});
beforeEach(resetTestDb);
afterAll(async () => {
  await server.close();
  await closeTestDb();
});

const scorePath = (protocol: string) => `/prioritization/${protocol}/score`;

const NOTES = {
  impacto_operacional: 3,
  risco_operacional: 3,
  urgencia: 3,
  volumetria: 3,
  esforco_manual: 3,
  impacto_cliente: 3,
  prazo_regulatorio: 3,
  areas_impactadas: 3,
  alinhamento_estrategico: 3,
  complexidade_estimada: 3,
};

it("aceita justificativa de 1.000 caracteres e grava no note do prioritization.evaluate", async () => {
  const custodiedRequest = await createPrioritizationFixture(server.baseUrl);
  const justification = "justificativa da avaliação ".repeat(40).slice(0, 1_000);
  expect(justification).toHaveLength(1_000);

  const response = await custodiedRequest.client.put(scorePath(custodiedRequest.protocol), {
    notes: NOTES,
    justification,
  });

  expect(response.status).toBe(200);
  expect(
    await testDb("prioritization_evaluations").where({ protocol: custodiedRequest.protocol }),
  ).toHaveLength(1);

  const events = await testDb("audit_history").where({
    entity_type: "prioritization",
    entity_id: custodiedRequest.protocol,
    action_type: "prioritization.evaluate",
  });
  expect(events).toHaveLength(1);
  expect(events[0]?.note).toBe(justification);
  expect(events[0]?.note).toHaveLength(1_000);

  // `audit_history.note` é TEXT (migration 202609100009), sem teto de tamanho:
  // é o suporte físico para o limite de 1.000 sem migration.
  const noteColumn = await testDb("information_schema.columns")
    .where({ table_name: "audit_history", column_name: "note" })
    .first("data_type", "character_maximum_length");
  expect(noteColumn?.data_type).toBe("text");
  expect(noteColumn?.character_maximum_length).toBeNull();
});

it("recusa justificativa acima de 1.000 caracteres com 400 sem gravar avaliação", async () => {
  const custodiedRequest = await createPrioritizationFixture(server.baseUrl);

  const response = await custodiedRequest.client.put(scorePath(custodiedRequest.protocol), {
    notes: NOTES,
    justification: "a".repeat(1_001),
  });

  expect(response.status).toBe(400);
  expectErrorEnvelope(response, { statusCode: 400 });
  expect(
    await testDb("prioritization_evaluations").where({ protocol: custodiedRequest.protocol }),
  ).toHaveLength(0);
  expect(
    await testDb("audit_history").where({
      entity_type: "prioritization",
      entity_id: custodiedRequest.protocol,
      action_type: "prioritization.evaluate",
    }),
  ).toHaveLength(0);
});
