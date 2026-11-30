import ExcelJS from "exceljs";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { getAuthState } from "../../src/modules/auth/auth.repository.ts";
import {
  listAuditHistory,
  listAuditHistoryForExport,
} from "../../src/modules/auditHistory/auditHistory.repository.ts";
import { makeAuthState, makeToken } from "../helpers/factories.ts";
import { startTestServer, type TestServer } from "../helpers/http.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { createFakeDb } = await import("../helpers/fakeDb.ts");
  return { default: createFakeDb() };
});

vi.mock("../../src/modules/auth/auth.repository.ts", () => ({
  getAuthState: vi.fn(),
}));

vi.mock("../../src/modules/auditHistory/auditHistory.repository.ts", () => ({
  listAuditHistory: vi.fn(),
  listAuditHistoryForExport: vi.fn(),
  findAuditHistoryById: vi.fn(),
  listAuditHistoryByProtocol: vi.fn(),
}));

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

afterAll(async () => {
  await server.close();
});

function session(profile: "administrador" | "gestor" | "analista"): RequestInit {
  vi.mocked(getAuthState).mockResolvedValue(makeAuthState({ profile_name: profile }));
  return { headers: { cookie: `session_id=${makeToken()}` } };
}

it.each(["administrador", "gestor"] as const)(
  "entrega ao perfil %s a planilha com os resultados além da página consultada",
  async (profile) => {
    const filters = {
      from: "2026-09-20",
      to: "2026-09-20",
      user: "Operadora fictícia",
      entityType: "request",
      actionType: "request.assign",
      search: "exemplo",
      order: "asc",
      limit: "1",
      page: "2",
    };
    const rows = [
      {
        audit_id: 1,
        entity_type: "request",
        entity_id: "EXEMPLO-1",
        note: "=1+1 exemplo",
        action_type: filters.actionType,
        user_id: 7,
        actor_name: filters.user,
        occurred_at: new Date("2026-09-20T03:00:00Z"),
      },
      {
        audit_id: 2,
        entity_type: "request",
        entity_id: "EXEMPLO-2",
        note: null,
        action_type: filters.actionType,
        user_id: 7,
        actor_name: filters.user,
        occurred_at: new Date("2026-09-21T02:59:59Z"),
      },
    ];
    vi.mocked(listAuditHistory).mockResolvedValue({ items: rows.slice(1), total: rows.length });
    vi.mocked(listAuditHistoryForExport).mockResolvedValue(rows);
    const url = `${server.baseUrl}/audit-history?${new URLSearchParams(filters)}`;
    const auth = session(profile);
    const listing = await fetch(url, auth);
    expect(listing.status).toBe(200);
    expect(await listing.json()).toMatchObject({
      total: 2,
      page: 2,
      limit: 1,
      items: [{ audit_id: 2, description: "Solicitações · EXEMPLO-2" }],
    });

    const response = await fetch(`${url}&format=xlsx`, auth);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("content-type")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(response.headers.get("content-disposition")).toContain("historico-de-logs.xlsx");
    expect(listAuditHistory).toHaveBeenCalledWith({ ...filters, limit: 1, page: 2 });
    expect(listAuditHistoryForExport).toHaveBeenCalledWith({
      ...filters,
      limit: 1,
      page: 2,
      format: "xlsx",
    });

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await response.arrayBuffer());
    const sheet = workbook.getWorksheet(1);
    const readRow = (row: number) =>
      Array.from({ length: 4 }, (_, column) => sheet?.getCell(row, column + 1).value);
    expect(sheet?.rowCount).toBe(3);
    expect(readRow(1)).toEqual(["Data e hora (Brasília)", "Usuário", "Tipo de ação", "Descrição"]);
    expect(readRow(2)).toEqual([
      "20/09/2026, 00:00:00",
      filters.user,
      filters.actionType,
      "=1+1 exemplo",
    ]);
    expect(readRow(3)).toEqual([
      "20/09/2026, 23:59:59",
      filters.user,
      filters.actionType,
      "Solicitações · EXEMPLO-2",
    ]);
  },
);

it("protege a exportação pelas mesmas regras de autenticação e autorização da consulta", async () => {
  const url = `${server.baseUrl}/audit-history`;
  const analyst = session("analista");
  for (const query of ["", "?format=xlsx"]) {
    expect((await fetch(url + query)).status).toBe(401);
    expect((await fetch(url + query, analyst)).status).toBe(403);
  }
  expect(listAuditHistory).not.toHaveBeenCalled();
  expect(listAuditHistoryForExport).not.toHaveBeenCalled();
});

it.each(["from=2026-09-21&to=2026-09-20", "from=0000-01-01", "search=%00"])(
  "rejeita filtros inválidos (%s) antes de consultar os registros",
  async (query) => {
    const auth = session("administrador");
    const url = `${server.baseUrl}/audit-history?${query}&format=xlsx`;
    expect((await fetch(url, auth)).status).toBe(400);
    expect(listAuditHistoryForExport).not.toHaveBeenCalled();
  },
);
