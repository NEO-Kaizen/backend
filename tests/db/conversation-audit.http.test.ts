import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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

interface Fixture {
  protocol: string;
  requestId: string;
  requester: Awaited<ReturnType<typeof insertUser>>;
  triage: Awaited<ReturnType<typeof insertUser>>;
  mapping: Awaited<ReturnType<typeof insertUser>>;
  otherAnalyst: Awaited<ReturnType<typeof insertUser>>;
  visualizador: Awaited<ReturnType<typeof insertUser>>;
  admin: Awaited<ReturnType<typeof insertAdmin>>;
  triageProfessionalId: string;
  mappingProfessionalId: string;
}

type UploadFile = { name: string; mimeType: string; bytes: Buffer };

interface MessageBody {
  id: string;
  content: string | null;
  attachments: Array<{ id: string; fileName: string; mimeType: string; sizeBytes: number }>;
}

interface AuditRow {
  audit_id: string;
  entity_type: string;
  entity_id: string;
  action_type: string;
  request_protocol: string | null;
  previous_value: string | null;
  new_value: string | null;
}

let server: TestServer;
let fixture: Fixture;

function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function pdfFile(name = "evidencia.pdf", content = "%PDF-1.4 evidencia"): UploadFile {
  return { name, mimeType: "application/pdf", bytes: Buffer.from(content) };
}

function uploadedFile(file: UploadFile): File {
  return new File([new Uint8Array(file.bytes)], file.name, { type: file.mimeType });
}

function messageForm(
  content: string | undefined,
  files: UploadFile[] = [],
  references?: unknown[],
): FormData {
  const form = new FormData();
  if (content !== undefined) form.append("content", content);
  if (references !== undefined) form.append("references", JSON.stringify(references));
  for (const file of files) form.append("attachments", uploadedFile(file));
  return form;
}

function conversationPath(protocol: string): string {
  return `/requests/${protocol}/conversation`;
}

function messagesPath(protocol: string): string {
  return `${conversationPath(protocol)}/messages`;
}

function messagePath(protocol: string, messageId: string): string {
  return `${messagesPath(protocol)}/${messageId}`;
}

function conversationAttachmentPath(protocol: string, attachmentId: string): string {
  return `${conversationPath(protocol)}/attachments/${attachmentId}`;
}

