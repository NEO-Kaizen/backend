import { createServer, type Server as HttpServer } from "node:http";
import { app } from "./app.ts";
import Config from "./configs.ts";
import { startQueueSla, type QueueSlaRuntime } from "./modules/queue/queueSla.runtime.ts";
import {
  attachConversationWebSocket,
  type ConversationWebSocketServer,
} from "./modules/conversations/conversations.websocket.ts";
import {
  attachSlaQueueWebSocket,
  type SlaQueueWebSocketServer,
} from "./modules/sla/slaQueueWebSocket.ts";
import { createWebSocketUpgradeRouter } from "./shared/transport/websocket.ts";

/**
 * Bootstrap único do HTTP + WebSockets do processo.
 *
 * Produção e testes usam o mesmo caminho: o app Express vira um HTTP server e
 * cada borda WebSocket registra o seu caminho no roteador de upgrade. Assim a
 * Conversa e a fila de SLA coexistem no mesmo servidor, sem um transporte
 * derrubar o outro.
 */
export interface AppServer {
  readonly httpServer: HttpServer;
  readonly conversationWebSocket: ConversationWebSocketServer;
  readonly slaQueueWebSocket: SlaQueueWebSocketServer;
  readonly slaOperational?: QueueSlaRuntime;
  close(): Promise<void>;
}

export function createAppServer(): AppServer {
  const httpServer = createServer(app);
  const upgradeRouter = createWebSocketUpgradeRouter(httpServer);
  const conversationWebSocket = attachConversationWebSocket(upgradeRouter);
  const slaQueueWebSocket = attachSlaQueueWebSocket(upgradeRouter);
  // Ativação controlada: o Motor só entra no ciclo quando o ambiente habilita.
  const slaOperational = Config.SLA_OPERATIONAL_ENABLED
    ? startQueueSla(app, slaQueueWebSocket.notify)
    : undefined;
  let closed = false;

  return {
    httpServer,
    conversationWebSocket,
    slaQueueWebSocket,
    ...(slaOperational ? { slaOperational } : {}),
    close: async (): Promise<void> => {
      if (closed) return;
      closed = true;

      slaOperational?.close();
      await conversationWebSocket.close();
      await slaQueueWebSocket.close();
      upgradeRouter.close();

      if (!httpServer.listening) return;

      httpServer.closeIdleConnections();
      httpServer.closeAllConnections();
      await new Promise<void>((resolve, reject) => {
        httpServer.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
}

/** Sobe o bootstrap em uma porta e host explícitos (0 = porta efêmera). */
export async function listenAppServer(port: number, host?: string): Promise<AppServer> {
  const appServer = createAppServer();

  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error): void => reject(error);
    appServer.httpServer.once("error", onError);
    appServer.httpServer.listen(port, host, () => {
      appServer.httpServer.off("error", onError);
      resolve();
    });
  });

  return appServer;
}
