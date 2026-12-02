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
  failAuditWrites,
  insertAdmin,
  insertUser,
  resetTestDb,
  restoreAuditWrites,
  testDb,
} from "../helpers/testDb.ts";

// RF09 + RN13 com persistência real: o Anexo criado no `POST /requests` é
// baixado pelas rotas novas e cada acesso vira uma linha em `audit_history`.
vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const PDF_CONTENT = "%PDF-1.4 anexo RF09";

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(async () => {
  await resetTestDb();
});

afterAll(async () => {
  await server.close();
  await cleanupTestUploads();
  await closeTestDb();
});

async function createRequestWithAttachment(): Promise<{ protocol: string; attachmentId: string }> {
  const client = new TestClient(server.baseUrl);
  const form = new FormData();
  form.append("payload", JSON.stringify(makeRequestPayload()));
  form.append("attachments", new File([PDF_CONTENT], "fluxo.pdf", { type: "application/pdf" }));

  const response = await client.request("POST", "/requests", { rawBody: form });
  expect(response.status).toBe(201);

  const { protocol } = response.body as { protocol: string };
  const request = await testDb("requests").where({ protocol }).first("request_id");
  const attachment = await testDb("attachments")
    .where({ request_id: request.request_id })
    .first("attachment_id");
  return { protocol, attachmentId: attachment.attachment_id };
}

async function loggedClient(email: string): Promise<TestClient> {
  const client = new TestClient(server.baseUrl);
  const login = await client.post("/auth/login", { email, password: DEFAULT_TEST_PASSWORD });
  expect(login.status).toBe(200);
  return client;
}

describe("HTTP real — download de Anexos (RF09)", () => {
  it("Administrador baixa o Anexo e o ZIP; cada acesso é auditado", async () => {
    const admin = await insertAdmin();
    const { protocol, attachmentId } = await createRequestWithAttachment();
    const client = await loggedClient("admin@neo.com");

    const detail = await client.get<{
      attachments: { downloadUrl: string; canDownload: boolean }[];
    }>(`/requests/${protocol}/internal`);
    expect(detail.status).toBe(200);
    expect(detail.body.attachments[0]).toMatchObject({
      canDownload: true,
      downloadUrl: `/requests/${protocol}/attachments/${attachmentId}`,
    });

    const file = await client.get(detail.body.attachments[0]?.downloadUrl ?? "");
    expect(file.status).toBe(200);
    expect(file.text).toBe(PDF_CONTENT);

    const archive = await client.get(`/requests/${protocol}/attachments/archive`);
    expect(archive.status).toBe(200);
    expect(archive.headers.get("content-type")).toBe("application/zip");

    const events = await testDb("audit_history")
      .where({ entity_type: "request", entity_id: protocol })
      .whereIn("action_type", ["request.download_attachment", "request.download_attachments"])
      .orderBy("audit_id", "asc");
    expect(events).toEqual([
      expect.objectContaining({
        action_type: "request.download_attachment",
        user_id: admin.user_id,
        new_value: "fluxo.pdf",
        change_origin: "admin",
      }),
      expect.objectContaining({
        action_type: "request.download_attachments",
        user_id: admin.user_id,
        new_value: "1 anexo",
        note: "fluxo.pdf",
      }),
    ]);
  });

  it("Solicitante de outra solicitação recebe 404 e só a Tentativa é auditada", async () => {
    const intruder = await insertUser({ profileName: "solicitante", email: "intruso@neo.com" });
    const { protocol } = await createRequestWithAttachment();
    const client = await loggedClient("intruso@neo.com");

    const archive = await client.get(`/requests/${protocol}/attachments/archive`);
    expect(archive.status).toBe(404);
    expect((archive.body as { code?: string }).code).toBe("request_not_found");

    const events = await testDb("audit_history").where({ entity_id: protocol });
    expect(events.filter((event) => String(event.action_type).includes("attachment"))).toEqual([]);
    expect(events).toContainEqual(
      expect.objectContaining({
        action_type: "request.access_denied",
        user_id: intruder.user_id,
      }),
    );
  });

  it("Solicitante dono baixa os próprios Anexos", async () => {
    // `makeRequestPayload` declara maria@neo.com como Solicitante.
    await insertUser({ profileName: "solicitante", email: "maria@neo.com" });
    const { protocol, attachmentId } = await createRequestWithAttachment();
    const client = await loggedClient("maria@neo.com");

    const file = await client.get(`/requests/${protocol}/attachments/${attachmentId}`);
    expect(file.status).toBe(200);
    expect(file.text).toBe(PDF_CONTENT);
  });

  it("sem registro de auditoria não há download (RN13)", async () => {
    await insertAdmin();
    const { protocol, attachmentId } = await createRequestWithAttachment();
    const client = await loggedClient("admin@neo.com");

    await failAuditWrites();
    try {
      const file = await client.get(`/requests/${protocol}/attachments/${attachmentId}`);
      expect(file.status).toBe(500);
      expect(file.text).not.toContain(PDF_CONTENT);
    } finally {
      await restoreAuditWrites();
    }
  });
});
