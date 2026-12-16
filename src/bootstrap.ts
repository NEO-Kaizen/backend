import { createServer, type Server as HttpServer } from "node:http";
import { app } from "./app.ts";
import {
  attachConversationWebSocket,
  type ConversationWebSocketServer,
} from "./modules/conversations/conversations.websocket.ts";

/**
 * Bootstrap único do HTTP + WebSocket da Conversa.
 *
 * Produção e testes usam o mesmo caminho: o app Express vira um HTTP server e
 * o servidor WebSocket é anexado no upgrade, para que o seam de teste exercite
 * a borda real de transporte sem mock.
 */
export interface AppServer {
  readonly httpServer: HttpServer;
  readonly conversationWebSocket: ConversationWebSocketServer;
  close(): Promise<void>;
}

export function createAppServer(): AppServer {
  const httpServer = createServer(app);
  const conversationWebSocket = attachConversationWebSocket(httpServer);
  let closed = false;

  return {
    httpServer,
    conversationWebSocket,
    close: async (): Promise<void> => {
      if (closed) return;
      closed = true;

      await conversationWebSocket.close();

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
