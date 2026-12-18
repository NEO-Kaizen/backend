import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NextFunction, Request, Response } from "express";
import Config from "../../src/configs.ts";
import { peekSessionActivity, registerSession } from "../../src/modules/auth/auth.session.ts";
import {
  makeAuthState,
  makeExpiredToken,
  makeTamperedToken,
  makeToken,
  PROFILE_IDS,
} from "../helpers/factories.ts";

vi.mock("../../src/modules/auth/auth.repository.ts", () => ({
  getAuthState: vi.fn(),
  listProfilePermissions: vi.fn(),
  listUserPermissions: vi.fn(),
}));

vi.mock("../../src/modules/portalConfig/portalConfig.repository.ts", () => ({
  getSolicitationMode: vi.fn(),
}));

vi.mock("../../src/shared/audit/accessDenied.ts", () => ({
  recordAccessDeniedAttempt: vi.fn(),
}));

const authRepository = await import("../../src/modules/auth/auth.repository.ts");
const portalConfigRepository =
  await import("../../src/modules/portalConfig/portalConfig.repository.ts");
const accessDenied = await import("../../src/shared/audit/accessDenied.ts");
const { authMiddleware, nonRenewingAuthMiddleware } =
  await import("../../src/shared/middleware/auth.ts");
const { requirePermission, requirePermissionIfSession } =
  await import("../../src/shared/middleware/requirePermission.ts");
const { requesterDualAuth } = await import("../../src/shared/middleware/dualAuth.ts");
const { requireAccessMode } = await import("../../src/shared/middleware/accessMode.ts");

interface FakeRequest extends Partial<Request> {
  cookies: Record<string, string>;
  headers: Record<string, string>;
}

function makeReq(overrides: Partial<FakeRequest> = {}): Request {
  return {
    cookies: {},
    headers: {},
    originalUrl: "/alguma-rota",
    params: {},
    ...overrides,
  } as unknown as Request;
}

function makeRes(): Response {
  return { clearCookie: vi.fn() } as unknown as Response;
}

type NextSpy = ReturnType<typeof vi.fn> & NextFunction;

/** `next()` tipado como `NextFunction` e inspecionável (`.mock.calls`). */
function makeNext(): NextSpy {
  return vi.fn() as unknown as NextSpy;
}

/** Garante que o middleware chamou `next` uma única vez, com o erro esperado. */
function expectNextError(next: NextSpy, expected: Record<string, unknown>): void {
  expect(next).toHaveBeenCalledOnce();
  expect(next.mock.calls[0]?.[0]).toMatchObject(expected);
}

beforeEach(() => {
  vi.resetAllMocks();
});

afterEach(() => {
  vi.resetAllMocks();
});

