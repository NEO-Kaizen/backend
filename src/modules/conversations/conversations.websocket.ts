import type { IncomingMessage, Server as HttpServer } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";
import Config from "../../configs.ts";
import type { NamedPermissionActor } from "../../shared/access/permissionActor.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { authenticateSessionToken } from "../auth/auth.session.ts";
import { resolveSessionPermissions } from "../auth/auth.permissions.ts";
import { conversationTypingKind, requireReadableConversation } from "./conversations.service.ts";
import {
  conversationSocketClientMessageSchema,
  type ConversationSocketClientMessage,
} from "./conversations.schema.ts";
import { onConversationEvent, type ConversationEvent } from "./conversations.events.ts";

export const CONVERSATION_WS_PATH = "/ws/conversation";

/** O protocolo cliente→servidor só carrega `type` e `protocol`. */
const MAX_CLIENT_PAYLOAD_BYTES = 16 * 1_024;
const HEARTBEAT_INTERVAL_MS = 30_000;
const WS_CLOSE_SESSION_REVOKED = 4401;

interface SocketClientState {
  actor: NamedPermissionActor;
  readonly token: string;
  readonly ipAddress: string | undefined;
  readonly subscriptions: Set<string>;
  /** Serializa a revalidação e a entrega para preservar a ordem dos eventos. */
  deliveryChain: Promise<void>;
  isAlive: boolean;
}

export interface ConversationWebSocketServer {
  /** Caminho HTTP que aceita o upgrade. */
  readonly path: string;
  /** Derruba as conexões e para de aceitar upgrades. */
  close(): Promise<void>;
}

function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator <= 0) continue;

    const key = part.slice(0, separator).trim();
    if (key !== name) continue;

    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return part.slice(separator + 1).trim();
    }
  }

  return null;
}

function isAllowedOrigin(origin: string | undefined): boolean {
  // Navegadores sempre enviam Origin; clientes fora do navegador podem omitir.
  // Quando presente, precisa estar na mesma allowlist do CORS (defesa CSWSH).
  if (origin === undefined) return true;
  return Config.CORS_ORIGINS.includes(origin);
}

function rejectUpgrade(socket: Duplex, statusCode: number, message: string): void {
  if (socket.destroyed) return;

  socket.write(
    `HTTP/1.1 ${statusCode} ${message}\r\n` +
      "Connection: close\r\n" +
      "Content-Type: text/plain; charset=utf-8\r\n" +
      `Content-Length: ${Buffer.byteLength(message)}\r\n\r\n` +
      message,
  );
  socket.destroy();
}

function send(socket: WebSocket, payload: unknown): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

/**
 * WebSocket dedicado da Conversa (ADR 0012).
 *
 * A autenticação acontece no upgrade, pelo mesmo cookie de sessão do HTTP. Cada
 * assinatura e cada entrega de evento revalidam sessão, Permissões e custódia
 * da solicitação; quem perde o vínculo deixa a sala e quem tem a sessão
 * revogada tem a conexão fechada. O gateway é só transporte: Mensagens e
 * estados chegam pelo mesmo service e são publicados depois do commit;
 * “digitando” é efêmero e não toca o banco.
 */
