import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { STATUS_IDS } from "../../src/shared/types/status.ts";
import { makeRequestPayload } from "../helpers/factories.ts";
import {
  expectErrorEnvelope,
  startTestServer,
  TestClient,
  type HttpResult,
  type TestServer,
} from "../helpers/http.ts";
import {
  closeTestDb,
  DEFAULT_TEST_PASSWORD,
  failAuditWrites,
  insertAdmin,
  insertUser,
  resetTestDb,
  restoreAuditWrites,
  testDb,
  updateRequestStatusForTest,
} from "../helpers/testDb.ts";
import { SYSTEM_RESUME_NOTE } from "../../src/modules/sla/slaPause.repository.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");

const SNAPSHOT_STATUS_ID = 12; // "Backlog": ativo, não core, não terminal.
const SNAPSHOT_STATUS_NAME = "Backlog";

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});
beforeEach(async () => {
  await resetTestDb();
  // `statuses` é dado de referência e não entra no TRUNCATE; o teste de
  // snapshot renomeia este Status, então o baseline é restaurado a cada teste.
  await testDb("statuses")
    .where({ status_id: SNAPSHOT_STATUS_ID })
    .update({ name: SNAPSHOT_STATUS_NAME });
});
afterAll(async () => {
  await server.close();
  await closeTestDb();
});

async function login(email: string): Promise<TestClient> {
  const client = new TestClient(server.baseUrl);
  expect(
    (await client.post("/auth/login", { email, password: DEFAULT_TEST_PASSWORD })).status,
  ).toBe(200);
  return client;
}

const slaPath = (protocol: string) => `/requests/${protocol}/sla`;
const pausePath = (protocol: string) => `${slaPath(protocol)}/pause`;
const resumePath = (protocol: string) => `${slaPath(protocol)}/resume`;

async function createRequest(): Promise<{ protocol: string; requesterUserId: number }> {
  const requester = await insertUser({
    profileName: "solicitante",
    email: "solicitante.sla@example.invalid",
  });
  const payload = makeRequestPayload();
  payload.requester.fullName = requester.full_name;
  payload.requester.corporateEmail = requester.email;
  const { protocol } = await registerRequest(payload, [], requester.user_id);
  return { protocol, requesterUserId: requester.user_id };
}

async function createAnalyst(suffix = "a") {
  const analyst = await insertUser({
    profileName: "analista",
    email: `analista.sla.${suffix}@example.invalid`,
  });
  const [professional] = await testDb("details_professional")
    .insert({
      user_id: analyst.user_id,
      job_title: "Analista",
      status: "active",
      capacity: 5,
    })
    .returning("professional_id");

  return {
    user: analyst,
    professionalId: professional.professional_id as string,
    client: await login(analyst.email),
  };
}

const pausePayload = {
  reason: "third_party" as const,
  justification: "Aguardando retorno do fornecedor",
  dependencyDescription: "Fornecedor precisa confirmar o prazo de entrega do insumo",
  supplierName: "Fornecedor X",
  externalProtocol: "OS-123",
};

function expectError(response: HttpResult, statusCode: number, details: object = {}) {
  expect(response.status).toBe(statusCode);
  expectErrorEnvelope(response, { statusCode, message: /.+/ });
  expect(response.body).toMatchObject(details);
}

