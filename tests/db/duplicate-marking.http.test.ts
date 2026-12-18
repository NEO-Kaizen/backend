import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeRequestPayload } from "../helpers/factories.ts";
import {
  cleanupTestUploads,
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
  insertProfessional,
  insertUser,
  resetTestDb,
  restoreAuditWrites,
  testDb,
  updateRequestStatusForTest,
} from "../helpers/testDb.ts";
import { DUPLICATE_STATUS_ID, STATUS_IDS } from "../../src/shared/types/status.ts";
import { resetDuplicateIndex } from "../../src/modules/duplicates/indexLifecycle.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const DUPLICATE_BASELINE = {
  name: "Duplicada",
  description: "Solicitação duplicada de outra demanda",
  tone: "neutral",
  is_active: true,
  is_core: false,
  is_restricted: false,
  is_terminal: true,
  is_public: false,
  is_paused: false,
  triage_mode: "conclusion_only",
  mapping_mode: "none",
  is_duplicate_corpus_eligible: false,
};

const PUBLIC_IDENTITY_HEADER = "x-requester-identity";
const PUBLIC_IDENTITY = JSON.stringify({
  name: "Maria Solicitante",
  email: "maria@neo.com",
});

const TRIAGE_PAYLOAD = {
  adherentToScope: "Sim",
  adherentJustification: "",
  changeCategory: "Não",
  newCategory: "",
  preliminaryComplexity: "Baixa",
  perceivedRisks: "Baixos",
  suggestedResponsible: "",
  suggestedResponsibleJustification: "",
  exitStatus: 5,
  result: "Resultado da triagem",
  conclusionJustification: "Justificativa da triagem",
  lastTechnicalMessage: "Retorno ao solicitante",
};

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

async function restoreDuplicateStatusBaseline(): Promise<void> {
  const existing = await testDb("statuses")
    .where({ status_id: DUPLICATE_STATUS_ID })
    .first("status_id");

  if (!existing) {
    const max = await testDb("statuses")
      .max({ orderNumber: "order_number" })
      .first<{ orderNumber: number | string | null }>();
    await testDb("statuses").insert({
      status_id: DUPLICATE_STATUS_ID,
      order_number: Number(max?.orderNumber ?? 0) + 1,
      ...DUPLICATE_BASELINE,
      stage_id: null,
      next_stage_id: null,
      sla_mode: "none",
    });
    return;
  }

  await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).update(DUPLICATE_BASELINE);
}

beforeEach(async () => {
  await resetTestDb();
  resetDuplicateIndex();
  await restoreDuplicateStatusBaseline();
});

afterEach(async () => {
  await restoreDuplicateStatusBaseline();
});

afterAll(async () => {
  resetDuplicateIndex();
  await server.close();
  await cleanupTestUploads();
  await closeTestDb();
});

async function login(email: string): Promise<TestClient> {
  const client = new TestClient(server.baseUrl);
  const response = await client.post("/auth/login", {
    email,
    password: DEFAULT_TEST_PASSWORD,
  });
  expect(response.status).toBe(200);
  return client;
}

async function adminClient(): Promise<{
  admin: Awaited<ReturnType<typeof insertAdmin>>;
  client: TestClient;
}> {
  const admin = await insertAdmin();
  return { admin, client: await login(admin.email) };
}

async function createRequest(
  title = "Solicitação de teste",
  payloadOverrides?: (payload: ReturnType<typeof makeRequestPayload>) => void,
): Promise<{ protocol: string; requestId: string }> {
  const payload = makeRequestPayload();
  payload.demand.title = title;
  payloadOverrides?.(payload);

  const client = new TestClient(server.baseUrl);
  const form = new FormData();
  form.append("payload", JSON.stringify(payload));
  const response = await client.request<{ protocol: string }>("POST", "/requests", {
    rawBody: form,
  });
  expect(response.status).toBe(201);

  const row = await requestRow(response.body.protocol);
  return { protocol: response.body.protocol, requestId: row.request_id };
}

function requestRow(protocol: string) {
  return testDb("requests").where({ protocol }).first();
}

function markDuplicate(client: TestClient, duplicateProtocol: string, primaryProtocol: unknown) {
  return client.post<{ protocol: string; status: string; primaryProtocol: string }>(
    `/requests/${duplicateProtocol}/mark-duplicate`,
    { primaryProtocol },
  );
}

function expectError(response: HttpResult, statusCode: number, code?: string): void {
  expect(response.status).toBe(statusCode);
  expectErrorEnvelope(response, { statusCode, message: /.+/, ...(code ? { code } : {}) });
}

