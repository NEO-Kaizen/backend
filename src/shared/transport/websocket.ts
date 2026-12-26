import type { IncomingMessage, Server as HttpServer } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket } from "ws";

/**
 * Roteamento único de upgrades WebSocket do processo HTTP.
 *
 * Cada borda registra o seu caminho; o caminho desconhecido continua
 * respondendo `404` como antes. O listener é instalado uma vez por servidor
 * HTTP, o que permite a coexistência de sockets independentes (Conversa, fila
 * de SLA) sem que um derrube o upgrade do outro.
 */
export type WebSocketUpgradeHandler = (
  request: IncomingMessage,
  socket: Duplex,
  head: Buffer,
) => void;

export interface WebSocketUpgradeRouter {
  /** Registra um caminho e devolve a função que remove o registro. */
  register(path: string, handler: WebSocketUpgradeHandler): () => void;
  close(): void;
}

export function rejectUpgrade(socket: Duplex, statusCode: number, message: string): void {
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

export function createWebSocketUpgradeRouter(httpServer: HttpServer): WebSocketUpgradeRouter {
  const handlers = new Map<string, WebSocketUpgradeHandler>();

  const onUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer): void => {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    const handler = handlers.get(pathname);

    if (!handler) {
      rejectUpgrade(socket, 404, "Not Found");
      return;
    }

    handler(request, socket, head);
  };

  httpServer.on("upgrade", onUpgrade);

  return {
    register(path, handler) {
      if (!path.startsWith("/")) {
        throw new Error("O caminho do upgrade WebSocket deve começar com '/'.");
      }
      if (handlers.has(path)) {
        throw new Error(`Upgrade WebSocket já registrado para ${path}.`);
      }

      handlers.set(path, handler);

      return () => {
        if (handlers.get(path) === handler) handlers.delete(path);
      };
    },
    close() {
      httpServer.off("upgrade", onUpgrade);
      handlers.clear();
    },
  };
}

/** Lê um cookie do cabeçalho do upgrade, sem depender do parser HTTP do Express. */
export function readCookie(header: string | undefined, name: string): string | null {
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

/**
 * Navegadores sempre enviam `Origin`; clientes fora do navegador podem omitir.
 * Quando presente, precisa estar na mesma allowlist do CORS (defesa CSWSH).
 */
export function isAllowedOrigin(
  origin: string | undefined,
  allowedOrigins: readonly string[],
): boolean {
  if (origin === undefined) return true;
  return allowedOrigins.includes(origin);
}

export function sendJson(socket: WebSocket, payload: unknown): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}
