import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";
import { startTestServer, TestClient, type TestServer } from "../helpers/http.ts";
import {
  closeTestDb,
  DEFAULT_TEST_PASSWORD,
  failAuditWrites,
  insertUser,
  resetTestDb,
  restoreAuditWrites,
  testDb,
} from "../helpers/testDb.ts";
import { makeSlaPolicyPayload } from "../helpers/factories.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

let server: TestServer;

async function loginAs(profileName: string, email: string) {
  const user = await insertUser({ email, profileName, password: DEFAULT_TEST_PASSWORD });
  const client = new TestClient(server.baseUrl);
  const login = await client.post("/auth/login", { email, password: DEFAULT_TEST_PASSWORD });

  expect(login.status).toBe(200);
  return { client, user };
}

async function createPayload() {
  return makeSlaPolicyPayload();
}

function versionCount(): Promise<number> {
  return testDb("sla_policy_versions")
    .count("* as total")
    .first()
    .then((row) => Number(row?.total ?? 0));
}

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(async () => {
  clearAllCaches();
  await resetTestDb();
});

afterAll(async () => {
  await server.close();
  await closeTestDb();
});

describe("POST /sla-policy/versions", () => {
  it("cria uma versão em rascunho com payload atômico e auditoria", async () => {
    const { client, user } = await loginAs("Administrador", "admin@neo.com");
    const payload = await createPayload();

    const response = await client.post("/sla-policy/versions", payload);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      versionNumber: 2,
      state: "draft",
      justification: payload.justification,
      createdBy: String(user.user_id),
      activatedBy: null,
      effectiveFrom: null,
    });
    expect((response.body as { stages: unknown[] }).stages).toHaveLength(5);
    expect((response.body as { targets: unknown[] }).targets).toHaveLength(20);
    expect((response.body as { consumptionTriggers: unknown[] }).consumptionTriggers).toHaveLength(
      15,
    );

    const versionId = (response.body as { versionId: number }).versionId;
    const audits = await testDb("audit_history")
      .where({ entity_type: "sla_policy", entity_id: String(versionId) })
      .orderBy("audit_id");

    expect(audits.map((audit) => audit.action_type)).toEqual(["sla_policy.create"]);
    expect(audits[0]).toMatchObject({ user_id: user.user_id, note: payload.justification });
  });

  it("não altera a versão vigente ao criar um rascunho", async () => {
    const { client } = await loginAs("Administrador", "admin@neo.com");

    const created = await client.post("/sla-policy/versions", await createPayload());
    expect(created.status).toBe(201);

    const active = await client.get("/sla-policy");
    expect(active.status).toBe(200);
    expect((active.body as { versionNumber: number }).versionNumber).toBe(1);
  });

  it("exige sla_policy:manage e sessão válida", async () => {
    const unauthenticated = new TestClient(server.baseUrl);
    expect((await unauthenticated.post("/sla-policy/versions", await createPayload())).status).toBe(
      401,
    );

    const analyst = await loginAs("Analista", "analista@neo.com");
    expect((await analyst.client.post("/sla-policy/versions", await createPayload())).status).toBe(
      403,
    );

    const viewer = await loginAs("Visualizador", "visualizador@neo.com");
    expect((await viewer.client.post("/sla-policy/versions", await createPayload())).status).toBe(
      403,
    );
  });

  it("rejeita payload inválido com códigos estáveis", async () => {
    const { client } = await loginAs("Administrador", "admin@neo.com");

    const incomplete = await createPayload();
    incomplete.targets = incomplete.targets.filter(
      (target) => !(target.stageKey === "triage" && target.priorityId === 4),
    );
    const missingMatrix = await client.post("/sla-policy/versions", incomplete);
    expect(missingMatrix.status).toBe(400);
    expect(missingMatrix.body).toMatchObject({ code: "sla_target_incomplete" });

    const badContext = await createPayload();
    const triageTarget = badContext.targets.find((target) => target.stageKey === "triage");
    if (triageTarget) triageTarget.context = "assignment_triage";
    const contextResponse = await client.post("/sla-policy/versions", badContext);
    expect(contextResponse.status).toBe(400);
    expect(contextResponse.body).toMatchObject({ code: "sla_target_context_invalid" });

    const badBounds = await createPayload();
    badBounds.development = { defaultHours: 40, minHours: 50, maxHours: 160 };
    const boundsResponse = await client.post("/sla-policy/versions", badBounds);
    expect(boundsResponse.status).toBe(400);
    expect(boundsResponse.body).toMatchObject({ code: "sla_development_bounds_invalid" });

    const disabled = await createPayload();
    disabled.stages = disabled.stages.map((stage) =>
      stage.stageKey === "mapping" ? { ...stage, slaEnabled: false } : stage,
    );
    const conflictResponse = await client.post("/sla-policy/versions", disabled);
    expect(conflictResponse.status).toBe(409);
    expect(conflictResponse.body).toMatchObject({ code: "sla_enabled_target_conflict" });

    const unknownStage = await createPayload();
    unknownStage.stages[0] = { stageKey: "revisao", slaEnabled: true };
    const stageResponse = await client.post("/sla-policy/versions", unknownStage);
    expect(stageResponse.status).toBe(400);
    expect(stageResponse.body).toMatchObject({ code: "sla_stage_unknown" });

    const aboveMax = await createPayload();
    aboveMax.development = { defaultHours: 200, minHours: 4, maxHours: 200 };
    const maxResponse = await client.post("/sla-policy/versions", aboveMax);
    expect(maxResponse.status).toBe(400);
    expect(maxResponse.body).toMatchObject({ code: "sla_development_bounds_invalid" });

    const badThreshold = await createPayload();
    badThreshold.consumptionTriggers[0] = { stageKey: "assignment", thresholdPercent: 101 };
    const thresholdResponse = await client.post("/sla-policy/versions", badThreshold);
    expect(thresholdResponse.status).toBe(400);
    expect(thresholdResponse.body).toMatchObject({ code: "sla_threshold_invalid" });

    const badShape = await client.post("/sla-policy/versions", { justification: "" });
    expect(badShape.status).toBe(400);
    expect(badShape.body).toMatchObject({ code: "validation_error" });
  });

  it("faz rollback da versão e da auditoria quando a escrita falha", async () => {
    const { client } = await loginAs("Administrador", "admin@neo.com");
    const before = await versionCount();

    await failAuditWrites();
    try {
      const response = await client.post("/sla-policy/versions", await createPayload());
      expect(response.status).toBe(500);
    } finally {
      await restoreAuditWrites();
    }

    expect(await versionCount()).toBe(before);
  });
});