async function statusesPayloadForPortal() {
  const rows = await testDb("statuses").orderBy("order_number", "asc");
  return rows.map((row) => ({
    id: row.status_id,
    name: row.name,
    isCore: row.is_core,
    isPublic: row.is_public,
    isTerminal: row.is_terminal,
    triageMode: row.triage_mode,
    mappingMode: row.mapping_mode,
    isRestricted: row.is_restricted,
    tone: row.tone,
    isActive: row.is_active,
    isDuplicateCorpusEligible: row.is_duplicate_corpus_eligible,
  }));
}

describe("DB — POST /requests/:protocol/mark-duplicate (RF25)", () => {
  it("vincula, aplica o Status 19, audita, suprime a projeção RF16, fecha pausa e não notifica", async () => {
    const { admin, client: adminHttp } = await adminClient();
    const primary = await createRequest("Principal");
    const duplicate = await createRequest("Duplicada");

    await testDb("sla_pauses").insert({
      request_id: duplicate.requestId,
      reason: "third_party",
      justification: "Aguardando terceiro",
      dependency_description: "Fornecedor precisa responder",
      supplier_name: "Fornecedor",
      status_id_at_pause: STATUS_IDS.requestSent,
      status_name_at_pause: "Solicitação enviada",
    });

    const response = await markDuplicate(adminHttp, duplicate.protocol, primary.protocol);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      protocol: duplicate.protocol,
      status: "Duplicada",
      primaryProtocol: primary.protocol,
    });

    await expect(
      testDb("request_duplicates").where({ duplicate_request_id: duplicate.requestId }).first(),
    ).resolves.toMatchObject({
      duplicate_request_id: duplicate.requestId,
      primary_request_id: primary.requestId,
      created_by: admin.user_id,
    });

    const updated = await requestRow(duplicate.protocol);
    expect(updated).toMatchObject({
      status_id: DUPLICATE_STATUS_ID,
      updated_by: admin.email,
    });

    const audit = await testDb("audit_history")
      .where({
        entity_type: "request",
        entity_id: duplicate.protocol,
        action_type: "request.mark_duplicate",
      })
      .first();
    expect(audit).toMatchObject({
      previous_value: "Solicitação enviada",
      new_value: JSON.stringify({
        status: "Duplicada",
        primaryProtocol: primary.protocol,
      }),
      note: null,
      user_id: admin.user_id,
      change_origin: "admin",
      status_id: DUPLICATE_STATUS_ID,
      previous_status_id: STATUS_IDS.requestSent,
      transaction_id: expect.any(String),
    });

    const projection = await testDb("request_public_projections")
      .where({ request_id: duplicate.requestId })
      .first();
    expect(projection).toMatchObject({
      publication_status: "suppressed",
      suppression_reason: "terminal_status",
    });

    const pause = await testDb("sla_pauses").where({ request_id: duplicate.requestId }).first();
    expect(pause?.ended_at).not.toBeNull();
    await expect(
      testDb("notifications").where({ request_id: duplicate.requestId }),
    ).resolves.toHaveLength(0);

    const timeline = await adminHttp.get<{
      items: Array<{ action?: string; text?: string; justification?: string | null }>;
    }>(`/requests/${duplicate.protocol}/internal-notes?limit=20`);
    expect(timeline.status).toBe(200);
    expect(timeline.body.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "request.mark_duplicate",
          text: "Solicitação marcada como duplicada: Duplicada",
          justification: null,
        }),
      ]),
    );
  });

  it("usa o nome vigente do Status 19 e o registra na resposta e na Auditoria", async () => {
    const { client: adminHttp } = await adminClient();
    const primary = await createRequest("Principal");
    const duplicate = await createRequest("Duplicada");
    const originalOrders = await testDb("statuses").select("status_id", "order_number");

    try {
      const statuses = await statusesPayloadForPortal();
      const renamed = statuses.map((status) =>
        status.id === DUPLICATE_STATUS_ID ? { ...status, name: "Duplicada configurada" } : status,
      );
      const patch = await adminHttp.patch("/portal-config/statuses", { statuses: renamed });
      expect(patch.status).toBe(200);

      const response = await markDuplicate(adminHttp, duplicate.protocol, primary.protocol);
      expect(response.status).toBe(200);
      expect(response.body.status).toBe("Duplicada configurada");

      const updated = await testDb("requests as r")
        .join("statuses as s", "s.status_id", "r.status_id")
        .where("r.protocol", duplicate.protocol)
        .first("r.status_id", "s.name");
      expect(updated).toEqual({ status_id: DUPLICATE_STATUS_ID, name: "Duplicada configurada" });

      const audit = await testDb("audit_history")
        .where({
          entity_type: "request",
          entity_id: duplicate.protocol,
          action_type: "request.mark_duplicate",
        })
        .first("new_value", "status_id");
      expect(audit).toEqual({
        new_value: JSON.stringify({
          status: "Duplicada configurada",
          primaryProtocol: primary.protocol,
        }),
        status_id: DUPLICATE_STATUS_ID,
      });
    } finally {
      await testDb.transaction(async (trx) => {
        await trx.raw('SET CONSTRAINTS "uk_statuses_order" DEFERRED');
        for (const row of originalOrders) {
          await trx("statuses")
            .where({ status_id: row.status_id })
            .update({ order_number: row.order_number });
        }
      });
    }
  });

  it("expõe os dois sentidos na visão interna e apenas a principal no Acompanhamento", async () => {
    const { client: adminHttp } = await adminClient();
    const owner = await insertUser({
      profileName: "solicitante",
      email: "dono.tracking@example.invalid",
    });
    const primary = await createRequest("Principal");
    const duplicateOne = await createRequest("Duplicada 1");
    const duplicateTwo = await createRequest("Duplicada 2");

    expect((await markDuplicate(adminHttp, duplicateOne.protocol, primary.protocol)).status).toBe(
      200,
    );
    expect((await markDuplicate(adminHttp, duplicateTwo.protocol, primary.protocol)).status).toBe(
      200,
    );

    const primaryInternal = await adminHttp.get<{
      duplicateOfProtocol: string | null;
      duplicateProtocols: string[];
    }>(`/requests/${primary.protocol}/internal`);
    expect(primaryInternal.status).toBe(200);
    expect(primaryInternal.body.duplicateOfProtocol).toBeNull();
    expect(primaryInternal.body.duplicateProtocols).toEqual([
      duplicateOne.protocol,
      duplicateTwo.protocol,
    ]);

    const duplicateInternal = await adminHttp.get<{
      duplicateOfProtocol: string | null;
      duplicateProtocols: string[];
    }>(`/requests/${duplicateOne.protocol}/internal`);
    expect(duplicateInternal.status).toBe(200);
    expect(duplicateInternal.body).toMatchObject({
      duplicateOfProtocol: primary.protocol,
      duplicateProtocols: [],
    });

    const anonymous = new TestClient(server.baseUrl);
    const duplicateTracking = await anonymous.get<{
      mode: string;
      details: Record<string, unknown>;
    }>(`/requests/${duplicateOne.protocol}/tracking`, {
      [PUBLIC_IDENTITY_HEADER]: PUBLIC_IDENTITY,
    });
    expect(duplicateTracking.status).toBe(200);
    expect(duplicateTracking.body.mode).toBe("public");
    expect(duplicateTracking.body.details.duplicateOfProtocol).toBe(primary.protocol);
    expect(duplicateTracking.body.details).not.toHaveProperty("duplicateProtocols");

    const primaryTracking = await anonymous.get<{
      details: Record<string, unknown>;
    }>(`/requests/${primary.protocol}/tracking`, {
      [PUBLIC_IDENTITY_HEADER]: PUBLIC_IDENTITY,
    });
    expect(primaryTracking.status).toBe(200);
    expect(primaryTracking.body.details.duplicateOfProtocol).toBeNull();
    expect(primaryTracking.body.details).not.toHaveProperty("duplicateProtocols");

    await testDb("requests")
      .whereIn("protocol", [primary.protocol, duplicateOne.protocol])
      .update({ requester_user_id: owner.user_id });
    await testDb("system_settings")
      .where({ settings_id: 1 })
      .update({ solicitation_mode: "AUTHENTICATED" });
    const ownerClient = await login(owner.email);
    const authenticatedTracking = await ownerClient.get<{
      mode: string;
      details: Record<string, unknown>;
    }>(`/requests/${duplicateOne.protocol}/tracking`);
    expect(authenticatedTracking.status).toBe(200);
    expect(authenticatedTracking.body.mode).toBe("authenticated");
    expect(authenticatedTracking.body.details.duplicateOfProtocol).toBe(primary.protocol);
    expect(authenticatedTracking.body.details).not.toHaveProperty("duplicateProtocols");

    const publicDetail = await anonymous.get<Record<string, unknown>>(
      `/requests/${duplicateOne.protocol}`,
    );
    expect(publicDetail.status).toBe(200);
    expect(publicDetail.body).not.toHaveProperty("duplicateOfProtocol");
    expect(publicDetail.body).not.toHaveProperty("duplicateProtocols");
  });

  it("valida payload, sessão, permissão e Custódia com 404 uniforme", async () => {
    const { client: adminHttp } = await adminClient();
    const duplicate = await createRequest("Duplicada");
    const primary = await createRequest("Principal");
    const anonymous = new TestClient(server.baseUrl);

    const missing = await anonymous.post(`/requests/${duplicate.protocol}/mark-duplicate`, {
      primaryProtocol: primary.protocol,
    });
    expectError(missing, 401);

    const blank = await adminHttp.post(`/requests/${duplicate.protocol}/mark-duplicate`, {
      primaryProtocol: "   ",
    });
    expectError(blank, 400);

    const absentKey = await adminHttp.post(`/requests/${duplicate.protocol}/mark-duplicate`, {});
    expectError(absentKey, 400);

    const extraKey = await adminHttp.post(`/requests/${duplicate.protocol}/mark-duplicate`, {
      primaryProtocol: primary.protocol,
      extra: true,
    });
    expectError(extraKey, 400);

    const missingDuplicate = await markDuplicate(adminHttp, "INEXISTENTE", primary.protocol);
    expectError(missingDuplicate, 404, "request_not_found");

    const missingPrimary = await markDuplicate(adminHttp, duplicate.protocol, "INEXISTENTE");
    expectError(missingPrimary, 404, "request_not_found");
    expect(missingPrimary.body).toEqual(missingDuplicate.body);

    await insertUser({
      profileName: "visualizador",
      email: "visualizador.dup@example.invalid",
    });
    const viewer = await login("visualizador.dup@example.invalid");
    const forbidden = await markDuplicate(viewer, duplicate.protocol, primary.protocol);
    expectError(forbidden, 403);

    const analyst = await insertUser({
      profileName: "analista",
      email: "analista.dup@example.invalid",
    });
    const professionalId = await insertProfessional(analyst.user_id);
    await testDb("requests")
      .where("protocol", duplicate.protocol)
      .update({ professional_id: professionalId });
    const analystClient = await login(analyst.email);

    const outsideCustody = await markDuplicate(analystClient, duplicate.protocol, primary.protocol);
    expectError(outsideCustody, 404, "request_not_found");
    expect(outsideCustody.body).toEqual(missingPrimary.body);
    const denied = await testDb("audit_history")
      .where({
        entity_type: "request",
        entity_id: primary.protocol,
        action_type: "request.access_denied",
      })
      .first("user_id", "denied_permission_keys");
    expect(denied).toMatchObject({
      user_id: analyst.user_id,
      denied_permission_keys: ["request:status_change"],
    });
    await expect(testDb("request_duplicates")).resolves.toHaveLength(0);

    await testDb("requests")
      .where("protocol", primary.protocol)
      .update({ professional_id: professionalId });
    const allowed = await markDuplicate(analystClient, duplicate.protocol, primary.protocol);
    expect(allowed.status).toBe(200);
    const audit = await testDb("audit_history")
      .where({
        entity_type: "request",
        entity_id: duplicate.protocol,
        action_type: "request.mark_duplicate",
      })
      .first("user_id", "change_origin");
    expect(audit).toEqual({ user_id: analyst.user_id, change_origin: "internal" });
  });

  it("recusa autoduplicidade, terminal, cadeia, vínculo prévio e Status 19 indisponível sem gravar", async () => {
    const { client: adminHttp } = await adminClient();
    const primary = await createRequest("Principal");
    const duplicate = await createRequest("Duplicada");
    const other = await createRequest("Outra");

    expectError(
      await markDuplicate(adminHttp, primary.protocol, primary.protocol),
      422,
      "rf25_self_duplicate",
    );

    for (const terminalStatus of [STATUS_IDS.completed, STATUS_IDS.canceled]) {
      const terminalRequest = await createRequest(`Terminal ${terminalStatus}`);
      await updateRequestStatusForTest(terminalRequest.protocol, terminalStatus);
      expectError(
        await markDuplicate(adminHttp, terminalRequest.protocol, primary.protocol),
        409,
        "rf25_duplicate_terminal",
      );
    }

    expect((await markDuplicate(adminHttp, duplicate.protocol, primary.protocol)).status).toBe(200);
    expectError(
      await markDuplicate(adminHttp, duplicate.protocol, other.protocol),
      409,
      "rf25_duplicate_terminal",
    );

    const chainDuplicate = await createRequest("Cadeia duplicada");
    expectError(
      await markDuplicate(adminHttp, chainDuplicate.protocol, duplicate.protocol),
      409,
      "rf25_primary_is_duplicate",
    );
    expectError(
      await markDuplicate(adminHttp, primary.protocol, other.protocol),
      409,
      "rf25_duplicate_has_duplicates",
    );

    const linkedDuplicate = await createRequest("Vinculada");
    const linkedPrimary = await createRequest("Principal vinculada");
    await testDb("request_duplicates").insert({
      duplicate_request_id: linkedDuplicate.requestId,
      primary_request_id: linkedPrimary.requestId,
    });
    expectError(
      await markDuplicate(adminHttp, linkedDuplicate.protocol, other.protocol),
      409,
      "rf25_already_duplicate",
    );

    const freshDuplicate = await createRequest("Status indisponível");
    const baseFlags = { ...DUPLICATE_BASELINE };
    const unavailableCases: Array<Record<string, unknown>> = [
      { is_active: false },
      { is_terminal: false },
      { is_restricted: true },
      { is_duplicate_corpus_eligible: true },
      { mapping_mode: "conclusion_only" },
    ];
    for (const flags of unavailableCases) {
      await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).update(baseFlags);
      await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).update(flags);
      expectError(
        await markDuplicate(adminHttp, freshDuplicate.protocol, primary.protocol),
        409,
        "rf25_status_unavailable",
      );
      await restoreDuplicateStatusBaseline();
    }

    expect(await (await requestRow(freshDuplicate.protocol))?.status_id).toBe(
      STATUS_IDS.requestSent,
    );
  });

  it("recusa com rf25_status_unavailable quando o Status 19 está ausente", async () => {
    const { client: adminHttp } = await adminClient();
    const primary = await createRequest("Principal ausente");
    const duplicate = await createRequest("Duplicada ausente");

    await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).del();
    try {
      expectError(
        await markDuplicate(adminHttp, duplicate.protocol, primary.protocol),
        409,
        "rf25_status_unavailable",
      );
    } finally {
      await restoreDuplicateStatusBaseline();
    }
    await expect(testDb("request_duplicates")).resolves.toHaveLength(0);
    await expect(requestRow(duplicate.protocol)).resolves.toMatchObject({
      status_id: STATUS_IDS.requestSent,
    });
  });

  it("serializa marcações concorrentes que compartilham uma ponta sem deadlock", async () => {
    const { client: adminHttp } = await adminClient();
    const first = await createRequest("Primeira");
    const shared = await createRequest("Compartilhada");
    const third = await createRequest("Terceira");

    const [left, right] = await Promise.all([
      markDuplicate(adminHttp, first.protocol, shared.protocol),
      markDuplicate(adminHttp, shared.protocol, third.protocol),
    ]);

    const statuses = [left.status, right.status].sort();
    expect(statuses).toEqual([200, 409]);
    const rejected = left.status === 409 ? left : right;
    expect((rejected.body as { code?: string }).code).toMatch(/^rf25_/);
    await expect(testDb("request_duplicates")).resolves.toHaveLength(1);
  });

  it("faz rollback completo quando a Auditoria falha", async () => {
    const { client: adminHttp } = await adminClient();
    const primary = await createRequest("Principal rollback");
    const duplicate = await createRequest("Duplicada rollback");

    await failAuditWrites();
    try {
      const response = await markDuplicate(adminHttp, duplicate.protocol, primary.protocol);
      expect(response.status).toBe(500);
    } finally {
      await restoreAuditWrites();
    }

    await expect(testDb("request_duplicates")).resolves.toHaveLength(0);
    await expect(requestRow(duplicate.protocol)).resolves.toMatchObject({
      status_id: STATUS_IDS.requestSent,
    });
    const projection = await testDb("request_public_projections")
      .where({ request_id: duplicate.requestId })
      .first("publication_status", "suppression_reason");
    expect(projection).toEqual({ publication_status: "published", suppression_reason: null });
    await expect(
      testDb("audit_history").where({
        entity_type: "request",
        entity_id: duplicate.protocol,
        action_type: "request.mark_duplicate",
      }),
    ).resolves.toHaveLength(0);
  });

  it("bloqueia o Status 19 no PATCH /status e no Mapeamento, mas aceita a conclusão da Triagem", async () => {
    const { client: adminHttp } = await adminClient();
    const primary = await createRequest("Principal bloqueios");
    const duplicate = await createRequest("Duplicada bloqueios");
    const triageTarget = await createRequest("Alvo da triagem bloqueios");
    expect((await markDuplicate(adminHttp, duplicate.protocol, primary.protocol)).status).toBe(200);

    const leaveDuplicate = await adminHttp.patch(`/requests/${duplicate.protocol}/status`, {
      targetStatus: STATUS_IDS.inTriage,
      justification: "Tentativa de saída",
    });
    expectError(leaveDuplicate, 409, "rf25_duplicate_immutable");

    const targetDuplicate = await adminHttp.patch(`/requests/${primary.protocol}/status`, {
      targetStatus: DUPLICATE_STATUS_ID,
      justification: "Tentativa de alvo direto",
    });
    expectError(targetDuplicate, 409, "rf25_use_mark_duplicate");

    const triageOnDuplicate = await adminHttp.post(`/requests/${duplicate.protocol}/triage`, {
      ...TRIAGE_PAYLOAD,
      exitStatus: 3,
    });
    expectError(triageOnDuplicate, 422);

    const mappingOnDuplicate = await adminHttp.put(
      `/queue/requests/${duplicate.protocol}/mapping`,
      {
        completeMapping: true,
        targetStatus: 3,
        justification: "Tentativa de mapeamento",
      },
    );
    expectError(mappingOnDuplicate, 422);

    const mappingTarget19 = await adminHttp.put(`/queue/requests/${primary.protocol}/mapping`, {
      completeMapping: true,
      targetStatus: DUPLICATE_STATUS_ID,
      justification: "Tentativa de mapeamento",
    });
    expectError(mappingTarget19, 422);
    expect((mappingTarget19.body as { fields?: Record<string, string> }).fields).toHaveProperty(
      "targetStatus",
    );

    const triageTarget19 = await adminHttp.post(`/requests/${triageTarget.protocol}/triage`, {
      ...TRIAGE_PAYLOAD,
      exitStatus: DUPLICATE_STATUS_ID,
    });
    expect(triageTarget19.status, triageTarget19.text).toBe(201);

    await expect(requestRow(primary.protocol)).resolves.toMatchObject({
      status_id: STATUS_IDS.requestSent,
    });
    await expect(requestRow(duplicate.protocol)).resolves.toMatchObject({
      status_id: DUPLICATE_STATUS_ID,
    });
    await expect(requestRow(triageTarget.protocol)).resolves.toMatchObject({
      status_id: DUPLICATE_STATUS_ID,
    });
    await expect(
      testDb("request_duplicates").where({ duplicate_request_id: triageTarget.requestId }),
    ).resolves.toHaveLength(0);
  });

  it("mantém o comportamento terminal genérico e não permite reabrir o Status 19", async () => {
    const { client: adminHttp } = await adminClient();
    const owner = await insertUser({
      profileName: "solicitante",
      email: "dono.reopen.dup@example.invalid",
    });
    const primary = await createRequest("Principal terminal");
    const duplicate = await createRequest("Duplicada terminal");
    expect((await markDuplicate(adminHttp, duplicate.protocol, primary.protocol)).status).toBe(200);

    await testDb("requests")
      .where("protocol", duplicate.protocol)
      .update({ requester_user_id: owner.user_id });

    const triage = await adminHttp.post(`/requests/${duplicate.protocol}/triage`, {
      ...TRIAGE_PAYLOAD,
      exitStatus: 3,
    });
    expectError(triage, 422);

    const mapping = await adminHttp.put(`/queue/requests/${duplicate.protocol}/mapping`, {
      completeMapping: true,
      targetStatus: 3,
      justification: "Mapeamento em terminal",
    });
    expectError(mapping, 422);

    const ownerClient = await login(owner.email);
    const tracking = await ownerClient.get<{ details: { canReopen: boolean } }>(
      `/requests/${duplicate.protocol}/tracking`,
    );
    expect(tracking.status).toBe(200);
    expect(tracking.body.details.canReopen).toBe(false);

    const reopen = await ownerClient.post(`/requests/${duplicate.protocol}/reopen`, {
      justification: "Tentar reabrir duplicada",
      closureRef: randomUUID(),
    });
    expectError(reopen, 409, "rf02_closure_conflict");
    await expect(requestRow(duplicate.protocol)).resolves.toMatchObject({
      status_id: DUPLICATE_STATUS_ID,
    });
  });
});
