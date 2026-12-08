import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { makeRequestPayload } from "../helpers/factories.ts";
import {
  expectErrorEnvelope,
  startTestServer,
  TestClient,
  type TestServer,
} from "../helpers/http.ts";
import {
  closeTestDb,
  DEFAULT_TEST_PASSWORD,
  insertProfessional,
  insertUser,
  resetTestDb,
  testDb,
} from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");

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

async function login(email: string): Promise<TestClient> {
  const client = new TestClient(server.baseUrl);
  const response = await client.post("/auth/login", {
    email,
    password: DEFAULT_TEST_PASSWORD,
  });
  expect(response.status).toBe(200);
  return client;
}

/** Solicitação sob Custódia do analista, que também é quem avalia. */
async function fixture() {
  const requester = await insertUser({
    profileName: "solicitante",
    email: "titular@example.invalid",
  });
  const analyst = await insertUser({
    profileName: "analista",
    email: "analista@example.invalid",
  });
  const professionalId = await insertProfessional(analyst.user_id);
  const { protocol } = await registerRequest(makeRequestPayload(), [], requester.user_id);
  await testDb("requests").where({ protocol }).update({ professional_id: professionalId });

  const criterionIds: string[] = await testDb("criteria")
    .where({ active: true })
    .pluck("criterion_id");
  const notes = Object.fromEntries(criterionIds.map((id) => [id, 3]));

  return { protocol, notes, client: await login(analyst.email) };
}

const evaluationEvents = (protocol: string) =>
  testDb("audit_history").where({
    entity_type: "prioritization",
    entity_id: protocol,
    action_type: "prioritization.evaluate",
  });

it("aceita justificativa de 1.000 caracteres, persiste e grava no note do evento", async () => {
  const f = await fixture();
  const justification = "a".repeat(1_000);

  const response = await f.client.put(scorePath(f.protocol), {
    notes: f.notes,
    justification,
  });

  expect(response.status).toBe(200);
  expect(response.body).toMatchObject({ protocol: f.protocol, score: 30 });

  const evaluation = await testDb("prioritization_evaluations")
    .where({ protocol: f.protocol })
    .first();
  expect(evaluation).toMatchObject({ protocol: f.protocol });
  expect(Number(evaluation?.score)).toBe(30);

  const event = await evaluationEvents(f.protocol).first("note");
  expect(event?.note).toBe(justification);
});

it("recusa justificativa de 1.001 caracteres com 400 e não grava nada", async () => {
  const f = await fixture();

  const response = await f.client.put(scorePath(f.protocol), {
    notes: f.notes,
    justification: "a".repeat(1_001),
  });

  expect(response.status).toBe(400);
  expectErrorEnvelope(response, { statusCode: 400, message: /justification.*1\.000/ });
  expect(await testDb("prioritization_evaluations").where({ protocol: f.protocol })).toHaveLength(
    0,
  );
  expect(await evaluationEvents(f.protocol)).toHaveLength(0);
});
