import Config from "../../configs.ts";
import type { SessionInfoDTO } from "../DTOs/auth/SessionInfo.dto.ts";

const IDLE_TIMEOUT_MS = Config.SESSION_IDLE_TIMEOUT_MS;

/**
 * Quanto tempo uma sessão expirada continua no mapa. O token JWT ainda pode
 * ser reenviado até expirar naturalmente; manter o registro como tombstone
 * garante que o replay continue recebendo `session_expired` em vez de abrir
 * uma janela nova.
 */
const JWT_LIFETIME_MS =
  Number.isFinite(Config.COOKIE_MAX_AGE) && Config.COOKIE_MAX_AGE > 0
    ? Config.COOKIE_MAX_AGE
    : IDLE_TIMEOUT_MS;
const TOMBSTONE_RETENTION_MS = IDLE_TIMEOUT_MS + JWT_LIFETIME_MS;

interface SessionActivityEntry {
  /** Época (ms) da última requisição que contou como atividade. */
  readonly lastActivityAt: number;
}

/**
 * Store em processo da atividade por `sid` (decisão da issue #270). Cada
 * instância conhece apenas as próprias sessões; reiniciar o processo zera o
 * estado e a primeira requisição de um `sid` desconhecido abre a janela.
 *
 * Logins em dispositivos ou navegadores diferentes têm `sid` e janelas
 * independentes; abas do mesmo navegador compartilham o mesmo cookie.
 */
const activityBySession = new Map<string, SessionActivityEntry>();

function computeExpiresAt(lastActivityAt: number): number {
  return lastActivityAt + IDLE_TIMEOUT_MS;
}

function toSessionInfo(lastActivityAt: number, now: number): SessionInfoDTO {
  return {
    idleTimeoutSeconds: Config.SESSION_IDLE_TIMEOUT_SECONDS,
    warningBeforeSeconds: Config.SESSION_WARNING_BEFORE_SECONDS,
    expiresAt: new Date(computeExpiresAt(lastActivityAt)).toISOString(),
    serverTime: new Date(now).toISOString(),
  };
}

function pruneTombstones(now: number): void {
  for (const [sessionId, entry] of activityBySession) {
    if (now - entry.lastActivityAt > TOMBSTONE_RETENTION_MS) {
      activityBySession.delete(sessionId);
    }
  }
}

/** Registra a sessão recém-emitida; a janela começa no login. */
export function registerSession(sessionId: string, now = Date.now()): SessionInfoDTO {
  pruneTombstones(now);
  activityBySession.set(sessionId, { lastActivityAt: now });
  return toSessionInfo(now, now);
}

function getValidActivity(sessionId: string, now: number): number | null {
  const entry = activityBySession.get(sessionId);
  const lastActivityAt = entry?.lastActivityAt ?? now;

  return now - lastActivityAt >= IDLE_TIMEOUT_MS ? null : lastActivityAt;
}

/**
 * Renova a atividade de uma sessão ainda válida. Devolve `null` quando a
 * janela já venceu — o caller responde `401 session_expired` e limpa o cookie.
 */
export function renewSessionActivity(sessionId: string, now = Date.now()): SessionInfoDTO | null {
  if (getValidActivity(sessionId, now) === null) {
    return null;
  }

  activityBySession.set(sessionId, { lastActivityAt: now });
  return toSessionInfo(now, now);
}

/**
 * Consulta a sessão sem deslocar a janela. Usado por rotas passivas (SSE e
 * polling) que não representam atividade do usuário.
 */
export function peekSessionActivity(sessionId: string, now = Date.now()): SessionInfoDTO | null {
  const lastActivityAt = getValidActivity(sessionId, now);

  if (lastActivityAt === null) {
    return null;
  }

  if (!activityBySession.has(sessionId)) {
    activityBySession.set(sessionId, { lastActivityAt });
  }

  return toSessionInfo(lastActivityAt, now);
}

/** Remove a sessão ao encerrar a sessão local (logout). */
export function endSession(sessionId: string): void {
  activityBySession.delete(sessionId);
}

/** Reset entre testes. */
export function clearSessions(): void {
  activityBySession.clear();
}
