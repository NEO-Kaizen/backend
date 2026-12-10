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
  failAuditWrites,
  insertAdmin,
  insertProfessional,
  insertUser,
  resetTestDb,
  restoreAuditWrites,
  testDb,
  updateRequestStatusForTest,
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
  mapping: Awaited<ReturnType<typeof insertUser>>;
  otherAnalyst: Awaited<ReturnType<typeof insertUser>>;
  visualizador: Awaited<ReturnType<typeof insertUser>>;
  admin: Awaited<ReturnType<typeof insertAdmin>>;
  triageProfessionalId: string;
  mappingProfessionalId: string;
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

async function clientPost(client: TestClient, path: string, body: unknown) {
  return client.post(path, body);
}

function conversationPath(fixture: Fixture): string {
  return `/requests/${fixture.protocol}/conversation`;
}

function messagesPath(fixture: Fixture): string {
  return `${conversationPath(fixture)}/messages`;
}

function responsePath(fixture: Fixture): string {
  return `${conversationPath(fixture)}/response`;
}

function messagePath(fixture: Fixture, messageId: string): string {
  return `${messagesPath(fixture)}/${messageId}`;
}

function requestFieldsSnapshot(protocol: string) {
  return testDb("requests")
    .where({ protocol })
    .first("status_id", "last_public_status_id", "last_external_update_at", "updated_at");
}

async function assignTriage(fixture: Fixture): Promise<void> {
  await testDb("requests")
    .where({ protocol: fixture.protocol })
    .update({ professional_id: fixture.triageProfessionalId });
}

