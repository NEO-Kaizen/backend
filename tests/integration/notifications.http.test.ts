import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { withFakeDate } from "../helpers/clock.ts";
import { makeAuthState, makeAuthUser, makeToken } from "../helpers/factories.ts";
import {
  expectErrorEnvelope,
  startTestServer,
  TestClient,
  type TestServer,
} from "../helpers/http.ts";

/**
 * Notificações são autoatendimento: sem chave no catálogo RBAC, o destinatário
 * é sempre o usuário da sessão. A persistência é mockada para provar que a
 * rota nunca aceita um destinatário vindo do cliente e que um usuário não lê a
 * Notificação de outro.
 */
vi.mock("../../src/database/conection.ts", () => ({ default: {} }));

vi.mock("../../src/modules/auth/auth.repository.ts", () => ({
  getAuthState: vi.fn(),
  listUserPermissions: vi.fn(),
  findUserById: vi.fn(),
  findUserByEmail: vi.fn(),
  changePassword: vi.fn(),
}));

vi.mock("../../src/modules/notifications/notifications.repository.ts", () => ({
  listByRecipient: vi.fn(),
  findByIdsForRecipient: vi.fn(),
  findAfterIdForRecipient: vi.fn(),
  countUnread: vi.fn(),
  markRead: vi.fn(),
  markAllRead: vi.fn(),
}));

const authRepository = await import("../../src/modules/auth/auth.repository.ts");
const notificationsRepository =
  await import("../../src/modules/notifications/notifications.repository.ts");

