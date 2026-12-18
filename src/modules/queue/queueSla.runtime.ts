import type { Express } from "express";
import db from "../../database/conection.ts";
import { agendarPrazo } from "../sla/slaPublication.ts";
import type { SlaQueueWebSocketServer } from "../sla/slaQueueWebSocket.ts";
import { producaoOperacional } from "./queueSla.operational.ts";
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
  const producao = producaoOperacional(db);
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
      horizonteEmMs: 60 * 60_000,
      janelaDeConsolidacaoEmMs: 0,
      limiteDeEsperaEmMs: 5_000,
    },
    evidence: producao.atestar,
  });
}
