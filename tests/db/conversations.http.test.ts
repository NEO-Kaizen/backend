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
      statusCode: 403,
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

    expect((await visualizador.get(conversationPath(fixture))).status).toBe(200);
    expectErrorEnvelope(
      await visualizador.post(messagesPath(fixture), { content: "Leitura apenas" }),
      { statusCode: 403 },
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

  it("exige sessão para ler e enviar", async () => {
    const anonymous = new TestClient(server.baseUrl);
    expectErrorEnvelope(await anonymous.get(conversationPath(fixture)), { statusCode: 401 });
    expectErrorEnvelope(await anonymous.post(messagesPath(fixture), { content: "Olá" }), {
      statusCode: 401,
    });
  });
});
