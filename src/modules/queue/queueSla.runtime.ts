import type { Express } from "express";
import { agendarPrazo } from "../sla/slaPublication.ts";
import type { SlaQueueWebSocketServer } from "../sla/slaQueueWebSocket.ts";
import { connectQueueSla, type QueueSlaRuntime } from "./queueSla.service.ts";

export type { QueueSlaRuntime };

/**
 * Liga a publicação da fila ao ciclo da aplicação. O produtor corrente é
 * iniciado separadamente e é a única autoridade de avaliação.
 */
export function startQueueSla(
  app: Express,
  notify: SlaQueueWebSocketServer["notify"],
): QueueSlaRuntime {
  return connectQueueSla(app, {
    clock: {
      agora: Date.now,
      agendar: agendarPrazo((error) =>
        console.error("[sla-queue] falha no agendamento operacional", error),
      ),
    },
    notify,
    report: (error) => console.error("[sla-queue] falha na ligação operacional", error),
    intervalMs: 60_000,
    selection: {
      janelaDeConsolidacaoEmMs: 0,
      limiteDeEsperaEmMs: 5_000,
    },
  });
}