describe("authMiddleware", () => {
  it("rejeita requisição sem cookie (401)", async () => {
    const next = makeNext();
    await authMiddleware(makeReq(), makeRes(), next);

    expectNextError(next, {
      statusCode: 401,
      message: "Token não fornecido",
      code: "unauthenticated",
    });
  });

  it("popula req.user a partir do estado no banco (perfil vem do banco, não do JWT)", async () => {
    const next = makeNext();
    const token = makeToken();
    vi.mocked(authRepository.getAuthState).mockResolvedValue(
      makeAuthState({ profile_name: "analista" }),
    );

    const req = makeReq({ cookies: { session_id: token } });
    await authMiddleware(req, makeRes(), next);

    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
    expect(req.user).toMatchObject({
      id: "1",
      profileId: String(PROFILE_IDS.Analista),
      profileName: "analista",
    });
    expect(req.user).not.toHaveProperty("role");
    expect(req.authScope).toBe("session");
  });

  it("reaproveita o estado de autenticação cacheado entre requests", async () => {
    vi.mocked(authRepository.getAuthState).mockResolvedValue(makeAuthState());
    const token = makeToken();

    await authMiddleware(makeReq({ cookies: { session_id: token } }), makeRes(), makeNext());
    await authMiddleware(makeReq({ cookies: { session_id: token } }), makeRes(), makeNext());

    expect(authRepository.getAuthState).toHaveBeenCalledTimes(1);
  });

  it("renova a inatividade e publica o bloco session", async () => {
    vi.mocked(authRepository.getAuthState).mockResolvedValue(makeAuthState());
    const sid = "session-renew";
    registerSession(sid, Date.now() - 10 * 60_000);

    const req = makeReq({ cookies: { session_id: makeToken({ sid }) } });
    await authMiddleware(req, makeRes(), makeNext());

    const expiresAt = Date.parse(req.sessionInfo?.expiresAt ?? "");
    expect(expiresAt).toBeGreaterThan(Date.now() + Config.SESSION_IDLE_TIMEOUT_MS - 5_000);
    expect(req.sessionInfo?.idleTimeoutSeconds).toBe(Config.SESSION_IDLE_TIMEOUT_SECONDS);
    expect(req.sessionInfo?.warningBeforeSeconds).toBe(Config.SESSION_WARNING_BEFORE_SECONDS);
  });

  it("responde session_expired e limpa o cookie quando a janela vence", async () => {
    const next = makeNext();
    vi.mocked(authRepository.getAuthState).mockResolvedValue(makeAuthState());
    const sid = "session-expired";
    registerSession(sid, Date.now() - (Config.SESSION_IDLE_TIMEOUT_MS + 1));
    const clearCookie = vi.fn();
    const res = { clearCookie } as unknown as Response;

    await authMiddleware(makeReq({ cookies: { session_id: makeToken({ sid }) } }), res, next);

    expectNextError(next, { statusCode: 401, code: "session_expired" });
    expect(clearCookie).toHaveBeenCalledOnce();
  });

  it("não renova a janela no middleware passivo (SSE/polling)", async () => {
    vi.mocked(authRepository.getAuthState).mockResolvedValue(makeAuthState());
    const sid = "session-passive";
    registerSession(sid, Date.now() - 10 * 60_000);
    const expiresAtBefore = peekSessionActivity(sid)?.expiresAt;

    const req = makeReq({ cookies: { session_id: makeToken({ sid }) } });
    await nonRenewingAuthMiddleware(req, makeRes(), makeNext());

    expect(req.sessionInfo?.expiresAt).toBe(expiresAtBefore);
  });

  it("bloqueia rotas fora de /auth/me e /auth/change-password quando must_change_password", async () => {
    const next = makeNext();
    vi.mocked(authRepository.getAuthState).mockResolvedValue(
      makeAuthState({ must_change_password: true }),
    );

    await authMiddleware(
      makeReq({ cookies: { session_id: makeToken() }, originalUrl: "/requests" }),
      makeRes(),
      next,
    );
    expectNextError(next, { statusCode: 403 });
  });

  it("libera /auth/me durante a troca de senha obrigatória", async () => {
    const next = makeNext();
    vi.mocked(authRepository.getAuthState).mockResolvedValue(
      makeAuthState({ must_change_password: true }),
    );

    await authMiddleware(
      makeReq({ cookies: { session_id: makeToken() }, originalUrl: "/auth/me?x=1" }),
      makeRes(),
      next,
    );

    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
  });

  it("libera /auth/change-password e propaga o escopo change_password", async () => {
    const next = makeNext();
    vi.mocked(authRepository.getAuthState).mockResolvedValue(
      makeAuthState({ must_change_password: true }),
    );
    const req = makeReq({
      cookies: { session_id: makeToken({ scope: "change_password" }) },
      originalUrl: "/auth/change-password?x=1",
    });

    await authMiddleware(req, makeRes(), next);

    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
    expect(req.authScope).toBe("change_password");
  });

  it("revoga tokens emitidos antes de uma troca de senha (401)", async () => {
    const next = makeNext();
    vi.mocked(authRepository.getAuthState).mockResolvedValue(
      makeAuthState({ password_changed_at: new Date("2026-06-06T00:00:00.000Z") }),
    );

    await authMiddleware(
      makeReq({
        cookies: {
          session_id: makeToken({
            password_changed_at: new Date("2026-01-01T00:00:00.000Z").getTime(),
          }),
        },
      }),
      makeRes(),
      next,
    );
    expectNextError(next, {
      statusCode: 401,
      message: "Sua sessão foi revogada. Faça login novamente.",
    });
  });

  it("rejeita usuário inativo com 401 e mensagem anti-enumeração", async () => {
    const next = makeNext();
    vi.mocked(authRepository.getAuthState).mockResolvedValue(makeAuthState({ is_active: false }));

    await authMiddleware(makeReq({ cookies: { session_id: makeToken() } }), makeRes(), next);
    expectNextError(next, { statusCode: 401, message: "Token inválido ou expirado" });
  });

  it("rejeita perfil inativo com 401 e mensagem anti-enumeração", async () => {
    const next = makeNext();
    vi.mocked(authRepository.getAuthState).mockResolvedValue(
      makeAuthState({ profile_is_active: false }),
    );

    await authMiddleware(makeReq({ cookies: { session_id: makeToken() } }), makeRes(), next);
    expectNextError(next, { statusCode: 401, message: "Token inválido ou expirado" });
  });

  it("rejeita quando o usuário não existe mais no banco (401)", async () => {
    const next = makeNext();
    vi.mocked(authRepository.getAuthState).mockResolvedValue(undefined);

    await authMiddleware(makeReq({ cookies: { session_id: makeToken() } }), makeRes(), next);
    expectNextError(next, { statusCode: 401, message: "Token inválido ou expirado" });
  });

  it("rejeita token expirado (401)", async () => {
    const next = makeNext();

    await authMiddleware(makeReq({ cookies: { session_id: makeExpiredToken() } }), makeRes(), next);
    expectNextError(next, { statusCode: 401, message: "Token inválido ou expirado" });
  });

  it("rejeita token adulterado (401)", async () => {
    const next = makeNext();

    await authMiddleware(
      makeReq({ cookies: { session_id: makeTamperedToken() } }),
      makeRes(),
      next,
    );
    expectNextError(next, { statusCode: 401, message: "Token inválido ou expirado" });
  });

  it("encaminha erro inesperado do banco uma única vez", async () => {
    const next = makeNext();
    const dbError = new Error("banco indisponível");
    vi.mocked(authRepository.getAuthState).mockRejectedValue(dbError);

    await authMiddleware(makeReq({ cookies: { session_id: makeToken() } }), makeRes(), next);

    expect(next).toHaveBeenCalledOnce();
    expect(next.mock.calls[0]?.[0]).toBe(dbError);
  });
});

