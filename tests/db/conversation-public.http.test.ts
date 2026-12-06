import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { STATUS_IDS } from "../../src/shared/types/status.ts";
import { makeRequestPayload } from "../helpers/factories.ts";
import {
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
  updateRequestStatusForTest,
} from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");

const PUBLIC_ERROR = "Valide seus dados para acompanhar esta solicitação.";

interface Fixture {
  protocol: string;
  requestId: string;
  requester: Awaited<ReturnType<typeof insertUser>>;
  triage: Awaited<ReturnType<typeof insertUser>>;
  admin: Awaited<ReturnType<typeof insertAdmin>>;
  triageProfessionalId: string;
}

let server: TestServer;
let fixture: Fixture;

function identity(
  name: string = fixture.requester.full_name,
  email: string = fixture.requester.email,
): Record<string, string> {
  return { "x-requester-identity": JSON.stringify({ name, email }) };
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

function conversationPath(): string {
  return `/requests/${fixture.protocol}/conversation`;
}

function messagesPath(): string {
  return `${conversationPath()}/messages`;
}

async function assignTriage(): Promise<void> {
  await testDb("requests")
    .where({ request_id: fixture.requestId })
    .update({ professional_id: fixture.triageProfessionalId });
}

async function unlockResponse(client: TestClient): Promise<void> {
  const response = await client.patch(`${conversationPath()}/response`, { unlocked: true });
  expect(response.status).toBe(200);
}

interface ConversationBody {
  protocol: string;
  state: { responseLocked: boolean; awaitingResponsible: boolean; isTerminal: boolean };
  items: Array<{
    id: string;
    content: string | null;
    author: { id: string; name: string; kind: string };
    editedAt?: string | null;
    attachments?: unknown[];
    references?: unknown[];
    deletedAt?: string | null;
  }>;
  unread: { count: number; hasUnread: boolean; lastUnreadAt: string | null };
  receipts: unknown[];
  pollCursor: string | null;
}

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(async () => {
  await resetTestDb();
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
  const admin = await insertAdmin({ email: "admin.publico@example.invalid" });
  const triageProfessionalId = await insertProfessional(triage.user_id, "Analista");

  const { protocol } = await registerRequest(makeRequestPayload(), [], requester.user_id);
  const request = await testDb("requests").where({ protocol }).first("request_id");
  if (!request) throw new Error("Falha ao criar a solicitação de teste.");

  fixture = {
    protocol,
    requestId: String(request.request_id),
    requester,
    triage,
    admin,
    triageProfessionalId,
  };
});

afterAll(async () => {
  await server.close();
  await closeTestDb();
});

describe("Conversa pública — leitura anônima (Postgres real)", () => {
  it("lê a Conversa com protocolo + nome + e-mail, sem não lidas nem recibos", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);
    const created = await triage.post(messagesPath(), { content: "Mensagem do Responsável" });
    expect(created.status).toBe(201);

    const anonymous = new TestClient(server.baseUrl);
    const response = await anonymous.get(conversationPath(), identity());

    expect(response.status).toBe(200);
    const body = response.body as ConversationBody;
    expect(body).toMatchObject({
      protocol: fixture.protocol,
      state: { responseLocked: true, awaitingResponsible: false, isTerminal: false },
      items: [
        {
          content: "Mensagem do Responsável",
          author: { name: "Ana Triagem", kind: "responsible" },
        },
      ],
      unread: { count: 0, hasUnread: false, lastUnreadAt: null },
      receipts: [],
      pollCursor: expect.any(String),
    });

    // O anônimo não cria checkpoint nem recibo.
    await expect(testDb("conversation_read_states")).resolves.toHaveLength(0);
    await expect(testDb("conversation_message_receipts")).resolves.toHaveLength(0);
  });

  it("responde 401 genérico para identidade divergente, protocolo inexistente ou ausência de identidade", async () => {
    await assignTriage();
    const anonymous = new TestClient(server.baseUrl);

    expectErrorEnvelope(await anonymous.get(conversationPath()), {
      statusCode: 401,
      message: PUBLIC_ERROR,
    });
    expectErrorEnvelope(
      await anonymous.get(conversationPath(), identity("Outra Pessoa", fixture.requester.email)),
      { statusCode: 401, message: PUBLIC_ERROR },
    );
    expectErrorEnvelope(await anonymous.get("/requests/MAAT-NAO-EXISTE/conversation", identity()), {
      statusCode: 401,
      message: PUBLIC_ERROR,
    });
  });

  it("não abre a porta pública no modo AUTHENTICATED", async () => {
    await testDb("system_settings")
      .where({ settings_id: 1 })
      .update({ solicitation_mode: "AUTHENTICATED" });
    const anonymous = new TestClient(server.baseUrl);

    expectErrorEnvelope(await anonymous.get(conversationPath(), identity()), {
      statusCode: 403,
      message: "Verificação indisponível no modo atual",
    });
    expectErrorEnvelope(await anonymous.post(messagesPath(), { content: "Olá" }, identity()), {
      statusCode: 403,
      message: "Verificação indisponível no modo atual",
    });
  });

  it("devolve o cursor de polling e só as Mensagens novas com `after`", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);
    const first = await triage.post(messagesPath(), { content: "Primeira" });
    const second = await triage.post(messagesPath(), { content: "Segunda" });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const anonymous = new TestClient(server.baseUrl);
    const initial = await anonymous.get(conversationPath(), identity());
    expect(initial.status).toBe(200);
    const initialBody = initial.body as ConversationBody;
    expect(initialBody.items.map((item) => item.content)).toEqual(["Primeira", "Segunda"]);
    expect(initialBody.pollCursor).toEqual(expect.any(String));

    const third = await triage.post(messagesPath(), { content: "Terceira" });
    expect(third.status).toBe(201);

    const polled = await anonymous.get(
      `${conversationPath()}?after=${encodeURIComponent(initialBody.pollCursor ?? "")}`,
      identity(),
    );
    expect(polled.status).toBe(200);
    const polledBody = polled.body as ConversationBody;
    expect(polledBody.items.map((item) => item.content)).toEqual(["Terceira"]);
    expect(polledBody.pollCursor).not.toBe(initialBody.pollCursor);

    expectErrorEnvelope(
      await anonymous.get(
        `${conversationPath()}?after=${encodeURIComponent(initialBody.pollCursor ?? "")}` +
          `&cursor=${encodeURIComponent(initialBody.pollCursor ?? "")}`,
        identity(),
      ),
      { statusCode: 400, message: /cursor.*after|after.*cursor/i },
    );

    // O polling é leitura pura: sem checkpoint, recibo ou Notificação marcada.
    await expect(testDb("conversation_read_states")).resolves.toHaveLength(0);
    await expect(testDb("conversation_message_receipts")).resolves.toHaveLength(0);
  });

  it("pagina o polling quando há mais Mensagens novas que o limite", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);
    expect((await triage.post(messagesPath(), { content: "Primeira" })).status).toBe(201);

    const anonymous = new TestClient(server.baseUrl);
    const initial = await anonymous.get(conversationPath(), identity());
    const initialCursor = (initial.body as ConversationBody).pollCursor;

    expect((await triage.post(messagesPath(), { content: "Segunda" })).status).toBe(201);
    expect((await triage.post(messagesPath(), { content: "Terceira" })).status).toBe(201);

    const firstPoll = await anonymous.get(
      `${conversationPath()}?after=${encodeURIComponent(initialCursor ?? "")}&limit=1`,
      identity(),
    );
    expect(firstPoll.status).toBe(200);
    const firstBody = firstPoll.body as ConversationBody;
    expect(firstBody.items.map((item) => item.content)).toEqual(["Segunda"]);
    expect(firstBody.pollCursor).toEqual(expect.any(String));

    const secondPoll = await anonymous.get(
      `${conversationPath()}?after=${encodeURIComponent(firstBody.pollCursor ?? "")}&limit=1`,
      identity(),
    );
    expect(secondPoll.status).toBe(200);
    expect((secondPoll.body as ConversationBody).items.map((item) => item.content)).toEqual([
      "Terceira",
    ]);
  });

  it("mostra a Mensagem editada atual e o tombstone, nunca o conteúdo original", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);
    const created = await triage.post(messagesPath(), { content: "Texto original" });
    const messageId = (created.body as { id: string }).id;

    const edited = await triage.patch(`${messagesPath()}/${messageId}`, {
      content: "Texto atual",
    });
    expect(edited.status).toBe(200);

    const anonymous = new TestClient(server.baseUrl);
    const afterEdit = await anonymous.get(conversationPath(), identity());
    expect(afterEdit.status).toBe(200);
    expect((afterEdit.body as ConversationBody).items[0]).toMatchObject({
      content: "Texto atual",
      editedAt: expect.any(String),
    });

    const removed = await triage.del(`${messagesPath()}/${messageId}`);
    expect(removed.status).toBe(200);

    const afterDelete = await anonymous.get(conversationPath(), identity());
    expect(afterDelete.status).toBe(200);
    const tombstone = (afterDelete.body as ConversationBody).items[0];
    expect(tombstone).toMatchObject({
      id: messageId,
      content: null,
      attachments: [],
      references: [],
      deletedAt: expect.any(String),
    });
    expect(JSON.stringify(afterDelete.body)).not.toContain("Texto original");
  });
});

