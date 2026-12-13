import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";
import { saveFiles } from "../../src/shared/storage/fileStorage.ts";
import { makeRequestPayload } from "../helpers/factories.ts";
import {
  cleanupTestUploads,
  expectErrorEnvelope,
  startTestServer,
  TestClient,
  type TestServer,
} from "../helpers/http.ts";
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

afterAll(async () => {
  await server.close();
  await cleanupTestUploads();
  await closeTestDb();
});

const PUBLIC_ERROR = "Valide seus dados para acompanhar esta solicitação.";

const PDF_CONTENT = "%PDF-1.4 anexo RF09";

function multerFile(name: string, mimeType: string, content: string): Express.Multer.File {
  const buffer = Buffer.from(content);
  return {
    fieldname: mimeType === "application/pdf" ? "attachments" : "file",
    originalname: name,
    encoding: "7bit",
    mimetype: mimeType,
    size: buffer.length,
    buffer,
    stream: undefined as never,
    destination: "",
    filename: "",
    path: "",
  };
}

function requestForm(name: string, email: string, files: Array<[string, string, string]> = []) {
  const payload = makeRequestPayload();
  payload.requester.fullName = name;
  payload.requester.corporateEmail = email;

  const form = new FormData();
  form.append("payload", JSON.stringify(payload));
  for (const [fileName, mimeType, content] of files) {
    form.append("attachments", new File([content], fileName, { type: mimeType }));
  }
  return form;
}

function requesterIdentity(name: string, email: string): Record<string, string> {
  return {
    "x-requester-identity": JSON.stringify({ name, email }),
  };
}

async function login(client: TestClient, email: string): Promise<void> {
  const response = await client.post("/auth/login", {
    email,
    password: DEFAULT_TEST_PASSWORD,
  });
  expect(response.status).toBe(200);
}

async function createRequest(
  client: TestClient,
  name: string,
  email: string,
  files: Array<[string, string, string]> = [],
): Promise<{ protocol: string; requestId: string }> {
  const response = await client.request("POST", "/requests", {
    rawBody: requestForm(name, email, files),
  });
  expect(response.status).toBe(201);

  const { protocol } = response.body as { protocol: string };
  const request = await testDb("requests").where({ protocol }).first("request_id");
  return { protocol, requestId: String(request?.request_id) };
}

const createPublicRequest = createRequest;

async function assignAnalyst(requestId: string, analystUserId: number): Promise<void> {
  const professionalId = randomUUID();
  await testDb("details_professional").insert({
    professional_id: professionalId,
    user_id: analystUserId,
    job_title: "Analista",
    status: "active",
    capacity: 8,
  });
  await testDb("requests").where({ request_id: requestId }).update({
    professional_id: professionalId,
  });
}

async function createPendingItem(requestId: string): Promise<string> {
  const pendingItemId = randomUUID();
  await testDb("pending_items").insert({
    pending_item_id: pendingItemId,
    request_id: requestId,
    batch_id: randomUUID(),
    type: "observation",
    description: "Envie o comprovante",
    comment: "Envie o comprovante",
    status: "requested",
    request_attachment: true,
    created_by: "analista@neo.com",
  });
  return pendingItemId;
}

async function createPendingAttachment(
  requestId: string,
  fileName = "pendencia.pdf",
  content = "%PDF-1.4 pendencia",
): Promise<string> {
  const pendingItemId = await createPendingItem(requestId);

  const [saved] = await saveFiles([multerFile(fileName, "application/pdf", content)]);
  if (!saved) throw new Error("Falha ao salvar anexo de fixture.");

  const attachmentId = randomUUID();
  await testDb("attachments").insert({
    attachment_id: attachmentId,
    request_id: requestId,
    pending_item_id: pendingItemId,
    file_name: saved.fileName,
    file_path: saved.storageKey,
    content_type: saved.mimeType,
    size_bytes: saved.sizeBytes,
    uploaded_by: "solicitante@neo.com",
  });

  return attachmentId;
}

function requesterUpdatePayload() {
  const payload = makeRequestPayload();
  return {
    requester: {
      area: payload.requester.area,
      department: payload.requester.department,
      manager: payload.requester.manager,
      additionalContact: payload.requester.additionalContact,
    },
    demand: payload.demand,
    operational: payload.operational,
    complementary: payload.complementary,
    schedulePreferences: payload.schedulePreferences,
  };
}

