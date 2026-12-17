import { randomUUID } from "node:crypto";
import WebSocket from "ws";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeRequestPayload } from "../helpers/factories.ts";
import { startTestServer, TestClient, type TestServer } from "../helpers/http.ts";
import { TestConversationSocket, type ConversationSocketEvent } from "../helpers/websocket.ts";
import {
  closeTestDb,
  DEFAULT_TEST_PASSWORD,
  insertProfessional,
  insertUser,
  resetTestDb,
  testDb,
} from "../helpers/testDb.ts";
import { SLA_QUEUE_WS_PROTOCOL } from "../../src/modules/sla/slaQueueWebSocket.contract.ts";
import { hashDaVisao, visaoRf01 } from "../../src/modules/sla/slaPublication.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");
const { invalidateAuthState, invalidateProfilePermissions } =
  await import("../../src/modules/auth/auth.cache.ts");

const JANELA_60S = 60_000;

interface Fixture {
  requester: Awaited<ReturnType<typeof insertUser>>;
  analyst: Awaited<ReturnType<typeof insertUser>>;
  viewer: Awaited<ReturnType<typeof insertUser>>;
  outsider: Awaited<ReturnType<typeof insertUser>>;
  protocolOne: string;
  protocolTwo: string;
  requestIdOne: number;
  requestIdTwo: number;
  analystProfessionalId: string;
  viewerProfessionalId: string;
}

let server: TestServer;
let fixture: Fixture;
let sockets: TestConversationSocket[] = [];

async function makeFixture(): Promise<Fixture> {
  const requester = await insertUser({
    profileName: "solicitante",
    email: "solicitante@example.invalid",
    fullName: "Solicitante",
  });
  const analyst = await insertUser({
    profileName: "analista",
    email: "analista@example.invalid",
    fullName: "Ana Analista",
  });
  const viewer = await insertUser({
    profileName: "visualizador",
    email: "visualizador@example.invalid",
    fullName: "Vera Visualizadora",
  });
  const outsider = await insertUser({
    profileName: "solicitante",
    email: "outro@example.invalid",
    fullName: "Outro Solicitante",
  });

  const one = await registerRequest(makeRequestPayload(), [], requester.user_id);
  const two = await registerRequest(makeRequestPayload(), [], requester.user_id);

  const analystProfessionalId = await insertProfessional(analyst.user_id, "Analista");
  const viewerProfessionalId = await insertProfessional(viewer.user_id, "Analista");
  await testDb("requests")
    .where({ protocol: one.protocol })
    .update({ professional_id: analystProfessionalId });

  const requestOne = await testDb("requests")
    .where({ protocol: one.protocol })
    .first<{ request_id: number | string }>("request_id");
  const requestTwo = await testDb("requests")
    .where({ protocol: two.protocol })
    .first<{ request_id: number | string }>("request_id");
  if (!requestOne || !requestTwo) throw new Error("Solicitações da fixture ausentes.");

  return {
    requester,
    analyst,
    viewer,
    outsider,
    protocolOne: one.protocol,
    protocolTwo: two.protocol,
    requestIdOne: Number(requestOne.request_id),
    requestIdTwo: Number(requestTwo.request_id),
    analystProfessionalId,
    viewerProfessionalId,
  };
}

async function login(email: string): Promise<TestClient> {
  const client = new TestClient(server.baseUrl);
  expect(
    (await client.post("/auth/login", { email, password: DEFAULT_TEST_PASSWORD })).status,
  ).toBe(200);
  return client;
}

function alteration(
  requestId: number,
  at: number,
  custody: "assigned" | "all",
): Record<string, unknown> {
  return {
    identidade: randomUUID(),
    solicitacao: String(requestId),
    versao: `versao-${requestId}`,
    referencia: "entrada-ou-atualizacao",
    instante: at,
    impacto: "filtragem",
    global: true,
    autorizada: true,
    custodia: custody,
    inicio: at,
  };
}

async function seedState(
  userId: number,
  requestIds: readonly number[],
  custody: "assigned" | "all",
  at = Date.now() - 2 * JANELA_60S,
): Promise<void> {
  await testDb("sla_publication_state").insert({
    user_id: userId,
    view_hash: hashDaVisao(visaoRf01(userId)),
    progress: {
      instante: at,
      marcas: {},
      alteracoes: requestIds.map((id) => alteration(id, at, custody)),
    },
  });
}

