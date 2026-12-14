import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  expectErrorEnvelope,
  startTestServer,
  TestClient,
  type TestServer,
} from "../helpers/http.ts";
import {
  closeTestDb,
  DEFAULT_TEST_PASSWORD,
  insertAdmin,
  insertUser,
  resetTestDb,
  testDb,
} from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(async () => {
  await resetTestDb();
});

afterEach(async () => {
  vi.resetAllMocks();
  await testDb.raw("DROP VIEW IF EXISTS schema_export_check_view");
});

afterAll(async () => {
  await server.close();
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

describe("HTTP real — exportação de schema do banco", () => {
  it("Administrador baixa o .sql com tabelas, índices e views, e a ação é auditada", async () => {
    const admin = await insertAdmin({ email: "admin.export@neo.com" });
    await testDb.raw("CREATE VIEW schema_export_check_view AS SELECT 1 AS value");

    const client = await login("admin.export@neo.com");
    const response = await client.get("/portal-config/export.sql");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/sql");
    expect(response.headers.get("content-disposition")).toMatch(
      /attachment; filename="schema-\d{4}-\d{2}-\d{2}\.sql"/,
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");

    expect(response.text).toContain("CREATE TABLE");
    expect(response.text).toContain("CREATE INDEX");
    expect(response.text).toContain('CREATE VIEW "public"."schema_export_check_view"');

    const audits = await testDb("audit_history").where({
      entity_type: "settings",
      action_type: "settings.export_sql",
      user_id: admin.user_id,
    });

    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      entity_id: "settings",
      change_origin: "admin",
    });

    const exported = JSON.parse(String(audits[0].new_value)) as Record<string, unknown>;
    expect(exported).toMatchObject({
      tables: expect.any(Number),
      indexes: expect.any(Number),
      views: 1,
      bytes: expect.any(Number),
    });
    expect(Number(exported.tables)).toBeGreaterThan(0);
    expect(Number(exported.bytes)).toBeGreaterThan(0);
  });

  it("rejeita perfil que não é Administrador e não grava auditoria", async () => {
    await insertUser({ email: "analista.export@neo.com", profileName: "analista" });

    const client = await login("analista.export@neo.com");
    const response = await client.get("/portal-config/export.sql");

    expectErrorEnvelope(response, {
      statusCode: 403,
      message: /Administrador/,
    });

    const audits = await testDb("audit_history").where({
      action_type: "settings.export_sql",
    });
    expect(audits).toHaveLength(0);
  });
});
