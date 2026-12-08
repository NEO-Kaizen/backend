import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resolvePrivateAttachmentPath } from "../../src/shared/storage/fileStorage.ts";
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
  insertAdmin,
  insertProfessional,
  insertUser,
  resetTestDb,
  testDb,
} from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");

const MEGABYTE = 1024 * 1024;

interface Fixture {
  protocol: string;
  requestId: string;
  requester: Awaited<ReturnType<typeof insertUser>>;
  triage: Awaited<ReturnType<typeof insertUser>>;
  otherAnalyst: Awaited<ReturnType<typeof insertUser>>;
  admin: Awaited<ReturnType<typeof insertAdmin>>;
  triageProfessionalId: string;
}

let server: TestServer;
let fixture: Fixture;

async function makeFixture(): Promise<Fixture> {
  const requester = await insertUser({
    profileName: "solicitante",
    email: "titular@example.invalid",
    fullName: "Solicitante Titular",
  });
  const triage = await insertUser({
    profileName: "analista",
    email: "triagem@example.invalid",
    fullName: "Ana Triagem",
  });
  const otherAnalyst = await insertUser({
    profileName: "analista",
    email: "outro@example.invalid",
    fullName: "Otávio Outro",
  });
  const admin = await insertAdmin({ email: "admin@example.invalid" });

  const triageProfessionalId = await insertProfessional(triage.user_id, "Analista");
  const { protocol } = await registerRequest(makeRequestPayload(), [], requester.user_id);
  const request = await testDb("requests").where({ protocol }).first("request_id");
  if (!request) throw new Error("Falha ao criar a solicitação de teste.");

  return {
    protocol,
    requestId: String(request.request_id),
    requester,
    triage,
    otherAnalyst,
    admin,
    triageProfessionalId,
  };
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

async function assignTriage(): Promise<void> {
  await testDb("requests")
    .where({ protocol: fixture.protocol })
    .update({ professional_id: fixture.triageProfessionalId });
}

function messagesPath(): string {
  return `/requests/${fixture.protocol}/conversation/messages`;
}

function conversationPath(): string {
  return `/requests/${fixture.protocol}/conversation`;
}

function conversationAttachmentPath(attachmentId: string): string {
  return `${conversationPath()}/attachments/${attachmentId}`;
}

function requestAttachmentPath(attachmentId: string): string {
  return `/requests/${fixture.protocol}/attachments/${attachmentId}`;
}

function identity(
  name: string = fixture.requester.full_name,
  email: string = fixture.requester.email,
) {
  return { "x-requester-identity": JSON.stringify({ name, email }) };
}

type UploadFile = { name: string; mimeType: string; bytes: Buffer };

function pdfFile(name = "evidencia.pdf", content = "%PDF-1.4 evidencia"): UploadFile {
  return { name, mimeType: "application/pdf", bytes: Buffer.from(content) };
}

function pngFile(name = "imagem.png", sizeBytes = 128): UploadFile {
  const bytes = Buffer.alloc(Math.max(sizeBytes, 8), 1);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
  return { name, mimeType: "image/png", bytes };
}

function uploadedFile(file: UploadFile): File {
  return new File([new Uint8Array(file.bytes)], file.name, { type: file.mimeType });
}

function messageForm(content: string | undefined, files: UploadFile[] = []): FormData {
  const form = new FormData();
  if (content !== undefined) form.append("content", content);
  for (const file of files) {
    form.append("attachments", uploadedFile(file));
  }
  return form;
}

function editForm(
  content: string | undefined,
  options: { files?: UploadFile[]; removeAttachmentIds?: string[] } = {},
): FormData {
  const form = new FormData();
  if (content !== undefined) form.append("content", content);
  if (options.removeAttachmentIds !== undefined) {
    form.append("removeAttachmentIds", JSON.stringify(options.removeAttachmentIds));
  }
  for (const file of options.files ?? []) {
    form.append("attachments", uploadedFile(file));
  }
  return form;
}

interface MessageBody {
  id: string;
  content: string | null;
  attachments: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    origin: string;
    canDownload: boolean;
    downloadUrl: string;
  }>;
}

