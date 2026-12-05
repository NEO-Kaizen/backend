import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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
  visualizador: Awaited<ReturnType<typeof insertUser>>;
  triageProfessionalId: string;
}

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
  const visualizador = await insertUser({
    profileName: "visualizador",
    email: "visualizador@example.invalid",
    fullName: "Vera Visualizadora",
  });
  await insertAdmin({ email: "admin@example.invalid" });

  const triageProfessionalId = await insertProfessional(triage.user_id, "Analista");

  const { protocol } = await registerRequest(makeRequestPayload(), [], requester.user_id);
  const request = await testDb("requests").where({ protocol }).first("request_id");
  if (!request) throw new Error("Falha ao criar a solicitação de teste.");

  return {
    protocol,
    requestId: String(request.request_id),
    requester,
    triage,
    visualizador,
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

function conversationPath(): string {
  return `/requests/${fixture.protocol}/conversation`;
}

function messagesPath(): string {
  return `${conversationPath()}/messages`;
}

function readPath(): string {
  return `${conversationPath()}/read`;
}

function responsePath(): string {
  return `${conversationPath()}/response`;
}

async function assignTriage(): Promise<void> {
  await testDb("requests")
    .where({ protocol: fixture.protocol })
    .update({ professional_id: fixture.triageProfessionalId });
}

async function unlockResponse(client: TestClient): Promise<void> {
  const response = await client.patch(responsePath(), { unlocked: true });
  expect(response.status).toBe(200);
}

function notificationsFor(userId: number) {
  return testDb("notifications")
    .where({ recipient_user_id: userId })
    .orderBy("created_at", "asc")
    .orderBy("notification_id", "asc");
}

function conversationNotificationsFor(userId: number, requestId: string) {
  return testDb("notifications")
    .where({ recipient_user_id: userId, request_id: requestId })
    .whereIn("event_type", [
      "conversation_unlocked",
      "conversation_locked",
      "conversation_message_from_responsible",
      "conversation_message_from_requester",
    ])
    .orderBy("created_at", "asc")
    .orderBy("notification_id", "asc");
}

async function openNotificationStream(client: TestClient) {
  const controller = new AbortController();
  const response = await fetch(`${server.baseUrl}/notifications/stream`, {
    headers: { cookie: client.cookieHeader },
    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
  });
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("text/event-stream");

  const reader = response.body?.getReader();
  if (!reader) throw new Error("Stream SSE sem corpo.");
  return { controller, reader };
}

async function readSseUntil(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  predicate: (buffer: string) => boolean,
): Promise<string> {
  const decoder = new TextDecoder();
  let buffer = "";

  while (!predicate(buffer)) {
    const chunk = await reader.read();
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
  }

  return buffer;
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

describe("Notificações da Conversa (Postgres real)", () => {
  it("notifica o Solicitante da Mensagem do Responsável com payload ponteiro", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);

    const created = await triage.post(messagesPath(), {
      content: "Segredo que não pode vazar no Payload",
    });
    expect(created.status).toBe(201);

    const notifications = await conversationNotificationsFor(
      fixture.requester.user_id,
      fixture.requestId,
    );

    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.event_type).toBe("conversation_message_from_responsible");
    expect(notifications[0]?.payload).toEqual({
      type: "conversation_message_from_responsible",
      protocol: fixture.protocol,
      title: "Automatizar conciliação",
      actor: {
        id: String(fixture.triage.user_id),
        name: "Ana Triagem",
        kind: "responsible",
      },
    });
    expect(JSON.stringify(notifications[0]?.payload)).not.toContain("Segredo");

    // O ator nunca recebe a própria ação.
    await expect(notificationsFor(fixture.triage.user_id)).resolves.toHaveLength(0);
  });

  it("notifica o Responsável corrente da Mensagem do Solicitante", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    await unlockResponse(triage);

    const created = await requester.post(messagesPath(), {
      content: "Mensagem do Solicitante",
    });
    expect(created.status).toBe(201);

    const notifications = await conversationNotificationsFor(
      fixture.triage.user_id,
      fixture.requestId,
    );
    const fromRequester = notifications.find(
      (row) => row.event_type === "conversation_message_from_requester",
    );

    expect(fromRequester?.payload).toMatchObject({
      type: "conversation_message_from_requester",
      protocol: fixture.protocol,
      title: "Automatizar conciliação",
      actor: {
        id: String(fixture.requester.user_id),
        name: "Solicitante Titular",
        kind: "requester",
      },
    });
    expect(JSON.stringify(fromRequester?.payload)).not.toContain("Mensagem do Solicitante");

    const requesterNotifications = await conversationNotificationsFor(
      fixture.requester.user_id,
      fixture.requestId,
    );
    expect(
      requesterNotifications.some(
        (row) => row.event_type === "conversation_message_from_requester",
      ),
    ).toBe(false);
  });

  it("não cria Notificação in-app para Solicitante anônimo", async () => {
    const { protocol } = await registerRequest(makeRequestPayload(), [], undefined);
    const request = await testDb("requests").where({ protocol }).first("request_id");
    if (!request) throw new Error("Solicitação anônima não encontrada.");
    await testDb("requests")
      .where({ protocol })
      .update({ professional_id: fixture.triageProfessionalId });

    const triage = await login(fixture.triage.email);
    const created = await triage.post(`/requests/${protocol}/conversation/messages`, {
      content: "Mensagem para anônimo",
    });
    expect(created.status).toBe(201);

    const notifications = await testDb("notifications").where({
      request_id: String(request.request_id),
    });
    expect(notifications).toHaveLength(0);
  });

  it("notifica liberação e bloqueio da resposta, sem duplicar o estado repetido", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);

    expect((await triage.patch(responsePath(), { unlocked: true })).status).toBe(200);
    expect((await triage.patch(responsePath(), { unlocked: true })).status).toBe(200);
    expect((await triage.patch(responsePath(), { unlocked: false })).status).toBe(200);

    const notifications = await conversationNotificationsFor(
      fixture.requester.user_id,
      fixture.requestId,
    );

    expect(notifications.map((row) => row.event_type)).toEqual([
      "conversation_unlocked",
      "conversation_locked",
    ]);
    expect(notifications[0]?.payload).toMatchObject({
      type: "conversation_unlocked",
      protocol: fixture.protocol,
      title: "Automatizar conciliação",
      actor: { id: String(fixture.triage.user_id), name: "Ana Triagem", kind: "responsible" },
    });
    expect(notifications[1]?.payload).toMatchObject({
      type: "conversation_locked",
      actor: { id: String(fixture.triage.user_id), name: "Ana Triagem", kind: "responsible" },
    });
    await expect(notificationsFor(fixture.triage.user_id)).resolves.toHaveLength(0);
  });

  it("não notifica edição, exclusão, leitura nem Referência #", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    await unlockResponse(triage);

    const created = await requester.post(messagesPath(), {
      content: "Mensagem com #",
      references: [{ type: "field", targetId: "request.protocol" }],
    });
    expect(created.status).toBe(201);
    const messageId = (created.body as { id: string }).id;

    const before = await testDb("notifications").count<{ total: string }[]>("* as total");
    const beforeTotal = Number(before[0]?.total ?? 0);

    expect(
      (await requester.patch(`${messagesPath()}/${messageId}`, { content: "Editada" })).status,
    ).toBe(200);
    expect((await requester.del(`${messagesPath()}/${messageId}`)).status).toBe(200);
    expect((await triage.put(readPath(), { lastMessageId: messageId })).status).toBe(200);

    const after = await testDb("notifications").count<{ total: string }[]>("* as total");
    expect(Number(after[0]?.total ?? 0)).toBe(beforeTotal);
  });

  it("expõe não lidas e recibos do destinatário atual sem auditar a leitura", async () => {
    await assignTriage();
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const visualizador = await login(fixture.visualizador.email);
    await unlockResponse(triage);

    const requesterMessage = await requester.post(messagesPath(), { content: "Pergunta" });
    expect(requesterMessage.status).toBe(201);
    const requesterMessageId = (requesterMessage.body as { id: string }).id;

    // O Responsável abre a Conversa: entrega a Mensagem e marca a Notificação.
    const triageRead = await triage.get(conversationPath());
    expect(triageRead.status).toBe(200);
    expect(triageRead.body).toMatchObject({
      unread: { count: 1, hasUnread: true },
      receipts: [],
    });
    const triageNotification = await conversationNotificationsFor(
      fixture.triage.user_id,
      fixture.requestId,
    );
    expect(triageNotification[0]?.read_at).not.toBeNull();

    // Registrar a leitura avança o checkpoint e cria o recibo de leitura.
    const auditBefore = await testDb("audit_history").count<{ total: string }[]>("* as total");
    const read = await triage.put(readPath(), { lastMessageId: requesterMessageId });
    expect(read.status).toBe(200);
    expect(read.body).toEqual({ unread: { count: 0, hasUnread: false, lastUnreadAt: null } });
    const auditAfter = await testDb("audit_history").count<{ total: string }[]>("* as total");
    expect(Number(auditAfter[0]?.total ?? 0)).toBe(Number(auditBefore[0]?.total ?? 0));

    const readState = await testDb("conversation_read_states")
      .where({ user_id: fixture.triage.user_id })
      .first("last_read_message_id");
    expect(String(readState?.last_read_message_id)).toBe(requesterMessageId);

    const receipt = await testDb("conversation_message_receipts")
      .where({
        message_id: requesterMessageId,
        recipient_user_id: fixture.triage.user_id,
      })
      .first("delivered_at", "read_at");
    expect(receipt?.delivered_at).not.toBeNull();
    expect(receipt?.read_at).not.toBeNull();

    // O remetente vê a entrega/leitura da própria Mensagem.
    const requesterRead = await requester.get(conversationPath());
    expect(requesterRead.status).toBe(200);
    expect(requesterRead.body).toMatchObject({
      receipts: [
        {
          messageId: requesterMessageId,
          deliveredAt: expect.any(String),
          readAt: expect.any(String),
        },
      ],
    });

    // Mensagem do Responsável chega não lida ao Solicitante e é marcada ao abrir.
    const triageMessage = await triage.post(messagesPath(), { content: "Resposta" });
    expect(triageMessage.status).toBe(201);
    const triageMessageId = (triageMessage.body as { id: string }).id;

    const requesterUnread = await requester.get(conversationPath());
    expect(requesterUnread.body).toMatchObject({
      unread: { count: 1, hasUnread: true },
      receipts: [
        {
          messageId: requesterMessageId,
          deliveredAt: expect.any(String),
          readAt: expect.any(String),
        },
      ],
    });

    const requesterNotifications = await conversationNotificationsFor(
      fixture.requester.user_id,
      fixture.requestId,
    );
    expect(
      requesterNotifications.find(
        (row) => row.event_type === "conversation_message_from_responsible",
      )?.read_at,
    ).not.toBeNull();

    const requesterReadState = await requester.put(readPath(), {
      lastMessageId: triageMessageId,
    });
    expect(requesterReadState.status).toBe(200);
    expect(requesterReadState.body).toEqual({
      unread: { count: 0, hasUnread: false, lastUnreadAt: null },
    });

    // Leitor interno que não é o destinatário atual não cria recibo.
    const receiptsBefore = await testDb("conversation_message_receipts").count<{ total: string }[]>(
      "* as total",
    );
    const viewerRead = await visualizador.get(conversationPath());
    expect(viewerRead.status).toBe(200);
    expect(viewerRead.body).toMatchObject({
      unread: { count: 0, hasUnread: false, lastUnreadAt: null },
      receipts: [],
    });
    expectErrorEnvelope(await visualizador.put(readPath(), { lastMessageId: triageMessageId }), {
      statusCode: 403,
    });
    const receiptsAfter = await testDb("conversation_message_receipts").count<{ total: string }[]>(
      "* as total",
    );
    expect(Number(receiptsAfter[0]?.total ?? 0)).toBe(Number(receiptsBefore[0]?.total ?? 0));

    // O Responsável vê o recibo de leitura do Solicitante.
    const triageReceipts = await triage.get(conversationPath());
    expect(triageReceipts.body).toMatchObject({
      receipts: [
        {
          messageId: triageMessageId,
          deliveredAt: expect.any(String),
          readAt: expect.any(String),
        },
      ],
    });
  });

  it("entrega a Notificação da Conversa pelo SSE real", async () => {
    await assignTriage();
    const requester = await login(fixture.requester.email);
    const stream = await openNotificationStream(requester);

    try {
      const triage = await login(fixture.triage.email);
      const created = await triage.post(messagesPath(), {
        content: "Mensagem que chega pelo SSE",
      });
      expect(created.status).toBe(201);

      const payload = await readSseUntil(stream.reader, (buffer) =>
        buffer.includes("conversation_message_from_responsible"),
      );

      expect(payload).toContain("event: notification");
      expect(payload).toContain(fixture.protocol);
      expect(payload).not.toContain("Mensagem que chega pelo SSE");
    } finally {
      stream.controller.abort();
    }
  });
});