describe("HTTP real — pausa e retomada de SLA", () => {
  it("percorre GET ativo → pause → GET pausado → resume → GET ativo", async () => {
    const { protocol } = await createRequest();
    await updateRequestStatusForTest(protocol, SNAPSHOT_STATUS_ID);
    const admin = await login((await insertAdmin()).email);

    const initial = await admin.get<Record<string, unknown>>(slaPath(protocol));
    expect(initial.status).toBe(200);
    expect(initial.body).toMatchObject({
      protocol,
      isPaused: false,
      currentPause: null,
      history: [],
      totalPausedMinutes: 0,
    });

    const paused = await admin.post<Record<string, unknown>>(pausePath(protocol), pausePayload);
    expect(paused.status).toBe(200);
    expect(paused.body).toMatchObject({
      protocol,
      isPaused: true,
      currentPause: {
        reason: "third_party",
        justification: pausePayload.justification,
        dependencyDescription: pausePayload.dependencyDescription,
        supplierName: "Fornecedor X",
        externalProtocol: "OS-123",
        statusAtPause: { statusId: SNAPSHOT_STATUS_ID, name: SNAPSHOT_STATUS_NAME },
      },
      history: [],
    });
    expect(paused.body.totalPausedMinutes).toBe(0);

    const stillPaused = await admin.get<Record<string, unknown>>(slaPath(protocol));
    expect(stillPaused.status).toBe(200);
    expect(stillPaused.body).toMatchObject({ isPaused: true });

    const resumed = await admin.post<Record<string, unknown>>(resumePath(protocol), {
      resumeNote: "Fornecedor respondeu; resposta registrada no MAAT",
    });
    expect(resumed.status).toBe(200);
    expect(resumed.body).toMatchObject({
      isPaused: false,
      currentPause: null,
      history: [
        expect.objectContaining({
          reason: "third_party",
          supplierName: "Fornecedor X",
          externalProtocol: "OS-123",
          statusAtPause: { statusId: SNAPSHOT_STATUS_ID, name: SNAPSHOT_STATUS_NAME },
          resumeNote: "Fornecedor respondeu; resposta registrada no MAAT",
        }),
      ],
    });

    const after = await admin.get<Record<string, unknown>>(slaPath(protocol));
    expect(after.body).toMatchObject({ isPaused: false, history: [expect.anything()] });

    const row = await testDb("sla_pauses")
      .join("requests", "requests.request_id", "sla_pauses.request_id")
      .where("requests.protocol", protocol)
      .first();
    expect(row).toBeDefined();
    const audit = await testDb("audit_history")
      .where({ entity_type: "sla_pause", entity_id: protocol })
      .orderBy("audit_id", "asc");
    expect(audit.map((entry) => entry.action_type)).toEqual([
      "sla_pause.pause",
      "sla_pause.resume",
    ]);
    expect(audit[0]).toMatchObject({ user_id: expect.any(Number), change_origin: "admin" });
    expect(audit[1]).toMatchObject({ user_id: expect.any(Number), change_origin: "admin" });
  });

  it("preserva o snapshot do Status quando ele é renomeado depois da abertura", async () => {
    const { protocol } = await createRequest();
    await updateRequestStatusForTest(protocol, SNAPSHOT_STATUS_ID);
    const admin = await login((await insertAdmin()).email);

    expect((await admin.post(pausePath(protocol), pausePayload)).status).toBe(200);

    await testDb("statuses")
      .where({ status_id: SNAPSHOT_STATUS_ID })
      .update({ name: "Backlog renomeado" });

    const state = await admin.get<{
      currentPause: { statusAtPause: { statusId: number; name: string } };
    }>(slaPath(protocol));
    expect(state.status).toBe(200);
    expect(state.body.currentPause.statusAtPause).toEqual({
      statusId: SNAPSHOT_STATUS_ID,
      name: SNAPSHOT_STATUS_NAME,
    });

    const persisted = await testDb("sla_pauses")
      .join("requests", "requests.request_id", "sla_pauses.request_id")
      .where("requests.protocol", protocol)
      .first("status_id_at_pause", "status_name_at_pause");
    expect(persisted).toMatchObject({
      status_id_at_pause: SNAPSHOT_STATUS_ID,
      status_name_at_pause: SNAPSHOT_STATUS_NAME,
    });
  });

  it("recusa pausar duas vezes e retomar sem pausa", async () => {
    const { protocol } = await createRequest();
    const admin = await login((await insertAdmin()).email);

    expect((await admin.post(pausePath(protocol), pausePayload)).status).toBe(200);
    expectError(await admin.post(pausePath(protocol), pausePayload), 409, {
      code: "sla_already_paused",
    });
    expect((await admin.post(resumePath(protocol), {})).status).toBe(200);
    expectError(await admin.post(resumePath(protocol), {}), 409, { code: "sla_not_paused" });
  });

  it("exige custódia e devolve 404 uniforme para fora da linha", async () => {
    const { protocol } = await createRequest();
    const assigned = await createAnalyst("assigned");
    const outsider = await createAnalyst("outsider");
    await testDb("requests")
      .where({ protocol })
      .update({ professional_id: assigned.professionalId });

    const missing = await assigned.client.post(pausePath("MAAT-INEXISTENTE"), pausePayload);
    expectError(missing, 404);

    const outside = await outsider.client.post(pausePath(protocol), pausePayload);
    expectError(outside, 404);
    expect(outside.body).toEqual(missing.body);

    const inside = await assigned.client.get(slaPath(protocol));
    expect(inside.status).toBe(200);
    expect((await assigned.client.post(pausePath(protocol), pausePayload)).status).toBe(200);
  });

  it("fecha a pausa aberta ao entrar em Status terminal e audita como sistema", async () => {
    const { protocol } = await createRequest();
    await updateRequestStatusForTest(protocol, SNAPSHOT_STATUS_ID);
    const admin = await login((await insertAdmin()).email);

    expect((await admin.post(pausePath(protocol), pausePayload)).status).toBe(200);

    const transition = await admin.patch(`/requests/${protocol}/status`, {
      targetStatus: STATUS_IDS.completed,
      justification: "Concluir a solicitação",
      lastTechnicalMessage: "Solicitação concluída.",
    });
    expect(transition.status).toBe(200);

    const pause = await testDb("sla_pauses")
      .join("requests", "requests.request_id", "sla_pauses.request_id")
      .where("requests.protocol", protocol)
      .first("ended_at", "ended_by_user_id", "resume_note");
    expect(pause).toMatchObject({
      ended_at: expect.any(Date),
      ended_by_user_id: null,
      resume_note: SYSTEM_RESUME_NOTE,
    });

    const audit = await testDb("audit_history")
      .where({ entity_type: "sla_pause", entity_id: protocol })
      .orderBy("audit_id", "asc");
    const systemResume = audit.at(-1);
    expect(systemResume).toMatchObject({
      action_type: "sla_pause.resume",
      user_id: null,
      change_origin: "system",
      note: SYSTEM_RESUME_NOTE,
    });

    expectError(await admin.post(pausePath(protocol), pausePayload), 409, {
      code: "sla_request_closed",
    });
  });

  it("serializa pausas concorrentes: uma vence e a outra recebe 409", async () => {
    const { protocol } = await createRequest();
    const admin = await login((await insertAdmin()).email);

    const responses = await Promise.all([
      admin.post(pausePath(protocol), pausePayload),
      admin.post(pausePath(protocol), pausePayload),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);

    const pauses = await testDb("sla_pauses")
      .join("requests", "requests.request_id", "sla_pauses.request_id")
      .where("requests.protocol", protocol);
    expect(pauses).toHaveLength(1);
  });

  it("serializa retomadas concorrentes: uma vence e a outra recebe 409", async () => {
    const { protocol } = await createRequest();
    const admin = await login((await insertAdmin()).email);
    expect((await admin.post(pausePath(protocol), pausePayload)).status).toBe(200);

    const responses = await Promise.all([
      admin.post(resumePath(protocol), {}),
      admin.post(resumePath(protocol), {}),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
  });

  it("desfaz a pausa quando a auditoria falha", async () => {
    const { protocol } = await createRequest();
    const admin = await login((await insertAdmin()).email);

    await failAuditWrites();
    try {
      const response = await admin.post(pausePath(protocol), pausePayload);
      expect(response.status).toBeGreaterThanOrEqual(500);
    } finally {
      await restoreAuditWrites();
    }

    const pauses = await testDb("sla_pauses")
      .join("requests", "requests.request_id", "sla_pauses.request_id")
      .where("requests.protocol", protocol);
    expect(pauses).toHaveLength(0);
  });
});