function auditAttachmentPath(auditId: string, attachmentId: string): string {
  return `/audit-history/${auditId}/attachments/${attachmentId}`;
}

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
  const mapping = await insertUser({
    profileName: "analista",
    email: "mapeamento@example.invalid",
    fullName: "Mauro Mapeamento",
  });
  const otherAnalyst = await insertUser({
    profileName: "analista",
    email: "outro@example.invalid",
    fullName: "Otávio Outro",
  });
  const visualizador = await insertUser({
    profileName: "visualizador",
    email: "visualizador@example.invalid",
    fullName: "Vera Visualizadora",
  });
  const admin = await insertAdmin({ email: "admin@example.invalid" });

  const triageProfessionalId = await insertProfessional(triage.user_id, "Analista");
  const mappingProfessionalId = await insertProfessional(mapping.user_id, "Analista");

  const { protocol } = await registerRequest(makeRequestPayload(), [], requester.user_id);
  const request = await testDb("requests").where({ protocol }).first("request_id");
  if (!request) throw new Error("Falha ao criar a solicitação de teste.");

  return {
    protocol,
    requestId: String(request.request_id),
    requester,
    triage,
    mapping,
    otherAnalyst,
    visualizador,
    admin,
    triageProfessionalId,
    mappingProfessionalId,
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

async function createMessage(
  client: TestClient,
  protocol: string,
  content: string | undefined,
  files: UploadFile[] = [],
  references?: unknown[],
): Promise<MessageBody> {
  const response = await client.request("POST", messagesPath(protocol), {
    rawBody: messageForm(content, files, references),
  });
  expect(response.status).toBe(201);
  return response.body as MessageBody;
}

async function auditByAction(actionType: string): Promise<AuditRow | undefined> {
  return testDb("audit_history")
    .where({ action_type: actionType })
    .first<AuditRow>(
      "audit_id",
      "entity_type",
      "entity_id",
      "action_type",
      "request_protocol",
      "previous_value",
      "new_value",
    );
}

async function grantAssignedAuditToAnalyst(): Promise<void> {
  const profile = await testDb("profiles").whereRaw("lower(name) = 'analista'").first("profile_id");
  if (!profile) throw new Error("Perfil Analista não encontrado.");

  await testDb("profile_permissions")
    .insert({ profile_id: profile.profile_id, permission_key: "audit:read", custody: "assigned" })
    .onConflict(["profile_id", "permission_key"])
    .merge({ custody: "assigned" });
}

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(async () => {
  await resetTestDb();
  fixture = await makeFixture();
});

afterEach(async () => {
  // O seed de referência não remove concessões fora da matriz; o teste de
  // custódia assigned precisa devolver o Perfil Analista ao baseline.
  const analystProfile = await testDb("profiles")
    .whereRaw("lower(name) = 'analista'")
    .first("profile_id");
  if (analystProfile) {
    await testDb("profile_permissions")
      .where({ profile_id: analystProfile.profile_id, permission_key: "audit:read" })
      .del();
  }
});

afterAll(async () => {
  await server.close();
  await cleanupTestUploads();
  await closeTestDb();
});

describe("Auditoria da Conversa (Postgres real)", () => {
  it("criação e edição gravam snapshot canônico com hash, Referências e protocolo", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);
    const pdf = pdfFile("evidencia.pdf", "%PDF-1.4 primeira versao");

    const created = await createMessage(
      triage,
      fixture.protocol,
      "Primeira versão",
      [pdf],
      [{ type: "field", targetId: "request.protocol" }],
    );
    const attachment = created.attachments[0];
    if (!attachment) throw new Error("Anexo não devolvido.");

    const createAudit = await auditByAction("conversation_message.create");
    expect(createAudit).toMatchObject({
      entity_type: "conversation_message",
      entity_id: created.id,
      request_protocol: fixture.protocol,
      previous_value: null,
    });
    expect(JSON.parse(String(createAudit?.new_value))).toEqual({
      messageId: created.id,
      author: { id: String(fixture.triage.user_id), kind: "responsible" },
      text: "Primeira versão",
      attachments: [
        {
          id: attachment.id,
          fileName: "evidencia.pdf",
          mimeType: "application/pdf",
          sizeBytes: pdf.bytes.length,
          hash: sha256(pdf.bytes),
        },
      ],
      references: [{ type: "field", targetId: "request.protocol" }],
    });

    const storedAttachment = await testDb("attachments")
      .where({ attachment_id: attachment.id })
      .first("content_hash", "removed_at");
    expect(storedAttachment).toMatchObject({
      content_hash: sha256(pdf.bytes),
      removed_at: null,
    });

    const edited = await triage.patch(messagePath(fixture.protocol, created.id), {
      content: "Segunda versão",
    });
    expect(edited.status).toBe(200);

    const editAudit = await auditByAction("conversation_message.edit");
    expect(editAudit).toMatchObject({
      entity_id: created.id,
      request_protocol: fixture.protocol,
    });
    const previous = JSON.parse(String(editAudit?.previous_value)) as {
      text: string;
      attachments: Array<{ id: string; hash: string }>;
    };
    const next = JSON.parse(String(editAudit?.new_value)) as {
      text: string;
      attachments: Array<{ id: string; hash: string }>;
    };
    expect(previous.text).toBe("Primeira versão");
    expect(next.text).toBe("Segunda versão");
    expect(previous.attachments).toEqual([
      expect.objectContaining({ id: attachment.id, hash: sha256(pdf.bytes) }),
    ]);
    expect(next.attachments).toEqual([
      expect.objectContaining({ id: attachment.id, hash: sha256(pdf.bytes) }),
    ]);
  });

  it("exclusão e moderação mantêm o original em previous_value", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const admin = await login(fixture.admin.email);

    expect(
      (await triage.patch(`${conversationPath(fixture.protocol)}/response`, { unlocked: true }))
        .status,
    ).toBe(200);

    const own = await createMessage(requester, fixture.protocol, "Do titular", [
      pdfFile("titular.pdf"),
    ]);
    expect((await requester.del(messagePath(fixture.protocol, own.id))).status).toBe(200);

    const deleteAudit = await auditByAction("conversation_message.delete");
    expect(deleteAudit).toMatchObject({
      entity_id: own.id,
      request_protocol: fixture.protocol,
      new_value: null,
    });
    expect(JSON.parse(String(deleteAudit?.previous_value))).toMatchObject({
      messageId: own.id,
      author: { id: String(fixture.requester.user_id), kind: "requester" },
      text: "Do titular",
      attachments: [expect.objectContaining({ fileName: "titular.pdf", hash: expect.any(String) })],
    });

    const moderatedMessage = await createMessage(triage, fixture.protocol, "Removida pelo Admin");
    expect((await admin.del(messagePath(fixture.protocol, moderatedMessage.id))).status).toBe(200);

    const moderateAudit = await auditByAction("conversation_message.moderate");
    expect(moderateAudit).toMatchObject({
      entity_id: moderatedMessage.id,
      request_protocol: fixture.protocol,
      new_value: null,
    });
    expect(JSON.parse(String(moderateAudit?.previous_value))).toMatchObject({
      messageId: moderatedMessage.id,
      author: { id: String(fixture.triage.user_id), kind: "responsible" },
      text: "Removida pelo Admin",
    });
  });

  it("unlock e lock registram estado anterior/novo com vínculo à solicitação", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);

    expect(
      (await triage.patch(`${conversationPath(fixture.protocol)}/response`, { unlocked: true }))
        .status,
    ).toBe(200);
    expect(
      (await triage.patch(`${conversationPath(fixture.protocol)}/response`, { unlocked: false }))
        .status,
    ).toBe(200);

    const unlock = await auditByAction("conversation.unlock");
    const lock = await auditByAction("conversation.lock");
    expect(unlock).toMatchObject({
      entity_type: "conversation",
      request_protocol: fixture.protocol,
    });
    expect(lock).toMatchObject({ entity_type: "conversation", request_protocol: fixture.protocol });
    expect(JSON.parse(String(unlock?.previous_value))).toEqual({ responseLocked: true });
    expect(JSON.parse(String(unlock?.new_value))).toEqual({ responseLocked: false });
    expect(JSON.parse(String(lock?.previous_value))).toEqual({ responseLocked: false });
    expect(JSON.parse(String(lock?.new_value))).toEqual({ responseLocked: true });
  });

  it("GET /audit-history filtra por protocolo e entidade, inclusive a Conversa", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);
    const admin = await login(fixture.admin.email);
    await createMessage(triage, fixture.protocol, "Mensagem auditada");

    expect(
      (await triage.patch(`${conversationPath(fixture.protocol)}/response`, { unlocked: true }))
        .status,
    ).toBe(200);

    const messages = await admin.get<{ items: AuditRow[]; total: number }>(
      `/audit-history?protocol=${fixture.protocol}&entityType=conversation_message`,
    );
    expect(messages.status).toBe(200);
    expect(messages.body.total).toBe(1);
    expect(messages.body.items).toHaveLength(1);
    expect(messages.body.items[0]).toMatchObject({
      entity_type: "conversation_message",
      action_type: "conversation_message.create",
    });

    const conversation = await admin.get<{ items: AuditRow[]; total: number }>(
      `/audit-history?protocol=${fixture.protocol}&entityType=conversation`,
    );
    expect(conversation.status).toBe(200);
    expect(conversation.body.items.map((item) => item.action_type)).toEqual([
      "conversation.unlock",
    ]);

    // Outra solicitação não entra no filtro.
    const otherRequester = await insertUser({
      profileName: "solicitante",
      email: "outro-titular@example.invalid",
    });
    const otherProfessional = await insertProfessional(fixture.otherAnalyst.user_id);
    const { protocol: otherProtocol } = await registerRequest(
      makeRequestPayload(),
      [],
      otherRequester.user_id,
    );
    await testDb("requests")
      .where({ protocol: otherProtocol })
      .update({ professional_id: otherProfessional });
    const other = await login(fixture.otherAnalyst.email);
    await createMessage(other, otherProtocol, "Mensagem de outra solicitação");

    const otherListing = await admin.get<{ items: AuditRow[]; total: number }>(
      `/audit-history?protocol=${otherProtocol}&entityType=conversation_message`,
    );
    expect(otherListing.body.total).toBe(1);

    const filtered = await admin.get<{ items: AuditRow[]; total: number }>(
      `/audit-history?protocol=${fixture.protocol}&entityType=conversation_message`,
    );
    expect(filtered.body.total).toBe(1);

    expectErrorEnvelope(await admin.get("/audit-history?protocol=&page=1"), {
      statusCode: 400,
    });
    expectErrorEnvelope(await admin.get("/audit-history?desconhecido=1"), {
      statusCode: 400,
    });
  });

  it("GET /audit-logs/:protocol inclui a Conversa e respeita a custódia", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);
    const other = await login(fixture.otherAnalyst.email);
    const visualizador = await login(fixture.visualizador.email);
    const requester = await login(fixture.requester.email);

    await createMessage(triage, fixture.protocol, "Mensagem da triagem");
    expect(
      (await triage.patch(`${conversationPath(fixture.protocol)}/response`, { unlocked: true }))
        .status,
    ).toBe(200);

    const timeline = await triage.get<Array<{ action_type: string }>>(
      `/audit-logs/${fixture.protocol}`,
    );
    expect(timeline.status).toBe(200);
    expect(timeline.body.map((item) => item.action_type)).toEqual(
      expect.arrayContaining(["conversation_message.create", "conversation.unlock"]),
    );

    expectErrorEnvelope(await other.get(`/audit-logs/${fixture.protocol}`), { statusCode: 404 });
    expectErrorEnvelope(await requester.get(`/audit-logs/${fixture.protocol}`), {
      statusCode: 403,
    });

    const visualizadorTimeline = await visualizador.get<Array<{ action_type: string }>>(
      `/audit-logs/${fixture.protocol}`,
    );
    expect(visualizadorTimeline.status).toBe(200);
    expect(visualizadorTimeline.body.map((item) => item.action_type)).toEqual(
      expect.arrayContaining(["conversation_message.create"]),
    );
  });

  it("baixa anexo removido pela Auditoria e recusa vínculo, custódia ou chave", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const other = await login(fixture.otherAnalyst.email);
    const admin = await login(fixture.admin.email);
    const pdf = pdfFile("sigiloso.pdf", "%PDF-1.4 segredo auditado");

    const created = await createMessage(triage, fixture.protocol, "Com anexo", [pdf]);
    const attachment = created.attachments[0];
    if (!attachment) throw new Error("Anexo não devolvido.");
    expect((await triage.del(messagePath(fixture.protocol, created.id))).status).toBe(200);

    const stored = await testDb("attachments")
      .where({ attachment_id: attachment.id })
      .first("file_path", "removed_at");
    expect(stored?.removed_at).not.toBeNull();
    await expect(fs.access(resolvePrivateAttachmentPath(String(stored?.file_path)))).resolves.toBe(
      undefined,
    );

    expectErrorEnvelope(
      await triage.get(conversationAttachmentPath(fixture.protocol, attachment.id)),
      { statusCode: 404, message: "Anexo não encontrado" },
    );

    const createAudit = await auditByAction("conversation_message.create");
    const deleteAudit = await auditByAction("conversation_message.delete");
    if (!createAudit || !deleteAudit) throw new Error("Eventos da Conversa ausentes.");

    expectErrorEnvelope(
      await requester.get(auditAttachmentPath(deleteAudit.audit_id, attachment.id)),
      {
        statusCode: 403,
      },
    );
    expectErrorEnvelope(await other.get(auditAttachmentPath(deleteAudit.audit_id, attachment.id)), {
      statusCode: 403,
    });

    const download = await admin.get(auditAttachmentPath(deleteAudit.audit_id, attachment.id));
    expect(download.status).toBe(200);
    expect(download.text).toBe("%PDF-1.4 segredo auditado");
    expect(download.headers.get("cache-control")).toBe("private, no-store");
    expect(download.headers.get("content-disposition")).toContain("sigiloso.pdf");

    const createDownload = await admin.get(
      auditAttachmentPath(createAudit.audit_id, attachment.id),
    );
    expect(createDownload.status).toBe(200);

    // O evento de gate não é da Mensagem e não serve o anexo.
    expect(
      (await triage.patch(`${conversationPath(fixture.protocol)}/response`, { unlocked: true }))
        .status,
    ).toBe(200);
    const unlock = await auditByAction("conversation.unlock");
    if (!unlock) throw new Error("Evento de liberação ausente.");
    expectErrorEnvelope(await admin.get(auditAttachmentPath(unlock.audit_id, attachment.id)), {
      statusCode: 404,
    });

    // UUID fora do snapshot do evento também é 404.
    expectErrorEnvelope(
      await admin.get(
        auditAttachmentPath(deleteAudit.audit_id, "00000000-0000-4000-8000-000000000000"),
      ),
      { statusCode: 404 },
    );
  });

  it("custódia assigned limita a listagem, o detalhe e o download à solicitação do Responsável", async () => {
    await assignTriage();
    await grantAssignedAuditToAnalyst();
    const triage = await login(fixture.triage.email);

    const ownAttachment = pdfFile("proprio.pdf");
    const own = await createMessage(triage, fixture.protocol, "Da própria solicitação", [
      ownAttachment,
    ]);
    const ownAttachmentId = own.attachments[0]?.id;
    if (!ownAttachmentId) throw new Error("Anexo próprio não devolvido.");
    expect((await triage.del(messagePath(fixture.protocol, own.id))).status).toBe(200);
    const ownDelete = await auditByAction("conversation_message.delete");
    if (!ownDelete) throw new Error("Evento próprio ausente.");

    // Segunda solicitação sob custódia de outro analista.
    const otherRequester = await insertUser({
      profileName: "solicitante",
      email: "segundo-titular@example.invalid",
    });
    const otherProfessional = await insertProfessional(fixture.otherAnalyst.user_id);
    const { protocol: otherProtocol } = await registerRequest(
      makeRequestPayload(),
      [],
      otherRequester.user_id,
    );
    await testDb("requests")
      .where({ protocol: otherProtocol })
      .update({ professional_id: otherProfessional });
    const other = await login(fixture.otherAnalyst.email);
    const foreign = await createMessage(other, otherProtocol, "Da outra solicitação", [
      pdfFile("alheio.pdf"),
    ]);
    const foreignAttachmentId = foreign.attachments[0]?.id;
    if (!foreignAttachmentId) throw new Error("Anexo alheio não devolvido.");
    expect((await other.del(messagePath(otherProtocol, foreign.id))).status).toBe(200);

    const foreignDelete = await testDb("audit_history")
      .where({ action_type: "conversation_message.delete", request_protocol: otherProtocol })
      .first<AuditRow>("audit_id", "entity_id", "request_protocol");
    if (!foreignDelete) throw new Error("Evento alheio ausente.");

    const listing = await triage.get<{ items: AuditRow[]; total: number }>(
      "/audit-history?entityType=conversation_message",
    );
    expect(listing.status).toBe(200);
    // Criação e exclusão da própria solicitação; a solicitação alheia não entra.
    expect(listing.body.total).toBe(2);
    expect(listing.body.items.map((item) => item.audit_id)).not.toContain(foreignDelete.audit_id);

    expect((await triage.get(`/audit-history/${ownDelete.audit_id}`)).status).toBe(200);
    expectErrorEnvelope(await triage.get(`/audit-history/${foreignDelete.audit_id}`), {
      statusCode: 404,
    });

    expect(
      (await triage.get(auditAttachmentPath(ownDelete.audit_id, ownAttachmentId))).status,
    ).toBe(200);
    expectErrorEnvelope(
      await triage.get(auditAttachmentPath(foreignDelete.audit_id, foreignAttachmentId)),
      { statusCode: 404 },
    );

    const admin = await login(fixture.admin.email);
    expect((await admin.get(`/audit-history/${foreignDelete.audit_id}`)).status).toBe(200);
  });

  it("lista a Conversa para o Responsável do mapeamento quando é a fase ativa", async () => {
    await grantAssignedAuditToAnalyst();
    await assignTriage();
    const triage = await login(fixture.triage.email);

    await createMessage(triage, fixture.protocol, "Antes do mapeamento");
    const triageBefore = await triage.get<{ total: number }>(
      "/audit-history?entityType=conversation_message",
    );
    expect(triageBefore.status).toBe(200);
    expect(triageBefore.body.total).toBe(1);

    // Designar o mapeamento troca a fase ativa: o mapping passa a ver a
    // Conversa da solicitação; a triagem deixa de ser o Responsável corrente.
    await testDb("requests")
      .where({ protocol: fixture.protocol })
      .update({ mapping_professional_id: fixture.mappingProfessionalId });
    const mapping = await login(fixture.mapping.email);
    await createMessage(mapping, fixture.protocol, "Durante o mapeamento");

    const mappingListing = await mapping.get<{ total: number }>(
      "/audit-history?entityType=conversation_message",
    );
    expect(mappingListing.status).toBe(200);
    expect(mappingListing.body.total).toBe(2);

    const triageAfter = await triage.get<{ total: number }>(
      "/audit-history?entityType=conversation_message",
    );
    expect(triageAfter.status).toBe(200);
    expect(triageAfter.body.total).toBe(0);
  });

  it("leitura, entrega e Notificação não geram evento de Auditoria", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    const created = await createMessage(triage, fixture.protocol, "Só uma criação");

    const before = await testDb("audit_history")
      .where({ request_protocol: fixture.protocol })
      .count("* as total");
    expect(Number(before[0]?.total)).toBe(1);

    // Abertura da Conversa registra entrega/leitura e marca a Notificação.
    const opened = await requester.get(conversationPath(fixture.protocol));
    expect(opened.status).toBe(200);
    expect(await testDb("conversation_message_receipts")).not.toHaveLength(0);
    expect(await testDb("notifications")).not.toHaveLength(0);

    expect(
      (
        await requester.put(`${conversationPath(fixture.protocol)}/read`, {
          lastMessageId: created.id,
        })
      ).status,
    ).toBe(200);

    const after = await testDb("audit_history")
      .where({ request_protocol: fixture.protocol })
      .count("* as total");
    expect(Number(after[0]?.total)).toBe(1);
    await expect(
      testDb("audit_history").where({ entity_type: "notification" }),
    ).resolves.toHaveLength(0);
  });
});
