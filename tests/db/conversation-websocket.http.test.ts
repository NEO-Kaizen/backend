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

let server: TestServer;
let sockets: TestConversationSocket[] = [];

interface Fixture {
  protocol: string;
  requester: Awaited<ReturnType<typeof insertUser>>;
  triage: Awaited<ReturnType<typeof insertUser>>;
  outsider: Awaited<ReturnType<typeof insertUser>>;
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
  const outsider = await insertUser({
    profileName: "solicitante",
    email: "outro@example.invalid",
    fullName: "Outro Solicitante",
  });
  await insertAdmin({ email: "admin@example.invalid" });

  const triageProfessionalId = await insertProfessional(triage.user_id, "Analista");
  const { protocol } = await registerRequest(makeRequestPayload(), [], requester.user_id);

  await testDb("requests").where({ protocol }).update({ professional_id: triageProfessionalId });

  return { protocol, requester, triage, outsider, triageProfessionalId };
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

function expectEventType(event: ConversationSocketEvent, type: string): void {
  expect(event.type).toBe(type);
}

async function waitForAnonymousRejection(url: string): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    const socket = new WebSocket(url);
    const timer = setTimeout(() => {
      socket.terminate();
      reject(new Error("O upgrade anônimo não foi recusado."));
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
      reject(new Error("O WebSocket aceitou uma conexão sem sessão."));
    });

    socket.once("error", () => {
      // O `unexpected-response` traz o status; o erro é esperado no handshake.
    });
  });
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
  it("recusa o upgrade sem sessão", async () => {
    await expect(waitForAnonymousRejection(server.wsUrl)).resolves.toBe(401);
  });

  it("autoriza a assinatura por solicitação", async () => {
    const outsider = await login(fixture.outsider.email);
    const socket = await TestConversationSocket.connect(server.wsUrl, outsider.cookieHeader);
    sockets.push(socket);

    socket.send({ type: "subscribe", protocol: fixture.protocol });

    const event = await socket.nextEvent((item) => item.type === "error");
    expect(event).toMatchObject({ type: "error", code: "request_not_found" });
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
      expectEventType(event, "message.created");
      expect(event).toMatchObject({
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

  it("entrega as Mensagens na ordem crescente de id", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const requesterSocket = await connect(requester);

    const first = await triage.post<{ id: string }>(messagesPath(), { content: "Primeira" });
    expect(first.status).toBe(201);
    const second = await triage.post<{ id: string }>(messagesPath(), { content: "Segunda" });
    expect(second.status).toBe(201);

    const firstEvent = await requesterSocket.nextEvent(
      (event) => event.type === "message.created" && eventRequiresId(event, first.body.id),
    );
    const secondEvent = await requesterSocket.nextEvent(
      (event) => event.type === "message.created" && eventRequiresId(event, second.body.id),
    );

    const firstId = Number((firstEvent.message as { id: string }).id);
    const secondId = Number((secondEvent.message as { id: string }).id);
    expect(firstId).toBeLessThan(secondId);
  });

  it("propaga edição e exclusão depois do commit", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const triageSocket = await connect(triage);
    const requesterSocket = await connect(requester);

    const created = await triage.post<{ id: string }>(messagesPath(), { content: "Original" });
    expect(created.status).toBe(201);
    await requesterSocket.nextEvent(
      (event) => event.type === "message.created" && eventRequiresId(event, created.body.id),
    );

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

    const deletedEvent = await Promise.all([
      triageSocket.nextEvent((event) => event.type === "message.deleted"),
      requesterSocket.nextEvent((event) => event.type === "message.deleted"),
    ]);

    for (const event of deletedEvent) {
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

  it("propaga entrega e leitura ao Solicitante e mantém o recibo por usuário", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const triageSocket = await connect(triage);
    const requesterSocket = await connect(requester);

    const created = await triage.post<{ id: string }>(messagesPath(), {
      content: "Preciso da confirmação",
    });
    expect(created.status).toBe(201);
    await triageSocket.nextEvent((event) => event.type === "message.created");

    const history = await requester.get(conversationPath());
    expect(history.status).toBe(200);

    const delivered = await triageSocket.nextEvent((event) => event.type === "message.delivered");
    expect(delivered).toMatchObject({
      type: "message.delivered",
      protocol: fixture.protocol,
      messageIds: expect.arrayContaining([created.body.id]),
      userId: String(fixture.requester.user_id),
    });

    const read = await triageSocket.nextEvent((event) => event.type === "message.read");
    expect(read).toMatchObject({
      type: "message.read",
      messageIds: expect.arrayContaining([created.body.id]),
      userId: String(fixture.requester.user_id),
    });

    const readResponse = await requester.put(readPath(), { lastMessageId: created.body.id });
    expect(readResponse.status).toBe(200);

    const explicitRead = await requesterSocket.nextEvent(
      (event) => event.type === "message.read" && eventRequiresIds(event, [created.body.id]),
    );
    expect(explicitRead).toMatchObject({ type: "message.read" });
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

    await expect(triageTabTwo.nextEvent((event) => event.type === "typing", 300)).rejects.toThrow(
      /Tempo esgotado/,
    );

    const after = await requester.get<{ items: unknown[] }>(conversationPath());
    expect(after.body.items).toHaveLength(before.body.items.length);
  });

  it("busca no histórico o que perdeu durante a reconexão, sem duplicar por id", async () => {
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    const firstSocket = await connect(requester);
    await firstSocket.close();
    sockets = sockets.filter((socket) => socket !== firstSocket);

    const created = await triage.post<{ id: string }>(messagesPath(), {
      content: "Mensagem enquanto offline",
    });
    expect(created.status).toBe(201);

    await connect(requester);

    const conversation = await requester.get<{ items: Array<{ id: string }> }>(conversationPath());
    expect(conversation.status).toBe(200);

    const matching = conversation.body.items.filter((item) => item.id === created.body.id);
    expect(matching).toHaveLength(1);
  });
});

function eventRequiresId(event: ConversationSocketEvent, id: string): boolean {
  const message = event.message;
  return typeof message === "object" && message !== null && "id" in message && message.id === id;
}

function eventRequiresIds(event: ConversationSocketEvent, ids: readonly string[]): boolean {
  const messageIds = event.messageIds;
  return Array.isArray(messageIds) && ids.every((id) => messageIds.includes(id));
}