describe("GET /sla-policy/versions", () => {
  it("pagina e filtra por estado", async () => {
    const { client } = await loginAs("Visualizador", "visualizador@neo.com");
    const admin = await loginAs("Administrador", "admin@neo.com");

    expect((await admin.client.post("/sla-policy/versions", await createPayload())).status).toBe(
      201,
    );

    const firstPage = await client.get("/sla-policy/versions?page=1&pageSize=1");
    expect(firstPage.status).toBe(200);
    expect(firstPage.body).toMatchObject({ page: 1, pageSize: 1, total: 2, totalPages: 2 });
    expect((firstPage.body as { data: unknown[] }).data).toHaveLength(1);

    const drafts = await client.get("/sla-policy/versions?state=draft");
    expect(drafts.status).toBe(200);
    expect((drafts.body as { total: number }).total).toBe(1);

    const invalid = await client.get("/sla-policy/versions?state=archived");
    expect(invalid.status).toBe(400);
    expect(invalid.body).toMatchObject({ code: "validation_error" });
  });

  it("detalha uma versão e responde 404 para id inexistente", async () => {
    const { client } = await loginAs("Administrador", "admin@neo.com");

    const created = await client.post("/sla-policy/versions", await createPayload());
    const versionId = (created.body as { versionId: number }).versionId;

    const detail = await client.get(`/sla-policy/versions/${versionId}`);
    expect(detail.status).toBe(200);
    expect(detail.body).toMatchObject({ versionId, state: "draft" });
    expect((detail.body as { targets: unknown[] }).targets).toHaveLength(20);

    const missing = await client.get("/sla-policy/versions/999999");
    expect(missing.status).toBe(404);
    expect(missing.body).toMatchObject({ code: "sla_policy_version_not_found" });
  });
});

