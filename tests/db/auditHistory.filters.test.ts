import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  listAuditHistory,
  listAuditHistoryForExport,
} from "../../src/modules/auditHistory/auditHistory.repository.ts";
import { closeTestDb, insertAdmin, resetTestDb, testDb } from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const ALL = { responsibleUserId: null } as const;

let adminId: number;

beforeEach(async () => {
  await resetTestDb();
  const admin = await insertAdmin();
  adminId = admin.user_id;

  await testDb.raw(`ALTER TABLE audit_history DISABLE TRIGGER USER`);
  await testDb("audit_history").insert([
    {
      entity_type: "user",
      entity_id: "10",
      action_type: "user.create",
      user_id: adminId,
      note: "Conta criada 100% manual",
      occurred_at: "2026-12-01T15:00:00Z",
    },
    {
      entity_type: "request",
      entity_id: "PROTO-1",
      action_type: "request.status_change",
      user_id: null,
      occurred_at: "2026-12-10T15:00:00Z",
    },
    {
      entity_type: "request",
      entity_id: "PROTO-2",
      action_type: "request.status_change",
      user_id: null,
      // 02:00 UTC = 23:00 do dia 14 em Brasília.
      occurred_at: "2026-12-15T02:00:00Z",
    },
  ]);
  await testDb.raw(`ALTER TABLE audit_history ENABLE TRIGGER USER`);
});

afterAll(async () => {
  await closeTestDb();
});

async function actionTypes(filters: Parameters<typeof listAuditHistory>[0]): Promise<string[]> {
  const { items } = await listAuditHistory(filters, ALL);
  return items.map((item) => item.action_type);
}

describe("filtros do histórico de auditoria (Postgres real)", () => {
  it("filtra por actionType exato e por tipo de log", async () => {
    expect(await actionTypes({ actionType: "user.create" })).toEqual(["user.create"]);
    expect(await actionTypes({ entityType: "request" })).toHaveLength(2);
  });

  it("filtra por nome do usuário sem diferenciar maiúsculas", async () => {
    const { full_name: name } = (await testDb("users").where({ user_id: adminId }).first()) as {
      full_name: string;
    };
    expect(await actionTypes({ user: name.toUpperCase().slice(0, 3) })).toEqual(["user.create"]);
  });

  it("aplica o intervalo de datas no fuso de Brasília", async () => {
    expect(await actionTypes({ from: "2026-12-14", to: "2026-12-14" })).toEqual([
      "request.status_change",
    ]);
    expect(await actionTypes({ from: "2026-12-15", to: "2026-12-15" })).toEqual([]);
    expect(await actionTypes({ to: "2026-12-05" })).toEqual(["user.create"]);
  });

  it("busca em protocolo e nota tratando % como texto literal", async () => {
    expect(await actionTypes({ search: "PROTO-2" })).toEqual(["request.status_change"]);
    expect(await actionTypes({ search: "100%" })).toEqual(["user.create"]);
    expect(await actionTypes({ search: "%" })).toEqual(["user.create"]);
  });

  it("trata _ como texto literal e não como curinga", async () => {
    await testDb.raw(`ALTER TABLE audit_history DISABLE TRIGGER USER`);
    await testDb("audit_history").insert({
      entity_type: "user",
      entity_id: "11",
      action_type: "user.update",
      user_id: adminId,
      note: "ref_A1",
      occurred_at: "2026-12-02T15:00:00Z",
    });
    await testDb.raw(`ALTER TABLE audit_history ENABLE TRIGGER USER`);

    expect(await actionTypes({ search: "ref_A1" })).toEqual(["user.update"]);
    expect(await actionTypes({ search: "ref_" })).toEqual(["user.update"]);
    expect(await actionTypes({ search: "refXA1" })).toEqual([]);
  });

  it("o total reflete os filtros e não a página", async () => {
    const filtered = await listAuditHistory({ entityType: "request", limit: 1, page: 1 }, ALL);
    expect(filtered.total).toBe(2);
    expect(filtered.items).toHaveLength(1);

    const byDate = await listAuditHistory({ from: "2026-12-14", to: "2026-12-14" }, ALL);
    expect(byDate.total).toBe(1);

    const none = await listAuditHistory({ search: "inexistente-xyz" }, ALL);
    expect(none.total).toBe(0);
  });

  it("ordena por data e mantém o total independente da página", async () => {
    const desc = await listAuditHistory({ order: "desc", limit: 1, page: 1 }, ALL);
    const asc = await listAuditHistory({ order: "asc", limit: 1, page: 1 }, ALL);
    expect(desc.total).toBe(3);
    expect(desc.items[0]?.action_type).toBe("request.status_change");
    expect(asc.items[0]?.action_type).toBe("user.create");
  });

  it("a exportação usa os mesmos filtros", async () => {
    const rows = await listAuditHistoryForExport({ actionType: "user.create" }, ALL);
    expect(rows).toHaveLength(1);
  });
});
