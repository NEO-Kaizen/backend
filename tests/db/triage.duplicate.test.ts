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
import {
  rebuildDuplicateIndex,
  resetDuplicateIndex,
} from "../../src/modules/duplicates/indexLifecycle.ts";
import type { CreateTriagePayload } from "../../src/modules/requests/triage/triage.schema.ts";
import type { CreateRequestPayload } from "../../src/modules/DTOs/requests/RequestRequests.dto.ts";
import type {
  PortalConfig,
  PortalStatus,
  PortalStatusPatch,
} from "../../src/shared/types/portalConfig.ts";
import { DUPLICATE_STATUS_ID } from "../../src/shared/types/status.ts";
import {
  DUPLICATE_STATUS_NAME,
  restoreDuplicateStatusBaseline,
} from "../helpers/duplicateStatus.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const requests = await import("../../src/modules/requests/requests.service.ts");
const RESTORATION_MIGRATION = { name: "20261218120000_restore_duplicate_triage_exit.js" };
const CORPUS_DEMAND = {
  title: "Automatizar a conferência de notas fiscais de fornecedores",
  requestType: "Automação",
  category: "Automação",
  processName: "Conferência de notas fiscais",
  description:
    "O time fiscal confere manualmente as notas fiscais recebidas dos fornecedores, comparando o valor, os impostos e o pedido de compra antes do lançamento no SAP.",
  problem:
    "São cerca de 600 notas por mês conferidas em planilhas, o que gera retrabalho, atraso no fechamento e risco de lançamento com divergência.",
  expectedResult:
    "Conferência automática das notas fiscais, com validação de impostos e vínculo ao pedido de compra.",
  justification: "Reduzir o trabalho manual e evitar lançamentos divergentes no fechamento.",
} as const;

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(async () => {
  await resetTestDb();
  await restoreDuplicateStatusBaseline();
  resetDuplicateIndex();
  await testDb("system_settings")
    .where({ settings_id: 1 })
    .update({ duplicate_detection_enabled: true });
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

async function createFixture(demandOverrides?: Partial<CreateRequestPayload["demand"]>): Promise<{
  protocol: string;
  requestId: number;
  requesterUserId: number;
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

  const payload = makeRequestPayload();
  if (demandOverrides) payload.demand = { ...payload.demand, ...demandOverrides };
  const { protocol } = await requests.registerRequest(payload, [], requester.user_id);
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
    requesterUserId: requester.user_id,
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
  it("aplica a migration pelo runner e expõe o 19 restaurado no catálogo do portal", async () => {
    let rolledBack = false;
    try {
      await testDb.migrate.down(RESTORATION_MIGRATION);
      rolledBack = true;
      const afterDown = await testDb("statuses")
        .where({ status_id: DUPLICATE_STATUS_ID })
        .first("triage_mode", "is_terminal");
      expect(afterDown).toEqual({ triage_mode: "none", is_terminal: true });

      await testDb.migrate.up(RESTORATION_MIGRATION);
      rolledBack = false;
      await expect(
        testDb("knex_migrations").where({ name: RESTORATION_MIGRATION.name }).first("name"),
      ).resolves.toEqual({ name: RESTORATION_MIGRATION.name });

      const client = new TestClient(server.baseUrl);
      const response = await client.get<PortalConfig>("/portal-config");
      expect(response.status).toBe(200);
      expect(
        response.body.statuses.find((status) => status.id === DUPLICATE_STATUS_ID),
      ).toMatchObject({
        id: DUPLICATE_STATUS_ID,
        name: DUPLICATE_STATUS_NAME,
        isCore: false,
        isPublic: false,
        isTerminal: true,
        isPaused: false,
        triageMode: "conclusion_only",
        mappingMode: "none",
        isRestricted: false,
        tone: "neutral",
        isActive: true,
        isDuplicateCorpusEligible: false,
      });
    } finally {
      if (rolledBack) await testDb.migrate.up(RESTORATION_MIGRATION);
    }
  });

  it("expõe o 19 no catálogo da configuração do portal com as flags restauradas", async () => {
    const client = new TestClient(server.baseUrl);
    const response = await client.get<PortalConfig>("/portal-config");

    expect(response.status).toBe(200);
    expect(response.body.statuses.map((status) => status.id)).toEqual(
      expect.arrayContaining([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19]),
    );
    expect(
      response.body.statuses.find((status) => status.id === DUPLICATE_STATUS_ID),
    ).toMatchObject({
      id: DUPLICATE_STATUS_ID,
      name: DUPLICATE_STATUS_NAME,
      isCore: false,
      isPublic: false,
      isTerminal: true,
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
      suppression_reason: "terminal_status",
      is_publicly_listable: false,
    });
    await expect(testDb("request_duplicates")).resolves.toHaveLength(0);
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

  it("exclui do corpus do Alerta de duplicidade a Solicitação concluída no 19 pela Triagem", async () => {
    const fixture = await createFixture(CORPUS_DEMAND);
    const openPayload = makeRequestPayload();
    openPayload.demand = { ...openPayload.demand, ...CORPUS_DEMAND };
    const open = await requests.registerRequest(openPayload, [], fixture.requesterUserId);
    const openRow = await testDb("requests").where({ protocol: open.protocol }).first("request_id");
    if (!openRow) throw new Error("Solicitação aberta de teste não encontrada.");
    const openRequestId = Number(openRow.request_id);

    const triaged = await fixture.analyst.post(
      `/requests/${fixture.protocol}/triage`,
      triagePayload(),
    );
    expect(triaged.status, triaged.text).toBe(201);

    await rebuildDuplicateIndex();
    const check = await new TestClient(server.baseUrl).post<{
      confidence: string;
      items: Array<{ status: string }>;
    }>("/requests/duplicates/check", { demand: openPayload.demand });
    expect(check.status, check.text).toBe(200);
    expect(check.body.confidence).toBe("high");
    expect(check.body.items).toHaveLength(1);
    expect(check.body.items[0]?.status).toBe("Em andamento");

    await expect(
      testDb("request_public_projections")
        .where({ request_id: fixture.requestId })
        .first("publication_status", "suppression_reason"),
    ).resolves.toEqual({
      publication_status: "suppressed",
      suppression_reason: "terminal_status",
    });
    await expect(
      testDb("request_public_projections")
        .where({ request_id: openRequestId })
        .first("publication_status", "suppression_reason"),
    ).resolves.toEqual({
      publication_status: "published",
      suppression_reason: null,
    });
  });
});
