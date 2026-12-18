import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";
import { invalidateActivePolicyCache } from "../../src/modules/sla/sla.cache.ts";
import type { SlaTimezoneListResponseDTO } from "../../src/modules/DTOs/sla/SlaPolicy.dto.ts";
import { startTestServer, TestClient, type TestServer } from "../helpers/http.ts";
import {
  closeTestDb,
  DEFAULT_TEST_PASSWORD,
  insertUser,
  resetTestDb,
  testDb,
} from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

let server: TestServer;

async function loginAs(profileName: string, email: string): Promise<TestClient> {
  await insertUser({ email, profileName, password: DEFAULT_TEST_PASSWORD });
  const client = new TestClient(server.baseUrl);
  const login = await client.post("/auth/login", { email, password: DEFAULT_TEST_PASSWORD });

  expect(login.status).toBe(200);
  return client;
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

describe("GET /sla-policy/timezones", () => {
  it("exige sessão válida", async () => {
    const client = new TestClient(server.baseUrl);
    const response = await client.get("/sla-policy/timezones");

    expect(response.status).toBe(401);
  });

  it("nega quem não tem sla_policy:read", async () => {
    const client = await loginAs("Analista", "analista-tz@neo.com");
    const response = await client.get("/sla-policy/timezones");

    expect(response.status).toBe(403);
  });

  it("devolve os fusos IANA aceitos na criação de versão", async () => {
    const client = await loginAs("Administrador", "admin-tz@neo.com");
    const response = await client.get("/sla-policy/timezones");

    expect(response.status).toBe(200);
    const body = response.body as SlaTimezoneListResponseDTO;
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data).toContain("America/Sao_Paulo");
    expect(body.data).toContain("America/Manaus");
    expect(body.data.every((timeZone) => typeof timeZone === "string")).toBe(true);
  });
});

describe("GET /sla-policy", () => {
  it("exige sessão válida", async () => {
    const client = new TestClient(server.baseUrl);
    const response = await client.get("/sla-policy");

    expect(response.status).toBe(401);
  });

  it("nega quem não tem sla_policy:read", async () => {
    const client = await loginAs("Analista", "analista@neo.com");
    const response = await client.get("/sla-policy");

    expect(response.status).toBe(403);
  });

  it("devolve a versão vigente com todos os blocos de configuração", async () => {
    const client = await loginAs("Administrador", "admin@neo.com");
    const response = await client.get("/sla-policy");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      versionNumber: 1,
      state: "active",
      justification: "Versão de fábrica da Política de SLA.",
      createdBy: "seed",
      activatedBy: "seed",
    });
    expect((response.body as { effectiveFrom: string }).effectiveFrom).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
    expect((response.body as { cutoverAt: string }).cutoverAt).toMatch(/T/);

    const body = response.body as {
      stages: Array<{ stageKey: string; slaEnabled: boolean }>;
      targets: Array<{
        stageKey: string;
        context: string | null;
        priorityId: number;
        targetMinutes: number;
      }>;
      development: { defaultHours: number; minHours: number; maxHours: number };
      calendar: {
        timezone: string;
        intervals: Array<{ weekday: number; startTime: string; endTime: string }>;
        holidays: unknown[];
      };
      consumptionTriggers: Array<{ stageKey: string; thresholdPercent: number }>;
    };

    expect(body.stages).toHaveLength(5);
    expect(body.stages.every((stage) => stage.slaEnabled)).toBe(true);

    expect(body.targets).toHaveLength(20);
    const target = (stageKey: string, context: string | null, priorityId: number) =>
      body.targets.find(
        (candidate) =>
          candidate.stageKey === stageKey &&
          candidate.context === context &&
          candidate.priorityId === priorityId,
      );

    expect(target("assignment", "assignment_triage", 4)?.targetMinutes).toBe(240);
    expect(target("assignment", "assignment_mapping", 1)?.targetMinutes).toBe(240);
    expect(target("triage", null, 4)?.targetMinutes).toBe(480);
    expect(target("triage", null, 1)?.targetMinutes).toBe(2400);
    expect(target("mapping", null, 4)?.targetMinutes).toBe(1440);
    expect(target("mapping", null, 1)?.targetMinutes).toBe(4800);
    expect(target("homologation", null, 4)?.targetMinutes).toBe(480);
    expect(target("development", null, 1)).toBeUndefined();

    expect(body.development).toEqual({ defaultHours: 40, minHours: 4, maxHours: 160 });

    expect(body.calendar.timezone).toBe("America/Sao_Paulo");
    expect(body.calendar.intervals).toHaveLength(10);
    expect(body.calendar.holidays).toEqual([]);
    expect(body.calendar.intervals[0]).toMatchObject({
      weekday: 1,
      startTime: "09:00",
      endTime: "12:00",
    });

    expect(body.consumptionTriggers).toHaveLength(15);
  });

  it("permite a leitura ao Visualizador", async () => {
    const client = await loginAs("Visualizador", "visualizador@neo.com");
    const response = await client.get("/sla-policy");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ state: "active", versionNumber: 1 });
  });

  it("responde 404 quando não há versão ativa e invalida o cache de leitura", async () => {
    const client = await loginAs("Administrador", "admin@neo.com");

    const first = await client.get("/sla-policy");
    expect(first.status).toBe(200);

    await testDb("sla_policy_versions").where({ state: "active" }).update({ state: "superseded" });

    const cached = await client.get("/sla-policy");
    expect(cached.status).toBe(200);

    invalidateActivePolicyCache();

    const response = await client.get("/sla-policy");
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({
      statusCode: 404,
      code: "sla_policy_no_active_version",
    });
  });
});
