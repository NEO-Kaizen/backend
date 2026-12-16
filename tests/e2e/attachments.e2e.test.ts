import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import Config from "../../src/configs.ts";
import type { InternalRequestRow } from "../../src/shared/types/requests.ts";
import type { StoredAttachmentRow } from "../../src/modules/attachments/attachments.repository.ts";
import { BASE_PROFILES } from "../../src/shared/catalog/baseProfiles.ts";
import { makeAuthState, makeToken, PROFILE_IDS } from "../helpers/factories.ts";
import {
  cleanupTestUploads,
  expectErrorEnvelope,
  startTestServer,
  TestClient,
  type TestServer,
} from "../helpers/http.ts";

// RF09 — contrato HTTP de visualização/download de Anexos com a persistência
// mockada na fronteira (repositories) e arquivos reais no ATTACHMENT_DIR de teste.
vi.mock("../../src/database/conection.ts", async () => {
  const { createFakeDb } = await import("../helpers/fakeDb.ts");
  return { default: createFakeDb() };
});

vi.mock("../../src/modules/auth/auth.repository.ts", () => ({
  getAuthState: vi.fn(),
  listUserPermissions: vi.fn(),
  listProfilePermissions: vi.fn(),
}));

// A trilha real (snapshot de Perfil do ator etc.) é provada na suíte `db`.
vi.mock("../../src/shared/audit/auditLogger.ts", () => ({ recordAudit: vi.fn() }));

vi.mock("../../src/modules/requests/requests.repository.ts", () => ({
  findInternalRequestByProtocol: vi.fn(),
}));

vi.mock("../../src/modules/attachments/attachments.repository.ts", () => ({
  findRequestAttachment: vi.fn(),
  listRequestAttachments: vi.fn(),
  recordAttachmentAccess: vi.fn(),
}));

const auditLogger = await import("../../src/shared/audit/auditLogger.ts");
const authRepository = await import("../../src/modules/auth/auth.repository.ts");
const requestsRepository = await import("../../src/modules/requests/requests.repository.ts");
const attachmentsRepository =
  await import("../../src/modules/attachments/attachments.repository.ts");

const PROTOCOL = "MAAT-ABCD-EFGH";
const PDF_ID = "cc000000-0000-4000-8000-000000000001";
const PNG_ID = "cc000000-0000-4000-8000-000000000002";
const PDF_CONTENT = "%PDF-1.4 anexo de teste";
const PNG_CONTENT = "png-bytes";

let server: TestServer;

function makeRequestRow(overrides: Partial<InternalRequestRow> = {}): InternalRequestRow {
  return {
    request_id: "1",
    protocol: PROTOCOL,
    requester_user_id: 10,
    requester_email: "dono@neo.com",
    assignee_user_id: 20,
    mapping_user_id: null,
    ...overrides,
  } as InternalRequestRow;
}

function makeAttachmentRow(overrides: Partial<StoredAttachmentRow> = {}): StoredAttachmentRow {
  return {
    attachment_id: PDF_ID,
    file_name: "relatório.pdf",
    file_path: "rf09-relatorio.pdf",
    content_type: "application/pdf",
    size_bytes: String(PDF_CONTENT.length),
    uploaded_at: new Date("2026-09-01T10:00:00Z"),
    ...overrides,
  };
}

type Profile = "solicitante" | "analista" | "visualizador" | "administrador";
const LABEL_BY_PROFILE = {
  solicitante: "Solicitante",
  analista: "Analista",
  visualizador: "Visualizador",
  administrador: "Administrador",
} as const;

/** Concessões do Perfil base — a mesma matriz que o seed grava (`BASE_PROFILES`). */
function permissionRowsFor(profileLabel: string) {
  const profile = BASE_PROFILES.find((candidate) => candidate.profileName === profileLabel);
  return (profile?.permissions ?? []).map(({ key, custody }) => ({
    permission_key: key,
    custody,
  }));
}

/** Sessão de um Perfil base: identidade e Perfil vêm do banco (mockado), nunca do JWT. */
function sessionAs(profile: Profile, id: string, email = "ator@neo.com"): Record<string, string> {
  const label = LABEL_BY_PROFILE[profile];
  vi.mocked(authRepository.getAuthState).mockResolvedValue(
    makeAuthState({ profile_name: profile, profile_id: PROFILE_IDS[label] as number, email }),
  );
  vi.mocked(authRepository.listUserPermissions).mockResolvedValue(permissionRowsFor(label));
  vi.mocked(authRepository.listProfilePermissions).mockResolvedValue(permissionRowsFor(label));
  return { cookie: `session_id=${makeToken({ id, email })}` };
}