async function createOwnedRequest(
  client: TestClient,
  email: string,
  files: Array<[string, string, string]> = [],
): Promise<{ protocol: string; requestId: string }> {
  await insertUser({
    email,
    fullName: "Dono da Solicitação",
    profileName: "Solicitante",
  });
  await login(client, email);
  return createRequest(client, "Dono da Solicitação", email, files);
}

describe("GET /requests/:protocol/attachments/:attachmentId", () => {
  it("libera o download para o Responsável da triagem e barra quem não tem custódia", async () => {
    const publicClient = new TestClient(server.baseUrl);
    const { protocol, requestId } = await createPublicRequest(
      publicClient,
      "Maria Solicitante",
      "maria@neo.com",
      [["documento.pdf", "application/pdf", "%PDF-1.4 original"]],
    );
    const attachment = await testDb("attachments").where({ request_id: requestId }).first();
    expect(attachment).toBeTruthy();

    const analyst = await insertUser({
      email: "analista@neo.com",
      profileName: "Analista",
    });
    await assignAnalyst(requestId, analyst.user_id);

    const analystClient = new TestClient(server.baseUrl);
    await login(analystClient, "analista@neo.com");

    const download = await analystClient.get(
      `/requests/${encodeURIComponent(protocol)}/attachments/${attachment.attachment_id}`,
    );

    expect(download.status).toBe(200);
    expect(download.text).toBe("%PDF-1.4 original");
    expect(download.headers.get("content-type")).toContain("application/pdf");
    expect(download.headers.get("content-disposition")).toContain("documento.pdf");
    expect(download.headers.get("cache-control")).toContain("private");
    expect(download.headers.get("x-content-type-options")).toBe("nosniff");

    await insertUser({
      email: "outro.analista@neo.com",
      profileName: "Analista",
    });
    const outsiderClient = new TestClient(server.baseUrl);
    await login(outsiderClient, "outro.analista@neo.com");

    const denied = await outsiderClient.get(
      `/requests/${encodeURIComponent(protocol)}/attachments/${attachment.attachment_id}`,
    );
    expectErrorEnvelope(denied, {
      statusCode: 404,
      message: "Solicitação não encontrada",
    });
  });

  describe("PATCH /requests/:protocol: remoção de anexos do Solicitante", () => {
    it("remove logicamente um anexo da solicitação via JSON e audita id e nome", async () => {
      const client = new TestClient(server.baseUrl);
      const { protocol, requestId } = await createOwnedRequest(client, "dono-json@neo.com", [
        ["original.pdf", "application/pdf", "%PDF-1.4 original"],
      ]);
      const attachment = await testDb("attachments").where({ request_id: requestId }).first();
      expect(attachment).toBeTruthy();

      const response = await client.patch(`/requests/${encodeURIComponent(protocol)}`, {
        ...requesterUpdatePayload(),
        removeAttachmentIds: [attachment.attachment_id],
      });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ protocol, updated: true });

      const removed = await testDb("attachments")
        .where({ attachment_id: attachment.attachment_id })
        .first();
      expect(removed?.removed_at).toBeTruthy();

      const audit = await testDb("audit_history")
        .where({ entity_id: protocol, action_type: "request.update" })
        .first();
      expect(audit?.change_origin).toBe("requester");
      expect(JSON.parse(String(audit?.previous_value))).toMatchObject({
        attachmentsRemoved: [{ id: attachment.attachment_id, fileName: "original.pdf" }],
      });
      expect(JSON.parse(String(audit?.new_value))).toMatchObject({ attachmentsRemoved: [] });
    });

    it("conta pendências no limite e aceita substituir um anexo via multipart", async () => {
      const client = new TestClient(server.baseUrl);
      const { protocol, requestId } = await createOwnedRequest(client, "dono-multipart@neo.com", [
        ["request-1.pdf", "application/pdf", "%PDF-1.4 request 1"],
        ["request-2.pdf", "application/pdf", "%PDF-1.4 request 2"],
        ["request-3.pdf", "application/pdf", "%PDF-1.4 request 3"],
        ["request-4.pdf", "application/pdf", "%PDF-1.4 request 4"],
      ]);
      await createPendingAttachment(requestId);
      const existing = await testDb("attachments")
        .where({ request_id: requestId, pending_item_id: null })
        .whereNull("conversation_message_id")
        .first();
      expect(existing).toBeTruthy();

      const exceedingLimit = new FormData();
      exceedingLimit.append("payload", JSON.stringify(requesterUpdatePayload()));
      exceedingLimit.append(
        "attachments",
        new File(["%PDF-1.4 excedente"], "excedente.pdf", { type: "application/pdf" }),
      );
      expectErrorEnvelope(
        await client.request("PATCH", `/requests/${encodeURIComponent(protocol)}`, {
          rawBody: exceedingLimit,
        }),
        { statusCode: 400, message: "Máximo de 5 anexos por solicitação." },
      );

      const form = new FormData();
      form.append(
        "payload",
        JSON.stringify({
          ...requesterUpdatePayload(),
          removeAttachmentIds: [existing.attachment_id, existing.attachment_id],
        }),
      );
      form.append(
        "attachments",
        new File(["%PDF-1.4 novo"], "novo.pdf", { type: "application/pdf" }),
      );
      const response = await client.request("PATCH", `/requests/${encodeURIComponent(protocol)}`, {
        rawBody: form,
      });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ protocol, updated: true });
      expect(
        await testDb("attachments")
          .where({ request_id: requestId })
          .whereNull("removed_at")
          .count({ count: "attachment_id" })
          .first()
          .then((row) => Number(row?.count)),
      ).toBe(5);
      expect(
        await testDb("attachments")
          .where({ attachment_id: existing.attachment_id })
          .whereNull("removed_at")
          .first(),
      ).toBeUndefined();
    });

    it("recusa o sexto, ignora removidos e recusa IDs de origem, solicitação ou estado inválidos", async () => {
      const client = new TestClient(server.baseUrl);
      const { protocol, requestId } = await createOwnedRequest(client, "dono-invalido@neo.com", [
        ["request-1.pdf", "application/pdf", "%PDF-1.4 request 1"],
        ["request-2.pdf", "application/pdf", "%PDF-1.4 request 2"],
        ["request-3.pdf", "application/pdf", "%PDF-1.4 request 3"],
        ["request-4.pdf", "application/pdf", "%PDF-1.4 request 4"],
        ["request-5.pdf", "application/pdf", "%PDF-1.4 request 5"],
      ]);
      const sixth = new FormData();
      sixth.append("payload", JSON.stringify(requesterUpdatePayload()));
      sixth.append(
        "attachments",
        new File(["%PDF-1.4 sexto"], "sexto.pdf", { type: "application/pdf" }),
      );
      expectErrorEnvelope(
        await client.request("PATCH", `/requests/${encodeURIComponent(protocol)}`, {
          rawBody: sixth,
        }),
        { statusCode: 400, message: "Máximo de 5 anexos por solicitação." },
      );

      const removedRequestAttachment = await testDb("attachments")
        .where({ request_id: requestId, pending_item_id: null })
        .first();
      const removedId = String(removedRequestAttachment?.attachment_id);
      await testDb("attachments")
        .where({ attachment_id: removedId })
        .update({ removed_at: new Date() });

      const replacement = new FormData();
      replacement.append("payload", JSON.stringify(requesterUpdatePayload()));
      replacement.append(
        "attachments",
        new File(["%PDF-1.4 substituto"], "substituto.pdf", { type: "application/pdf" }),
      );
      expect(
        (
          await client.request("PATCH", `/requests/${encodeURIComponent(protocol)}`, {
            rawBody: replacement,
          })
        ).status,
      ).toBe(200);
      expect(
        await testDb("attachments")
          .where({ request_id: requestId })
          .whereNull("removed_at")
          .count({ count: "attachment_id" })
          .first()
          .then((row) => Number(row?.count)),
      ).toBe(5);

      const pendingId = await createPendingAttachment(requestId);
      const anotherRequest = await createRequest(
        client,
        "Dono da Solicitação",
        "dono-invalido@neo.com",
        [["outro-protocolo.pdf", "application/pdf", "%PDF-1.4 outro protocolo"]],
      );
      const otherRequestAttachment = await testDb("attachments")
        .where({ request_id: anotherRequest.requestId })
        .first();
      const conversation = await testDb("request_conversations")
        .where({ request_id: requestId })
        .first("conversation_id");
      if (!conversation) throw new Error("Conversa não encontrada.");
      const [message] = await testDb("conversation_messages")
        .insert({
          conversation_id: conversation.conversation_id,
          author_user_id: 1,
          author_kind: "requester",
          content: "Mensagem com anexo.",
        })
        .returning("message_id");
      const conversationId = randomUUID();
      await testDb("attachments").insert({
        attachment_id: conversationId,
        request_id: requestId,
        conversation_message_id: message.message_id,
        file_name: "conversa.pdf",
        file_path: "conversa.pdf",
        content_type: "application/pdf",
        size_bytes: 10,
        uploaded_by: "dono-invalido@neo.com",
      });

      for (const attachmentId of [
        pendingId,
        conversationId,
        String(otherRequestAttachment?.attachment_id),
        removedId,
        randomUUID(),
      ]) {
        expectErrorEnvelope(
          await client.patch(`/requests/${encodeURIComponent(protocol)}`, {
            ...requesterUpdatePayload(),
            removeAttachmentIds: [attachmentId],
          }),
          {
            statusCode: 400,
            code: "request_attachment_not_removable",
            message: "Um ou mais anexos não podem ser removidos desta solicitação.",
          },
        );
      }
    });
  });

  it("libera o download para o designado do mapeamento corrente", async () => {
    const publicClient = new TestClient(server.baseUrl);
    const { protocol, requestId } = await createPublicRequest(
      publicClient,
      "Maria Solicitante",
      "maria@neo.com",
      [["mapeamento.pdf", "application/pdf", "%PDF-1.4 mapeamento"]],
    );
    const attachment = await testDb("attachments").where({ request_id: requestId }).first();

    const mapper = await insertUser({
      email: "mapeador@neo.com",
      profileName: "Analista",
    });
    const professionalId = randomUUID();
    await testDb("details_professional").insert({
      professional_id: professionalId,
      user_id: mapper.user_id,
      job_title: "Analista",
      status: "active",
      capacity: 8,
    });
    await testDb("requests").where({ request_id: requestId }).update({
      mapping_professional_id: professionalId,
    });

    const mapperClient = new TestClient(server.baseUrl);
    await login(mapperClient, "mapeador@neo.com");

    const download = await mapperClient.get(
      `/requests/${encodeURIComponent(protocol)}/attachments/${attachment.attachment_id}`,
    );
    expect(download.status).toBe(200);
    expect(download.text).toBe("%PDF-1.4 mapeamento");
  });

  it("deixa o Solicitante autenticado baixar a própria solicitação e bloqueia terceiros", async () => {
    await insertUser({
      email: "dono@neo.com",
      fullName: "Dono da Solicitação",
      profileName: "Solicitante",
    });
    const ownerClient = new TestClient(server.baseUrl);
    await login(ownerClient, "dono@neo.com");

    const { protocol, requestId } = await createRequest(
      ownerClient,
      "Nome do formulário",
      "formulario@neo.com",
      [["comprovante.pdf", "application/pdf", "%PDF-1.4 do dono"]],
    );
    const attachment = await testDb("attachments").where({ request_id: requestId }).first();
    expect(attachment).toBeTruthy();

    const download = await ownerClient.get(
      `/requests/${encodeURIComponent(protocol)}/attachments/${attachment.attachment_id}`,
    );
    expect(download.status).toBe(200);
    expect(download.text).toBe("%PDF-1.4 do dono");

    await insertUser({
      email: "terceiro@neo.com",
      profileName: "Solicitante",
    });
    const outsiderClient = new TestClient(server.baseUrl);
    await login(outsiderClient, "terceiro@neo.com");

    const denied = await outsiderClient.get(
      `/requests/${encodeURIComponent(protocol)}/attachments/${attachment.attachment_id}`,
    );
    expectErrorEnvelope(denied, {
      statusCode: 404,
      message: "Solicitação não encontrada",
    });
  });

  it("devolve id, origem e download ao anexar em uma Pendência", async () => {
    const client = new TestClient(server.baseUrl);
    const { protocol, requestId } = await createPublicRequest(
      client,
      "Maria Solicitante",
      "maria@neo.com",
    );
    const pendingItemId = await createPendingItem(requestId);
    const identity = requesterIdentity("Maria Solicitante", "maria@neo.com");
    const form = new FormData();
    form.append(
      "file",
      new File(["%PDF-1.4 resposta"], "resposta.pdf", { type: "application/pdf" }),
    );

    const response = await client.request(
      "POST",
      `/requests/${encodeURIComponent(protocol)}/pending-items/${pendingItemId}/attachments`,
      { rawBody: form, headers: identity },
    );

    expect(response.status).toBe(201);
    const attachment = response.body as {
      id: string;
      origin: string;
      downloadUrl: string;
      canDownload: boolean;
    };
    expect(attachment).toMatchObject({
      origin: "pending_item",
      canDownload: true,
      downloadUrl: `/requests/${protocol}/attachments/${attachment.id}`,
    });

    const download = await client.get(attachment.downloadUrl, identity);
    expect(download.status).toBe(200);
    expect(download.text).toBe("%PDF-1.4 resposta");
  });

  it("lista anexos com origem e download no tracking e no detalhe interno, sem expor no legado", async () => {
    const client = new TestClient(server.baseUrl);
    const { protocol, requestId } = await createPublicRequest(
      client,
      "Maria Solicitante",
      "maria@neo.com",
      [["original.pdf", "application/pdf", "%PDF-1.4 original"]],
    );
    const pendingAttachmentId = await createPendingAttachment(requestId);
    const original = await testDb("attachments")
      .where({ request_id: requestId, pending_item_id: null })
      .first();
    const identity = requesterIdentity("Maria Solicitante", "maria@neo.com");

    const tracking = await client.get(
      `/requests/${encodeURIComponent(protocol)}/tracking`,
      identity,
    );
    expect(tracking.status).toBe(200);
    const trackingDetails = (tracking.body as { details: { attachments: unknown[] } }).details;
    expect(trackingDetails.attachments).toHaveLength(2);
    expect(trackingDetails.attachments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: original.attachment_id,
          fileName: "original.pdf",
          origin: "request",
          canDownload: true,
          downloadUrl: `/requests/${protocol}/attachments/${original.attachment_id}`,
        }),
        expect.objectContaining({
          id: pendingAttachmentId,
          fileName: "pendencia.pdf",
          origin: "pending_item",
          canDownload: true,
          downloadUrl: `/requests/${protocol}/attachments/${pendingAttachmentId}`,
        }),
      ]),
    );

    const legacy = await client.get(`/requests/${encodeURIComponent(protocol)}`);
    expect(legacy.status).toBe(200);
    expect(legacy.body).not.toHaveProperty("attachments");
    expect(legacy.body).not.toHaveProperty("details");

    await insertAdmin({ email: "admin.anexos@neo.com" });
    const adminClient = new TestClient(server.baseUrl);
    await login(adminClient, "admin.anexos@neo.com");
    const internal = await adminClient.get(`/requests/${encodeURIComponent(protocol)}/internal`);
    expect(internal.status).toBe(200);
    expect((internal.body as { attachments: unknown[] }).attachments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: original.attachment_id,
          origin: "request",
          canDownload: true,
          downloadUrl: `/requests/${protocol}/attachments/${original.attachment_id}`,
        }),
        expect.objectContaining({
          id: pendingAttachmentId,
          origin: "pending_item",
          canDownload: true,
        }),
      ]),
    );

    const pending = await client.get(
      `/requests/${encodeURIComponent(protocol)}/pending-items`,
      identity,
    );
    expect(pending.status).toBe(200);
    const item = (
      pending.body as { items: Array<{ responseAttachments: Array<Record<string, unknown>> }> }
    ).items[0];
    expect(item?.responseAttachments).toEqual([
      expect.objectContaining({
        id: pendingAttachmentId,
        fileName: "pendencia.pdf",
        origin: "pending_item",
        canDownload: true,
        downloadUrl: `/requests/${protocol}/attachments/${pendingAttachmentId}`,
      }),
    ]);
  });

  it("baixa anexos originais e de Pendência no modo PUBLIC com protocolo + nome + e-mail", async () => {
    const client = new TestClient(server.baseUrl);
    const { protocol, requestId } = await createPublicRequest(
      client,
      "Maria Solicitante",
      "maria@neo.com",
      [["original.pdf", "application/pdf", "%PDF-1.4 original"]],
    );
    const pendingAttachmentId = await createPendingAttachment(
      requestId,
      "pendencia.pdf",
      "%PDF-1.4 pendencia",
    );
    const original = await testDb("attachments")
      .where({ request_id: requestId, pending_item_id: null })
      .first();

    const identity = requesterIdentity("  MARIA SOLICITANTE ", "MARIA@NEO.COM");

    const originalDownload = await client.get(
      `/requests/${encodeURIComponent(protocol)}/attachments/${original.attachment_id}`,
      identity,
    );
    expect(originalDownload.status).toBe(200);
    expect(originalDownload.text).toBe("%PDF-1.4 original");

    const pendingDownload = await client.get(
      `/requests/${encodeURIComponent(protocol)}/attachments/${pendingAttachmentId}`,
      identity,
    );
    expect(pendingDownload.status).toBe(200);
    expect(pendingDownload.text).toBe("%PDF-1.4 pendencia");

    const missingIdentity = await client.get(
      `/requests/${encodeURIComponent(protocol)}/attachments/${original.attachment_id}`,
    );
    expectErrorEnvelope(missingIdentity, {
      statusCode: 401,
      message: PUBLIC_ERROR,
    });

    const wrongIdentity = await client.get(
      `/requests/${encodeURIComponent(protocol)}/attachments/${original.attachment_id}`,
      requesterIdentity("Outra Pessoa", "maria@neo.com"),
    );
    expectErrorEnvelope(wrongIdentity, {
      statusCode: 401,
      message: PUBLIC_ERROR,
    });

    const unknownProtocol = await client.get(
      `/requests/MAAT-XXXX-YYYY/attachments/${original.attachment_id}`,
      requesterIdentity("Maria Solicitante", "maria@neo.com"),
    );
    expectErrorEnvelope(unknownProtocol, {
      statusCode: 401,
      message: PUBLIC_ERROR,
    });
    expect(wrongIdentity.body).toEqual(unknownProtocol.body);

    const otherRequest = await createPublicRequest(
      new TestClient(server.baseUrl),
      "Outra Pessoa",
      "outra@neo.com",
      [["outro.pdf", "application/pdf", "%PDF-1.4 outro"]],
    );
    const otherAttachment = await testDb("attachments")
      .where({ request_id: otherRequest.requestId })
      .first();
    const crossRequest = await client.get(
      `/requests/${encodeURIComponent(protocol)}/attachments/${otherAttachment.attachment_id}`,
      identity,
    );
    expectErrorEnvelope(crossRequest, {
      statusCode: 404,
      message: "Anexo não encontrado",
    });

    await testDb("system_settings")
      .where({ settings_id: 1 })
      .update({ solicitation_mode: "AUTHENTICATED" });
    clearAllCaches();

    const authenticatedMode = await client.get(
      `/requests/${encodeURIComponent(protocol)}/attachments/${original.attachment_id}`,
      identity,
    );
    expectErrorEnvelope(authenticatedMode, {
      statusCode: 403,
      message: "Verificação indisponível no modo atual",
    });
  });

  it("não consome o limite de identidade em downloads legítimos", async () => {
    const client = new TestClient(server.baseUrl);
    const { protocol, requestId } = await createPublicRequest(
      client,
      "Maria Solicitante",
      "maria@neo.com",
      [["original.pdf", "application/pdf", "%PDF-1.4 original"]],
    );
    const attachment = await testDb("attachments").where({ request_id: requestId }).first();
    const identity = requesterIdentity("Maria Solicitante", "maria@neo.com");
    const url = `/requests/${encodeURIComponent(protocol)}/attachments/${attachment.attachment_id}`;

    for (let attempt = 0; attempt < 10; attempt += 1) {
      const download = await client.get(url, identity);
      expect(download.status).toBe(200);
    }

    // Se os downloads válidos tivessem consumido o bucket, esta falha já seria 429.
    const wrongIdentity = await client.get(url, requesterIdentity("Outra Pessoa", "outra@neo.com"));
    expectErrorEnvelope(wrongIdentity, {
      statusCode: 401,
      message: PUBLIC_ERROR,
    });
  });

  it("limita as tentativas de identidade no download público", async () => {
    const client = new TestClient(server.baseUrl);
    const { protocol, requestId } = await createPublicRequest(
      client,
      "Maria Solicitante",
      "maria@neo.com",
      [["original.pdf", "application/pdf", "%PDF-1.4 original"]],
    );
    const attachment = await testDb("attachments").where({ request_id: requestId }).first();
    const wrongIdentity = requesterIdentity("Outra Pessoa", "outra@neo.com");
    const url = `/requests/${encodeURIComponent(protocol)}/attachments/${attachment.attachment_id}`;

    for (let attempt = 0; attempt < 10; attempt += 1) {
      const response = await client.get(url, wrongIdentity);
      expectErrorEnvelope(response, {
        statusCode: 401,
        message: PUBLIC_ERROR,
      });
    }

    const blocked = await client.get(url, wrongIdentity);
    expectErrorEnvelope(blocked, {
      statusCode: 429,
      message: "Muitas tentativas. Tente novamente em alguns minutos.",
    });
  });
});

export { PUBLIC_ERROR };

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
