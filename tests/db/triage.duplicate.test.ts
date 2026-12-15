import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanupTestUploads,
  startTestServer,
  TestClient,
  type TestServer,
} from "../helpers/http.ts";
import { makeRequestPayload } from "../helpers/factories.ts";
import {
  closeTestDb,
  DEFAULT_TEST_PASSWORD,
  insertAdmin,
  insertProfessional,
  insertUser,
  resetTestDb,
  testDb,
  updateRequestStatusForTest,
} from "../helpers/testDb.ts";
import { resetDuplicateIndex } from "../../src/modules/duplicates/indexLifecycle.ts";
import type { CreateTriagePayload } from "../../src/modules/requests/triage/triage.schema.ts";
import type {
  PortalConfig,
  PortalStatus,
  PortalStatusPatch,
} from "../../src/shared/types/portalConfig.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const requests = await import("../../src/modules/requests/requests.service.ts");
const DUPLICATE_STATUS_ID = 19;
const DUPLICATE_STATUS_NAME = "Duplicada";

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(async () => {
  await resetTestDb();
  resetDuplicateIndex();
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

async function createFixture(): Promise<{
  protocol: string;
  requestId: number;
  analyst: TestClient;
  mapping: TestClient;
  admin: TestClient;
}> {
  const requester = await insertUser({
    profileName: "solicitante",
    email: "titular@example.invalid",
  });
  const analyst = await insertUser({ email: "analista@example.invalid" });
  const mappingUser = await insertUser({ email: "mapeamento@example.invalid" });
  await insertAdmin({ email: "admin@example.invalid" });

  const triageProfessionalId = await insertProfessional(analyst.user_id, "Analista");
  const mappingProfessionalId = await insertProfessional(mappingUser.user_id, "Analista");

  const { protocol } = await requests.registerRequest(makeRequestPayload(), [], requester.user_id);
  const request = await testDb("requests").where({ protocol }).first("request_id");
  if (!request) throw new Error("Solicitação de teste não encontrada.");

  await testDb("requests").where({ protocol }).update({
    professional_id: triageProfessionalId,
    mapping_professional_id: mappingProfessionalId,
  });
  await updateRequestStatusForTest(protocol, 3);

  return {
    protocol,
    requestId: Number(request.request_id),
    analyst: await login("analista@example.invalid"),
    mapping: await login("mapeamento@example.invalid"),
    admin: await login("admin@example.invalid"),
  };
}

function triagePayload(overrides: Partial<CreateTriagePayload> = {}): CreateTriagePayload {
  const base: CreateTriagePayload = {
    adherentToScope: "Sim",
    adherentJustification: "",
    changeCategory: "Não",
    newCategory: "",
    preliminaryComplexity: "Baixa",
    perceivedRisks: "Sem riscos relevantes.",
    suggestedResponsible: "",
    suggestedResponsibleJustification: "",
    exitStatus: DUPLICATE_STATUS_ID,
    result: "Demanda duplicada.",
    conclusionJustification: "A necessidade já existe em outra solicitação.",
  };
  return { ...base, ...overrides };
}

async function statusesPayload(): Promise<PortalStatusPatch[]> {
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

describe("Status 19 Duplicada como saída de Triagem", () => {
  it("expõe o 19 no catálogo da configuração do portal com as flags restauradas", async () => {
    const client = new TestClient(server.baseUrl);
    const response = await client.get<PortalConfig>("/portal-config");

    expect(response.status).toBe(200);
    expect(response.body.statuses.map((status) => status.id)).toEqual([
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      10,
      11,
      12,
      13,
      14,
      15,
      16,
      17,
      DUPLICATE_STATUS_ID,
    ]);
    expect(
      response.body.statuses.find((status) => status.id === DUPLICATE_STATUS_ID),
    ).toMatchObject({
      id: DUPLICATE_STATUS_ID,
      name: DUPLICATE_STATUS_NAME,
      isCore: false,
      isPublic: false,
      isTerminal: false,
      isPaused: false,
      triageMode: "conclusion_only",
      mappingMode: "none",
      isRestricted: false,
      tone: "neutral",
      isActive: true,
      isDuplicateCorpusEligible: false,
    });
  });

  it("conclui a Triagem com o 19, move a Solicitação e grava a Auditoria genérica e a projeção suprimida", async () => {
    const fixture = await createFixture();

    const response = await fixture.analyst.post(
      `/requests/${fixture.protocol}/triage`,
      triagePayload(),
    );

    expect(response.status, response.text).toBe(201);
    expect(response.body).toMatchObject({ exitStatus: DUPLICATE_STATUS_ID });

    const request = await testDb("requests")
      .where({ protocol: fixture.protocol })
      .first("status_id", "concluded_at");
    expect(request).toMatchObject({
      status_id: DUPLICATE_STATUS_ID,
      concluded_at: null,
    });

    const triage = await testDb("triages")
      .where({ request_id: fixture.requestId })
      .first("exit_status", "result");
    expect(triage).toMatchObject({
      exit_status: DUPLICATE_STATUS_ID,
      result: "Demanda duplicada.",
    });

    const audit = await testDb("audit_history")
      .where({ entity_id: fixture.protocol, action_type: "request.triage" })
      .first("new_value");
    expect(audit).toBeDefined();
    expect(JSON.parse(String(audit?.new_value))).toMatchObject({
      exitStatus: DUPLICATE_STATUS_ID,
      status: DUPLICATE_STATUS_NAME,
    });

    await expect(
      testDb("request_public_projections")
        .where({ request_id: fixture.requestId })
        .first("publication_status", "suppression_reason", "is_publicly_listable"),
    ).resolves.toEqual({
      publication_status: "suppressed",
      suppression_reason: "ineligible_status",
      is_publicly_listable: false,
    });
  });

  it("usa o nome vigente do catálogo, sem depender do literal Duplicada", async () => {
    const fixture = await createFixture();
    const statuses = await statusesPayload();
    const target = statuses.find((status) => status.id === DUPLICATE_STATUS_ID);
    if (!target) throw new Error("Status 19 ausente no catálogo.");
    target.name = "Repetida";

    const patch = await fixture.admin.patch<{ statuses: PortalStatus[] }>(
      "/portal-config/statuses",
      { statuses },
    );
    expect(patch.status, patch.text).toBe(200);

    const publicConfig = await new TestClient(server.baseUrl).get<PortalConfig>("/portal-config");
    expect(
      publicConfig.body.statuses.find((status) => status.id === DUPLICATE_STATUS_ID)?.name,
    ).toBe("Repetida");

    const response = await fixture.analyst.post(
      `/requests/${fixture.protocol}/triage`,
      triagePayload(),
    );
    expect(response.status, response.text).toBe(201);

    const audit = await testDb("audit_history")
      .where({ entity_id: fixture.protocol, action_type: "request.triage" })
      .first("new_value");
    expect(JSON.parse(String(audit?.new_value))).toMatchObject({
      exitStatus: DUPLICATE_STATUS_ID,
      status: "Repetida",
    });
  });

  it("mantém legível o resultado legado Duplicada em uma Triagem registrada", async () => {
    const fixture = await createFixture();
    const created = await fixture.analyst.post<{ id: string }>(
      `/requests/${fixture.protocol}/triage`,
      triagePayload(),
    );
    expect(created.status, created.text).toBe(201);

    await testDb("triages").where({ triage_id: created.body.id }).update({ result: "Duplicada" });

    const read = await fixture.admin.get<{ result: string; exitStatus: number }>(
      `/requests/${fixture.protocol}/triage`,
    );
    expect(read.status, read.text).toBe(200);
    expect(read.body).toMatchObject({ result: "Duplicada", exitStatus: DUPLICATE_STATUS_ID });
  });

  it("recusa o 19 como saída quando inativo, restrito ou fora do modo de Triagem", async () => {
    const fixture = await createFixture();
    const scenarios = [
      { label: "inativo", flags: { isActive: false } },
      {
        label: "restrito",
        flags: { isActive: true, isRestricted: true, triageMode: "none", mappingMode: "none" },
      },
      {
        label: "fora do modo de conclusão",
        flags: { isActive: true, isRestricted: false, triageMode: "none", mappingMode: "none" },
      },
    ] as const;

    for (const scenario of scenarios) {
      const statuses = await statusesPayload();
      const target = statuses.find((status) => status.id === DUPLICATE_STATUS_ID);
      if (!target) throw new Error("Status 19 ausente no catálogo.");
      Object.assign(target, scenario.flags);

      const patch = await fixture.admin.patch("/portal-config/statuses", { statuses });
      expect(patch.status, `${scenario.label}: ${patch.text}`).toBe(200);

      const response = await fixture.analyst.post(
        `/requests/${fixture.protocol}/triage`,
        triagePayload(),
      );
      expect(response.status, `${scenario.label}: ${response.text}`).toBe(422);
      expect(response.body).toMatchObject({
        status: "error",
        statusCode: 422,
        fields: { exitStatus: expect.any(String) },
      });
      await expect(
        testDb("requests").where({ protocol: fixture.protocol }).first("status_id"),
      ).resolves.toEqual({ status_id: 3 });
    }
  });

  it("recusa a conclusão do Mapeamento para o 19", async () => {
    const fixture = await createFixture();
    await updateRequestStatusForTest(fixture.protocol, 7);

    const response = await fixture.mapping.put(`/queue/requests/${fixture.protocol}/mapping`, {
      completeMapping: true,
      targetStatus: DUPLICATE_STATUS_ID,
      justification: "Tentativa de concluir o mapeamento como duplicada.",
    });

    expect(response.status, response.text).toBe(422);
    expect(response.body).toMatchObject({
      status: "error",
      statusCode: 422,
      fields: { targetStatus: expect.any(String) },
    });
    await expect(
      testDb("requests").where({ protocol: fixture.protocol }).first("status_id"),
    ).resolves.toEqual({ status_id: 7 });
  });
});