function accessDeniedEntries() {
  return vi
    .mocked(auditLogger.recordAudit)
    .mock.calls.map(([, entry]) => entry)
    .filter((entry) => entry.actionType === "request.access_denied");
}

async function rawGet(pathname: string, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(`${server.baseUrl}${pathname}`, { headers, signal: AbortSignal.timeout(5_000) });
}

beforeAll(async () => {
  server = await startTestServer();
  await mkdir(path.resolve(Config.ATTACHMENT_DIR), { recursive: true });
  await writeFile(path.resolve(Config.ATTACHMENT_DIR, "rf09-relatorio.pdf"), PDF_CONTENT);
  await writeFile(path.resolve(Config.ATTACHMENT_DIR, "rf09-print.png"), PNG_CONTENT);
});

beforeEach(() => {
  vi.mocked(auditLogger.recordAudit).mockResolvedValue("1");
  vi.mocked(requestsRepository.findInternalRequestByProtocol).mockResolvedValue(makeRequestRow());
  vi.mocked(attachmentsRepository.recordAttachmentAccess).mockResolvedValue(undefined);
});

afterAll(async () => {
  await server.close();
  await cleanupTestUploads();
});

describe("E2E — GET /requests/:protocol/attachments/:attachmentId (RF09)", () => {
  it("exige sessão", async () => {
    const client = new TestClient(server.baseUrl);
    const response = await client.get(`/requests/${PROTOCOL}/attachments/${PDF_ID}`);
    expectErrorEnvelope(response, { statusCode: 401 });
  });

  it("entrega o arquivo ao dono com headers de download e audita (RN13)", async () => {
    vi.mocked(attachmentsRepository.findRequestAttachment).mockResolvedValue(makeAttachmentRow());

    const response = await rawGet(
      `/requests/${PROTOCOL}/attachments/${PDF_ID}`,
      sessionAs("solicitante", "10", "dono@neo.com"),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(PDF_CONTENT);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(
      "attachment; filename=\"relatorio.pdf\"; filename*=UTF-8''relat%C3%B3rio.pdf",
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(attachmentsRepository.findRequestAttachment).toHaveBeenCalledWith("1", PDF_ID);
    expect(attachmentsRepository.recordAttachmentAccess).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: "request",
        actionType: "request.download_attachment",
        entityId: PROTOCOL,
        userId: 10,
        newValue: "relatório.pdf",
        changeOrigin: "requester",
      }),
    );
  });

  it("abre inline com disposition=inline e audita como visualização", async () => {
    vi.mocked(attachmentsRepository.findRequestAttachment).mockResolvedValue(makeAttachmentRow());

    const response = await rawGet(
      `/requests/${PROTOCOL}/attachments/${PDF_ID}?disposition=inline`,
      sessionAs("administrador", "99"),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toMatch(/^inline; /);
    expect(attachmentsRepository.recordAttachmentAccess).toHaveBeenCalledWith(
      expect.objectContaining({ actionType: "request.view_attachment", changeOrigin: "admin" }),
    );
  });

  it("responde 404 uniforme ao Solicitante que não é dono e registra a Tentativa", async () => {
    const client = new TestClient(server.baseUrl);
    const response = await client.get(
      `/requests/${PROTOCOL}/attachments/${PDF_ID}`,
      sessionAs("solicitante", "11", "outro@neo.com"),
    );

    expectErrorEnvelope(response, { statusCode: 404, message: "Solicitação não encontrada" });
    expect((response.body as { code?: string }).code).toBe("request_not_found");
    expect(attachmentsRepository.findRequestAttachment).not.toHaveBeenCalled();
    expect(attachmentsRepository.recordAttachmentAccess).not.toHaveBeenCalled();
    expect(accessDeniedEntries()).toEqual([
      expect.objectContaining({
        entityId: PROTOCOL,
        userId: 11,
        deniedPermissionKeys: ["request:track", "request:read"],
      }),
    ]);
  });

  it("responde 404 ao Analista sem Custódia e libera o Responsável", async () => {
    vi.mocked(attachmentsRepository.findRequestAttachment).mockResolvedValue(makeAttachmentRow());

    const denied = await rawGet(
      `/requests/${PROTOCOL}/attachments/${PDF_ID}`,
      sessionAs("analista", "21"),
    );
    expect(denied.status).toBe(404);
    expect(accessDeniedEntries()).toHaveLength(1);

    const allowed = await rawGet(
      `/requests/${PROTOCOL}/attachments/${PDF_ID}`,
      sessionAs("analista", "20"),
    );
    expect(allowed.status).toBe(200);

    // Designado do Mapeamento corrente também tem Custódia de `request:read`.
    vi.mocked(requestsRepository.findInternalRequestByProtocol).mockResolvedValue(
      makeRequestRow({ assignee_user_id: null, mapping_user_id: 22 }),
    );
    const mappingAssignee = await rawGet(
      `/requests/${PROTOCOL}/attachments/${PDF_ID}`,
      sessionAs("analista", "22"),
    );
    expect(mappingAssignee.status).toBe(200);
  });

  it("responde 404 quando o Anexo não é da solicitação ou o arquivo sumiu", async () => {
    vi.mocked(attachmentsRepository.findRequestAttachment).mockResolvedValueOnce(null);
    const missingRow = await rawGet(
      `/requests/${PROTOCOL}/attachments/${PDF_ID}`,
      sessionAs("visualizador", "30"),
    );
    expect(missingRow.status).toBe(404);

    vi.mocked(attachmentsRepository.findRequestAttachment).mockResolvedValueOnce(
      makeAttachmentRow({ file_path: "nao-existe.pdf" }),
    );
    const client = new TestClient(server.baseUrl);
    const missingFile = await client.get(
      `/requests/${PROTOCOL}/attachments/${PDF_ID}`,
      sessionAs("visualizador", "30"),
    );
    expectErrorEnvelope(missingFile, { statusCode: 404 });
    expect((missingFile.body as { code?: string }).code).toBe("attachment_file_unavailable");
    expect(attachmentsRepository.recordAttachmentAccess).not.toHaveBeenCalled();
  });

  it("valida o id do Anexo e o parâmetro disposition", async () => {
    const client = new TestClient(server.baseUrl);
    const badId = await client.get(
      `/requests/${PROTOCOL}/attachments/nao-uuid`,
      sessionAs("visualizador", "30"),
    );
    expectErrorEnvelope(badId, { statusCode: 400 });

    const badDisposition = await client.get(
      `/requests/${PROTOCOL}/attachments/${PDF_ID}?disposition=evil`,
      sessionAs("visualizador", "30"),
    );
    expectErrorEnvelope(badDisposition, { statusCode: 400 });
  });
});

