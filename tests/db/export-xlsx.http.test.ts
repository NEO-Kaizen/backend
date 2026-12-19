import ExcelJS from "exceljs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { recordAudit } from "../../src/shared/audit/auditLogger.ts";
import {
  cleanupTestUploads,
  startTestServer,
  TestClient,
  type TestServer,
} from "../helpers/http.ts";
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

const REQUESTS = [
  { protocol: "EXP-0001", department: "Operações", priority: "Alta" },
  { protocol: "EXP-0002", department: "Financeiro", priority: "Baixa" },
] as const;

async function seedRequests(): Promise<void> {
  const status = await testDb("statuses").where({ name: "Aguardando triagem" }).first("status_id");
  const category = await testDb("categories").first("category_id");
  if (!status || !category) throw new Error("Dados de referência ausentes no banco de teste.");

  for (const [index, item] of REQUESTS.entries()) {
    const priority = await testDb("priorities")
      .where({ level: item.priority })
      .first("priority_id");
    if (!priority) throw new Error(`Prioridade ausente no seed: ${item.priority}`);

    const [requester] = (await testDb("requesters")
      .insert({
        full_name: `Solicitante EXP ${index + 1}`,
        corporate_email: `exp${index + 1}@neo.com`,
        area: "TI",
        department: item.department,
        manager_name: "Gestor de Teste",
      })
      .returning("requester_id")) as Array<{ requester_id: string }>;
    if (!requester) throw new Error("Falha ao inserir solicitante de teste.");

    await testDb("requests").insert({
      request_id: 9501 + index,
      protocol: item.protocol,
      requester_id: requester.requester_id,
      category_id: category.category_id,
      status_id: status.status_id,
      priority_id: priority.priority_id,
      title: `Título ${item.protocol}`,
      request_type: "Automação",
      process_name: `Processo ${item.protocol}`,
      need_description: "Necessidade de teste.",
      problem_opportunity: "Problema de teste.",
      expected_result: "Resultado de teste.",
      justification: "Justificativa de teste.",
      process_description: "Descrição operacional.",
      process_steps: "Passo 1; passo 2.",
      systems_used: "Sistema de teste",
      execution_frequency: "Diário",
      approximate_volume: "100/dia",
      people_involved: 2,
      average_duration: "1h",
      estimated_monthly_effort: 10,
      has_manual_controls: false,
      main_risks: "Riscos de teste.",
      client_impact: "Impacto de teste.",
      operational_impact: "Médio",
      desired_deadline: "2099-12-31",
      perceived_criticality: "Alta",
      created_by: "teste@neo.com",
    });
  }
}

async function login(email: string): Promise<TestClient> {
  const client = new TestClient(server.baseUrl);
  const response = await client.post("/auth/login", {
    email,
    password: DEFAULT_TEST_PASSWORD,
  });
  expect(response.status).toBe(200);
  return client;
}

async function readXlsx(buffer: Buffer): Promise<{
  sheetName: string;
  headers: string[];
  rows: Array<Record<string, string>>;
}> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const worksheet = workbook.worksheets[0];
  if (!worksheet) throw new Error("Workbook sem worksheet.");

  const rawRows: string[][] = [];
  worksheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const values = Array.isArray(row.values) ? row.values.slice(1) : [];
    rawRows[rowNumber] = values.map((value) => {
      if (value instanceof Date) return value.toISOString();
      if (value && typeof value === "object" && "text" in value) return String(value.text);
      return value === null || value === undefined ? "" : String(value);
    });
  });

  const headerRowNumber = rawRows.findIndex((values) =>
    values?.some((value) => value === "Protocolo" || value === "ID"),
  );
  if (headerRowNumber === -1) return { sheetName: worksheet.name, headers: [], rows: [] };

  const headers = rawRows[headerRowNumber] ?? [];
  const rows: Array<Record<string, string>> = [];
  for (let index = headerRowNumber + 1; index < rawRows.length; index += 1) {
    const values = rawRows[index] ?? [];
    if (values.every((value) => value === "")) continue;
    const record: Record<string, string> = {};
    headers.forEach((header, columnIndex) => {
      if (header) record[header] = values[columnIndex] ?? "";
    });
    rows.push(record);
  }

  return { sheetName: worksheet.name, headers, rows };
}

async function createUserAuditEvent(userId: number, entityId: string): Promise<void> {
  await testDb.transaction(async (trx) => {
    await recordAudit(trx, {
      entityType: "user",
      actionType: "user.update",
      entityId,
      userId,
      previousValue: "antes",
      newValue: "depois",
      note: "nota interna",
      ipAddress: "127.0.0.1",
      changeOrigin: "admin",
    });
  });
}

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(async () => {
  await resetTestDb();
  await seedRequests();
  await insertUser({
    profileName: "administrador",
    email: "admin@export.test",
    fullName: "Admin Export",
  });
  await insertUser({
    profileName: "visualizador",
    email: "viewer@export.test",
    fullName: "Viewer Export",
  });
  await insertUser({
    profileName: "analista",
    email: "analyst@export.test",
    fullName: "Analyst Export",
  });
});

