import { createServer, type Server as HttpServer } from "node:http";
import { app } from "./app.ts";
import Config from "./configs.ts";
import db from "./database/conection.ts";
import { startQueueSla, type QueueSlaRuntime } from "./modules/queue/queueSla.runtime.ts";
import {
  startCurrentProducer,
  type CurrentProducerRuntime,
} from "./modules/sla/slaCurrentRuntime.ts";
import { agendarPrazo } from "./modules/sla/slaPublication.ts";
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
  readonly slaCurrentProducer?: CurrentProducerRuntime;
  close(): Promise<void>;
}

export function createAppServer(): AppServer {
  const httpServer = createServer(app);
  const upgradeRouter = createWebSocketUpgradeRouter(httpServer);
  const conversationWebSocket = attachConversationWebSocket(upgradeRouter);
  const slaQueueWebSocket = attachSlaQueueWebSocket(upgradeRouter);
  // Ativação controlada: o Motor só entra no ciclo quando o ambiente habilita.
  // Com o produtor corrente habilitado, a fila mantém apenas observadores e a
  // publicação do resultado corrente; o worker anterior não produz avaliações.
  const currentEnabled = Config.SLA_CURRENT_PRODUCER_ENABLED;
  const slaOperational =
    Config.SLA_OPERATIONAL_ENABLED || currentEnabled
      ? startQueueSla(app, slaQueueWebSocket.notify, {
          produce: !currentEnabled,
          publication: currentEnabled ? "correntes" : "avaliacoes",
        })
      : undefined;
  const slaCurrentProducer = currentEnabled
    ? startCurrentProducer(db, {
        now: Date.now,
        agendar: agendarPrazo((error) =>
          console.error("[sla-current] falha no agendamento operacional", error),
        ),
        intervalMs: Config.SLA_CURRENT_PRODUCER_INTERVAL_MS,
        limit: Config.SLA_CURRENT_PRODUCER_BATCH_LIMIT,
        verificationIntervalMs: Config.SLA_CURRENT_PRODUCER_VERIFICATION_INTERVAL_MS,
        failureBaseMs: Config.SLA_CURRENT_PRODUCER_FAILURE_BASE_MS,
        failureMaxMs: Config.SLA_CURRENT_PRODUCER_FAILURE_MAX_MS,
        validityPolicy: {
          baseTtlMs: Config.SLA_CURRENT_PRODUCER_RESULT_TTL_MS,
          indeterminateTtlMs: Config.SLA_CURRENT_PRODUCER_INDETERMINATE_TTL_MS,
        },
        report: (error) => console.error("[sla-current] falha no lote corrente", error),
        onBatch: async () => {
          await slaOperational?.refresh();
        },
      })
    : undefined;
  let closed = false;

  return {
    httpServer,
    conversationWebSocket,
    slaQueueWebSocket,
    ...(slaOperational ? { slaOperational } : {}),
    ...(slaCurrentProducer ? { slaCurrentProducer } : {}),
    close: async (): Promise<void> => {
      if (closed) return;
      closed = true;

      await slaCurrentProducer?.close();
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