describe("E2E — GET /requests/:protocol/attachments/archive (RF09)", () => {
  it("entrega um ZIP com todos os Anexos e audita o download", async () => {
    vi.mocked(attachmentsRepository.listRequestAttachments).mockResolvedValue([
      makeAttachmentRow(),
      makeAttachmentRow({
        attachment_id: PNG_ID,
        file_name: "relatório.pdf",
        file_path: "rf09-print.png",
        content_type: "image/png",
      }),
    ]);

    const response = await rawGet(
      `/requests/${PROTOCOL}/attachments/archive`,
      sessionAs("solicitante", "10", "dono@neo.com"),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect(response.headers.get("content-disposition")).toBe(
      `attachment; filename="anexos-${PROTOCOL}.zip"; filename*=UTF-8''anexos-${PROTOCOL}.zip`,
    );

    const archive = Buffer.from(await response.arrayBuffer());
    expect(archive.readUInt32LE(0)).toBe(0x04034b50);
    expect(archive.includes(Buffer.from(PDF_CONTENT))).toBe(true);
    expect(archive.includes(Buffer.from(PNG_CONTENT))).toBe(true);
    expect(archive.includes(Buffer.from("relatório (2).pdf"))).toBe(true);

    expect(attachmentsRepository.recordAttachmentAccess).toHaveBeenCalledWith(
      expect.objectContaining({
        actionType: "request.download_attachments",
        entityId: PROTOCOL,
        newValue: "2 anexos",
        note: "relatório.pdf, relatório (2).pdf",
      }),
    );
  });

  it("responde 404 com código quando não há Anexos", async () => {
    vi.mocked(attachmentsRepository.listRequestAttachments).mockResolvedValue([]);

    const client = new TestClient(server.baseUrl);
    const response = await client.get(
      `/requests/${PROTOCOL}/attachments/archive`,
      sessionAs("administrador", "99"),
    );

    expectErrorEnvelope(response, {
      statusCode: 404,
      message: "Esta solicitação não possui anexos.",
    });
    expect((response.body as { code?: string }).code).toBe("request_has_no_attachments");
    expect(attachmentsRepository.recordAttachmentAccess).not.toHaveBeenCalled();
  });

  it("responde 404 para protocolo inexistente", async () => {
    vi.mocked(requestsRepository.findInternalRequestByProtocol).mockResolvedValue(null);

    const client = new TestClient(server.baseUrl);
    const response = await client.get(
      `/requests/${PROTOCOL}/attachments/archive`,
      sessionAs("administrador", "99"),
    );

    expectErrorEnvelope(response, { statusCode: 404, message: "Solicitação não encontrada" });
    expect((response.body as { code?: string }).code).toBe("request_not_found");
  });
});