const IDLE_TEST_TIME = new Date("2026-12-03T12:00:00.000Z");
const MINUTE_MS = 60_000;

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(() => {
  vi.mocked(authRepository.getAuthState).mockReset();
  vi.mocked(notificationsRepository.listByRecipient).mockReset();
  vi.mocked(notificationsRepository.markRead).mockReset();
  vi.mocked(notificationsRepository.countUnread).mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

afterAll(async () => {
  await server.close();
});

function mockSession(userId: number): string {
  vi.mocked(authRepository.getAuthState).mockImplementation(async () =>
    makeAuthState({ profile_id: 2, profile_name: "Analista" }),
  );
  vi.mocked(authRepository.findUserById).mockResolvedValue(
    makeAuthUser({ user_id: userId, profile_id: 2 }),
  );
  vi.mocked(authRepository.listUserPermissions).mockResolvedValue([]);
  return makeToken({ id: String(userId), name: "Usuário", email: `user${userId}@neo.com` });
}

function notificationRow(id: string, recipientPayloadTitle: string) {
  return {
    notification_id: id,
    event_type: "status_changed",
    payload: {
      type: "status_changed",
      protocol: "MAAT-0001",
      title: recipientPayloadTitle,
      newStatus: "Em triagem",
    },
    read_at: null,
    created_at: "2026-11-27T12:00:00.000Z",
  };
}

describe("HTTP — /notifications (self-service)", () => {
  it("exige sessão: sem cookie responde 401", async () => {
    const client = new TestClient(server.baseUrl);

    const response = await client.get("/notifications");

    expect(response.status).toBe(401);
    expect(notificationsRepository.listByRecipient).not.toHaveBeenCalled();
  });

  it("lê apenas as Notificações do usuário da sessão", async () => {
    const client = new TestClient(server.baseUrl);
    const token = mockSession(7);
    vi.mocked(notificationsRepository.listByRecipient).mockImplementation(
      async (recipientUserId) => [notificationRow("n-1", `titulo-${recipientUserId}`)],
    );

    const response = await client.get("/notifications", {
      cookie: `session_id=${token}`,
    });

    expect(response.status).toBe(200);
    expect(notificationsRepository.listByRecipient).toHaveBeenCalledWith(
      7,
      null,
      expect.any(Number),
    );
    expect(response.body).toMatchObject({
      items: [{ id: "n-1", payload: { title: "titulo-7" } }],
    });
  });

  it("não vaza Notificação entre usuários diferentes", async () => {
    const first = new TestClient(server.baseUrl);
    const firstToken = mockSession(7);
    vi.mocked(notificationsRepository.listByRecipient).mockResolvedValue([
      notificationRow("n-7", "do-sete"),
    ]);

    const firstResponse = await first.get("/notifications", {
      cookie: `session_id=${firstToken}`,
    });
    expect(firstResponse.body).toMatchObject({ items: [{ payload: { title: "do-sete" } }] });

    const second = new TestClient(server.baseUrl);
    const secondToken = mockSession(8);
    vi.mocked(notificationsRepository.listByRecipient).mockResolvedValue([
      notificationRow("n-8", "do-oito"),
    ]);

    const secondResponse = await second.get("/notifications", {
      cookie: `session_id=${secondToken}`,
    });
    expect(secondResponse.body).toMatchObject({ items: [{ payload: { title: "do-oito" } }] });
    expect(notificationsRepository.listByRecipient).toHaveBeenLastCalledWith(
      8,
      null,
      expect.any(Number),
    );
  });

  it("ignora destinatário enviado pelo cliente ao marcar como lida", async () => {
    const client = new TestClient(server.baseUrl);
    const token = mockSession(7);
    vi.mocked(notificationsRepository.markRead).mockResolvedValue({
      ...notificationRow("6f3a0c8e-1b2d-4f5a-9c7e-8d1a2b3c4d5e", "do-sete"),
      read_at: "2026-11-27T13:00:00.000Z",
    });

    const response = await client.patch(
      "/notifications/6f3a0c8e-1b2d-4f5a-9c7e-8d1a2b3c4d5e/read",
      // Campo extra não pode trocar o destinatário.
      { recipientUserId: 8 },
      { cookie: `session_id=${token}` },
    );

    expect(response.status).toBe(200);
    expect(notificationsRepository.markRead).toHaveBeenCalledWith(
      7,
      "6f3a0c8e-1b2d-4f5a-9c7e-8d1a2b3c4d5e",
    );
  });

  it("polling de não lidas não renova a sessão", async () => {
    await withFakeDate(IDLE_TEST_TIME, async () => {
      const client = new TestClient(server.baseUrl);
      const token = mockSession(7);
      const headers = { cookie: `session_id=${token}` };
      vi.mocked(notificationsRepository.countUnread).mockResolvedValue(0);
      vi.mocked(notificationsRepository.listByRecipient).mockResolvedValue([]);

      expect((await client.post("/auth/session/touch", undefined, headers)).status).toBe(200);

      vi.setSystemTime(new Date(IDLE_TEST_TIME.getTime() + 20 * MINUTE_MS));
      expect((await client.get("/notifications/unread-count", headers)).status).toBe(200);
      expect((await client.get("/notifications", headers)).status).toBe(200);

      // 31 minutos após o login, mas apenas 11 após o polling: se qualquer
      // leitura tivesse renovado, o touch continuaria válido.
      vi.setSystemTime(new Date(IDLE_TEST_TIME.getTime() + 31 * MINUTE_MS));
      const expired = await client.post("/auth/session/touch", undefined, headers);
      expectErrorEnvelope(expired, { statusCode: 401, code: "session_expired" });
    });
  });

  it("SSE não renova a sessão", async () => {
    await withFakeDate(IDLE_TEST_TIME, async () => {
      const token = mockSession(7);
      const cookie = `session_id=${token}`;
      const client = new TestClient(server.baseUrl);

      expect((await client.post("/auth/session/touch", undefined, { cookie })).status).toBe(200);

      vi.setSystemTime(new Date(IDLE_TEST_TIME.getTime() + 20 * MINUTE_MS));

      const controller = new AbortController();
      const stream = await fetch(`${server.baseUrl}/notifications/stream`, {
        headers: { cookie },
        signal: controller.signal,
      });
      expect(stream.status).toBe(200);
      const reader = stream.body?.getReader();
      await reader?.read();
      controller.abort();
      await reader?.cancel().catch(() => undefined);

      vi.setSystemTime(new Date(IDLE_TEST_TIME.getTime() + 31 * MINUTE_MS));
      const expired = await client.post("/auth/session/touch", undefined, { cookie });
      expectErrorEnvelope(expired, { statusCode: 401, code: "session_expired" });
    });
  });
});
