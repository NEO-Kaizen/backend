import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FIELD_KEYS } from "../../src/shared/catalog/fieldCatalog.ts";
import { makeRequestPayload } from "../helpers/factories.ts";
import { startTestServer, TestClient, type TestServer } from "../helpers/http.ts";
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

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");

let server: TestServer;

interface Fixture {
  protocol: string;
  requestId: string;
  requester: Awaited<ReturnType<typeof insertUser>>;
  triage: Awaited<ReturnType<typeof insertUser>>;
  triageProfessionalId: string;
  attachmentId: string;
  pendingItemId: string;
}

let fixture: Fixture;

async function insertRequestAttachment(requestId: string, fileName = "evidencia.pdf") {
  const attachmentId = randomUUID();
  await testDb("attachments").insert({
    attachment_id: attachmentId,
    request_id: requestId,
    file_name: fileName,
    file_path: `private/${attachmentId}.pdf`,
    content_type: "application/pdf",
    size_bytes: 1024,
    uploaded_by: "triagem@example.invalid",
  });
  return attachmentId;
}

async function insertPendingAttachment(
  requestId: string,
  pendingItemId: string,
  fileName = "pendencia.pdf",
) {
  const attachmentId = randomUUID();
  await testDb("attachments").insert({
    attachment_id: attachmentId,
    request_id: requestId,
    pending_item_id: pendingItemId,
    file_name: fileName,
    file_path: `private/${attachmentId}.pdf`,
    content_type: "application/pdf",
    size_bytes: 2048,
    uploaded_by: "triagem@example.invalid",
  });
  return attachmentId;
}

async function insertPendingItem(requestId: string) {
  const pendingItemId = randomUUID();
  await testDb("pending_items").insert({
    pending_item_id: pendingItemId,
    request_id: requestId,
    batch_id: randomUUID(),
    type: "field_edit",
    field_key: "demand.category",
    field_label: "Categoria",
    current_value: JSON.stringify("Automação"),
    comment: "Confirme a categoria",
    description: "Confirme a categoria",
    status: "requested",
    request_attachment: false,
    created_by: "triagem@example.invalid",
  });
  return pendingItemId;
}