export function attachConversationWebSocket(httpServer: HttpServer): ConversationWebSocketServer {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_CLIENT_PAYLOAD_BYTES,
  });
  const clients = new Map<WebSocket, SocketClientState>();

  async function refreshActor(state: SocketClientState): Promise<NamedPermissionActor> {
    const principal = await authenticateSessionToken(state.token);

    if (principal.scope !== "session") {
      throw new AppError("Token inválido ou expirado", 401);
    }

    const permissions = await resolveSessionPermissions({
      id: principal.id,
      profileId: principal.profileId,
    });

    state.actor = {
      id: principal.id,
      name: principal.name,
      email: principal.email,
      permissions,
    };

    return state.actor;
  }

  /**
   * Revalida a autorização da sala no momento do uso. A recusa passa pelo mesmo
   * `requireReadableConversation` do HTTP, inclusive `denyRequestAccess` para a
   * trilha de acesso negado. Sessão inválida encerra o socket; perda de
   * custódia apenas remove a assinatura daquela solicitação.
   */
  async function authorizedContext(
    socket: WebSocket,
    state: SocketClientState,
    protocol: string,
  ): Promise<Awaited<ReturnType<typeof requireReadableConversation>> | null> {
    try {
      const actor = await refreshActor(state);
      return await requireReadableConversation(protocol, actor, state.ipAddress);
    } catch (error) {
      if (error instanceof AppError && (error.statusCode === 401 || error.statusCode === 403)) {
        state.subscriptions.clear();
        send(socket, {
          type: "error",
          code: "session_revoked",
          message: error.message,
        });
        socket.close(WS_CLOSE_SESSION_REVOKED, "Sessão encerrada");
        return null;
      }

      if (error instanceof AppError) {
        state.subscriptions.delete(protocol);
        send(socket, {
          type: "error",
          code: "request_not_found",
          message: "Solicitação não encontrada",
        });
        return null;
      }

      console.error("[conversations] falha ao autorizar acesso ao WebSocket", error);
      send(socket, {
        type: "error",
        code: "internal_error",
        message: "Não foi possível validar o acesso à Conversa.",
      });
      return null;
    }
  }

  const enqueueDelivery = (
    socket: WebSocket,
    state: SocketClientState,
    protocol: string,
    payload: string,
  ): void => {
    state.deliveryChain = state.deliveryChain
      .then(async (): Promise<void> => {
        if (socket.readyState !== WebSocket.OPEN) return;
        if (!state.subscriptions.has(protocol)) return;

        const context = await authorizedContext(socket, state, protocol);
        if (!context) return;

        // A assinatura pode ter sido removida (ou o socket fechado) durante a
        // revalidação; recheca antes de entregar o frame já enfileirado.
        if (socket.readyState !== WebSocket.OPEN) return;
        if (!state.subscriptions.has(protocol)) return;

        socket.send(payload);
      })
      .catch((error: unknown) => {
        console.error("[conversations] falha ao entregar evento no WebSocket", error);
      });
  };

  const broadcastEvent = (event: ConversationEvent): void => {
    const payload = JSON.stringify(event);

    for (const [socket, state] of clients) {
      if (socket.readyState !== WebSocket.OPEN) continue;
      if (!state.subscriptions.has(event.protocol)) continue;

      enqueueDelivery(socket, state, event.protocol, payload);
    }
  };

  const unsubscribeEvents = onConversationEvent(broadcastEvent);

  const broadcastTyping = (
    protocol: string,
    author: NamedPermissionActor,
    kind: "requester" | "responsible",
  ): void => {
    const payload = JSON.stringify({
      type: "typing",
      protocol,
      author: { id: String(author.id), name: author.name, kind },
    });

    for (const [socket, state] of clients) {
      if (socket.readyState !== WebSocket.OPEN) continue;
      if (!state.subscriptions.has(protocol)) continue;
      // Não devolve o “digitando” para as abas do próprio autor.
      if (state.actor.id === author.id) continue;

      enqueueDelivery(socket, state, protocol, payload);
    }
  };

  const handleClientMessage = async (
    socket: WebSocket,
    state: SocketClientState,
    raw: Buffer,
  ): Promise<void> => {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw.toString());
    } catch {
      send(socket, {
        type: "error",
        code: "invalid_message",
        message: "Mensagem do WebSocket inválida.",
      });
      return;
    }

    const parsed = conversationSocketClientMessageSchema.safeParse(parsedJson);
    if (!parsed.success) {
      send(socket, {
        type: "error",
        code: "invalid_message",
        message: parsed.error.issues[0]?.message ?? "Mensagem do WebSocket inválida.",
      });
      return;
    }

    const message: ConversationSocketClientMessage = parsed.data;
    const context = await authorizedContext(socket, state, message.protocol);
    if (!context) return;

    if (message.type === "subscribe") {
      state.subscriptions.add(context.protocol);
      send(socket, { type: "subscribed", protocol: context.protocol });
      return;
    }

    if (message.type === "unsubscribe") {
      state.subscriptions.delete(context.protocol);
      send(socket, { type: "unsubscribed", protocol: context.protocol });
      return;
    }

    if (!state.subscriptions.has(context.protocol)) {
      send(socket, {
        type: "error",
        code: "not_subscribed",
        message: "Assine a Conversa antes de enviar eventos.",
      });
      return;
    }

    const kind = conversationTypingKind(context, state.actor);
    if (kind !== null) {
      broadcastTyping(context.protocol, state.actor, kind);
    }
  };

  const handleUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer): void => {
    void (async (): Promise<void> => {
      const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
      if (pathname !== CONVERSATION_WS_PATH) {
        rejectUpgrade(socket, 404, "Not Found");
        return;
      }

      const origin = request.headers.origin;
      if (!isAllowedOrigin(typeof origin === "string" ? origin : undefined)) {
        rejectUpgrade(socket, 403, "Origem não permitida");
        return;
      }

      try {
        const token = readCookie(request.headers.cookie, Config.COOKIE_NAME);
        if (!token) {
          rejectUpgrade(socket, 401, "Token não fornecido");
          return;
        }

        const principal = await authenticateSessionToken(token);
        if (principal.scope !== "session") {
          rejectUpgrade(socket, 401, "Token inválido ou expirado");
          return;
        }

        const permissions = await resolveSessionPermissions({
          id: principal.id,
          profileId: principal.profileId,
        });

        const actor: NamedPermissionActor = {
          id: principal.id,
          name: principal.name,
          email: principal.email,
          permissions,
        };

        const ipAddress =
          typeof request.socket.remoteAddress === "string"
            ? request.socket.remoteAddress
            : undefined;

        wss.handleUpgrade(request, socket, head, (webSocket) => {
          const clientState: SocketClientState = {
            actor,
            token,
            ipAddress,
            subscriptions: new Set(),
            deliveryChain: Promise.resolve(),
            isAlive: true,
          };
          clients.set(webSocket, clientState);

          webSocket.on("pong", () => {
            clientState.isAlive = true;
          });

          webSocket.on("message", (raw, isBinary) => {
            if (isBinary) {
              send(webSocket, {
                type: "error",
                code: "invalid_message",
                message: "Frames binários não são aceitos.",
              });
              return;
            }

            void handleClientMessage(webSocket, clientState, raw as Buffer).catch(() =>
              send(webSocket, {
                type: "error",
                code: "internal_error",
                message: "Não foi possível processar o evento da Conversa.",
              }),
            );
          });

          webSocket.on("close", () => clients.delete(webSocket));
          webSocket.on("error", () => clients.delete(webSocket));
        });
      } catch (error) {
        const statusCode = error instanceof AppError ? error.statusCode : 401;
        rejectUpgrade(socket, statusCode, "Não autorizado");
      }
    })();
  };

  httpServer.on("upgrade", handleUpgrade);

  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      const state = clients.get(socket);
      if (!state) continue;

      if (!state.isAlive) {
        socket.terminate();
        clients.delete(socket);
        continue;
      }

      state.isAlive = false;
      socket.ping();
    }
  }, HEARTBEAT_INTERVAL_MS);
  heartbeat.unref();

  let closed = false;
  return {
    path: CONVERSATION_WS_PATH,
    close: async (): Promise<void> => {
      if (closed) return;
      closed = true;

      clearInterval(heartbeat);
      unsubscribeEvents();
      httpServer.off("upgrade", handleUpgrade);

      for (const socket of wss.clients) {
        socket.terminate();
      }

      await new Promise<void>((resolve) => {
        wss.close(() => resolve());
      });
    },
  };
}