describe("POST /sla-policy/versions/{versionId}/activate", () => {
  it("ativa a versão, atualiza o cache e registra auditoria com vigência", async () => {
    const { client, user } = await loginAs("Administrador", "admin@neo.com");

    const created = await client.post("/sla-policy/versions", await createPayload());
    const versionId = (created.body as { versionId: number }).versionId;

    const activated = await client.post(`/sla-policy/versions/${versionId}/activate`);

    expect(activated.status).toBe(200);
    expect(activated.body).toMatchObject({
      versionId,
      state: "active",
      versionNumber: 2,
      activatedBy: String(user.user_id),
    });
    expect((activated.body as { effectiveFrom: string }).effectiveFrom).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
    expect((activated.body as { cutoverAt: string }).cutoverAt).toMatch(/T/);

    const active = await client.get("/sla-policy");
    expect((active.body as { versionId: number }).versionId).toBe(versionId);

    const superseded = await testDb("sla_policy_versions")
      .where({ version_number: 1 })
      .first("state");
    expect(superseded?.state).toBe("superseded");

    const audit = await testDb("audit_history")
      .where({
        entity_type: "sla_policy",
        entity_id: String(versionId),
        action_type: "sla_policy.activate",
      })
      .first();
    expect(audit).toMatchObject({ user_id: user.user_id });
    expect(audit?.previous_value).toContain('"versionNumber":1');
    expect(audit?.new_value).toContain('"versionNumber":2');
  });

  it("devolve 409 para versão já vigente", async () => {
    const { client } = await loginAs("Administrador", "admin@neo.com");

    const created = await client.post("/sla-policy/versions", await createPayload());
    const versionId = (created.body as { versionId: number }).versionId;

    const alreadyActive = await client.post(`/sla-policy/versions/${versionId}/activate`);
    expect(alreadyActive.status).toBe(200);

    const repeated = await client.post(`/sla-policy/versions/${versionId}/activate`);
    expect(repeated.status).toBe(409);
    expect(repeated.body).toMatchObject({ code: "sla_policy_version_already_active" });
  });

  it("reativa versão substituída com justificativa própria e audita o retorno", async () => {
    const { client, user } = await loginAs("Administrador", "admin@neo.com");

    const payload = await createPayload();
    const created = await client.post("/sla-policy/versions", payload);
    const versionId = (created.body as { versionId: number }).versionId;
    expect((await client.post(`/sla-policy/versions/${versionId}/activate`)).status).toBe(200);

    const factoryVersion = (await testDb("sla_policy_versions")
      .where({ version_number: 1 })
      .first("policy_version_id", "state")) as { policy_version_id: number; state: string };
    expect(factoryVersion.state).toBe("superseded");

    const reactivationStartedAt = Date.now();
    const reactivated = await client.post(
      `/sla-policy/versions/${factoryVersion.policy_version_id}/activate`,
      {
        justification: "Retorno às metas de fábrica",
      },
    );
    expect(reactivated.status).toBe(200);
    expect(reactivated.body).toMatchObject({
      versionNumber: 1,
      state: "active",
      activatedBy: String(user.user_id),
    });
    const reactivatedBody = reactivated.body as {
      activatedAt: string;
      effectiveFrom: string;
      cutoverAt: string;
    };
    expect(new Date(reactivatedBody.activatedAt).getTime()).toBeGreaterThanOrEqual(
      reactivationStartedAt - 1000,
    );
    expect(reactivatedBody.effectiveFrom).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(reactivatedBody.cutoverAt).toContain("T");

    const active = await client.get("/sla-policy");
    expect(active.status).toBe(200);
    expect(active.body).toMatchObject({ versionNumber: 1, state: "active" });

    const supersededDetail = await client.get(`/sla-policy/versions/${versionId}`);
    expect(supersededDetail.body).toMatchObject({ versionNumber: 2, state: "superseded" });

    const audit = await testDb("audit_history")
      .where({
        entity_type: "sla_policy",
        entity_id: String(factoryVersion.policy_version_id),
        action_type: "sla_policy.activate",
      })
      .orderBy("audit_id", "desc")
      .first();
    expect(audit).toMatchObject({ user_id: user.user_id, note: "Retorno às metas de fábrica" });
    expect(audit?.previous_value).toContain('"versionNumber":2');
    expect(audit?.new_value).toContain('"versionNumber":1');

    const repeated = await client.post(
      `/sla-policy/versions/${factoryVersion.policy_version_id}/activate`,
    );
    expect(repeated.status).toBe(409);
    expect(repeated.body).toMatchObject({ code: "sla_policy_version_already_active" });

    // Sem justificativa própria, a reativação da v2 volta à justificativa da
    // criação da própria versão na nota de auditoria.
    const reactivatedWithoutJustification = await client.post(
      `/sla-policy/versions/${versionId}/activate`,
    );
    expect(reactivatedWithoutJustification.status).toBe(200);
    expect(reactivatedWithoutJustification.body).toMatchObject({
      versionNumber: 2,
      state: "active",
    });

    const fallbackAudit = await testDb("audit_history")
      .where({
        entity_type: "sla_policy",
        entity_id: String(versionId),
        action_type: "sla_policy.activate",
      })
      .orderBy("audit_id", "desc")
      .first();
    expect(fallbackAudit).toMatchObject({ note: payload.justification });
  });

  it("rejeita corpo de ativação inválido", async () => {
    const { client } = await loginAs("Administrador", "admin@neo.com");

    const created = await client.post("/sla-policy/versions", await createPayload());
    const versionId = (created.body as { versionId: number }).versionId;

    for (const body of [{ justification: "   " }, { motivo: "campo desconhecido" }]) {
      const response = await client.post(`/sla-policy/versions/${versionId}/activate`, body);
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ code: "validation_error" });
    }

    // Corpo vazio é o mesmo que nenhum corpo: a justificativa é opcional.
    const emptyBody = await client.post(`/sla-policy/versions/${versionId}/activate`, {});
    expect(emptyBody.status).toBe(200);
    expect(emptyBody.body).toMatchObject({ versionNumber: 2, state: "active" });
  });

  it("devolve 404 para versão inexistente e 403 sem manage", async () => {
    const { client } = await loginAs("Administrador", "admin@neo.com");
    const missing = await client.post("/sla-policy/versions/999999/activate");
    expect(missing.status).toBe(404);
    expect(missing.body).toMatchObject({ code: "sla_policy_version_not_found" });

    const viewer = await loginAs("Visualizador", "visualizador@neo.com");
    expect((await viewer.client.post("/sla-policy/versions/2/activate")).status).toBe(403);
  });
});