async function createMessage(
  client: TestClient,
  content: string | undefined,
  files: UploadFile[] = [],
): Promise<MessageBody> {
  const response = await client.request("POST", messagesPath(), {
    rawBody: messageForm(content, files),
  });
  expect(response.status).toBe(201);
  return response.body as MessageBody;
}

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(async () => {
  await resetTestDb();
  fixture = await makeFixture();
  await assignTriage();
});

afterAll(async () => {
  await server.close();
  await cleanupTestUploads();
  await closeTestDb();
});

describe("Anexos da Conversa (Postgres real)", () => {
  it("aceita Mensagem só de anexo e baixa pela rota autorizada sem expor nas rotas da solicitação", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const message = await createMessage(triage, undefined, [pdfFile()]);

    expect(message.content).toBe("");
    expect(message.attachments).toHaveLength(1);
    expect(message.attachments[0]).toMatchObject({
      fileName: "evidencia.pdf",
      mimeType: "application/pdf",
      sizeBytes: expect.any(Number),
      origin: "conversation",
      canDownload: true,
      downloadUrl: expect.stringContaining("/conversation/attachments/"),
    });

    // Multipart com content="" e anexo equivale a só-anexo, não a vazio.
    const blankContentForm = messageForm(undefined, [pdfFile("sem-texto.pdf")]);
    blankContentForm.append("content", "");
    const blankContent = await triage.request("POST", messagesPath(), {
      rawBody: blankContentForm,
    });
    expect(blankContent.status).toBe(201);
    expect((blankContent.body as MessageBody).content).toBe("");

    const attachmentId = message.attachments[0]?.id;
    if (!attachmentId) throw new Error("Anexo não devolvido.");

    const history = await requester.get(conversationPath());
    expect(history.status).toBe(200);
    expect((history.body as { items: MessageBody[] }).items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: message.id,
          content: "",
          attachments: [expect.objectContaining({ id: attachmentId })],
        }),
      ]),
    );

    // O Solicitante autenticado baixa mesmo com a resposta bloqueada.
    const requesterDownload = await requester.get(conversationAttachmentPath(attachmentId));
    expect(requesterDownload.status).toBe(200);
    expect(requesterDownload.text).toBe("%PDF-1.4 evidencia");

    // O anônimo usa a identidade pública do acompanhamento.
    const anonymous = new TestClient(server.baseUrl);
    const publicDownload = await anonymous.get(
      conversationAttachmentPath(attachmentId),
      identity(),
    );
    expect(publicDownload.status).toBe(200);
    expect(publicDownload.text).toBe("%PDF-1.4 evidencia");

    const wrongIdentity = await anonymous.get(
      conversationAttachmentPath(attachmentId),
      identity("Outra Pessoa", "outra@neo.com"),
    );
    expectErrorEnvelope(wrongIdentity, { statusCode: 401 });

    const outsider = await login(fixture.otherAnalyst.email);
    expectErrorEnvelope(await outsider.get(conversationAttachmentPath(attachmentId)), {
      statusCode: 404,
    });

    const admin = await login(fixture.admin.email);
    expect((await admin.get(conversationAttachmentPath(attachmentId))).status).toBe(200);

    // Regressão #245: a rota de anexos da solicitação ignora a Conversa.
    expectErrorEnvelope(await triage.get(requestAttachmentPath(attachmentId)), {
      statusCode: 404,
      message: "Anexo não encontrado",
    });
    expectErrorEnvelope(await admin.get(requestAttachmentPath(attachmentId)), {
      statusCode: 404,
      message: "Anexo não encontrado",
    });

    const tracking = await anonymous.get(`/requests/${fixture.protocol}/tracking`, identity());
    expect(tracking.status).toBe(200);
    expect((tracking.body as { details: { attachments: unknown[] } }).details.attachments).toEqual(
      [],
    );

    const internal = await admin.get(`/requests/${fixture.protocol}/internal`);
    expect(internal.status).toBe(200);
    expect((internal.body as { attachments: unknown[] }).attachments).toEqual([]);
  });

  it("recusa Mensagem vazia, formato fora da allowlist e documento acima de 10MB", async () => {
    const triage = await login(fixture.triage.email);

    const empty = await triage.request("POST", messagesPath(), { rawBody: messageForm(undefined) });
    expectErrorEnvelope(empty, { statusCode: 400, message: /não pode estar vazia/ });

    const executable = new FormData();
    executable.append("content", "arquivo");
    executable.append("attachments", new File(["MZ"], "virus.exe", { type: "application/pdf" }));
    expectErrorEnvelope(await triage.request("POST", messagesPath(), { rawBody: executable }), {
      statusCode: 400,
      message: /Formato de arquivo não permitido/,
    });

    const disguisedPdf = await triage.request("POST", messagesPath(), {
      rawBody: messageForm(undefined, [
        {
          name: "falso.pdf",
          mimeType: "application/pdf",
          bytes: Buffer.from("<html><script>alert(1)</script></html>"),
        },
      ]),
    });
    expectErrorEnvelope(disguisedPdf, {
      statusCode: 400,
      message: /conteúdo do arquivo não corresponde/,
    });

    const bigDocument = await triage.request("POST", messagesPath(), {
      rawBody: messageForm(undefined, [
        { name: "grande.pdf", mimeType: "application/pdf", bytes: Buffer.alloc(11 * MEGABYTE, 1) },
      ]),
      timeoutMs: 20_000,
    });
    expectErrorEnvelope(bigDocument, { statusCode: 400, message: /10MB/ });

    // Imagem acima de 10MB é aceita até 30MB.
    const bigImage = await triage.request("POST", messagesPath(), {
      rawBody: messageForm(undefined, [pngFile("grande.png", 11 * MEGABYTE)]),
      timeoutMs: 20_000,
    });
    expect(bigImage.status).toBe(201);
    expect((bigImage.body as MessageBody).attachments[0]?.sizeBytes).toBe(11 * MEGABYTE);
  });

  it("aceita CSV em UTF-8 e Windows-1252 e recusa CSV binário", async () => {
    const triage = await login(fixture.triage.email);
    const rows = "nome;cidade\nJosé;São Paulo";

    for (const [label, bytes] of [
      ["UTF-8", Buffer.from(rows, "utf8")],
      ["Windows-1252", Buffer.from(rows, "latin1")],
    ] as const) {
      const response = await triage.request("POST", messagesPath(), {
        rawBody: messageForm(undefined, [
          { name: `dados-${label}.csv`, mimeType: "text/csv", bytes },
        ]),
      });
      expect(response.status).toBe(201);
      expect((response.body as MessageBody).attachments).toHaveLength(1);
    }

    const binaryCsv = await triage.request("POST", messagesPath(), {
      rawBody: messageForm(undefined, [
        { name: "binario.csv", mimeType: "text/csv", bytes: Buffer.from([0x00, 0x01, 0x02]) },
      ]),
    });
    expectErrorEnvelope(binaryCsv, {
      statusCode: 400,
      message: /conteúdo do arquivo não corresponde/,
    });
  });

  it("limita 5 anexos por Mensagem e 50MB no total", async () => {
    const triage = await login(fixture.triage.email);

    const sixFiles = await triage.request("POST", messagesPath(), {
      rawBody: messageForm(
        "seis",
        Array.from({ length: 6 }, (_, index) => pdfFile(`arquivo-${index}.pdf`)),
      ),
    });
    expectErrorEnvelope(sixFiles, { statusCode: 400, message: /5 anexos/ });

    const tooBig = await triage.request("POST", messagesPath(), {
      rawBody: messageForm(
        undefined,
        Array.from({ length: 4 }, (_, index) => pngFile(`imagem-${index}.png`, 13 * MEGABYTE)),
      ),
      timeoutMs: 30_000,
    });
    expectErrorEnvelope(tooBig, { statusCode: 400, message: /50MB/ });
    await expect(testDb("attachments")).resolves.toHaveLength(0);
  });

  it("edita texto e anexos, removendo o binário da Conversa sem apagar a linha", async () => {
    const triage = await login(fixture.triage.email);
    const created = await createMessage(triage, "Antes", [pdfFile("um.pdf"), pngFile("dois.png")]);
    const [first, second] = created.attachments;
    if (!first || !second) throw new Error("Anexos não devolvidos.");

    const edited = await triage.request("PATCH", `${messagesPath()}/${created.id}`, {
      rawBody: editForm("Depois", {
        files: [pdfFile("tres.pdf")],
        removeAttachmentIds: [first.id],
      }),
    });

    expect(edited.status).toBe(200);
    const editedBody = edited.body as MessageBody;
    expect(editedBody.content).toBe("Depois");
    expect(editedBody.attachments.map((attachment) => attachment.id)).toHaveLength(2);
    expect(editedBody.attachments.map((attachment) => attachment.id)).toContain(second.id);
    expect(editedBody.attachments.map((attachment) => attachment.id)).not.toContain(first.id);

    const removed = await testDb("attachments").where({ attachment_id: first.id }).first();
    expect(removed?.removed_at).not.toBeNull();
    await expect(fs.access(resolvePrivateAttachmentPath(String(removed?.file_path)))).resolves.toBe(
      undefined,
    );
    expectErrorEnvelope(await triage.get(conversationAttachmentPath(first.id)), {
      statusCode: 404,
      message: "Anexo não encontrado",
    });

    const history = await triage.get(conversationPath());
    const historyMessage = (history.body as { items: MessageBody[] }).items[0];
    expect(historyMessage?.content).toBe("Depois");
    expect(historyMessage?.attachments).toHaveLength(2);

    const audit = await testDb("audit_history")
      .where({ action_type: "conversation_message.edit" })
      .first();
    const previous = JSON.parse(String(audit?.previous_value)) as {
      attachments: Array<{ id: string }>;
    };
    const next = JSON.parse(String(audit?.new_value)) as { attachments: Array<{ id: string }> };
    expect(previous.attachments).toHaveLength(2);
    expect(previous.attachments.map((attachment) => attachment.id)).toEqual(
      expect.arrayContaining([first.id, second.id]),
    );
    expect(next.attachments.map((attachment) => attachment.id)).not.toContain(first.id);
    expect(next.attachments).toHaveLength(2);

    // Remover todos os anexos mantendo texto é permitido.
    const removedAll = await triage.patch(`${messagesPath()}/${created.id}`, {
      content: "Só texto",
      removeAttachmentIds: editedBody.attachments.map((attachment) => attachment.id),
    });
    expect(removedAll.status).toBe(200);
    expect((removedAll.body as MessageBody).attachments).toEqual([]);

    // Sem texto e sem anexo, a Mensagem não pode ficar vazia.
    expectErrorEnvelope(await triage.patch(`${messagesPath()}/${created.id}`, { content: "" }), {
      statusCode: 400,
      message: /não pode estar vazia/,
    });

    expectErrorEnvelope(
      await triage.patch(`${messagesPath()}/${created.id}`, {
        removeAttachmentIds: [randomUUID()],
      }),
      { statusCode: 400, message: /Anexo inválido/ },
    );
  });

  it("exclusão da Mensagem tira os anexos da Conversa, do download e do limite, mantendo os bytes", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const created = await createMessage(triage, "Com anexo", [pdfFile("sigiloso.pdf")]);
    const attachment = created.attachments[0];
    if (!attachment) throw new Error("Anexo não devolvido.");

    const downloadBefore = await requester.get(conversationAttachmentPath(attachment.id));
    expect(downloadBefore.status).toBe(200);

    const deleted = await triage.del(`${messagesPath()}/${created.id}`);
    expect(deleted.status).toBe(200);
    expect(deleted.body).toMatchObject({ id: created.id, content: null, attachments: [] });

    const history = await requester.get(conversationPath());
    expect(history.body).toMatchObject({
      items: [{ id: created.id, content: null, attachments: [] }],
    });

    expectErrorEnvelope(await requester.get(conversationAttachmentPath(attachment.id)), {
      statusCode: 404,
      message: "Anexo não encontrado",
    });
    const anonymous = new TestClient(server.baseUrl);
    expectErrorEnvelope(
      await anonymous.get(conversationAttachmentPath(attachment.id), identity()),
      { statusCode: 404, message: "Anexo não encontrado" },
    );
    expectErrorEnvelope(await triage.get(requestAttachmentPath(attachment.id)), {
      statusCode: 404,
      message: "Anexo não encontrado",
    });

    const removed = await testDb("attachments").where({ attachment_id: attachment.id }).first();
    expect(removed?.removed_at).not.toBeNull();
    await expect(fs.access(resolvePrivateAttachmentPath(String(removed?.file_path)))).resolves.toBe(
      undefined,
    );

    const audit = await testDb("audit_history")
      .where({ action_type: "conversation_message.delete" })
      .first();
    const previous = JSON.parse(String(audit?.previous_value)) as {
      attachments: Array<{ id: string; fileName: string }>;
    };
    expect(previous.attachments).toEqual([
      expect.objectContaining({ id: attachment.id, fileName: "sigiloso.pdf" }),
    ]);
  });

  it("aplica o limite de 50 anexos ativos por solicitação e ignora anexos removidos", async () => {
    const triage = await login(fixture.triage.email);

    const activeRows = Array.from({ length: 49 }, (_, index) => ({
      attachment_id: randomUUID(),
      request_id: fixture.requestId,
      pending_item_id: null,
      file_name: `existente-${index}.pdf`,
      file_path: `existente-${index}.pdf`,
      content_type: "application/pdf",
      size_bytes: 10,
      uploaded_by: "seed",
    }));
    const removedRow = {
      attachment_id: randomUUID(),
      request_id: fixture.requestId,
      pending_item_id: null,
      file_name: "removido.pdf",
      file_path: "removido.pdf",
      content_type: "application/pdf",
      size_bytes: 10,
      uploaded_by: "seed",
      removed_at: new Date(),
    };
    await testDb("attachments").insert([...activeRows, removedRow]);

    const lastAllowed = await createMessage(triage, undefined, [pdfFile("ultimo.pdf")]);
    expect(lastAllowed.attachments).toHaveLength(1);

    expectErrorEnvelope(
      await triage.request("POST", messagesPath(), {
        rawBody: messageForm(undefined, [pdfFile("excedente.pdf")]),
      }),
      { statusCode: 400, message: /50 anexos ativos/ },
    );
  });

  it("aplica as constraints de origem, allowlist, 30MB e texto vazio de Mensagem só de anexo", async () => {
    const conversation = await testDb("request_conversations")
      .where({ request_id: fixture.requestId })
      .first("conversation_id");
    if (!conversation) throw new Error("Conversa não encontrada.");

    const [message] = await testDb("conversation_messages")
      .insert({
        conversation_id: conversation.conversation_id,
        author_user_id: fixture.triage.user_id,
        author_kind: "responsible",
        content: "",
      })
      .returning("message_id");
    expect(message).toBeTruthy();

    const pendingItemId = randomUUID();
    await testDb("pending_items").insert({
      pending_item_id: pendingItemId,
      request_id: fixture.requestId,
      batch_id: randomUUID(),
      type: "observation",
      description: "Pendência",
      comment: "Pendência",
      status: "requested",
      request_attachment: true,
      created_by: "triagem@example.invalid",
    });

    const base = {
      request_id: fixture.requestId,
      file_name: "arquivo.pdf",
      file_path: "arquivo.pdf",
      content_type: "application/pdf",
      size_bytes: 10,
      uploaded_by: "seed",
    };

    await expect(
      testDb("attachments").insert({
        ...base,
        attachment_id: randomUUID(),
        conversation_message_id: message.message_id,
        pending_item_id: pendingItemId,
      }),
    ).rejects.toThrow(/ck_attachments_single_origin/);

    await expect(
      testDb("attachments").insert({
        ...base,
        attachment_id: randomUUID(),
        conversation_message_id: message.message_id,
        content_type: "text/html",
      }),
    ).rejects.toThrow(/ck_attachments_content_type/);

    await expect(
      testDb("attachments").insert({
        ...base,
        attachment_id: randomUUID(),
        conversation_message_id: message.message_id,
        content_type: "image/png",
        size_bytes: 30 * MEGABYTE + 1,
      }),
    ).rejects.toThrow(/ck_attachments_size_bytes/);

    await testDb("attachments").insert({
      ...base,
      attachment_id: randomUUID(),
      conversation_message_id: message.message_id,
      content_type: "image/png",
      size_bytes: 30 * MEGABYTE,
    });

    await expect(
      testDb("conversation_messages").insert({
        conversation_id: conversation.conversation_id,
        author_user_id: fixture.triage.user_id,
        author_kind: "responsible",
        content: "a".repeat(2001),
      }),
    ).rejects.toThrow(/ck_conversation_messages_content/);
  });
});