describe("Conversa pública — resposta anônima (Postgres real)", () => {
  it("bloqueia a resposta, libera e então aceita Mensagem anônima auditada", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);
    const anonymous = new TestClient(server.baseUrl);

    const blocked = await anonymous.post(
      messagesPath(),
      { content: "Quero responder" },
      identity(),
    );
    expectErrorEnvelope(blocked, { statusCode: 409 });
    expect(blocked.body).toMatchObject({ code: "conversation_response_locked" });
    await expect(testDb("conversation_messages")).resolves.toHaveLength(0);

    await unlockResponse(triage);

    const created = await anonymous.post(
      messagesPath(),
      { content: "Mensagem anônima do Solicitante" },
      identity(),
    );
    expect(created.status).toBe(201);
    const createdId = (created.body as { id: string }).id;
    expect(created.body).toMatchObject({
      content: "Mensagem anônima do Solicitante",
      author: { id: "anonymous", name: "Solicitante Titular", kind: "requester" },
    });

    const stored = await testDb("conversation_messages")
      .where({
        author_kind: "requester",
        content: "Mensagem anônima do Solicitante",
      })
      .first("author_user_id", "author_kind", "content");
    expect(stored).toMatchObject({
      author_user_id: null,
      author_kind: "requester",
      content: "Mensagem anônima do Solicitante",
    });

    const audit = await testDb("audit_history")
      .where({ entity_type: "conversation_message", action_type: "conversation_message.create" })
      .first("user_id", "change_origin", "new_value");
    expect(audit).toMatchObject({ user_id: null, change_origin: "requester" });
    expect(JSON.parse(String(audit?.new_value))).toMatchObject({
      messageId: createdId,
      text: "Mensagem anônima do Solicitante",
      author: { id: "anonymous", kind: "requester" },
    });

    const admin = await login(fixture.admin.email);
    const auditHistory = await admin.get("/audit-history?entityType=conversation_message");
    expect(auditHistory.status).toBe(200);
    const auditItem = (
      auditHistory.body as {
        items: Array<{
          action_type: string;
          actor: { kind: string; userId: number | null };
        }>;
      }
    ).items.find((item) => item.action_type === "conversation_message.create");
    expect(auditItem?.actor).toEqual({
      kind: "requester",
      userId: null,
      displayName: null,
      profile: null,
    });

    const notification = await testDb("notifications")
      .where({ recipient_user_id: fixture.triage.user_id })
      .first("event_type", "payload");
    expect(notification?.event_type).toBe("conversation_message_from_requester");
    expect(notification?.payload).toMatchObject({
      protocol: fixture.protocol,
      actor: { id: "anonymous", name: "Solicitante Titular", kind: "requester" },
    });
    expect(JSON.stringify(notification?.payload)).not.toContain("Mensagem anônima");
    await expect(
      testDb("notifications")
        .where({ recipient_user_id: fixture.requester.user_id })
        .whereIn("event_type", [
          "conversation_message_from_requester",
          "conversation_message_from_responsible",
        ]),
    ).resolves.toHaveLength(0);

    // A resposta anônima não cria leitura/recibo nem checkpoint.
    await expect(testDb("conversation_read_states")).resolves.toHaveLength(0);
    await expect(testDb("conversation_message_receipts")).resolves.toHaveLength(0);
  });

  it("aceita anexo na resposta anônima e baixa pela rota da Conversa", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);
    await unlockResponse(triage);
    const anonymous = new TestClient(server.baseUrl);

    const form = new FormData();
    form.append("content", "Segue a evidência");
    form.append(
      "attachments",
      new File([new Uint8Array(Buffer.from("%PDF-1.4 evidencia"))], "evidencia.pdf", {
        type: "application/pdf",
      }),
    );

    const created = await anonymous.request("POST", messagesPath(), {
      rawBody: form,
      headers: identity(),
    });
    expect(created.status).toBe(201);
    const message = created.body as {
      attachments: Array<{ downloadUrl: string; fileName: string; origin: string }>;
    };
    expect(message.attachments).toEqual([
      expect.objectContaining({
        fileName: "evidencia.pdf",
        origin: "conversation",
      }),
    ]);

    const download = await anonymous.get(message.attachments[0]?.downloadUrl ?? "", identity());
    expect(download.status).toBe(200);
    expect(download.text).toBe("%PDF-1.4 evidencia");

    const wrong = await anonymous.get(
      message.attachments[0]?.downloadUrl ?? "",
      identity("Outra Pessoa", fixture.requester.email),
    );
    expectErrorEnvelope(wrong, { statusCode: 401, message: PUBLIC_ERROR });
  });

  it("recusa resposta antes da designação e quando expira o estado terminal", async () => {
    const anonymous = new TestClient(server.baseUrl);
    const awaiting = await anonymous.post(
      messagesPath(),
      { content: "Antes da designação" },
      identity(),
    );
    expectErrorEnvelope(awaiting, { statusCode: 409 });
    expect(awaiting.body).toMatchObject({ code: "conversation_awaiting_responsible" });

    await assignTriage();
    const triage = await login(fixture.triage.email);
    await unlockResponse(triage);
    await updateRequestStatusForTest(fixture.protocol, STATUS_IDS.completed);

    const terminal = await anonymous.post(messagesPath(), { content: "No terminal" }, identity());
    expectErrorEnvelope(terminal, { statusCode: 409 });
    expect(terminal.body).toMatchObject({ code: "conversation_read_only" });
  });

  it("responde o mesmo 401 para protocolo inexistente no envio", async () => {
    const anonymous = new TestClient(server.baseUrl);
    expectErrorEnvelope(
      await anonymous.post(
        "/requests/MAAT-NAO-EXISTE/conversation/messages",
        { content: "Tentativa" },
        identity(),
      ),
      { statusCode: 401, message: PUBLIC_ERROR },
    );
  });

  it("aplica o 429 da identidade pública depois de dez falhas", async () => {
    const anonymous = new TestClient(server.baseUrl);
    const wrongIdentity = identity("Outra Pessoa", fixture.requester.email);

    for (let attempt = 0; attempt < 10; attempt += 1) {
      expectErrorEnvelope(
        await anonymous.post(messagesPath(), { content: "Tentativa" }, wrongIdentity),
        { statusCode: 401, message: PUBLIC_ERROR },
      );
    }

    expectErrorEnvelope(
      await anonymous.post(messagesPath(), { content: "Tentativa" }, wrongIdentity),
      { statusCode: 429, message: /Muitas tentativas/ },
    );
  });

  it("não aceita resposta anônima com identidade divergente", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);
    await unlockResponse(triage);
    const anonymous = new TestClient(server.baseUrl);

    expectErrorEnvelope(
      await anonymous.post(
        messagesPath(),
        { content: "Tentativa" },
        identity("Outra Pessoa", fixture.requester.email),
      ),
      { statusCode: 401, message: PUBLIC_ERROR },
    );
    await expect(
      testDb("conversation_messages").where({ author_kind: "requester" }),
    ).resolves.toHaveLength(0);
  });
});
