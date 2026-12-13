import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";
import { startTestServer, TestClient, type TestServer } from "../helpers/http.ts";
import {
  closeTestDb,
  DEFAULT_TEST_PASSWORD,
  insertAdmin,
  resetTestDb,
  testDb,
} from "../helpers/testDb.ts";
import {
  makeSlaPolicyCustomTriggers,
  makeSlaPolicyFreeCalendar,
  makeSlaPolicyPayload,
} from "../helpers/factories.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

let server: TestServer;

async function loginAsAdministrator() {
  const user = await insertAdmin();
  const client = new TestClient(server.baseUrl);
  const login = await client.post("/auth/login", {
    email: user.email,
    password: DEFAULT_TEST_PASSWORD,
  });

  expect(login.status).toBe(200);
  return { client, user };
}

/** Grade livre: fuso diferente, sábado, horários deslocados e dois feriados. */
function customPolicyPayload() {
  const payload = makeSlaPolicyPayload();

  payload.calendar = makeSlaPolicyFreeCalendar();
  payload.consumptionTriggers = makeSlaPolicyCustomTriggers();

  return payload;
}

function blockAudits(versionId: number) {
  return testDb("audit_history")
    .where({ entity_id: String(versionId) })
    .whereIn("entity_type", ["sla_calendar", "sla_holiday", "sla_alert_rule"])
    .orderBy("audit_id");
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

describe("calendário e gatilhos de consumo", () => {
  it("aceita grade livre, feriados e limiares, devolve na leitura e audita cada bloco", async () => {
    const { client, user } = await loginAsAdministrator();
    const payload = customPolicyPayload();

    const created = await client.post("/sla-policy/versions", payload);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      state: "draft",
      calendar: payload.calendar,
      consumptionTriggers: payload.consumptionTriggers,
    });

    const versionId = (created.body as { versionId: number }).versionId;
    const detail = await client.get(`/sla-policy/versions/${versionId}`);
    expect(detail.status).toBe(200);
    expect(detail.body).toMatchObject({
      calendar: payload.calendar,
      consumptionTriggers: payload.consumptionTriggers,
    });

    expect((await client.post(`/sla-policy/versions/${versionId}/activate`)).status).toBe(200);

    const active = await client.get("/sla-policy");
    expect(active.status).toBe(200);
    expect(active.body).toMatchObject({
      calendar: payload.calendar,
      consumptionTriggers: payload.consumptionTriggers,
    });

    const audits = await blockAudits(versionId);
    expect(audits.map((audit) => audit.action_type).sort()).toEqual(
      [
        "sla_calendar.update",
        "sla_holiday.create",
        "sla_holiday.create",
        "sla_alert_rule.update",
      ].sort(),
    );
    expect(audits.every((audit) => audit.user_id === user.user_id)).toBe(true);

    const calendarAudit = audits.find((audit) => audit.action_type === "sla_calendar.update");
    expect(calendarAudit?.previous_value).toContain('"timezone":"America/Sao_Paulo"');
    expect(calendarAudit?.new_value).toContain('"timezone":"America/Manaus"');

    const holidayAudits = audits.filter((audit) => audit.action_type === "sla_holiday.create");
    expect(holidayAudits.map((audit) => audit.previous_value)).toEqual([null, null]);
    expect(holidayAudits.map((audit) => audit.new_value).join(" ")).toContain('"name":"Natal"');
    expect(holidayAudits.map((audit) => audit.new_value).join(" ")).toContain(
      '"name":"Aniversário da cidade de São Paulo"',
    );
    expect(holidayAudits.map((audit) => audit.new_value).join(" ")).toContain(
      '"scopeValue":"3550308"',
    );

    const triggerAudit = audits.find((audit) => audit.action_type === "sla_alert_rule.update");
    expect(triggerAudit?.previous_value).toContain('"thresholdPercent":70');
    expect(triggerAudit?.new_value).toContain('"thresholdPercent":50');
  });

  it("audita a remoção de feriado ao criar uma versão sem ele", async () => {
    const { client, user } = await loginAsAdministrator();

    const first = await client.post("/sla-policy/versions", customPolicyPayload());
    const firstVersionId = (first.body as { versionId: number }).versionId;
    expect((await client.post(`/sla-policy/versions/${firstVersionId}/activate`)).status).toBe(200);

    const withoutHolidays = customPolicyPayload();
    withoutHolidays.calendar.holidays = [];
    withoutHolidays.justification = "Remoção dos feriados";

    const second = await client.post("/sla-policy/versions", withoutHolidays);
    expect(second.status).toBe(201);

    const secondVersionId = (second.body as { versionId: number }).versionId;
    const audits = await blockAudits(secondVersionId);

    expect(audits.map((audit) => audit.action_type).sort()).toEqual(
      ["sla_holiday.remove", "sla_holiday.remove"].sort(),
    );
    expect(audits.every((audit) => audit.user_id === user.user_id)).toBe(true);
    expect(audits.map((audit) => audit.previous_value).join(" ")).toContain('"name":"Natal"');
    expect(audits.map((audit) => audit.new_value)).toEqual([null, null]);
  });

  it("audita a troca de nome do mesmo feriado como remoção e criação", async () => {
    const { client, user } = await loginAsAdministrator();

    const first = await client.post("/sla-policy/versions", customPolicyPayload());
    const firstVersionId = (first.body as { versionId: number }).versionId;
    expect((await client.post(`/sla-policy/versions/${firstVersionId}/activate`)).status).toBe(200);

    const changedDescription = customPolicyPayload();
    changedDescription.calendar.holidays = changedDescription.calendar.holidays.map((holiday) =>
      holiday.date === "2026-12-25" ? { ...holiday, name: "Natal (feriado nacional)" } : holiday,
    );
    changedDescription.justification = "Correção do nome do feriado";

    const second = await client.post("/sla-policy/versions", changedDescription);
    expect(second.status).toBe(201);

    const secondVersionId = (second.body as { versionId: number }).versionId;
    const audits = await blockAudits(secondVersionId);

    expect(audits.map((audit) => audit.action_type).sort()).toEqual(
      ["sla_holiday.create", "sla_holiday.remove"].sort(),
    );
    expect(audits.every((audit) => audit.user_id === user.user_id)).toBe(true);
    expect(audits.map((audit) => audit.previous_value).join(" ")).toContain('"name":"Natal"');
    expect(audits.map((audit) => audit.new_value).join(" ")).toContain(
      '"name":"Natal (feriado nacional)"',
    );
  });

  it("rejeita fuso inválido na criação, antes de qualquer ativação", async () => {
    const { client } = await loginAsAdministrator();
    const payload = customPolicyPayload();
    payload.calendar.timezone = "Marte/Olympus_Mons";

    const created = await client.post("/sla-policy/versions", payload);

    expect(created.status).toBe(400);
    expect(created.body).toMatchObject({ code: "validation_error" });
  });

  it("não audita blocos que continuam iguais à versão vigente", async () => {
    const { client } = await loginAsAdministrator();

    const created = await client.post("/sla-policy/versions", makeSlaPolicyPayload());
    const versionId = (created.body as { versionId: number }).versionId;

    expect(await blockAudits(versionId)).toHaveLength(0);
  });

  it("não audita bloco quando só a ordem de intervalos ou limiares muda", async () => {
    const { client } = await loginAsAdministrator();
    const payload = makeSlaPolicyPayload();
    payload.calendar.intervals = [...payload.calendar.intervals].reverse();
    payload.consumptionTriggers = [...payload.consumptionTriggers].reverse();

    const created = await client.post("/sla-policy/versions", payload);
    expect(created.status).toBe(201);

    const versionId = (created.body as { versionId: number }).versionId;
    expect(await blockAudits(versionId)).toHaveLength(0);
  });
});
