import WebSocket from "ws";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeRequestPayload } from "../helpers/factories.ts";
import { startTestServer, TestClient, type TestServer } from "../helpers/http.ts";
import { TestConversationSocket, type ConversationSocketEvent } from "../helpers/websocket.ts";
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
const { invalidateAuthState, invalidateProfilePermissions } =
  await import("../../src/modules/auth/auth.cache.ts");
const { onConversationEvent, publishConversationEvent } =
  await import("../../src/modules/conversations/conversations.events.ts");

let server: TestServer;
let sockets: TestConversationSocket[] = [];

interface Fixture {
  protocol: string;
  requester: Awaited<ReturnType<typeof insertUser>>;
  triage: Awaited<ReturnType<typeof insertUser>>;
  replacement: Awaited<ReturnType<typeof insertUser>>;
  admin: Awaited<ReturnType<typeof insertUser>>;
  outsider: Awaited<ReturnType<typeof insertUser>>;
  visualizador: Awaited<ReturnType<typeof insertUser>>;
  triageProfessionalId: string;
  replacementProfessionalId: string;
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
  const replacement = await insertUser({
    profileName: "analista",
    email: "substituto@example.invalid",
    fullName: "Novo Responsável",
  });
  const admin = await insertAdmin({ email: "admin@example.invalid" });
  const outsider = await insertUser({
    profileName: "solicitante",
    email: "outro@example.invalid",
    fullName: "Outro Solicitante",
  });
  const visualizador = await insertUser({
    profileName: "visualizador",
    email: "visualizador@example.invalid",
    fullName: "Vera Visualizadora",
  });

  const triageProfessionalId = await insertProfessional(triage.user_id, "Analista");
  const replacementProfessionalId = await insertProfessional(replacement.user_id, "Analista");
  const { protocol } = await registerRequest(makeRequestPayload(), [], requester.user_id);

  await testDb("requests").where({ protocol }).update({ professional_id: triageProfessionalId });

  return {
    protocol,
    requester,
    triage,
    replacement,
    admin,
    outsider,
    visualizador,
    triageProfessionalId,
    replacementProfessionalId,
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

async function connect(client: TestClient): Promise<TestConversationSocket> {
  const socket = await TestConversationSocket.connect(server.wsUrl, client.cookieHeader);
  sockets.push(socket);
  socket.send({ type: "subscribe", protocol: fixture.protocol });
  await socket.nextEvent((event) => event.type === "subscribed");
  return socket;
}

async function waitForUpgradeRejection(
  url: string,
  headers: Record<string, string> = {},
): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    const socket = new WebSocket(url, { headers });
    const timer = setTimeout(() => {
      socket.terminate();
      reject(new Error("O upgrade não foi recusado."));
    }, 5_000);

    socket.once("unexpected-response", (_request, response) => {
      clearTimeout(timer);
      const statusCode = response.statusCode ?? 0;
      response.resume();
      socket.terminate();
      resolve(statusCode);
    });

    socket.once("open", () => {
      clearTimeout(timer);
      socket.terminate();
      reject(new Error("O WebSocket aceitou uma conexão que deveria ser recusada."));
    });

    socket.once("error", () => {
      // O `unexpected-response` traz o status; o erro é esperado no handshake.
    });
  });
}

function eventMessageId(event: ConversationSocketEvent): string | null {
  const message = event.message;
  if (typeof message !== "object" || message === null || !("id" in message)) return null;
  return typeof message.id === "string" ? message.id : null;
}

function eventMessageIds(event: ConversationSocketEvent): string[] {
  const messageIds = event.messageIds;
  return Array.isArray(messageIds) ? messageIds.map(String) : [];
}

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(async () => {
  await resetTestDb();
  fixture = await makeFixture();
});

afterEach(async () => {
  await Promise.all(sockets.map((socket) => socket.close()));
  sockets = [];
});

afterAll(async () => {
  await server.close();
  await closeTestDb();
});