async function appendState(
  userId: number,
  requestId: number,
  at: number,
  custody: "assigned" | "all" = "all",
): Promise<void> {
  const row = await testDb("sla_publication_state")
    .where({ user_id: userId, view_hash: hashDaVisao(visaoRf01(userId)) })
    .first<{ progress: { alteracoes: Record<string, unknown>[] } }>("progress");
  if (!row) throw new Error("Estado de publicação ausente.");

  row.progress.alteracoes.push(alteration(requestId, at, custody));
  await testDb("sla_publication_state")
    .where({ user_id: userId, view_hash: hashDaVisao(visaoRf01(userId)) })
    .update({ progress: row.progress });
}

async function readProgress(userId: number): Promise<{
  instante: number;
  alteracoes: Array<{ recibo?: string }>;
}> {
  const row = await testDb("sla_publication_state")
    .where({ user_id: userId, view_hash: hashDaVisao(visaoRf01(userId)) })
    .first<{ progress: { instante: number; alteracoes: Array<{ recibo?: string }> } }>("progress");
  if (!row) throw new Error("Estado de publicação ausente.");
  return row.progress;
}

async function connectQueue(
  client: TestClient,
): Promise<{ socket: TestConversationSocket; ready: ConversationSocketEvent }> {
  const socket = await TestConversationSocket.connect(
    server.slaQueueWsUrl,
    client.cookieHeader,
    SLA_QUEUE_WS_PROTOCOL,
  );
  sockets.push(socket);
  const ready = await socket.nextEvent((event) => event.tipo === "pronto");
  return { socket, ready };
}

async function waitForUpgradeRejection(
  url: string,
  headers: Record<string, string> = {},
  protocols?: string,
): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    const socket =
      protocols === undefined
        ? new WebSocket(url, { headers })
        : new WebSocket(url, protocols, { headers });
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