describe("requirePermission", () => {
  const sessionUser = {
    id: "1",
    name: "Usuário de Teste",
    email: "teste@neo.com",
    profileId: String(PROFILE_IDS.Analista),
    profileName: "analista",
  };

  it("libera quando o Perfil tem a chave e publica as Permissões efetivas", async () => {
    vi.mocked(authRepository.listProfilePermissions).mockResolvedValue([
      { permission_key: "queue:read", custody: "assigned" },
    ]);
    const next = makeNext();
    const req = makeReq({ user: sessionUser, authScope: "session" });

    await requirePermission("queue:read")(req, makeRes(), next);

    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
    expect(req.permissions).toEqual([{ key: "queue:read", custody: "assigned" }]);
  });

  it("reaproveita as Permissões do mesmo Perfil no cache", async () => {
    vi.mocked(authRepository.listProfilePermissions).mockResolvedValue([
      { permission_key: "queue:read", custody: "assigned" },
    ]);
    const firstReq = makeReq({ user: sessionUser, authScope: "session" });
    const secondReq = makeReq({ user: sessionUser, authScope: "session" });

    await requirePermission("queue:read")(firstReq, makeRes(), makeNext());
    await requirePermission("queue:read")(secondReq, makeRes(), makeNext());

    expect(authRepository.listProfilePermissions).toHaveBeenCalledTimes(1);
    expect(authRepository.listProfilePermissions).toHaveBeenCalledWith(
      Number(sessionUser.profileId),
    );
  });

  it("nega chave ausente, responde 403 e registra a tentativa", async () => {
    vi.mocked(authRepository.listProfilePermissions).mockResolvedValue([
      { permission_key: "reports:read", custody: "global" },
    ]);
    const next = makeNext();
    const req = makeReq({ user: sessionUser, authScope: "session", baseUrl: "/queue" });

    await requirePermission("queue:read")(req, makeRes(), next);

    expectNextError(next, {
      statusCode: 403,
      message: "Acesso restrito à permissão queue:read",
    });
    expect(accessDenied.recordAccessDeniedAttempt).toHaveBeenCalledOnce();
  });

  it("nega sessão de troca de senha antes de consultar o banco", async () => {
    const next = makeNext();
    const req = makeReq({ user: sessionUser, authScope: "change_password" });

    await requirePermission("queue:read")(req, makeRes(), next);

    expectNextError(next, { statusCode: 403 });
    expect(authRepository.listProfilePermissions).not.toHaveBeenCalled();
  });

  it("requirePermissionIfSession libera a porta pública sem sessão", async () => {
    const next = makeNext();

    await requirePermissionIfSession("queue:read")(makeReq(), makeRes(), next);

    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
    expect(authRepository.listProfilePermissions).not.toHaveBeenCalled();
  });
});

