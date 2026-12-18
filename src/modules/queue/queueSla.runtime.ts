import type { Express } from "express";
import db from "../../database/conection.ts";
import { agendarPrazo } from "../sla/slaPublication.ts";
import type { SlaQueueWebSocketServer } from "../sla/slaQueueWebSocket.ts";
import { producaoOperacional } from "./queueSla.operational.ts";
import { connectQueueSla } from "./queueSla.service.ts";

export type QueueSlaRuntime = ReturnType<typeof connectQueueSla>;

/**
 * Liga o Motor de SLA ao ciclo da aplicação. A chamada é explícita no boot e o
 * retorno precisa ser encerrado no desligamento; nenhum observador nasce por
 * importação de módulo.
 */
export function startQueueSla(
  app: Express,
  notify: SlaQueueWebSocketServer["notify"],
  options: Readonly<{ produce?: boolean; publication?: "avaliacoes" | "correntes" }> = {},
): QueueSlaRuntime {
  const producao = producaoOperacional(db);
  return connectQueueSla(app, {
    produce: options.produce ?? true,
    publication: options.publication ?? "avaliacoes",
    clock: {
      agora: Date.now,
      agendar: agendarPrazo((error) =>
        console.error("[sla-queue] falha no agendamento operacional", error),
      ),
    },
    notify,
    report: (error) => console.error("[sla-queue] falha na ligação operacional", error),
    intervalMs: 60_000,
    strategies: {
      antecedenciaEmMs: 5 * 60_000,
      prioridades: { atual: 30, seguinte: 20, externa: 10 },
      reconciliar: true,
      recursos: "normal",
    },
    selection: {
      horizonteEmMs: 60 * 60_000,
      janelaDeConsolidacaoEmMs: 0,
      limiteDeEsperaEmMs: 5_000,
    },
    limits: {
      maxConcorrencia: 8,
      tamanhoDoLote: 50,
      intervaloEntreLotesEmMs: 0,
      reservaInterativa: 1,
      esperaMaximaEmMs: 60_000,
      duracaoLeaseEmMs: 60_000,
    },
    worker: "sla-operacional:" + process.pid,
    pages: () => undefined,
    evidence: producao.atestar,
    prepare: (_lease, verified) =>
      producao.preparar({
        solicitacao: verified.solicitacao,
        corte: verified.acionamento.corte,
        requestId: verified.requestId,
      }),
    yieldResources: () => false,
  });
}