async function makeFixture(): Promise<Fixture> {
  const requester = await insertUser({
    profileName: "solicitante",
    email: "titular.referencias@example.invalid",
    fullName: "Solicitante Referências",
  });
  const triage = await insertUser({
    profileName: "analista",
    email: "triagem.referencias@example.invalid",
    fullName: "Ana Referências",
  });

  const professionalId = randomUUID();
  await testDb("details_professional").insert({
    professional_id: professionalId,
    user_id: triage.user_id,
    job_title: "Analista",
    status: "active",
    capacity: 8,
  });

  const { protocol } = await registerRequest(makeRequestPayload(), [], requester.user_id);
  const request = await testDb("requests").where({ protocol }).first("request_id");
  if (!request) throw new Error("Falha ao criar a solicitação de teste.");
  const requestId = String(request.request_id);

  await testDb("requests").where({ protocol }).update({ professional_id: professionalId });

  return {
    protocol,
    requestId,
    requester,
    triage,
    triageProfessionalId: professionalId,
    attachmentId: await insertRequestAttachment(requestId),
    pendingItemId: await insertPendingItem(requestId),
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

function conversationPath(protocol: string): string {
  return `/requests/${protocol}/conversation`;
}

function messagesPath(protocol: string): string {
  return `${conversationPath(protocol)}/messages`;
}

function messagePath(protocol: string, messageId: string): string {
  return `${messagesPath(protocol)}/${messageId}`;
}

interface ReferenceBody {
  type: string;
  targetId: string;
}

interface ReferenceChip {
  type: string;
  targetId: string;
  name: string;
  value: string | null;
  available: boolean;
  downloadUrl: string | null;
}

interface MessageBody {
  id: string;
  content: string | null;
  references: ReferenceChip[];
}

interface ConversationBody {
  items: MessageBody[];
  referenceCatalog: ReferenceChip[];
}

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(async () => {
  await resetTestDb();
  fixture = await makeFixture();
});

afterAll(async () => {
  await server.close();
  await closeTestDb();
});

describe("Conversa — Referências # (Postgres real)", () => {
  it("aceita campo, anexo e Pendência e projeta nome e valor atual", async () => {
    const client = await login(fixture.triage.email);
    const references: ReferenceBody[] = [
      { type: "field", targetId: "demand.category" },
      { type: "attachment", targetId: fixture.attachmentId },
      { type: "pendency", targetId: fixture.pendingItemId },
    ];

    const created = await client.post(messagesPath(fixture.protocol), {
      content: "Veja a categoria, o anexo e a pendência.",
      references,
    });

    expect(created.status).toBe(201);
    const message = created.body as MessageBody;
    expect(message.references).toHaveLength(3);

    const category = message.references.find((reference) => reference.type === "field");
    expect(category).toMatchObject({
      targetId: "demand.category",
      name: "Categoria",
      value: "Automação",
      available: true,
    });

    const attachment = message.references.find((reference) => reference.type === "attachment");
    expect(attachment).toMatchObject({
      targetId: fixture.attachmentId,
      name: "evidencia.pdf",
      available: true,
      downloadUrl: `/requests/${fixture.protocol}/attachments/${fixture.attachmentId}`,
    });

    const pendency = message.references.find((reference) => reference.type === "pendency");
    expect(pendency).toMatchObject({
      targetId: fixture.pendingItemId,
      name: "Pendência — Categoria",
      available: true,
    });

    const history = await client.get(conversationPath(fixture.protocol));
    expect(history.status).toBe(200);
    const body = history.body as ConversationBody;
    expect(body.referenceCatalog).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "field", targetId: "demand.category" }),
        expect.objectContaining({ type: "attachment", targetId: fixture.attachmentId }),
        expect.objectContaining({ type: "pendency", targetId: fixture.pendingItemId }),
      ]),
    );
    expect(body.items[0]?.references).toHaveLength(3);

    // O valor do alvo não é congelado: mudar a solicitação muda o chip.
    const newCategory = await testDb("categories")
      .where({ name: "Melhoria de processo" })
      .first("category_id");
    if (!newCategory) throw new Error("Categoria de teste não encontrada.");
    await testDb("requests")
      .where({ request_id: fixture.requestId })
      .update({ category_id: newCategory.category_id });

    const afterUpdate = await client.get(conversationPath(fixture.protocol));
    const updatedField = (afterUpdate.body as ConversationBody).items[0]?.references.find(
      (reference) => reference.targetId === "demand.category",
    );
    expect(updatedField?.value).toBe("Melhoria de processo");

    // O snapshot de auditoria guarda apenas a identidade da Referência.
    const audit = await testDb("audit_history")
      .where({ action_type: "conversation_message.create" })
      .first();
    const snapshot = JSON.parse(audit.new_value) as {
      references: ReferenceBody[];
    };
    expect(snapshot.references).toEqual(references);
    expect(audit.new_value).not.toContain("Automação");
    expect(audit.new_value).not.toContain("evidencia.pdf");
  });

  it("cobre protocolo, status, agendamento e anexo de Pendência", async () => {
    const pendingAttachmentId = await insertPendingAttachment(
      fixture.requestId,
      fixture.pendingItemId,
    );
    await testDb("requests")
      .where({ request_id: fixture.requestId })
      .update({
        meeting_scheduled_for: new Date("2099-12-31T14:00:00.000Z"),
        meeting_link: "https://meet.example.invalid/sala",
      });

    const client = await login(fixture.triage.email);
    const created = await client.post(messagesPath(fixture.protocol), {
      content: "Protocolo, status, agendamento e anexo da pendência.",
      references: [
        { type: "field", targetId: "request.protocol" },
        { type: "field", targetId: "request.status" },
        { type: "field", targetId: "request.meeting" },
        { type: "attachment", targetId: pendingAttachmentId },
      ],
    });

    expect(created.status).toBe(201);
    const references = (created.body as MessageBody).references;
    expect(references).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: "field",
          targetId: "request.protocol",
          name: "Protocolo",
          value: fixture.protocol,
        }),
        expect.objectContaining({
          type: "field",
          targetId: "request.status",
          name: "Status",
          value: "Solicitação enviada",
        }),
        expect.objectContaining({
          type: "field",
          targetId: "request.meeting",
          name: "Agendamento",
          value: "2099-12-31T14:00:00.000Z",
        }),
        expect.objectContaining({
          type: "attachment",
          targetId: pendingAttachmentId,
          name: "pendencia.pdf",
          available: true,
        }),
      ]),
    );

    const history = await client.get(conversationPath(fixture.protocol));
    const catalog = (history.body as ConversationBody).referenceCatalog;
    expect(catalog).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ targetId: "request.protocol" }),
        expect.objectContaining({ targetId: "request.status" }),
        expect.objectContaining({ targetId: "request.meeting" }),
        expect.objectContaining({ type: "attachment", targetId: pendingAttachmentId }),
      ]),
    );
  });

  it("não inclui anexos da Conversa no catálogo de Referências", async () => {
    const client = await login(fixture.triage.email);
    const form = new FormData();
    form.append("content", "Mensagem com anexo próprio.");
    form.append(
      "attachments",
      new File([new Uint8Array(Buffer.from("%PDF-1.4 conversa"))], "conversa.pdf", {
        type: "application/pdf",
      }),
    );

    const created = await client.request("POST", messagesPath(fixture.protocol), {
      rawBody: form,
    });
    expect(created.status).toBe(201);
    const conversationAttachmentId = (created.body as { attachments: Array<{ id: string }> })
      .attachments[0]?.id;
    expect(conversationAttachmentId).toEqual(expect.any(String));

    const history = await client.get(conversationPath(fixture.protocol));
    const catalog = (history.body as ConversationBody).referenceCatalog;
    expect(catalog.some((entry) => entry.targetId === conversationAttachmentId)).toBe(false);

    const invalidReference = await client.post(messagesPath(fixture.protocol), {
      content: "Tentativa de referenciar anexo da Conversa.",
      references: [{ type: "attachment", targetId: conversationAttachmentId }],
    });
    expect(invalidReference.status).toBe(400);
    expect((invalidReference.body as { code?: string }).code).toBe(
      "conversation_reference_invalid",
    );
  });

  it("recusa Referência de outra solicitação e dado interno, sem criar Mensagem", async () => {
    const otherRequester = await insertUser({
      profileName: "solicitante",
      email: "outra.referencias@example.invalid",
      fullName: "Outro Solicitante",
    });
    const { protocol: otherProtocol } = await registerRequest(
      makeRequestPayload(),
      [],
      otherRequester.user_id,
    );
    const otherRequest = await testDb("requests")
      .where({ protocol: otherProtocol })
      .first("request_id");
    if (!otherRequest) throw new Error("Falha ao criar a outra solicitação.");
    const otherAttachmentId = await insertRequestAttachment(
      String(otherRequest.request_id),
      "outra.pdf",
    );

    const client = await login(fixture.triage.email);

    for (const references of [
      [{ type: "attachment", targetId: otherAttachmentId }],
      [{ type: "field", targetId: "internal.screening" }],
      [{ type: "pendency", targetId: randomUUID() }],
    ] satisfies ReferenceBody[][]) {
      const response = await client.post(messagesPath(fixture.protocol), {
        content: "Referência inválida",
        references,
      });
      expect(response.status).toBe(400);
      expect((response.body as { code?: string }).code).toBe("conversation_reference_invalid");
    }

    await expect(testDb("conversation_messages")).resolves.toHaveLength(0);
    await expect(testDb("conversation_message_references")).resolves.toHaveLength(0);

    const history = await client.get(conversationPath(fixture.protocol));
    const catalog = (history.body as ConversationBody).referenceCatalog;
    expect(catalog.some((entry) => entry.targetId === otherAttachmentId)).toBe(false);
    expect(catalog.some((entry) => entry.targetId.startsWith("internal."))).toBe(false);
  });

  it("vira indisponível quando o alvo é removido, sem apagar a Referência", async () => {
    const client = await login(fixture.triage.email);
    const created = await client.post(messagesPath(fixture.protocol), {
      content: "Anexo que será removido.",
      references: [{ type: "attachment", targetId: fixture.attachmentId }],
    });
    expect(created.status).toBe(201);

    await testDb("attachments")
      .where({ attachment_id: fixture.attachmentId })
      .update({ removed_at: new Date() });

    const history = await client.get(conversationPath(fixture.protocol));
    const reference = (history.body as ConversationBody).items[0]?.references[0];
    expect(reference).toMatchObject({
      type: "attachment",
      targetId: fixture.attachmentId,
      name: "Indisponível",
      value: null,
      available: false,
    });

    await expect(
      testDb("conversation_message_references").where({
        target_id: fixture.attachmentId,
      }),
    ).resolves.toHaveLength(1);
    await expect(
      testDb("request_conversations").where({ request_id: fixture.requestId }).first(),
    ).resolves.toBeTruthy();
  });

  it("edita as Referências e audita o antes e o depois sem congelar valores", async () => {
    const client = await login(fixture.triage.email);
    const created = await client.post(messagesPath(fixture.protocol), {
      content: "Versão original.",
      references: [{ type: "field", targetId: "demand.category" }],
    });
    expect(created.status).toBe(201);
    const messageId = (created.body as MessageBody).id;

    const edited = await client.patch(messagePath(fixture.protocol, messageId), {
      content: "Versão editada.",
      references: [{ type: "field", targetId: "demand.title" }],
    });
    expect(edited.status).toBe(200);
    const editedReferences = (edited.body as MessageBody).references;
    expect(editedReferences).toEqual([
      expect.objectContaining({
        type: "field",
        targetId: "demand.title",
        name: "Título resumido",
        value: "Automatizar conciliação",
        available: true,
      }),
    ]);

    const audit = await testDb("audit_history")
      .where({ action_type: "conversation_message.edit" })
      .first();
    const previous = JSON.parse(audit.previous_value) as { references: ReferenceBody[] };
    const next = JSON.parse(audit.new_value) as { references: ReferenceBody[] };
    expect(previous.references).toEqual([{ type: "field", targetId: "demand.category" }]);
    expect(next.references).toEqual([{ type: "field", targetId: "demand.title" }]);
    expect(audit.previous_value).not.toContain("Automação");
    expect(audit.new_value).not.toContain("Automatizar conciliação");

    const cleared = await client.patch(messagePath(fixture.protocol, messageId), {
      references: [],
    });
    expect(cleared.status).toBe(200);
    expect((cleared.body as MessageBody).references).toEqual([]);
  });

  it("preserva as Referências quando o PATCH envia apenas o conteúdo", async () => {
    const client = await login(fixture.triage.email);
    const references: ReferenceBody[] = [
      { type: "field", targetId: "demand.category" },
      { type: "attachment", targetId: fixture.attachmentId },
    ];
    const created = await client.post(messagesPath(fixture.protocol), {
      content: "Texto original.",
      references,
    });
    expect(created.status).toBe(201);
    const messageId = (created.body as MessageBody).id;

    const edited = await client.patch(messagePath(fixture.protocol, messageId), {
      content: "Texto novo sem tocar nas Referências.",
    });
    expect(edited.status).toBe(200);
    expect((edited.body as MessageBody).references).toEqual(
      expect.arrayContaining(references.map((reference) => expect.objectContaining(reference))),
    );

    const stored = await testDb("conversation_message_references")
      .where({ message_id: messageId })
      .orderBy("reference_id", "asc")
      .select("reference_type", "target_id");
    expect(stored).toEqual(
      references.map((reference) => ({
        reference_type: reference.type,
        target_id: reference.targetId,
      })),
    );

    const audit = await testDb("audit_history")
      .where({ action_type: "conversation_message.edit" })
      .first();
    const next = JSON.parse(audit.new_value) as { references: ReferenceBody[] };
    expect(next.references).toEqual(references);
  });

  it("aceita 20 Referências, recusa 21 e deduplica alvo repetido", async () => {
    const client = await login(fixture.triage.email);

    const twenty = FIELD_KEYS.slice(0, 20).map((targetId) => ({
      type: "field" as const,
      targetId,
    }));
    const atLimit = await client.post(messagesPath(fixture.protocol), {
      content: "No limite de Referências.",
      references: twenty,
    });
    expect(atLimit.status).toBe(201);
    expect((atLimit.body as MessageBody).references).toHaveLength(20);

    const aboveLimit = await client.post(messagesPath(fixture.protocol), {
      content: "Acima do limite.",
      references: FIELD_KEYS.slice(0, 21).map((targetId) => ({ type: "field", targetId })),
    });
    expect(aboveLimit.status).toBe(400);
    expect((aboveLimit.body as { message?: string }).message).toMatch(/20/);

    const deduplicated = await client.post(messagesPath(fixture.protocol), {
      content: "Alvos repetidos.",
      references: [
        { type: "field", targetId: "request.protocol" },
        { type: "field", targetId: "request.protocol" },
        { type: "field", targetId: "request.status" },
      ],
    });
    expect(deduplicated.status).toBe(201);
    expect((deduplicated.body as MessageBody).references).toHaveLength(2);

    const deduplicatedId = (deduplicated.body as MessageBody).id;
    await expect(
      testDb("conversation_message_references").where({ message_id: deduplicatedId }),
    ).resolves.toHaveLength(2);
  });

  it("não cria Notificação por Referência # e recusa @ como menção", async () => {
    const client = await login(fixture.triage.email);

    // Baseline não vazio: a Mensagem notifica só pelo evento de Mensagem.
    await testDb("notifications").insert({
      recipient_user_id: fixture.requester.user_id,
      event_type: "status_changed",
      request_id: fixture.requestId,
      payload: JSON.stringify({ protocol: fixture.protocol, title: "Baseline" }),
      dedup_key: `baseline:${fixture.requestId}`,
    });
    const before = await testDb("notifications").count<{ total: string }>("* as total").first();
    expect(Number(before?.total)).toBe(1);

    const created = await client.post(messagesPath(fixture.protocol), {
      content: "@fulano veja #categoria",
      references: [{ type: "field", targetId: "demand.category" }],
    });
    expect(created.status).toBe(201);
    expect((created.body as MessageBody).references).toHaveLength(1);
    expect((created.body as MessageBody).content).toContain("@fulano");

    const after = await testDb("notifications").count<{ total: string }>("* as total").first();
    expect(Number(after?.total)).toBe(2);
    const conversationEvents = await testDb("notifications").whereLike(
      "event_type",
      "conversation%",
    );
    expect(conversationEvents).toHaveLength(1);
    expect(conversationEvents[0]?.event_type).toBe("conversation_message_from_responsible");
    expect(conversationEvents[0]?.payload).not.toHaveProperty("content");
    expect(JSON.stringify(conversationEvents[0]?.payload)).not.toContain("@fulano");

    const mention = await client.post(messagesPath(fixture.protocol), {
      content: "Tentativa de menção",
      references: [{ type: "mention", targetId: "fulano" }],
    });
    expect(mention.status).toBe(400);

    // A tentativa recusada não cria outra Notificação.
    await expect(
      testDb("notifications").whereLike("event_type", "conversation%"),
    ).resolves.toHaveLength(1);
  });
});