afterAll(async () => {
  await server.close();
  await cleanupTestUploads();
  await closeTestDb();
});

describe("DB - Exportação XLSX", () => {
  it("exporta a fila em XLSX respeitando filtro e campos, e audita report.export_queue", async () => {
    const admin = await login("admin@export.test");

    const response = await admin.getBinary(
      "/reports/requests.xlsx?priority=Alta&fields=protocol,priority",
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(response.headers.get("content-disposition")).toMatch(
      /attachment; filename="solicitacoes-\d{4}-\d{2}-\d{2}\.xlsx"/,
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");

    const sheet = await readXlsx(response.buffer);
    expect(sheet.headers).toEqual(["Protocolo", "Prioridade"]);
    expect(sheet.rows).toEqual([{ Protocolo: "EXP-0001", Prioridade: "Alta" }]);

    const auditRow = await testDb("audit_history")
      .where({ entity_type: "report", action_type: "report.export_queue" })
      .orderBy("audit_id", "desc")
      .first<{ entity_id: string; new_value: string }>();
    expect(auditRow?.entity_id).toBe("queue");
    expect(JSON.parse(auditRow?.new_value ?? "{}")).toMatchObject({
      format: "xlsx",
      rowCount: 1,
      fields: ["protocol", "priority"],
      filters: { priority: "Alta" },
      presetId: null,
    });
  });

  it("aplica preset, sobrescreve filtro explícito e isola presets por usuário", async () => {
    const admin = await login("admin@export.test");
    const viewer = await login("viewer@export.test");

    const created = await admin.post<{ id: number }>("/export-presets", {
      resource: "queue",
      name: "Fila Alta",
      config: { filters: { priority: "Alta" }, fields: ["protocol", "priority"] },
    });
    expect(created.status).toBe(201);

    const duplicate = await admin.post("/export-presets", {
      resource: "queue",
      name: "Fila Alta",
      config: { filters: { priority: "Alta" }, fields: ["protocol"] },
    });
    expect(duplicate.status).toBe(409);

    const invalidFilters = await admin.post("/export-presets", {
      resource: "queue",
      name: "Filtro inválido",
      config: { filters: { priority: "Inexistente" }, fields: ["protocol"] },
    });
    expect(invalidFilters.status).toBe(400);

    const invalidFields = await admin.post("/export-presets", {
      resource: "queue",
      name: "Campo inválido",
      config: { filters: {}, fields: ["ip_address"] },
    });
    expect(invalidFields.status).toBe(400);

    const presetId = created.body.id;
    const fromPreset = await readXlsx(
      (await admin.getBinary(`/reports/requests.xlsx?presetId=${presetId}`)).buffer,
    );
    expect(fromPreset.headers).toEqual(["Protocolo", "Prioridade"]);
    expect(fromPreset.rows).toEqual([{ Protocolo: "EXP-0001", Prioridade: "Alta" }]);

    const override = await readXlsx(
      (
        await admin.getBinary(
          `/reports/requests.xlsx?presetId=${presetId}&priority=Baixa&fields=protocol,priority`,
        )
      ).buffer,
    );
    expect(override.rows).toEqual([{ Protocolo: "EXP-0002", Prioridade: "Baixa" }]);

    const otherUser = await viewer.getBinary(`/reports/requests.xlsx?presetId=${presetId}`);
    expect(otherUser.status).toBe(404);

    const invalidDelete = await admin.del("/export-presets/nao-e-id");
    expect(invalidDelete.status).toBe(400);

    const deleted = await admin.del(`/export-presets/${presetId}`);
    expect(deleted.status).toBe(204);
    expect((await admin.del(`/export-presets/${presetId}`)).status).toBe(404);
  });

  it("oculta campos sensíveis dos logs para Visualizador e lista atores distintos", async () => {
    const adminUser = await testDb("users")
      .where({ email: "admin@export.test" })
      .first<{ user_id: number; full_name: string }>();
    if (!adminUser) throw new Error("Admin de teste não encontrado.");
    await createUserAuditEvent(Number(adminUser.user_id), "user-export-1");

    const admin = await login("admin@export.test");
    const viewer = await login("viewer@export.test");
    const fields =
      "audit_id,actor_name,previous_value,new_value,note,last_technical_message,ip_address,change_origin";

    const adminExport = await admin.getBinary(
      `/audit-history/export.xlsx?entityType=user&fields=${fields}`,
    );
    expect(adminExport.status).toBe(200);
    expect(adminExport.headers.get("cache-control")).toBe("private, no-store");
    const adminSheet = await readXlsx(adminExport.buffer);
    expect(adminSheet.headers).toContain("Valor Anterior");
    expect(adminSheet.headers).toContain("Valor Novo");
    expect(adminSheet.headers).toContain("Nota/Justificativa");
    expect(adminSheet.headers).toContain("IP");

    const viewerExport = await viewer.getBinary(
      `/audit-history/export.xlsx?entityType=user&fields=${fields}`,
    );
    expect(viewerExport.status).toBe(200);
    const viewerSheet = await readXlsx(viewerExport.buffer);
    expect(viewerSheet.headers).not.toContain("Valor Anterior");
    expect(viewerSheet.headers).not.toContain("Valor Novo");
    expect(viewerSheet.headers).not.toContain("Nota/Justificativa");
    expect(viewerSheet.headers).not.toContain("Mensagem Técnica");
    expect(viewerSheet.headers).not.toContain("IP");
    expect(viewerSheet.headers).toContain("Usuário (ator)");

    const auditLogRow = await testDb("audit_history")
      .where({
        entity_type: "report",
        action_type: "report.export_audit_logs",
        user_id: adminUser.user_id,
      })
      .orderBy("audit_id", "desc")
      .first<{ entity_id: string; new_value: string; change_origin: string | null }>();
    expect(auditLogRow?.entity_id).toBe("audit_logs");
    expect(auditLogRow?.change_origin).toBe("admin");
    expect(JSON.parse(auditLogRow?.new_value ?? "{}")).toMatchObject({
      format: "xlsx",
      filters: { entityType: "user" },
      presetId: null,
    });

    const listResponse = await admin.get<{
      actors: Array<{ userId: number; displayName: string | null }>;
    }>("/audit-history?entityType=user");
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.actors).toContainEqual({
      userId: Number(adminUser.user_id),
      displayName: adminUser.full_name,
    });
  });

  it("valida filtros do histórico de logs na listagem e na exportação com 400", async () => {
    const admin = await login("admin@export.test");

    for (const path of ["/audit-history", "/audit-history/export.xlsx"]) {
      for (const query of [
        "from=2026-02-30",
        "to=2026-04-31",
        "from=2026-12-10&to=2026-12-01",
        "order=sideways",
        "from=12/10/2026",
      ]) {
        const response = await admin.get(`${path}?${query}`);
        expect(response.status, `${path}?${query}`).toBe(400);
      }
    }

    // O 400 do intervalo invertido vem antes de resolver o preset.
    const withMissingPreset = await admin.get(
      "/audit-history/export.xlsx?presetId=999999&from=2026-12-10&to=2026-12-01",
    );
    expect(withMissingPreset.status).toBe(400);
  });

  it("aplica ao preset de logs os novos filtros, com a query explícita prevalecendo", async () => {
    const adminUser = await testDb("users")
      .where({ email: "admin@export.test" })
      .first<{ user_id: number }>();
    if (!adminUser) throw new Error("Admin de teste não encontrado.");
    await createUserAuditEvent(Number(adminUser.user_id), "user-export-preset");

    const admin = await login("admin@export.test");
    const created = await admin.post<{ id: number }>("/export-presets", {
      resource: "audit_logs",
      name: "Logs de usuário",
      config: {
        filters: { entityType: "user", search: "user-export-preset", order: "asc" },
        fields: ["audit_id", "entity_id"],
      },
    });
    expect(created.status).toBe(201);

    const fromPreset = await readXlsx(
      (await admin.getBinary(`/audit-history/export.xlsx?presetId=${created.body.id}`)).buffer,
    );
    expect(fromPreset.rows).toHaveLength(1);

    const overridden = await readXlsx(
      (
        await admin.getBinary(
          `/audit-history/export.xlsx?presetId=${created.body.id}&search=nao-existe-mesmo`,
        )
      ).buffer,
    );
    expect(overridden.rows).toHaveLength(0);
  });

  it("nega exportações e presets para Analista", async () => {
    const analyst = await login("analyst@export.test");

    expect((await analyst.get("/reports/requests.xlsx")).status).toBe(403);
    expect((await analyst.get("/audit-history/export.xlsx")).status).toBe(403);
    expect((await analyst.get("/export-presets?resource=queue")).status).toBe(403);
    expect(
      (
        await analyst.post("/export-presets", {
          resource: "queue",
          name: "Sem permissão",
          config: { filters: {}, fields: ["protocol"] },
        })
      ).status,
    ).toBe(403);
  });
});
