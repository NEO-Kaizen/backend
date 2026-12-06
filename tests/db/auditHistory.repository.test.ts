import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  closeTestDb,
  insertAdmin,
  insertUser,
  resetTestDb,
  testDb,
} from "../helpers/testDb.ts";
import { listAuditHistory } from "../../src/modules/auditHistory/auditHistory.repository.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

beforeEach(async () => {
  await resetTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

interface AuditRowInput {
  entityType?: string;
  entityId?: string;
  actionType?: string;
  userId?: number | null;
  occurredAt?: Date;
  note?: string | null;
}

async function insertAudit(input: AuditRowInput = {}): Promise<number> {
  const [row] = (await testDb("audit_history")
    .insert({
      entity_type: input.entityType ?? "request",
      entity_id: input.entityId ?? "MAAT-1",
      action_type: input.actionType ?? "request.assign",
      user_id: input.userId ?? null,
      occurred_at: input.occurredAt ?? new Date("2026-07-02T09:05:00.000Z"),
      note: input.note ?? null,
    })
    .returning("audit_id")) as Array<{ audit_id: number }>;

  if (!row) {
    throw new Error("Falha ao inserir evento de auditoria de teste.");
  }

  return Number(row.audit_id);
}

function entityIds(items: Array<{ entity_id: string }>): string[] {
  return items.map((item) => item.entity_id);
}

describe("auditHistory.repository (Postgres real)", () => {
  it("filtra período inclusivo no fuso de Brasília", async () => {
    // 31/08/2026 22:00 em Brasília (01/09 01:00 UTC).
    await insertAudit({
      entityId: "BR-31-08",
      occurredAt: new Date("2026-09-01T01:00:00.000Z"),
    });
    // 01/09/2026 00:00 em Brasília (01/09 03:00 UTC).
    await insertAudit({
      entityId: "BR-01-09",
      occurredAt: new Date("2026-09-01T03:00:00.000Z"),
    });

    const august31 = await listAuditHistory({
      page: 1,
      limit: 20,
      from: "2026-08-31",
      to: "2026-08-31",
    });
    expect(entityIds(august31.items)).toEqual(["BR-31-08"]);
    expect(august31.total).toBe(1);

    const september1 = await listAuditHistory({
      page: 1,
      limit: 20,
      from: "2026-09-01",
      to: "2026-09-01",
    });
    expect(entityIds(september1.items)).toEqual(["BR-01-09"]);
    expect(september1.total).toBe(1);
  });

  it("filtra por usuário e por Sistema", async () => {
    const roberta = await insertUser({
      fullName: "Roberta Analista",
      email: "roberta@test.com",
    });
    const admin = await insertAdmin({
      fullName: "Administrador Teste",
      email: "admin@test.com",
    });

    await insertAudit({ entityId: "ROBERTA", userId: roberta.user_id });
    await insertAudit({ entityId: "SISTEMA", userId: null });
    await insertAudit({ entityId: "ADMIN", userId: admin.user_id });

    const byRoberta = await listAuditHistory({ page: 1, limit: 20, user: "roberta" });
    expect(entityIds(byRoberta.items)).toEqual(["ROBERTA"]);

    const bySystem = await listAuditHistory({ page: 1, limit: 20, user: "Sistema" });
    expect(entityIds(bySystem.items)).toEqual(["SISTEMA"]);
  });

  it("busca por rótulo de ação e de entidade, ignorando caixa e acento", async () => {
    await insertAudit({ entityId: "UNASSIGN", actionType: "request.unassign" });
    await insertAudit({
      entityId: "MAPPING",
      entityType: "mapping",
      actionType: "mapping.complete",
    });

    const byActionLabel = await listAuditHistory({
      page: 1,
      limit: 20,
      search: "Atribuição removida",
    });
    expect(entityIds(byActionLabel.items)).toEqual(["UNASSIGN"]);

    const byActionLabelWithoutAccent = await listAuditHistory({
      page: 1,
      limit: 20,
      search: "atribuicao removida",
    });
    expect(entityIds(byActionLabelWithoutAccent.items)).toEqual(["UNASSIGN"]);

    const byEntityLabel = await listAuditHistory({
      page: 1,
      limit: 20,
      search: "Mapeamento",
    });
    expect(entityIds(byEntityLabel.items)).toEqual(["MAPPING"]);

    const byCode = await listAuditHistory({
      page: 1,
      limit: 20,
      search: "request.unassign",
    });
    expect(entityIds(byCode.items)).toEqual(["UNASSIGN"]);
  });

  it("trata curingas como texto literal e busca nota e identificador", async () => {
    await insertAudit({
      entityId: "MAAT-100%",
      note: "NFe 50%_!",
    });
    await insertAudit({ entityId: "OUTRO", note: "sem curinga" });

    const percent = await listAuditHistory({ page: 1, limit: 20, search: "%" });
    expect(entityIds(percent.items)).toEqual(["MAAT-100%"]);

    const underscore = await listAuditHistory({ page: 1, limit: 20, search: "_" });
    expect(entityIds(underscore.items)).toEqual(["MAAT-100%"]);

    const byNote = await listAuditHistory({
      page: 1,
      limit: 20,
      search: "sem curinga",
    });
    expect(entityIds(byNote.items)).toEqual(["OUTRO"]);

    const byEntityId = await listAuditHistory({ page: 1, limit: 20, search: "MAAT" });
    expect(entityIds(byEntityId.items)).toEqual(["MAAT-100%"]);
  });

  it("ordena por data e identificador e pagina com total filtrado", async () => {
    await insertAudit({ entityId: "A", occurredAt: new Date("2026-07-01T10:00:00.000Z") });
    await insertAudit({ entityId: "B", occurredAt: new Date("2026-07-02T10:00:00.000Z") });
    await insertAudit({ entityId: "C", occurredAt: new Date("2026-07-03T10:00:00.000Z") });

    const descending = await listAuditHistory({ page: 1, limit: 20, order: "desc" });
    expect(entityIds(descending.items)).toEqual(["C", "B", "A"]);

    const ascending = await listAuditHistory({ page: 1, limit: 20, order: "asc" });
    expect(entityIds(ascending.items)).toEqual(["A", "B", "C"]);

    const secondPage = await listAuditHistory({ page: 2, limit: 2, order: "asc" });
    expect(secondPage.total).toBe(3);
    expect(entityIds(secondPage.items)).toEqual(["C"]);
  });

  it("combina período, tipo de ação e usuário", async () => {
    const roberta = await insertUser({
      fullName: "Roberta Analista",
      email: "roberta2@test.com",
    });
    const august = new Date("2026-08-20T09:00:00.000Z");

    await insertAudit({
      entityId: "COMBINA",
      actionType: "request.triage",
      userId: roberta.user_id,
      occurredAt: august,
    });
    await insertAudit({
      entityId: "OUTRO_TIPO",
      actionType: "request.assign",
      userId: roberta.user_id,
      occurredAt: august,
    });
    await insertAudit({
      entityId: "OUTRO_USUARIO",
      actionType: "request.triage",
      userId: null,
      occurredAt: august,
    });

    const result = await listAuditHistory({
      page: 1,
      limit: 20,
      from: "2026-08-01",
      to: "2026-08-31",
      actionType: "request.triage",
      user: "Roberta",
    });

    expect(result.total).toBe(1);
    expect(entityIds(result.items)).toEqual(["COMBINA"]);
  });
});
