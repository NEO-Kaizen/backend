import type { IncomingMessage, Server as HttpServer } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";
import Config from "../../configs.ts";
import type { NamedPermissionActor } from "../../shared/access/permissionActor.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { authenticateSessionToken } from "../auth/sessionAuth.ts";
import { resolveSessionPermissions } from "../auth/permissionResolution.ts";
import * as repository from "./conversations.repository.ts";
import { conversationTypingKind, canReadConversation } from "./conversations.service.ts";
import {
  conversationSocketClientMessageSchema,
  type ConversationSocketClientMessage,
} from "./conversations.schema.ts";
import { onConversationEvent, type ConversationEvent } from "./conversations.events.ts";

export const CONVERSATION_WS_PATH = "/ws/conversation";

interface SocketClientState {
  readonly actor: NamedPermissionActor;
  readonly subscriptions: Set<string>;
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
 * `subscribe` resolve a solicitação e aplica a autorização de leitura da
 * Conversa (`conversation:read` sob custódia ou a posse de `request:track`).
 * O gateway é só transporte: Mensagens e estados chegam pelo mesmo service e
 * são publicados depois do commit; “digitando” é efêmero e não toca o banco.
 */
export function attachConversationWebSocket(httpServer: HttpServer): ConversationWebSocketServer {
  const wss = new WebSocketServer({ noServer: true });
  const clients = new Map<WebSocket, SocketClientState>();

  const broadcastEvent = (event: ConversationEvent): void => {
    const payload = JSON.stringify(event);

    for (const [socket, state] of clients) {
      if (socket.readyState !== WebSocket.OPEN) continue;
      if (!state.subscriptions.has(event.protocol)) continue;

      socket.send(payload);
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

      socket.send(payload);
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
    const context = await repository.findConversationContext(message.protocol);

    // Anti-enumeração: solicitação inexistente e solicitação fora da custódia
    // devolvem o mesmo erro e não assinam a sala.
    if (!context || !canReadConversation(context, state.actor)) {
      send(socket, {
        type: "error",
        code: "request_not_found",
        message: "Solicitação não encontrada",
      });
      return;
    }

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

        wss.handleUpgrade(request, socket, head, (webSocket) => {
          const clientState: SocketClientState = { actor, subscriptions: new Set() };
          clients.set(webSocket, clientState);

          webSocket.on("message", (raw) => {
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

  let closed = false;
  return {
    path: CONVERSATION_WS_PATH,
    close: async (): Promise<void> => {
      if (closed) return;
      closed = true;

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
