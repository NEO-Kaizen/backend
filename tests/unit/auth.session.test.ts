import { beforeEach, describe, expect, it } from "vitest";
import Config from "../../src/configs.ts";
import {
  clearSessions,
  peekSessionActivity,
  registerSession,
  renewSessionActivity,
  endSession,
} from "../../src/modules/auth/auth.session.ts";

const IDLE_MS = Config.SESSION_IDLE_TIMEOUT_MS;
const SESSION_ID = "session-under-test";
const T0 = Date.UTC(2026, 0, 1, 12, 0, 0);

beforeEach(() => {
  clearSessions();
});

describe("atividade da sessão", () => {
  it("registra a janela a partir do login", () => {
    const info = registerSession(SESSION_ID, T0);

    expect(info).toEqual({
      idleTimeoutSeconds: Config.SESSION_IDLE_TIMEOUT_SECONDS,
      warningBeforeSeconds: Config.SESSION_WARNING_BEFORE_SECONDS,
      expiresAt: new Date(T0 + IDLE_MS).toISOString(),
      serverTime: new Date(T0).toISOString(),
    });
  });

  it("renova a janela de forma deslizante", () => {
    registerSession(SESSION_ID, T0);

    const renewedAt = T0 + 10 * 60_000;
    const info = renewSessionActivity(SESSION_ID, renewedAt);

    expect(info?.expiresAt).toBe(new Date(renewedAt + IDLE_MS).toISOString());
    expect(info?.serverTime).toBe(new Date(renewedAt).toISOString());
  });

  it("expira exatamente no limite da janela", () => {
    registerSession("active-at-limit", T0);
    expect(renewSessionActivity("active-at-limit", T0 + IDLE_MS - 1)).not.toBeNull();

    registerSession(SESSION_ID, T0);
    expect(renewSessionActivity(SESSION_ID, T0 + IDLE_MS)).toBeNull();
  });

  it("mantém o tombstone: replay depois de expirar continua expirado", () => {
    registerSession(SESSION_ID, T0);

    expect(peekSessionActivity(SESSION_ID, T0 + IDLE_MS + 1)).toBeNull();
    expect(peekSessionActivity(SESSION_ID, T0 + IDLE_MS + 1)).toBeNull();
  });

  it("peek não desloca a janela", () => {
    registerSession(SESSION_ID, T0);

    const peekedAt = T0 + 10 * 60_000;
    const info = peekSessionActivity(SESSION_ID, peekedAt);

    expect(info?.expiresAt).toBe(new Date(T0 + IDLE_MS).toISOString());
    expect(info?.serverTime).toBe(new Date(peekedAt).toISOString());
  });

  it("abre a janela na primeira aparição de um sid desconhecido", () => {
    const info = renewSessionActivity(SESSION_ID, T0);

    expect(info?.expiresAt).toBe(new Date(T0 + IDLE_MS).toISOString());
    expect(peekSessionActivity(SESSION_ID, T0 + 1)?.expiresAt).toBe(
      new Date(T0 + IDLE_MS).toISOString(),
    );
  });

  it("encerra a sessão ao sair", () => {
    registerSession(SESSION_ID, T0);
    endSession(SESSION_ID);

    // Sem registro, a próxima aparição abre uma janela nova (logout limpa o
    // cookie no cliente; o token antigo continua sujeito à revogação por senha).
    expect(renewSessionActivity(SESSION_ID, T0 + 1)?.expiresAt).toBe(
      new Date(T0 + 1 + IDLE_MS).toISOString(),
    );
  });
});