async function expectNoEvent(
  socket: TestConversationSocket,
  predicate: (event: ConversationSocketEvent) => boolean,
  timeoutMs = 400,
): Promise<void> {
  await expect(socket.nextEvent(predicate, timeoutMs)).rejects.toThrow(/Tempo esgotado/);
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

describe("WebSocket da fila de SLA (servidor HTTP + PostgreSQL reais)", () => {
  it("recusa upgrade sem sessão, sem subprotocolo, com Origin inválido, sem Perfil de monitoramento ou sem queue:read", async () => {
    const analyst = await login(fixture.analyst.email);

    await expect(
      waitForUpgradeRejection(server.slaQueueWsUrl, {}, SLA_QUEUE_WS_PROTOCOL),
    ).resolves.toBe(401);

    await expect(
      waitForUpgradeRejection(server.slaQueueWsUrl, { cookie: analyst.cookieHeader }),
    ).resolves.toBe(400);

    await expect(
      waitForUpgradeRejection(
        server.slaQueueWsUrl,
        { cookie: analyst.cookieHeader, origin: "https://evil.example" },
        SLA_QUEUE_WS_PROTOCOL,
      ),
    ).resolves.toBe(403);

    const outsider = await login(fixture.outsider.email);
    await expect(
      waitForUpgradeRejection(
        server.slaQueueWsUrl,
        { cookie: outsider.cookieHeader },
        SLA_QUEUE_WS_PROTOCOL,
      ),
    ).resolves.toBe(403);

    const denied = await testDb("audit_history")
      .where({ action_type: "queue.access_denied", entity_id: "/ws/sla-queue" })
      .first();
    expect(denied).toBeDefined();

    const profile = await testDb("profiles")
      .whereRaw("lower(name) = lower(?)", ["Analista"])
      .first<{ profile_id: number }>("profile_id");
    if (!profile) throw new Error("Perfil Analista ausente.");
    await testDb("profile_permissions")
      .where({ profile_id: profile.profile_id, permission_key: "queue:read" })
      .del();
    invalidateProfilePermissions(profile.profile_id);

    await expect(
      waitForUpgradeRejection(
        server.slaQueueWsUrl,
        { cookie: analyst.cookieHeader },
        SLA_QUEUE_WS_PROTOCOL,
      ),
    ).resolves.toBe(403);

    // Administrador mantém a fila comum (custódia all), mas não o
    // monitoramento RF01 nem o WebSocket da fila de SLA.
    const admin = await insertUser({
      profileName: "Administrador",
      email: "adminrf@example.invalid",
    });
    const adminClient = await login(admin.email);
    await expect(
      waitForUpgradeRejection(
        server.slaQueueWsUrl,
        { cookie: adminClient.cookieHeader },
        SLA_QUEUE_WS_PROTOCOL,
      ),
    ).resolves.toBe(403);
  });

  it("entrega pendências persistidas com o recorte de custódia e isola destinatários", async () => {
    await seedState(
      fixture.analyst.user_id,
      [fixture.requestIdOne, fixture.requestIdTwo],
      "assigned",
    );
    await seedState(fixture.viewer.user_id, [fixture.requestIdOne, fixture.requestIdTwo], "all");

    const analyst = await login(fixture.analyst.email);
    const viewer = await login(fixture.viewer.email);

    const { socket: analystSocket, ready: analystReady } = await connectQueue(analyst);
    expect(analystReady).toMatchObject({
      v: 1,
      tipo: "pronto",
      custodia: "assigned",
      pendentes: { janelas: 0, solicitacoesDistintas: 0, protocolos: [] },
    });
    const analystWindow = await analystSocket.nextEvent((event) => event.tipo === "janela");
    expect(analystWindow).toMatchObject({
      v: 1,
      tipo: "janela",
      protocolos: [fixture.protocolOne],
      solicitacoesDistintas: 1,
      pendentes: { janelas: 1, solicitacoesDistintas: 1, protocolos: [fixture.protocolOne] },
    });

    const { socket: viewerSocket, ready: viewerReady } = await connectQueue(viewer);
    expect(viewerReady).toMatchObject({ v: 1, tipo: "pronto", custodia: "all" });
    const viewerWindow = await viewerSocket.nextEvent((event) => event.tipo === "janela");
    expect(viewerWindow).toMatchObject({
      v: 1,
      tipo: "janela",
      protocolos: [fixture.protocolOne, fixture.protocolTwo].sort(),
      solicitacoesDistintas: 2,
    });

    // A janela da analista não contém a solicitação fora da custódia.
    expect(analystWindow.protocolos).not.toContain(fixture.protocolTwo);
    expect(viewerWindow.janelaId).not.toBe(analystWindow.janelaId);
  });

  it("entrega aviso ao vivo pelo destino da publicação sem cruzar destinatários", async () => {
    const analyst = await login(fixture.analyst.email);
    const viewer = await login(fixture.viewer.email);
    const { socket: analystSocket } = await connectQueue(analyst);
    const { socket: viewerSocket } = await connectQueue(viewer);

    const recibo = "b".repeat(64);
    await server.slaQueueWebSocket.notify(fixture.analyst.user_id, {
      identidade: "com:teste",
      janela: { inicio: Date.now() - JANELA_60S, fim: Date.now() },
      solicitacoes: [String(fixture.requestIdOne)],
      quantidadeDeSolicitacoes: 1,
      alteracoes: ["alteracao"],
      versoes: ["versao"],
      referencias: ["entrada-ou-atualizacao"],
      impacto: ["filtragem"],
      global: true,
      disponibilizada: true,
      sincronizada: false,
      recibo,
    });

    const live = await analystSocket.nextEvent((event) => event.tipo === "janela");
    expect(live).toMatchObject({
      v: 1,
      tipo: "janela",
      janelaId: recibo,
      protocolos: [fixture.protocolOne],
      solicitacoesDistintas: 1,
      pendentes: { janelas: 1, solicitacoesDistintas: 1, protocolos: [fixture.protocolOne] },
    });
    await expectNoEvent(viewerSocket, (event) => event.tipo === "janela");

    // O aviso ao vivo não foi persistido: a confirmação não o efetiva, mas
    // remove a pendência local do destinatário.
    analystSocket.send({ v: 1, tipo: "confirmacao", janelaId: recibo });
    expect(await analystSocket.nextEvent((event) => event.tipo === "confirmacao")).toMatchObject({
      janelaId: recibo,
      efetivada: false,
      pendentes: { janelas: 0 },
    });
  });

  it("deduplica retomadas, reentrega após reconexão e remove a pendência só na confirmação", async () => {
    await seedState(fixture.analyst.user_id, [fixture.requestIdOne], "assigned");
    const analyst = await login(fixture.analyst.email);

    const first = await connectQueue(analyst);
    const window = await first.socket.nextEvent((event) => event.tipo === "janela");
    const janelaId = String(window.janelaId);
    expect(janelaId).toMatch(/^[a-f0-9]{64}$/);

    first.socket.send({ v: 1, tipo: "retomada" });
    await expectNoEvent(
      first.socket,
      (event) => event.tipo === "janela" && event.janelaId === janelaId,
    );

    await first.socket.close();
    sockets = sockets.filter((socket) => socket !== first.socket);

    const second = await connectQueue(analyst);
    const recovered = await second.socket.nextEvent((event) => event.tipo === "janela");
    expect(recovered.janelaId).toBe(janelaId);

    second.socket.send({ v: 1, tipo: "confirmacao", janelaId });
    const confirmed = await second.socket.nextEvent((event) => event.tipo === "confirmacao");
    expect(confirmed).toMatchObject({
      tipo: "confirmacao",
      janelaId,
      efetivada: true,
      pendentes: { janelas: 0, solicitacoesDistintas: 0, protocolos: [] },
    });

    second.socket.send({ v: 1, tipo: "confirmacao", janelaId });
    const repeated = await second.socket.nextEvent((event) => event.tipo === "confirmacao");
    expect(repeated).toMatchObject({ tipo: "confirmacao", janelaId, efetivada: false });

    expect((await readProgress(fixture.analyst.user_id)).alteracoes).toHaveLength(0);

    await second.socket.close();
    sockets = sockets.filter((socket) => socket !== second.socket);

    const third = await connectQueue(analyst);
    await expectNoEvent(third.socket, (event) => event.tipo === "janela");
  });

  it("encerra a conexão quando a custódia ou a sessão é revogada", async () => {
    const analyst = await login(fixture.analyst.email);
    const viewer = await login(fixture.viewer.email);
    const analystSocket = await connectQueue(analyst);

    const profile = await testDb("profiles")
      .whereRaw("lower(name) = lower(?)", ["Analista"])
      .first<{ profile_id: number }>("profile_id");
    if (!profile) throw new Error("Perfil Analista ausente.");
    await testDb("profile_permissions")
      .where({ profile_id: profile.profile_id, permission_key: "queue:read" })
      .del();
    invalidateProfilePermissions(profile.profile_id);

    analystSocket.socket.send({ v: 1, tipo: "retomada" });
    expect(await analystSocket.socket.nextEvent((event) => event.tipo === "erro")).toMatchObject({
      tipo: "erro",
      codigo: "acesso_revogado",
    });
    expect(await analystSocket.socket.waitForClose()).toMatchObject({ code: 4403 });

    const viewerSocket = await connectQueue(viewer);
    await testDb("users").where({ user_id: fixture.viewer.user_id }).update({ is_active: false });
    invalidateAuthState(fixture.viewer.user_id);

    viewerSocket.socket.send({ v: 1, tipo: "retomada" });
    expect(await viewerSocket.socket.nextEvent((event) => event.tipo === "erro")).toMatchObject({
      tipo: "erro",
      codigo: "sessao_encerrada",
    });
    expect(await viewerSocket.socket.waitForClose()).toMatchObject({ code: 4401 });
  });

  it("mantém abas do mesmo destinatário consistentes na confirmação concorrente", async () => {
    await seedState(fixture.analyst.user_id, [fixture.requestIdOne], "assigned");
    const analyst = await login(fixture.analyst.email);

    const tabOne = await connectQueue(analyst);
    const tabTwo = await connectQueue(analyst);
    const [one, two] = await Promise.all([
      tabOne.socket.nextEvent((event) => event.tipo === "janela"),
      tabTwo.socket.nextEvent((event) => event.tipo === "janela"),
    ]);
    expect(one.janelaId).toBe(two.janelaId);
    const janelaId = String(one.janelaId);

    tabOne.socket.send({ v: 1, tipo: "confirmacao", janelaId });
    const [oneConfirmation, twoConfirmation] = await Promise.all([
      tabOne.socket.nextEvent((event) => event.tipo === "confirmacao"),
      tabTwo.socket.nextEvent((event) => event.tipo === "confirmacao"),
    ]);
    expect(oneConfirmation).toMatchObject({ efetivada: true, pendentes: { janelas: 0 } });
    expect(twoConfirmation).toMatchObject({ efetivada: true, pendentes: { janelas: 0 } });

    tabTwo.socket.send({ v: 1, tipo: "confirmacao", janelaId });
    const repeated = await tabTwo.socket.nextEvent((event) => event.tipo === "confirmacao");
    expect(repeated).toMatchObject({ efetivada: false, pendentes: { janelas: 0 } });
  });

  it("reavalia custódia na retomada e não anuncia protocolo perdido", async () => {
    await seedState(fixture.analyst.user_id, [fixture.requestIdOne], "assigned");
    const analyst = await login(fixture.analyst.email);
    const { socket } = await connectQueue(analyst);

    const window = await socket.nextEvent((event) => event.tipo === "janela");
    expect(window.protocolos).toEqual([fixture.protocolOne]);

    await testDb("requests")
      .where({ request_id: fixture.requestIdOne })
      .update({ professional_id: fixture.viewerProfessionalId });

    socket.send({ v: 1, tipo: "retomada" });
    const state = await socket.nextEvent((event) => event.tipo === "estado");
    expect(state).toMatchObject({
      tipo: "estado",
      pendentes: { janelas: 0, solicitacoesDistintas: 0, protocolos: [] },
    });
    await expectNoEvent(socket, (event) => event.tipo === "janela");
  });

  it("acompanha janela nova enquanto a anterior segue pendente e conta solicitações distintas", async () => {
    await seedState(fixture.analyst.user_id, [fixture.requestIdOne], "assigned");
    const analyst = await login(fixture.analyst.email);
    const { socket } = await connectQueue(analyst);

    const first = await socket.nextEvent((event) => event.tipo === "janela");
    await appendState(
      fixture.analyst.user_id,
      fixture.requestIdOne,
      Date.now() - JANELA_60S,
      "assigned",
    );

    socket.send({ v: 1, tipo: "retomada" });
    const second = await socket.nextEvent(
      (event) => event.tipo === "janela" && event.janelaId !== first.janelaId,
    );
    expect(second).toMatchObject({
      pendentes: { janelas: 2, solicitacoesDistintas: 1, protocolos: [fixture.protocolOne] },
    });

    socket.send({ v: 1, tipo: "confirmacao", janelaId: first.janelaId });
    const confirmed = await socket.nextEvent((event) => event.tipo === "confirmacao");
    expect(confirmed).toMatchObject({ efetivada: true, pendentes: { janelas: 1 } });

    socket.send({ v: 1, tipo: "confirmacao", janelaId: second.janelaId });
    const final = await socket.nextEvent((event) => event.tipo === "confirmacao");
    expect(final).toMatchObject({ efetivada: true, pendentes: { janelas: 0 } });
  });

  it("coexiste com o WebSocket da Conversa e recusa mensagens fora do contrato", async () => {
    const analyst = await login(fixture.analyst.email);
    const conversation = await TestConversationSocket.connect(server.wsUrl, analyst.cookieHeader);
    sockets.push(conversation);
    conversation.send({ tipo: "desconhecido" });
    expect(await conversation.nextEvent((event) => event.type === "error")).toMatchObject({
      type: "error",
      code: "invalid_message",
    });

    const { socket } = await connectQueue(analyst);
    socket.send({ v: 2, tipo: "retomada" });
    expect(await socket.nextEvent((event) => event.tipo === "erro")).toMatchObject({
      tipo: "erro",
      codigo: "mensagem_invalida",
    });

    socket.sendBinary({ v: 1, tipo: "retomada" });
    expect(await socket.nextEvent((event) => event.tipo === "erro")).toMatchObject({
      tipo: "erro",
      codigo: "mensagem_invalida",
    });
  });
});