async function assignMapping(fixture: Fixture): Promise<void> {
  await testDb("requests")
    .where({ protocol: fixture.protocol })
    .update({ mapping_professional_id: fixture.mappingProfessionalId });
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

describe("Conversa — núcleo (Postgres real)", () => {
  it("nasce bloqueada e vazia, cria a linha 1:1 e o Solicitante lê sem enviar", async () => {
    const stored = await testDb("request_conversations")
      .where({ request_id: fixture.requestId })
      .first("conversation_id", "response_locked");

    expect(stored).toMatchObject({ response_locked: true });
    await expect(
      testDb("request_conversations").insert({ request_id: fixture.requestId }),
    ).rejects.toThrow(/duplicate key/i);

    const client = await login(fixture.requester.email);
    const response = await client.get(conversationPath(fixture));

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      protocol: fixture.protocol,
      state: { responseLocked: true, awaitingResponsible: true, isTerminal: false },
      items: [],
      nextCursor: null,
    });

    expectErrorEnvelope(await client.post(messagesPath(fixture), { content: "Olá" }), {
      statusCode: 409,
      message: /aguarda a designação do Responsável/,
    });
    await expect(testDb("conversation_messages")).resolves.toHaveLength(0);
  });

  it("antes da designação ninguém envia, inclusive o Administrador", async () => {
    const admin = await login(fixture.admin.email);
    const triage = await login(fixture.triage.email);

    expectErrorEnvelope(await admin.post(messagesPath(fixture), { content: "Olá" }), {
      statusCode: 409,
      message: /aguarda a designação do Responsável/,
    });
    expectErrorEnvelope(await triage.post(messagesPath(fixture), { content: "Olá" }), {
      statusCode: 404,
    });
    await expect(testDb("conversation_messages")).resolves.toHaveLength(0);
  });

  it("antes da designação, Admin e Visualizador com custódia `all` leem a Conversa", async () => {
    const admin = await login(fixture.admin.email);
    const visualizador = await login(fixture.visualizador.email);

    expect((await admin.get(conversationPath(fixture))).status).toBe(200);
    expect((await visualizador.get(conversationPath(fixture))).status).toBe(200);
  });

  it("o Administrador envia depois da designação da triagem", async () => {
    await assignTriage(fixture);
    const admin = await login(fixture.admin.email);

    const created = await clientPost(admin, messagesPath(fixture), {
      content: "Mensagem do Admin",
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      content: "Mensagem do Admin",
      author: { kind: "responsible" },
    });
  });

  it("terminal depois de designar o mapeamento: leitura e envio", async () => {
    await updateRequestStatusForTest(fixture.protocol, STATUS_IDS.inMapping, {
      userId: fixture.admin.user_id,
    });
    await assignMapping(fixture);

    const mapping = await login(fixture.mapping.email);
    const visualizador = await login(fixture.visualizador.email);
    const admin = await login(fixture.admin.email);

    // Envia durante o mapeamento (ativo)
    expect(
      (await mapping.post(messagesPath(fixture), { content: "Durante mapeamento" })).status,
    ).toBe(201);

    // Leitura antes do terminal
    expect((await mapping.get(conversationPath(fixture))).status).toBe(200);
    expect((await visualizador.get(conversationPath(fixture))).status).toBe(200);
    expect((await admin.get(conversationPath(fixture))).status).toBe(200);

    // Encerra para terminal
    await updateRequestStatusForTest(fixture.protocol, STATUS_IDS.completed, {
      userId: fixture.admin.user_id,
    });

    // Leitura no terminal
    expect((await mapping.get(conversationPath(fixture))).status).toBe(200);
    expect((await visualizador.get(conversationPath(fixture))).status).toBe(200);
    expect((await admin.get(conversationPath(fixture))).status).toBe(200);

    // Envio no terminal é recusado para todos
    expectErrorEnvelope(await mapping.post(messagesPath(fixture), { content: "No terminal" }), {
      statusCode: 409,
      message: /somente leitura/,
    });
    expectErrorEnvelope(await admin.post(messagesPath(fixture), { content: "No terminal" }), {
      statusCode: 409,
      message: /somente leitura/,
    });
  });

  it("o Responsável da triagem envia e a criação é auditada com snapshot na mesma transação", async () => {
    await assignTriage(fixture);
    const client = await login(fixture.triage.email);

    const created = await client.post(messagesPath(fixture), {
      content: "  Bom dia!\nPodemos agendar o mapeamento?  ",
    });

    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      content: "Bom dia!\nPodemos agendar o mapeamento?",
      author: {
        id: String(fixture.triage.user_id),
        name: fixture.triage.full_name,
        avatarUrl: null,
        kind: "responsible",
      },
    });

    const message = created.body as { id: string; createdAt: string };
    expect(message.createdAt).toMatch(/Z$/);

    const audit = await testDb("audit_history")
      .where({ action_type: "conversation_message.create" })
      .first();
    expect(audit).toMatchObject({
      entity_type: "conversation_message",
      entity_id: message.id,
      user_id: fixture.triage.user_id,
      change_origin: "internal",
    });
    expect(JSON.parse(audit.new_value)).toEqual({
      messageId: message.id,
      author: { id: String(fixture.triage.user_id), kind: "responsible" },
      text: "Bom dia!\nPodemos agendar o mapeamento?",
      attachments: [],
      references: [],
    });

    const history = await client.get(conversationPath(fixture));
    expect(history.status).toBe(200);
    expect(history.body).toMatchObject({
      state: { responseLocked: true, awaitingResponsible: false, isTerminal: false },
      items: [{ id: message.id, content: "Bom dia!\nPodemos agendar o mapeamento?" }],
    });
  });

  it("a fase ativa soma triagem e mapeamento; outro analista e Visualizador não escrevem", async () => {
    // Move para a fase de mapeamento para que o mapeamento seja o responsável da fase ativa.
    await updateRequestStatusForTest(fixture.protocol, STATUS_IDS.inMapping, {
      userId: fixture.admin.user_id,
    });
    await assignMapping(fixture);
    const mapping = await login(fixture.mapping.email);
    const other = await login(fixture.otherAnalyst.email);
    const visualizador = await login(fixture.visualizador.email);

    expect((await mapping.post(messagesPath(fixture), { content: "Do mapeamento" })).status).toBe(
      201,
    );
    expect((await other.get(conversationPath(fixture))).status).toBe(404);
    expectErrorEnvelope(await other.post(messagesPath(fixture), { content: "Intruso" }), {
      statusCode: 404,
    });
    expectErrorEnvelope(await other.patch(responsePath(fixture), { unlocked: true }), {
      statusCode: 404,
    });

    expect((await visualizador.get(conversationPath(fixture))).status).toBe(200);
    expectErrorEnvelope(
      await visualizador.post(messagesPath(fixture), { content: "Leitura apenas" }),
      { statusCode: 404 },
    );
  });

  it("valida texto vazio e o limite de 2.000 caracteres", async () => {
    await assignTriage(fixture);
    const client = await login(fixture.triage.email);

    expectErrorEnvelope(await client.post(messagesPath(fixture), { content: "   " }), {
      statusCode: 400,
      message: /não pode estar vazia/,
    });
    expectErrorEnvelope(await client.post(messagesPath(fixture), { content: "a".repeat(2001) }), {
      statusCode: 400,
      message: /2\.000/,
    });
    expectErrorEnvelope(await client.post(messagesPath(fixture), { extra: true }), {
      statusCode: 400,
    });

    const boundary = await client.post(messagesPath(fixture), { content: "a".repeat(2000) });
    expect(boundary.status).toBe(201);
  });

  it("devolve 404 uniforme para protocolo inexistente e leitura de terceiro", async () => {
    const admin = await login(fixture.admin.email);
    const stranger = await insertUser({
      profileName: "solicitante",
      email: "estranho@example.invalid",
    });
    const strangerClient = await login(stranger.email);

    expectErrorEnvelope(await admin.get("/requests/NAO-EXISTE-0000/conversation"), {
      statusCode: 404,
    });
    expectErrorEnvelope(
      await admin.post("/requests/NAO-EXISTE-0000/conversation/messages", {
        content: "Olá",
      }),
      { statusCode: 404 },
    );
    expectErrorEnvelope(await strangerClient.get(conversationPath(fixture)), {
      statusCode: 404,
    });
  });

  it("status terminal deixa a Conversa somente leitura para envio", async () => {
    await assignTriage(fixture);
    await updateRequestStatusForTest(fixture.protocol, STATUS_IDS.completed, {
      userId: fixture.admin.user_id,
    });
    const client = await login(fixture.triage.email);

    const history = await client.get(conversationPath(fixture));
    expect(history.status).toBe(200);
    expect(history.body).toMatchObject({
      state: { isTerminal: true, awaitingResponsible: false },
    });
    expectErrorEnvelope(await client.post(messagesPath(fixture), { content: "Ainda escrevo?" }), {
      statusCode: 409,
      message: /somente leitura/,
    });
  });

  it("pagina o histórico por cursor, do mais antigo ao mais novo dentro da página", async () => {
    await assignTriage(fixture);
    const client = await login(fixture.triage.email);

    for (const content of ["um", "dois", "três", "quatro", "cinco"]) {
      const response = await client.post(messagesPath(fixture), { content });
      expect(response.status).toBe(201);
    }

    const first = await client.get(`${conversationPath(fixture)}?limit=2`);
    expect(first.status).toBe(200);
    const firstBody = first.body as {
      items: Array<{ content: string }>;
      nextCursor: string | null;
    };
    expect(firstBody.items.map((item) => item.content)).toEqual(["quatro", "cinco"]);
    expect(firstBody.nextCursor).toEqual(expect.any(String));

    const second = await client.get(
      `${conversationPath(fixture)}?limit=2&cursor=${encodeURIComponent(firstBody.nextCursor ?? "")}`,
    );
    expect(second.status).toBe(200);
    expect(
      (second.body as { items: Array<{ content: string }> }).items.map((i) => i.content),
    ).toEqual(["dois", "três"]);

    expectErrorEnvelope(await client.get(`${conversationPath(fixture)}?cursor=invalido`), {
      statusCode: 400,
    });
  });

  it("faz rollback da Mensagem quando a auditoria falha", async () => {
    await assignTriage(fixture);
    const client = await login(fixture.triage.email);

    await failAuditWrites();
    try {
      const response = await client.post(messagesPath(fixture), { content: "Sem auditoria" });
      expect(response.status).toBe(500);
      await expect(testDb("conversation_messages")).resolves.toHaveLength(0);
    } finally {
      await restoreAuditWrites();
    }
  });

  it("exige sessão ou identidade pública para ler e enviar", async () => {
    const anonymous = new TestClient(server.baseUrl);
    expectErrorEnvelope(await anonymous.get(conversationPath(fixture)), { statusCode: 401 });
    expectErrorEnvelope(await anonymous.post(messagesPath(fixture), { content: "Olá" }), {
      statusCode: 401,
    });
  });
});