describe("WebSocket da Conversa (servidor HTTP + PostgreSQL reais)", () => {
  it("recusa o upgrade sem sessão e com Origin fora da allowlist", async () => {
    await expect(waitForUpgradeRejection(server.wsUrl)).resolves.toBe(401);

    const triage = await login(fixture.triage.email);
    await expect(
      waitForUpgradeRejection(server.wsUrl, {
        cookie: triage.cookieHeader,
        origin: "https://evil.example",
      }),
    ).resolves.toBe(403);
  });

  it("autoriza a assinatura por solicitação e audita a recusa", async () => {
    const outsider = await login(fixture.outsider.email);
    const socket = await TestConversationSocket.connect(server.wsUrl, outsider.cookieHeader);
    sockets.push(socket);

    socket.send({ type: "subscribe", protocol: fixture.protocol });

    const event = await socket.nextEvent((item) => item.type === "error");
    expect(event).toMatchObject({ type: "error", code: "request_not_found" });

    const denied = await testDb("audit_history")
      .where({ action_type: "request.access_denied", entity_id: fixture.protocol })
      .first();
    expect(denied).toBeDefined();
  });

  it("persiste antes do broadcast e entrega a múltiplas abas dos dois lados", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    const triageTabOne = await connect(triage);
    const triageTabTwo = await connect(triage);
    const requesterSocket = await connect(requester);

    const created = await triage.post<{ id: string; content: string }>(messagesPath(), {
      content: "Mensagem persistida",
    });
    expect(created.status).toBe(201);

    const events = await Promise.all([
      triageTabOne.nextEvent((event) => event.type === "message.created"),
      triageTabTwo.nextEvent((event) => event.type === "message.created"),
      requesterSocket.nextEvent((event) => event.type === "message.created"),
    ]);

    for (const event of events) {
      expect(event).toMatchObject({
        type: "message.created",
        protocol: fixture.protocol,
        message: { id: created.body.id, content: "Mensagem persistida" },
      });
    }

    // O evento só chega depois do commit: o histórico já contém a Mensagem.
    const history = await requester.get<{ items: Array<{ id: string; content: string }> }>(
      conversationPath(),
    );
    expect(history.status).toBe(200);
    expect(history.body.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: created.body.id, content: "Mensagem persistida" }),
      ]),
    );
  });

  it("entrega as Mensagens na ordem de chegada por id", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const requesterSocket = await connect(requester);

    const first = await triage.post<{ id: string }>(messagesPath(), { content: "Primeira" });
    expect(first.status).toBe(201);
    const second = await triage.post<{ id: string }>(messagesPath(), { content: "Segunda" });
    expect(second.status).toBe(201);

    // Sem predicado: prova a ordem em que os frames chegaram ao cliente.
    const firstEvent = await requesterSocket.nextEvent();
    const secondEvent = await requesterSocket.nextEvent();

    expect(firstEvent.type).toBe("message.created");
    expect(secondEvent.type).toBe("message.created");
    expect(eventMessageId(firstEvent)).toBe(first.body.id);
    expect(eventMessageId(secondEvent)).toBe(second.body.id);
    expect(Number(eventMessageId(firstEvent))).toBeLessThan(Number(eventMessageId(secondEvent)));
  });

  it("propaga edição e exclusão depois do commit", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const triageSocket = await connect(triage);
    const requesterSocket = await connect(requester);

    const created = await triage.post<{ id: string }>(messagesPath(), { content: "Original" });
    expect(created.status).toBe(201);
    await requesterSocket.nextEvent((event) => event.type === "message.created");

    const edited = await triage.patch<{ id: string; content: string; editedAt: string | null }>(
      `${messagesPath()}/${created.body.id}`,
      { content: "Corrigida" },
    );
    expect(edited.status).toBe(200);

    const updatedEvent = await requesterSocket.nextEvent(
      (event) => event.type === "message.updated",
    );
    expect(updatedEvent).toMatchObject({
      type: "message.updated",
      message: { id: created.body.id, content: "Corrigida" },
    });

    const deleted = await triage.del(`${messagesPath()}/${created.body.id}`);
    expect(deleted.status).toBe(200);

    const deletedEvents = await Promise.all([
      triageSocket.nextEvent((event) => event.type === "message.deleted"),
      requesterSocket.nextEvent((event) => event.type === "message.deleted"),
    ]);

    for (const event of deletedEvents) {
      expect(event).toMatchObject({
        type: "message.deleted",
        message: { id: created.body.id, content: null },
      });
    }
  });

  it("propaga liberação e bloqueio com o marcador de sistema", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const triageSocket = await connect(triage);
    const requesterSocket = await connect(requester);

    const unlocked = await triage.patch<{ state: { responseLocked: boolean } }>(responsePath(), {
      unlocked: true,
    });
    expect(unlocked.status).toBe(200);

    const unlockEvent = await requesterSocket.nextEvent(
      (event) => event.type === "response.unlocked",
    );
    expect(unlockEvent).toMatchObject({
      type: "response.unlocked",
      state: { responseLocked: false },
      message: { content: "Resposta liberada", author: { kind: "system" } },
    });

    const locked = await triage.patch<{ state: { responseLocked: boolean } }>(responsePath(), {
      unlocked: false,
    });
    expect(locked.status).toBe(200);

    const lockEvent = await triageSocket.nextEvent((event) => event.type === "response.locked");
    expect(lockEvent).toMatchObject({
      type: "response.locked",
      state: { responseLocked: true },
      message: { content: "Resposta bloqueada", author: { kind: "system" } },
    });
  });

  it("emite entrega e depois leitura só quando o recibo transiciona", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const triageSocket = await connect(triage);
    await connect(requester);

    const created = await triage.post<{ id: string }>(messagesPath(), {
      content: "Preciso da confirmação",
    });
    expect(created.status).toBe(201);
    await triageSocket.nextEvent((event) => event.type === "message.created");

    const history = await requester.get(conversationPath());
    expect(history.status).toBe(200);

    const firstReceipt = await triageSocket.nextEvent(
      (event) => event.type === "message.delivered" || event.type === "message.read",
    );
    expect(firstReceipt).toMatchObject({
      type: "message.delivered",
      protocol: fixture.protocol,
      messageIds: expect.arrayContaining([created.body.id]),
      userId: String(fixture.requester.user_id),
    });

    const secondReceipt = await triageSocket.nextEvent(
      (event) => event.type === "message.delivered" || event.type === "message.read",
    );
    expect(secondReceipt).toMatchObject({
      type: "message.read",
      messageIds: expect.arrayContaining([created.body.id]),
      userId: String(fixture.requester.user_id),
    });

    // GET repetido não avança o checkpoint e não republica recibo.
    await requester.get(conversationPath());
    await expect(
      triageSocket.nextEvent(
        (event) => event.type === "message.delivered" || event.type === "message.read",
        500,
      ),
    ).rejects.toThrow(/Tempo esgotado/);
  });

  it("não duplica recibo em GETs concorrentes do mesmo destinatário", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const triageSocket = await connect(triage);

    const created = await triage.post<{ id: string }>(messagesPath(), {
      content: "Duas abas abrindo juntas",
    });
    expect(created.status).toBe(201);
    await triageSocket.nextEvent((event) => event.type === "message.created");

    const [firstRead, secondRead] = await Promise.all([
      requester.get(conversationPath()),
      requester.get(conversationPath()),
    ]);
    expect(firstRead.status).toBe(200);
    expect(secondRead.status).toBe(200);

    const delivered = await triageSocket.nextEvent((event) => event.type === "message.delivered");
    expect(eventMessageIds(delivered)).toEqual([created.body.id]);

    const read = await triageSocket.nextEvent((event) => event.type === "message.read");
    expect(eventMessageIds(read)).toEqual([created.body.id]);

    await expect(
      triageSocket.nextEvent(
        (event) => event.type === "message.delivered" || event.type === "message.read",
        500,
      ),
    ).rejects.toThrow(/Tempo esgotado/);
  });

  it("recusa frame binário no WebSocket", async () => {
    const requester = await login(fixture.requester.email);
    const requesterSocket = await connect(requester);

    requesterSocket.sendBinary({ type: "typing", protocol: fixture.protocol });

    const error = await requesterSocket.nextEvent((event) => event.type === "error");
    expect(error).toMatchObject({
      type: "error",
      code: "invalid_message",
      message: "Frames binários não são aceitos.",
    });
  });

  it("não reemite leitura para PUT com checkpoint antigo", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const triageSocket = await connect(triage);
    await connect(requester);

    const first = await triage.post<{ id: string }>(messagesPath(), { content: "Primeira" });
    expect(first.status).toBe(201);
    const second = await triage.post<{ id: string }>(messagesPath(), { content: "Segunda" });
    expect(second.status).toBe(201);
    await triageSocket.nextEvent((event) => event.type === "message.created");

    const history = await requester.get(conversationPath());
    expect(history.status).toBe(200);
    await triageSocket.nextEvent(
      (event) =>
        event.type === "message.delivered" && eventMessageIds(event).includes(second.body.id),
    );
    await triageSocket.nextEvent(
      (event) => event.type === "message.read" && eventMessageIds(event).includes(second.body.id),
    );

    const oldRead = await requester.put(readPath(), { lastMessageId: first.body.id });
    expect(oldRead.status).toBe(200);

    await expect(
      triageSocket.nextEvent((event) => event.type === "message.read", 500),
    ).rejects.toThrow(/Tempo esgotado/);
  });

  it("publica leitura, sem entrega, quando o PUT é o primeiro acesso", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const triageSocket = await connect(triage);
    await connect(requester);

    const created = await triage.post<{ id: string }>(messagesPath(), { content: "Lida no PUT" });
    expect(created.status).toBe(201);
    await triageSocket.nextEvent((event) => event.type === "message.created");

    const readResponse = await requester.put(readPath(), { lastMessageId: created.body.id });
    expect(readResponse.status).toBe(200);

    const read = await triageSocket.nextEvent((event) => event.type === "message.read");
    expect(read).toMatchObject({
      type: "message.read",
      messageIds: expect.arrayContaining([created.body.id]),
      userId: String(fixture.requester.user_id),
    });

    await expect(
      triageSocket.nextEvent((event) => event.type === "message.delivered", 500),
    ).rejects.toThrow(/Tempo esgotado/);
  });

  it("mantém digitando efêmero e não o devolve ao próprio autor", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const triageTabOne = await connect(triage);
    const triageTabTwo = await connect(triage);
    const requesterSocket = await connect(requester);

    const before = await requester.get<{ items: unknown[] }>(conversationPath());
    expect(before.status).toBe(200);

    triageTabOne.send({ type: "typing", protocol: fixture.protocol });

    const typing = await requesterSocket.nextEvent((event) => event.type === "typing");
    expect(typing).toMatchObject({
      type: "typing",
      protocol: fixture.protocol,
      author: { id: String(fixture.triage.user_id), name: "Ana Triagem", kind: "responsible" },
    });

    await expect(triageTabTwo.nextEvent((event) => event.type === "typing", 500)).rejects.toThrow(
      /Tempo esgotado/,
    );

    const after = await requester.get<{ items: unknown[] }>(conversationPath());
    expect(after.body.items).toHaveLength(before.body.items.length);
  });

  it("não entrega typing nem recibo para leitor interno", async () => {
    const triage = await login(fixture.triage.email);
    const visualizador = await login(fixture.visualizador.email);
    const triageSocket = await connect(triage);
    const viewerSocket = await connect(visualizador);

    viewerSocket.send({ type: "typing", protocol: fixture.protocol });
    await expect(triageSocket.nextEvent((event) => event.type === "typing", 500)).rejects.toThrow(
      /Tempo esgotado/,
    );

    const created = await triage.post<{ id: string }>(messagesPath(), {
      content: "Somente leitura interna",
    });
    expect(created.status).toBe(201);
    await triageSocket.nextEvent((event) => event.type === "message.created");
    await viewerSocket.nextEvent((event) => event.type === "message.created");

    const history = await visualizador.get(conversationPath());
    expect(history.status).toBe(200);

    await expect(
      triageSocket.nextEvent(
        (event) => event.type === "message.delivered" || event.type === "message.read",
        500,
      ),
    ).rejects.toThrow(/Tempo esgotado/);
  });

  it("para de entregar eventos depois de unsubscribe", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const requesterSocket = await connect(requester);

    requesterSocket.send({ type: "unsubscribe", protocol: fixture.protocol });
    const unsubscribed = await requesterSocket.nextEvent((event) => event.type === "unsubscribed");
    expect(unsubscribed).toMatchObject({ protocol: fixture.protocol });

    const created = await triage.post<{ id: string }>(messagesPath(), {
      content: "Depois do unsubscribe",
    });
    expect(created.status).toBe(201);

    await expect(
      requesterSocket.nextEvent((event) => event.type === "message.created", 500),
    ).rejects.toThrow(/Tempo esgotado/);
  });

  it("recupera o que perdeu e deduplica evento e histórico por id", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    const firstSocket = await connect(requester);
    await firstSocket.close();
    sockets = sockets.filter((socket) => socket !== firstSocket);

    const offline = await triage.post<{ id: string }>(messagesPath(), {
      content: "Mensagem enquanto offline",
    });
    expect(offline.status).toBe(201);

    const reconnected = await connect(requester);
    const afterReconnect = await requester.get<{ items: Array<{ id: string }> }>(
      conversationPath(),
    );
    expect(afterReconnect.status).toBe(200);
    expect(afterReconnect.body.items.map((item) => item.id)).toContain(offline.body.id);

    const live = await triage.post<{ id: string }>(messagesPath(), { content: "Mensagem ao vivo" });
    expect(live.status).toBe(201);
    const liveEvent = await reconnected.nextEvent((event) => event.type === "message.created");
    expect(eventMessageId(liveEvent)).toBe(live.body.id);

    const merged = await requester.get<{ items: Array<{ id: string }> }>(conversationPath());
    expect(merged.status).toBe(200);

    // O mesmo id pode chegar pelo evento e pelo histórico; o cliente deduplica.
    const deduped = new Map(merged.body.items.map((item) => [item.id, item]));
    deduped.set(eventMessageId(liveEvent) ?? "", liveEvent.message as { id: string });

    expect(deduped.size).toBe(merged.body.items.length);
    expect(merged.body.items.filter((item) => item.id === offline.body.id)).toHaveLength(1);
    expect(merged.body.items.filter((item) => item.id === live.body.id)).toHaveLength(1);
  });

  it("remove a assinatura quando o Responsável perde a custódia", async () => {
    const triage = await login(fixture.triage.email);
    const admin = await login(fixture.admin.email);
    const triageSocket = await connect(triage);
    const adminSocket = await connect(admin);

    await testDb("requests")
      .where({ protocol: fixture.protocol })
      .update({ professional_id: fixture.replacementProfessionalId });

    const created = await admin.post<{ id: string }>(messagesPath(), {
      content: "Mensagem do novo responsável",
    });
    expect(created.status).toBe(201);

    const adminEvent = await adminSocket.nextEvent((event) => event.type === "message.created");
    expect(eventMessageId(adminEvent)).toBe(created.body.id);

    const denied = await triageSocket.nextEvent((event) => event.type === "error");
    expect(denied).toMatchObject({ type: "error", code: "request_not_found" });

    await expect(
      triageSocket.nextEvent((event) => event.type === "message.created", 500),
    ).rejects.toThrow(/Tempo esgotado/);
  });

  it("remove a assinatura quando a permissão de leitura é revogada", async () => {
    const triage = await login(fixture.triage.email);
    const admin = await login(fixture.admin.email);
    const triageSocket = await connect(triage);
    const adminSocket = await connect(admin);

    await testDb("profile_permissions")
      .where({
        profile_id: fixture.triage.profile_id,
        permission_key: "conversation:read",
      })
      .del();
    invalidateProfilePermissions(fixture.triage.profile_id);

    const created = await admin.post<{ id: string }>(messagesPath(), {
      content: "Mensagem após revogação de permissão",
    });
    expect(created.status).toBe(201);

    const adminEvent = await adminSocket.nextEvent((event) => event.type === "message.created");
    expect(eventMessageId(adminEvent)).toBe(created.body.id);

    const denied = await triageSocket.nextEvent((event) => event.type === "error");
    expect(denied).toMatchObject({ type: "error", code: "request_not_found" });

    await expect(
      triageSocket.nextEvent((event) => event.type === "message.created", 500),
    ).rejects.toThrow(/Tempo esgotado/);
  });

  it("encerra o socket quando a sessão é revogada", async () => {
    const triage = await login(fixture.triage.email);
    const triageSocket = await connect(triage);

    await testDb("users").where({ user_id: fixture.triage.user_id }).update({ is_active: false });
    invalidateAuthState(fixture.triage.user_id);

    const admin = await login(fixture.admin.email);
    const created = await admin.post<{ id: string }>(messagesPath(), {
      content: "Mensagem após revogação",
    });
    expect(created.status).toBe(201);

    const closed = await triageSocket.waitForClose();
    expect(closed.code).toBe(4401);
  });

  it("isola exceção de listener sem derrubar a publicação", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    let delivered = false;
    const removeThrower = onConversationEvent(() => {
      throw new Error("listener com defeito");
    });
    const removeListener = onConversationEvent(() => {
      delivered = true;
    });

    try {
      expect(() =>
        publishConversationEvent({
          type: "message.read",
          protocol: "MAAT-TEST-0000",
          messageIds: ["1"],
          userId: "1",
          at: new Date().toISOString(),
        }),
      ).not.toThrow();
      expect(delivered).toBe(true);
    } finally {
      removeThrower();
      removeListener();
      consoleError.mockRestore();
    }
  });
});