describe("requesterDualAuth", () => {
  it("sem cookie e sem header de identidade → 401", () => {
    const next = makeNext();
    requesterDualAuth(makeReq(), makeRes(), next);
    expectNextError(next, { statusCode: 401 });
  });

  it("rejeita header de identidade malformado ou sem os campos obrigatórios", () => {
    for (const identity of [
      "{invalido",
      JSON.stringify({ name: "Maria" }),
      JSON.stringify({ email: "maria@neo.com" }),
      JSON.stringify({ name: 1, email: "maria@neo.com" }),
      JSON.stringify({ name: "Maria", email: "nao-email" }),
    ]) {
      const next = makeNext();
      requesterDualAuth(
        makeReq({ headers: { "x-requester-identity": identity } }),
        makeRes(),
        next,
      );
      expectNextError(next, { statusCode: 401 });
    }
  });

  it("com header X-Requester-Identity válido, marca a identidade no request", () => {
    const next = makeNext();
    const req = makeReq({
      headers: {
        "x-requester-identity": JSON.stringify({ name: "Maria", email: "maria@neo.com" }),
      },
      params: { protocol: "MAAT-ABCD-EFGH" },
    });

    requesterDualAuth(req, makeRes(), next);
    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
    expect(req.requesterIdentity).toEqual({ name: "Maria", email: "maria@neo.com" });
    expect(req.requesterVerifiedProtocol).toBe("MAAT-ABCD-EFGH");
  });

  it("com cookie de sessão delega ao authMiddleware", async () => {
    const next = makeNext();
    vi.mocked(authRepository.getAuthState).mockResolvedValue(makeAuthState());

    await requesterDualAuth(makeReq({ cookies: { session_id: makeToken() } }), makeRes(), next);

    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
  });
});

describe("requireAccessMode", () => {
  it("modo PUBLIC libera sem autenticação", async () => {
    vi.mocked(portalConfigRepository.getSolicitationMode).mockResolvedValue("PUBLIC");
    const next = makeNext();
    const req = makeReq();

    await requireAccessMode()(req, makeRes(), next);
    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
    expect(req.accessMode).toBe("PUBLIC");
  });

  it("modo AUTHENTICATED delega ao authMiddleware (401 sem cookie)", async () => {
    vi.mocked(portalConfigRepository.getSolicitationMode).mockResolvedValue("AUTHENTICATED");
    const next = makeNext();

    await requireAccessMode()(makeReq(), makeRes(), next);
    expectNextError(next, { statusCode: 401 });
  });

  it("modo AUTHENTICATED libera com sessão válida e marca o accessMode", async () => {
    vi.mocked(portalConfigRepository.getSolicitationMode).mockResolvedValue("AUTHENTICATED");
    vi.mocked(authRepository.getAuthState).mockResolvedValue(makeAuthState());
    const next = makeNext();
    const req = makeReq({ cookies: { session_id: makeToken() } });

    await requireAccessMode()(req, makeRes(), next);

    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
    expect(req.accessMode).toBe("AUTHENTICATED");
    expect(req.user).toMatchObject({ id: "1" });
  });

  it("encaminha erro ao ler o modo do banco", async () => {
    const next = makeNext();
    const dbError = new Error("settings indisponível");
    vi.mocked(portalConfigRepository.getSolicitationMode).mockRejectedValue(dbError);

    await requireAccessMode()(makeReq(), makeRes(), next);

    expect(next).toHaveBeenCalledOnce();
    expect(next.mock.calls[0]?.[0]).toBe(dbError);
  });
});