describe("Conversa — gate de resposta (Postgres real)", () => {
  it("o Solicitante não envia com a resposta bloqueada", async () => {
    await assignTriage(fixture);
    const client = await login(fixture.requester.email);

    const blocked = await client.post(messagesPath(fixture), { content: "Posso responder?" });
    expectErrorEnvelope(blocked, {
      statusCode: 409,
      message: /bloqueada/,
    });
    expect(blocked.body).toMatchObject({ code: "conversation_response_locked" });
    await expect(testDb("conversation_messages")).resolves.toHaveLength(0);
  });

  it("o Responsável libera, o Solicitante envia e o bloqueio volta a recusar", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    const unlock = await triage.patch(responsePath(fixture), { unlocked: true });
    expect(unlock.status).toBe(200);
    expect(unlock.body).toMatchObject({
      protocol: fixture.protocol,
      state: { responseLocked: false, awaitingResponsible: false, isTerminal: false },
    });

    const created = await requester.post(messagesPath(fixture), {
      content: "Resposta do Solicitante",
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      content: "Resposta do Solicitante",
      author: { id: String(fixture.requester.user_id), kind: "requester" },
    });

    const createAudit = await testDb("audit_history")
      .where({ action_type: "conversation_message.create" })
      .first();
    expect(createAudit).toMatchObject({
      user_id: fixture.requester.user_id,
      change_origin: "requester",
    });

    const lock = await triage.patch(responsePath(fixture), { unlocked: false });
    expect(lock.status).toBe(200);
    expect(lock.body).toMatchObject({ state: { responseLocked: true } });

    expectErrorEnvelope(await requester.post(messagesPath(fixture), { content: "De novo" }), {
      statusCode: 409,
      message: /bloqueada/,
    });

    // Liberar de novo volta a permitir o envio; o gate é reavaliado na operação.
    expect((await triage.patch(responsePath(fixture), { unlocked: true })).status).toBe(200);
    expect((await requester.post(messagesPath(fixture), { content: "Liberado" })).status).toBe(201);

    const history = await requester.get(conversationPath(fixture));
    expect(history.body).toMatchObject({ state: { responseLocked: false } });
    const items = (history.body as { items: Array<{ content: string; author: { kind: string } }> })
      .items;
    expect(
      items.filter((item) => item.author.kind !== "system").map((item) => item.content),
    ).toEqual(["Resposta do Solicitante", "Liberado"]);
    expect(
      items.filter((item) => item.author.kind === "system").map((item) => item.content),
    ).toEqual(["Resposta liberada", "Resposta bloqueada", "Resposta liberada"]);
  });

  it("deixa marcador de sistema com autor e momento no histórico do Solicitante", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    expect((await triage.patch(responsePath(fixture), { unlocked: true })).status).toBe(200);
    const afterUnlock = await requester.get(conversationPath(fixture));
    const unlockItems = (
      afterUnlock.body as {
        items: Array<{
          id: string;
          content: string;
          createdAt: string;
          author: { id: string; name: string; avatarUrl: string | null; kind: string };
        }>;
      }
    ).items;

    expect(unlockItems).toHaveLength(1);
    expect(unlockItems[0]).toMatchObject({
      content: "Resposta liberada",
      author: {
        id: String(fixture.triage.user_id),
        name: fixture.triage.full_name,
        avatarUrl: null,
        kind: "system",
      },
    });
    expect(unlockItems[0]?.createdAt).toMatch(/Z$/);

    // No-op é idempotente: repetir o estado atual não grava marcador nem evento.
    expect((await triage.patch(responsePath(fixture), { unlocked: true })).status).toBe(200);
    expect(
      await testDb("audit_history").where({ action_type: "conversation.unlock" }),
    ).toHaveLength(1);
    expect(await testDb("conversation_messages").where({ author_kind: "system" })).toHaveLength(1);

    const message = await requester.post(messagesPath(fixture), {
      content: "Mensagem do Solicitante",
    });
    expect(message.status).toBe(201);
    expect((await triage.patch(responsePath(fixture), { unlocked: false })).status).toBe(200);

    const afterLock = await requester.get(conversationPath(fixture));
    const items = (
      afterLock.body as {
        items: Array<{ id: string; content: string; createdAt: string; author: { kind: string } }>;
      }
    ).items;
    expect(items.map((item) => item.content)).toEqual([
      "Resposta liberada",
      "Mensagem do Solicitante",
      "Resposta bloqueada",
    ]);
    expect(items.map((item) => item.author.kind)).toEqual(["system", "requester", "system"]);
    expect(Number(items[0]?.id)).toBeLessThan(Number(items[1]?.id));
    expect(Number(items[1]?.id)).toBeLessThan(Number(items[2]?.id));
    expect(items[2]).toMatchObject({
      content: "Resposta bloqueada",
      author: { id: String(fixture.triage.user_id), kind: "system" },
    });
    expect(items[2]?.createdAt).toMatch(/Z$/);
  });

  it("antes da designação o Solicitante e o Administrador não liberam nem enviam", async () => {
    const requester = await login(fixture.requester.email);
    const admin = await login(fixture.admin.email);

    // O Admin tem conversation:write, mas não há Responsável para controlar.
    expectErrorEnvelope(await admin.patch(responsePath(fixture), { unlocked: true }), {
      statusCode: 409,
      message: /aguarda a designação do Responsável/,
    });
    expectErrorEnvelope(await requester.patch(responsePath(fixture), { unlocked: true }), {
      statusCode: 403,
    });
    expectErrorEnvelope(await requester.post(messagesPath(fixture), { content: "Olá" }), {
      statusCode: 409,
      message: /aguarda a designação do Responsável/,
    });

    const stored = await testDb("request_conversations")
      .where({ request_id: fixture.requestId })
      .first("response_locked");
    expect(stored).toMatchObject({ response_locked: true });
  });

  it("valida o payload de liberação/bloqueio", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);

    expectErrorEnvelope(await triage.patch(responsePath(fixture), {}), { statusCode: 400 });
    expectErrorEnvelope(await triage.patch(responsePath(fixture), { unlocked: "true" }), {
      statusCode: 400,
    });
    expectErrorEnvelope(await triage.patch(responsePath(fixture), { unlocked: true, extra: 1 }), {
      statusCode: 400,
    });
  });

  it("faz rollback da liberação quando a auditoria falha", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);

    await failAuditWrites();
    try {
      expectErrorEnvelope(await triage.patch(responsePath(fixture), { unlocked: true }), {
        statusCode: 500,
      });
      const stored = await testDb("request_conversations")
        .where({ request_id: fixture.requestId })
        .first("response_locked");
      expect(stored).toMatchObject({ response_locked: true });
      expect(await testDb("conversation_messages").where({ author_kind: "system" })).toHaveLength(
        0,
      );
    } finally {
      await restoreAuditWrites();
    }
  });

  it("o Administrador libera e envia com override, deixando auditoria de admin", async () => {
    await assignTriage(fixture);
    const admin = await login(fixture.admin.email);

    const unlock = await admin.patch(responsePath(fixture), { unlocked: true });
    expect(unlock.status).toBe(200);

    const audit = await testDb("audit_history")
      .where({ action_type: "conversation.unlock" })
      .first();
    expect(audit).toMatchObject({
      entity_type: "conversation",
      user_id: fixture.admin.user_id,
      change_origin: "admin",
    });
    expect(audit.occurred_at).toBeInstanceOf(Date);

    // Com a resposta bloqueada de novo, o Admin continua enviando pelo write `all`.
    await admin.patch(responsePath(fixture), { unlocked: false });
    expect((await admin.post(messagesPath(fixture), { content: "Override" })).status).toBe(201);
  });

  it("Visualizador lê, mas não libera nem envia", async () => {
    await assignTriage(fixture);
    const visualizador = await login(fixture.visualizador.email);

    expect((await visualizador.get(conversationPath(fixture))).status).toBe(200);
    expectErrorEnvelope(await visualizador.patch(responsePath(fixture), { unlocked: true }), {
      statusCode: 403,
    });
    expectErrorEnvelope(await visualizador.post(messagesPath(fixture), { content: "Leitura" }), {
      statusCode: 404,
    });
  });

  it("status terminal recusa liberar, bloquear e enviar", async () => {
    await assignTriage(fixture);
    await updateRequestStatusForTest(fixture.protocol, STATUS_IDS.completed, {
      userId: fixture.admin.user_id,
    });
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    expectErrorEnvelope(await triage.patch(responsePath(fixture), { unlocked: true }), {
      statusCode: 409,
      message: /somente leitura/,
    });
    expectErrorEnvelope(await requester.post(messagesPath(fixture), { content: "Olá" }), {
      statusCode: 409,
      message: /somente leitura/,
    });

    const stored = await testDb("request_conversations")
      .where({ request_id: fixture.requestId })
      .first("response_locked");
    expect(stored).toMatchObject({ response_locked: true });
  });

  it("reatribuição preserva o estado e o novo Responsável assume o controle", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    expect((await triage.patch(responsePath(fixture), { unlocked: true })).status).toBe(200);

    await testDb("requests")
      .where({ protocol: fixture.protocol })
      .update({ professional_id: fixture.mappingProfessionalId });

    const state = await requester.get(conversationPath(fixture));
    expect(state.body).toMatchObject({ state: { responseLocked: false } });
    expect(
      (await requester.post(messagesPath(fixture), { content: "Após reatribuir" })).status,
    ).toBe(201);

    const newResponsible = await login(fixture.mapping.email);
    expect((await newResponsible.patch(responsePath(fixture), { unlocked: false })).status).toBe(
      200,
    );
    const audit = await testDb("audit_history").where({ action_type: "conversation.lock" }).first();
    expect(audit).toMatchObject({
      entity_type: "conversation",
      user_id: fixture.mapping.user_id,
    });
  });

  it("a fase de mapeamento preserva o estado e o mapeamento controla", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    expect((await triage.patch(responsePath(fixture), { unlocked: true })).status).toBe(200);
    await updateRequestStatusForTest(fixture.protocol, STATUS_IDS.inMapping, {
      userId: fixture.admin.user_id,
    });
    await assignMapping(fixture);

    const state = await requester.get(conversationPath(fixture));
    expect(state.body).toMatchObject({ state: { responseLocked: false } });
    expect(
      (await requester.post(messagesPath(fixture), { content: "Na fase de mapeamento" })).status,
    ).toBe(201);

    const mapping = await login(fixture.mapping.email);
    expect((await mapping.patch(responsePath(fixture), { unlocked: false })).status).toBe(200);
    expectErrorEnvelope(await requester.post(messagesPath(fixture), { content: "Bloqueado" }), {
      statusCode: 409,
    });
  });

  it("reabertura restaura o estado anterior", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    expect((await triage.patch(responsePath(fixture), { unlocked: true })).status).toBe(200);
    await updateRequestStatusForTest(fixture.protocol, STATUS_IDS.completed, {
      userId: fixture.admin.user_id,
    });
    const closure = await testDb("requests")
      .where({ protocol: fixture.protocol })
      .first("closure_ref");
    if (typeof closure?.closure_ref !== "string") throw new Error("Fixture sem encerramento.");

    const reopened = await requester.post(`/requests/${fixture.protocol}/reopen`, {
      justification: "Reavaliar com a Conversa liberada.",
      closureRef: closure.closure_ref,
    });
    expect(reopened.status).toBe(200);

    // A reabertura limpa a designação, mas preserva o gate anterior; com um
    // novo Responsável, o envio liberado volta a funcionar.
    const state = await requester.get(conversationPath(fixture));
    expect(state.body).toMatchObject({
      state: { responseLocked: false, isTerminal: false },
    });
    expect(
      (state.body as { state: { awaitingResponsible: boolean } }).state.awaitingResponsible,
    ).toBe(true);
    await assignTriage(fixture);
    expect((await requester.post(messagesPath(fixture), { content: "Reaberta" })).status).toBe(201);
  });

  it("Mensagem, liberação e bloqueio não alteram Status, SLA nem a Última atualização pública", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    const before = await requestFieldsSnapshot(fixture.protocol);
    if (!before) throw new Error("Solicitação de teste ausente.");

    expect((await triage.post(messagesPath(fixture), { content: "Mensagem" })).status).toBe(201);
    expect((await triage.patch(responsePath(fixture), { unlocked: true })).status).toBe(200);
    expect((await requester.post(messagesPath(fixture), { content: "Resposta" })).status).toBe(201);
    expect((await triage.patch(responsePath(fixture), { unlocked: false })).status).toBe(200);

    const after = await requestFieldsSnapshot(fixture.protocol);
    expect(after).toMatchObject({
      status_id: before.status_id,
      last_public_status_id: before.last_public_status_id,
    });
    expect(new Date(after?.last_external_update_at as Date).getTime()).toBe(
      new Date(before.last_external_update_at as Date).getTime(),
    );
    expect(new Date(after?.updated_at as Date).getTime()).toBe(
      new Date(before.updated_at as Date).getTime(),
    );

    // RF01 não tem projeção própria de “tempo sem movimentação” neste
    // repositório: a trilha de auditoria (Mensagem, liberação e bloqueio) é a
    // fonte de interação consumida pelo RF01. A solicitação permanece intocada.
    const actions = await testDb("audit_history")
      .whereIn("action_type", [
        "conversation_message.create",
        "conversation.unlock",
        "conversation.lock",
      ])
      .orderBy("audit_id", "asc")
      .pluck("action_type");
    expect(actions).toEqual([
      "conversation_message.create",
      "conversation.unlock",
      "conversation_message.create",
      "conversation.lock",
    ]);

    const unlock = await testDb("audit_history")
      .where({ action_type: "conversation.unlock" })
      .first();
    const lock = await testDb("audit_history").where({ action_type: "conversation.lock" }).first();
    expect(JSON.parse(unlock.previous_value)).toEqual({ responseLocked: true });
    expect(JSON.parse(unlock.new_value)).toEqual({ responseLocked: false });
    expect(JSON.parse(lock.previous_value)).toEqual({ responseLocked: false });
    expect(JSON.parse(lock.new_value)).toEqual({ responseLocked: true });
  });
});

describe("Conversa — ciclo da Mensagem (Postgres real)", () => {
  it("o autor edita a própria Mensagem e a Auditoria guarda o original", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    const created = await triage.post(messagesPath(fixture), { content: "Texto original" });
    expect(created.status).toBe(201);
    const messageId = (created.body as { id: string }).id;

    const edited = await triage.patch(messagePath(fixture, messageId), {
      content: "  Texto corrigido  ",
    });
    expect(edited.status).toBe(200);
    expect(edited.body).toMatchObject({
      id: messageId,
      content: "Texto corrigido",
      author: { id: String(fixture.triage.user_id), kind: "responsible" },
      editedAt: expect.any(String),
      deletedAt: null,
      deletedBy: null,
    });

    const history = await requester.get(conversationPath(fixture));
    expect(history.body).toMatchObject({
      items: [
        {
          id: messageId,
          content: "Texto corrigido",
          editedAt: expect.any(String),
          deletedAt: null,
        },
      ],
    });

    const audit = await testDb("audit_history")
      .where({ action_type: "conversation_message.edit" })
      .first();
    expect(audit).toMatchObject({
      entity_type: "conversation_message",
      entity_id: messageId,
      user_id: fixture.triage.user_id,
      change_origin: "internal",
    });
    expect(JSON.parse(audit.previous_value)).toEqual({
      messageId,
      author: { id: String(fixture.triage.user_id), kind: "responsible" },
      text: "Texto original",
      attachments: [],
      references: [],
    });
    expect(JSON.parse(audit.new_value)).toEqual({
      messageId,
      author: { id: String(fixture.triage.user_id), kind: "responsible" },
      text: "Texto corrigido",
      attachments: [],
      references: [],
    });
  });

  it("o autor exclui a própria Mensagem e o tombstone não devolve o conteúdo", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    const created = await requester.post(messagesPath(fixture), { content: "Conteúdo sigiloso" });
    expect(created.status).toBe(409);

    const unlock = await triage.patch(responsePath(fixture), { unlocked: true });
    expect(unlock.status).toBe(200);

    const requesterMessage = await requester.post(messagesPath(fixture), {
      content: "Conteúdo sigiloso",
    });
    expect(requesterMessage.status).toBe(201);
    const messageId = (requesterMessage.body as { id: string }).id;

    const deleted = await requester.del(messagePath(fixture, messageId));
    expect(deleted.status).toBe(200);
    expect(deleted.body).toMatchObject({
      id: messageId,
      content: null,
      author: { id: String(fixture.requester.user_id), kind: "requester" },
      deletedAt: expect.any(String),
      deletedBy: {
        id: String(fixture.requester.user_id),
        name: fixture.requester.full_name,
        kind: "requester",
      },
    });

    const history = await triage.get(conversationPath(fixture));
    expect(history.status).toBe(200);
    expect(history.text).not.toContain("Conteúdo sigiloso");
    expect(history.body).toMatchObject({
      items: [
        expect.objectContaining({ content: "Resposta liberada" }),
        expect.objectContaining({
          id: messageId,
          content: null,
          deletedAt: expect.any(String),
          deletedBy: expect.objectContaining({ id: String(fixture.requester.user_id) }),
        }),
      ],
    });

    const audit = await testDb("audit_history")
      .where({ action_type: "conversation_message.delete" })
      .first();
    expect(audit).toMatchObject({
      entity_type: "conversation_message",
      entity_id: messageId,
      user_id: fixture.requester.user_id,
      change_origin: "requester",
      new_value: null,
    });
    expect(JSON.parse(audit.previous_value)).toEqual({
      messageId,
      author: { id: String(fixture.requester.user_id), kind: "requester" },
      text: "Conteúdo sigiloso",
      attachments: [],
      references: [],
    });

    expectErrorEnvelope(await requester.del(messagePath(fixture, messageId)), {
      statusCode: 409,
    });
    expectErrorEnvelope(
      await requester.patch(messagePath(fixture, messageId), { content: "Tentar editar" }),
      { statusCode: 409 },
    );
  });

  it("o Responsável modera a Mensagem do Solicitante no Status terminal", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    expect((await triage.patch(responsePath(fixture), { unlocked: true })).status).toBe(200);
    const created = await requester.post(messagesPath(fixture), { content: "Mensagem abusiva" });
    expect(created.status).toBe(201);
    const messageId = (created.body as { id: string }).id;

    await updateRequestStatusForTest(fixture.protocol, STATUS_IDS.completed, {
      userId: fixture.admin.user_id,
    });

    const moderated = await triage.del(messagePath(fixture, messageId));
    expect(moderated.status).toBe(200);
    expect(moderated.body).toMatchObject({
      id: messageId,
      content: null,
      author: { id: String(fixture.requester.user_id), kind: "requester" },
      deletedAt: expect.any(String),
      deletedBy: {
        id: String(fixture.triage.user_id),
        name: fixture.triage.full_name,
        kind: "responsible",
      },
    });

    const history = await triage.get(conversationPath(fixture));
    expect(history.text).not.toContain("Mensagem abusiva");
    expect(history.body).toMatchObject({
      state: { isTerminal: true },
      items: [
        expect.objectContaining({ content: "Resposta liberada" }),
        expect.objectContaining({ id: messageId, content: null }),
      ],
    });

    const audit = await testDb("audit_history")
      .where({ action_type: "conversation_message.moderate" })
      .first();
    expect(audit).toMatchObject({
      entity_type: "conversation_message",
      entity_id: messageId,
      user_id: fixture.triage.user_id,
      change_origin: "internal",
      new_value: null,
    });
    expect(JSON.parse(audit.previous_value)).toEqual({
      messageId,
      author: { id: String(fixture.requester.user_id), kind: "requester" },
      text: "Mensagem abusiva",
      attachments: [],
      references: [],
    });
  });

  it("o bloqueio impede edição e exclusão do Solicitante, mas não a moderação", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    expect((await triage.patch(responsePath(fixture), { unlocked: true })).status).toBe(200);
    const created = await requester.post(messagesPath(fixture), { content: "Antes do bloqueio" });
    expect(created.status).toBe(201);
    const messageId = (created.body as { id: string }).id;

    expect((await triage.patch(responsePath(fixture), { unlocked: false })).status).toBe(200);

    expectErrorEnvelope(
      await requester.patch(messagePath(fixture, messageId), { content: "Editar bloqueado" }),
      { statusCode: 409, message: /bloqueada/ },
    );
    expectErrorEnvelope(await requester.del(messagePath(fixture, messageId)), {
      statusCode: 409,
      message: /bloqueada/,
    });

    // A moderação não depende do gate da resposta.
    const moderated = await triage.del(messagePath(fixture, messageId));
    expect(moderated.status).toBe(200);
    expect(
      (await testDb("audit_history").where({ action_type: "conversation_message.moderate" }))
        .length,
    ).toBe(1);
  });

  it("a janela de 15 minutos conta da criação e a moderação não tem janela", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    expect((await triage.patch(responsePath(fixture), { unlocked: true })).status).toBe(200);
    const created = await requester.post(messagesPath(fixture), { content: "Fora da janela" });
    expect(created.status).toBe(201);
    const messageId = (created.body as { id: string }).id;

    const firstEdit = await requester.patch(messagePath(fixture, messageId), {
      content: "Editada dentro da janela",
    });
    expect(firstEdit.status).toBe(200);
    expect(firstEdit.body).toMatchObject({ editedAt: expect.any(String) });

    // A edição não reinicia a janela: o relógio continua sendo o created_at.
    await testDb("conversation_messages")
      .where({ message_id: messageId })
      .update({ created_at: testDb.raw("now() - interval '16 minutes'") });

    expectErrorEnvelope(
      await requester.patch(messagePath(fixture, messageId), { content: "Tarde demais" }),
      { statusCode: 409, message: /15 minutos/ },
    );
    expectErrorEnvelope(await requester.del(messagePath(fixture, messageId)), {
      statusCode: 409,
      message: /15 minutos/,
    });

    const moderated = await triage.del(messagePath(fixture, messageId));
    expect(moderated.status).toBe(200);
    expect(moderated.body).toMatchObject({ content: null, deletedAt: expect.any(String) });
  });

  it("só o autor edita; terceiros e o Visualizador não alteram a Mensagem", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const visualizador = await login(fixture.visualizador.email);

    const created = await triage.post(messagesPath(fixture), { content: "Do Responsável" });
    expect(created.status).toBe(201);
    const messageId = (created.body as { id: string }).id;

    expectErrorEnvelope(
      await requester.patch(messagePath(fixture, messageId), { content: "Edição alheia" }),
      { statusCode: 404 },
    );
    expectErrorEnvelope(await visualizador.del(messagePath(fixture, messageId)), {
      statusCode: 404,
    });
    expectErrorEnvelope(
      await visualizador.patch(messagePath(fixture, messageId), { content: "Edição alheia" }),
      { statusCode: 404 },
    );

    const stored = await testDb("conversation_messages")
      .where({ message_id: messageId })
      .first("content", "edited_at", "deleted_at");
    expect(stored).toMatchObject({
      content: "Do Responsável",
      edited_at: null,
      deleted_at: null,
    });
  });

  it("marcadores de sistema não são editáveis, excluíveis nem moderáveis", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const admin = await login(fixture.admin.email);

    expect((await triage.patch(responsePath(fixture), { unlocked: true })).status).toBe(200);
    const history = await triage.get(conversationPath(fixture));
    const systemMessage = (
      history.body as { items: Array<{ id: string; author: { kind: string } }> }
    ).items.find((item) => item.author.kind === "system");
    if (!systemMessage) throw new Error("Fixture sem marcador de sistema.");

    expectErrorEnvelope(
      await triage.patch(messagePath(fixture, systemMessage.id), { content: "Editar marcador" }),
      { statusCode: 409, message: /marcador de sistema/i },
    );
    expectErrorEnvelope(await triage.del(messagePath(fixture, systemMessage.id)), {
      statusCode: 409,
      message: /marcador de sistema/i,
    });
    expectErrorEnvelope(await admin.del(messagePath(fixture, systemMessage.id)), {
      statusCode: 409,
      message: /marcador de sistema/i,
    });
  });

  it("ator sem vínculo recebe 404 uniforme para marcador e Mensagem removida", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const stranger = await insertUser({
      profileName: "solicitante",
      email: "sem-vinculo@example.invalid",
    });
    const strangerClient = await login(stranger.email);

    expect((await triage.patch(responsePath(fixture), { unlocked: true })).status).toBe(200);
    const history = await triage.get(conversationPath(fixture));
    const systemMessage = (
      history.body as { items: Array<{ id: string; author: { kind: string } }> }
    ).items.find((item) => item.author.kind === "system");
    if (!systemMessage) throw new Error("Fixture sem marcador de sistema.");

    const created = await requester.post(messagesPath(fixture), { content: "Mensagem removida" });
    const messageId = (created.body as { id: string }).id;
    expect((await requester.del(messagePath(fixture, messageId))).status).toBe(200);

    expectErrorEnvelope(
      await strangerClient.patch(messagePath(fixture, systemMessage.id), { content: "Editar" }),
      { statusCode: 404 },
    );
    expectErrorEnvelope(await strangerClient.del(messagePath(fixture, systemMessage.id)), {
      statusCode: 404,
    });
    expectErrorEnvelope(
      await strangerClient.patch(messagePath(fixture, messageId), { content: "Editar" }),
      { statusCode: 404 },
    );
    expectErrorEnvelope(await strangerClient.del(messagePath(fixture, messageId)), {
      statusCode: 404,
    });
  });

  it("o Solicitante não exclui no terminal, mas o Administrador modera com override", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const admin = await login(fixture.admin.email);

    expect((await triage.patch(responsePath(fixture), { unlocked: true })).status).toBe(200);
    const created = await requester.post(messagesPath(fixture), { content: "No terminal" });
    expect(created.status).toBe(201);
    const messageId = (created.body as { id: string }).id;

    await updateRequestStatusForTest(fixture.protocol, STATUS_IDS.completed, {
      userId: fixture.admin.user_id,
    });

    expectErrorEnvelope(await requester.del(messagePath(fixture, messageId)), {
      statusCode: 409,
      message: /somente leitura/,
    });

    const moderated = await admin.del(messagePath(fixture, messageId));
    expect(moderated.status).toBe(200);
    const audit = await testDb("audit_history")
      .where({ action_type: "conversation_message.moderate" })
      .first();
    expect(audit).toMatchObject({
      user_id: fixture.admin.user_id,
      change_origin: "admin",
    });
  });

  it("valida o payload de edição e o identificador da Mensagem", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const created = await triage.post(messagesPath(fixture), { content: "Válida" });
    const messageId = (created.body as { id: string }).id;

    expectErrorEnvelope(await triage.patch(messagePath(fixture, messageId), { content: "   " }), {
      statusCode: 400,
      message: /não pode estar vazia/,
    });
    expectErrorEnvelope(
      await triage.patch(messagePath(fixture, messageId), { content: "a".repeat(2001) }),
      { statusCode: 400, message: /2\.000/ },
    );
    expectErrorEnvelope(
      await triage.patch(messagePath(fixture, messageId), { content: "ok", extra: true }),
      { statusCode: 400 },
    );
    expectErrorEnvelope(await triage.patch(messagePath(fixture, "abc"), { content: "ok" }), {
      statusCode: 400,
    });
    expectErrorEnvelope(await triage.del(messagePath(fixture, "0")), { statusCode: 400 });
    expectErrorEnvelope(
      await triage.patch(messagePath(fixture, "999999999"), { content: "Inexistente" }),
      { statusCode: 404 },
    );
  });

  it("faz rollback da edição e da moderação quando a auditoria falha", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    expect((await triage.patch(responsePath(fixture), { unlocked: true })).status).toBe(200);
    const created = await requester.post(messagesPath(fixture), { content: "Original" });
    const messageId = (created.body as { id: string }).id;

    await failAuditWrites();
    try {
      expectErrorEnvelope(
        await requester.patch(messagePath(fixture, messageId), { content: "Sem auditoria" }),
        { statusCode: 500 },
      );
      expectErrorEnvelope(await triage.del(messagePath(fixture, messageId)), {
        statusCode: 500,
      });
    } finally {
      await restoreAuditWrites();
    }

    const stored = await testDb("conversation_messages")
      .where({ message_id: messageId })
      .first("content", "edited_at", "deleted_at");
    expect(stored).toMatchObject({
      content: "Original",
      edited_at: null,
      deleted_at: null,
    });
    expect(
      await testDb("audit_history").whereIn("action_type", [
        "conversation_message.edit",
        "conversation_message.moderate",
      ]),
    ).toHaveLength(0);
  });

  it("reabertura restaura o estado liberado e volta a permitir a edição do autor", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);

    expect((await triage.patch(responsePath(fixture), { unlocked: true })).status).toBe(200);
    const created = await requester.post(messagesPath(fixture), { content: "Antes de encerrar" });
    const messageId = (created.body as { id: string }).id;

    await updateRequestStatusForTest(fixture.protocol, STATUS_IDS.completed, {
      userId: fixture.admin.user_id,
    });
    const closure = await testDb("requests")
      .where({ protocol: fixture.protocol })
      .first("closure_ref");
    if (typeof closure?.closure_ref !== "string") throw new Error("Fixture sem encerramento.");

    const reopened = await requester.post(`/requests/${fixture.protocol}/reopen`, {
      justification: "Corrigir a Mensagem após reabrir.",
      closureRef: closure.closure_ref,
    });
    expect(reopened.status).toBe(200);
    await assignTriage(fixture);

    const edited = await requester.patch(messagePath(fixture, messageId), {
      content: "Corrigida após reabrir",
    });
    expect(edited.status).toBe(200);
    expect(edited.body).toMatchObject({
      id: messageId,
      content: "Corrigida após reabrir",
      deletedAt: null,
    });
  });

  it("a edição do autor é recusada no Status terminal", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const created = await triage.post(messagesPath(fixture), { content: "Antes do terminal" });
    const messageId = (created.body as { id: string }).id;

    await updateRequestStatusForTest(fixture.protocol, STATUS_IDS.completed, {
      userId: fixture.admin.user_id,
    });

    expectErrorEnvelope(
      await triage.patch(messagePath(fixture, messageId), { content: "Editar no terminal" }),
      { statusCode: 409, message: /somente leitura/ },
    );
  });

  it("a exclusão dentro da janela usa delete; fora dela, o autor-moderador usa moderate", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);

    const first = await triage.post(messagesPath(fixture), { content: "Dentro da janela" });
    const firstId = (first.body as { id: string }).id;
    expect((await triage.del(messagePath(fixture, firstId))).status).toBe(200);

    const second = await triage.post(messagesPath(fixture), { content: "Fora da janela" });
    const secondId = (second.body as { id: string }).id;
    await testDb("conversation_messages")
      .where({ message_id: secondId })
      .update({ created_at: testDb.raw("now() - interval '16 minutes'") });
    expect((await triage.del(messagePath(fixture, secondId))).status).toBe(200);

    expect(
      await testDb("audit_history").where({ action_type: "conversation_message.delete" }),
    ).toHaveLength(1);
    expect(
      await testDb("audit_history").where({ action_type: "conversation_message.moderate" }),
    ).toHaveLength(1);
    const moderate = await testDb("audit_history")
      .where({ action_type: "conversation_message.moderate" })
      .first();
    expect(moderate).toMatchObject({
      entity_id: secondId,
      user_id: fixture.triage.user_id,
    });
  });

  it("a auditoria da moderação após reatribuição registra o novo Responsável e o autor original", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const created = await triage.post(messagesPath(fixture), { content: "Da triagem" });
    const messageId = (created.body as { id: string }).id;

    await testDb("requests")
      .where({ protocol: fixture.protocol })
      .update({ professional_id: fixture.mappingProfessionalId });

    const mapping = await login(fixture.mapping.email);
    const moderated = await mapping.del(messagePath(fixture, messageId));
    expect(moderated.status).toBe(200);

    const audit = await testDb("audit_history")
      .where({ action_type: "conversation_message.moderate" })
      .first();
    expect(audit).toMatchObject({
      entity_type: "conversation_message",
      entity_id: messageId,
      user_id: fixture.mapping.user_id,
      change_origin: "internal",
    });
    expect(JSON.parse(audit.previous_value)).toEqual({
      messageId,
      author: { id: String(fixture.triage.user_id), kind: "responsible" },
      text: "Da triagem",
      attachments: [],
      references: [],
    });
  });

  it("reabertura a partir do estado bloqueado preserva o bloqueio e a janela do autor", async () => {
    await assignTriage(fixture);
    const triage = await login(fixture.triage.email);
    const requester = await login(fixture.requester.email);
    const created = await triage.post(messagesPath(fixture), { content: "Bloqueada" });
    const messageId = (created.body as { id: string }).id;

    await updateRequestStatusForTest(fixture.protocol, STATUS_IDS.completed, {
      userId: fixture.admin.user_id,
    });
    const closure = await testDb("requests")
      .where({ protocol: fixture.protocol })
      .first("closure_ref");
    if (typeof closure?.closure_ref !== "string") throw new Error("Fixture sem encerramento.");

    const reopened = await requester.post(`/requests/${fixture.protocol}/reopen`, {
      justification: "Reabrir mantendo a resposta bloqueada.",
      closureRef: closure.closure_ref,
    });
    expect(reopened.status).toBe(200);
    await assignTriage(fixture);

    expect((await requester.get(conversationPath(fixture))).body).toMatchObject({
      state: { responseLocked: true, isTerminal: false },
    });
    expectErrorEnvelope(
      await requester.post(messagesPath(fixture), { content: "Ainda bloqueada" }),
      {
        statusCode: 409,
        message: /bloqueada/,
      },
    );
    expect(
      (await triage.patch(messagePath(fixture, messageId), { content: "Ajuste pós-reabertura" }))
        .status,
    ).toBe(200);
  });
});
