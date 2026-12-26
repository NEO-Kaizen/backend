import { z } from "zod";

/** Transporte dedicado da fila RF01; não substitui o WebSocket da Conversa. */
export const SLA_QUEUE_WS_PATH = "/ws/sla-queue";
/** Subprotocolo negociado no upgrade e versão do contrato das mensagens. */
export const SLA_QUEUE_WS_PROTOCOL = "sla-queue.v1";
export const SLA_QUEUE_CONTRACT_VERSION = 1 as const;

export type SlaQueueErrorCode =
  "mensagem_invalida" | "sessao_encerrada" | "acesso_revogado" | "interno";

export interface SlaQueuePendingSummary {
  readonly janelas: number;
  readonly solicitacoesDistintas: number;
  readonly protocolos: readonly string[];
}

/**
 * Contrato servidor→cliente `sla-queue.v1`.
 *
 * `janela` representa uma Comunicação Consolidada já produzida pela janela de
 * 60 s existente. `protocolos` é o recorte autorizado no momento da entrega e
 * `pendentes` é a união das janelas ainda não confirmadas por este
 * destinatário — a contagem é de solicitações distintas, nunca a soma das
 * janelas.
 */
export type SlaQueueServerMessage =
  | {
      readonly v: 1;
      readonly tipo: "pronto";
      readonly custodia: "all" | "assigned";
      readonly pendentes: SlaQueuePendingSummary;
    }
  | {
      readonly v: 1;
      readonly tipo: "janela";
      readonly janelaId: string;
      readonly inicio: number;
      readonly fim: number;
      readonly protocolos: readonly string[];
      readonly solicitacoesDistintas: number;
      readonly impacto: readonly ("composicao" | "ordenacao" | "filtragem")[];
      readonly global: boolean;
      readonly pendentes: SlaQueuePendingSummary;
    }
  | {
      readonly v: 1;
      readonly tipo: "confirmacao";
      readonly janelaId: string;
      readonly efetivada: boolean;
      readonly pendentes: SlaQueuePendingSummary;
    }
  | {
      readonly v: 1;
      readonly tipo: "estado";
      readonly pendentes: SlaQueuePendingSummary;
    }
  | {
      readonly v: 1;
      readonly tipo: "erro";
      readonly codigo: SlaQueueErrorCode;
      readonly mensagem: string;
    };

export const slaQueueClientMessageSchema = z.discriminatedUnion("tipo", [
  z
    .object({
      v: z.literal(1),
      tipo: z.literal("confirmacao"),
      janelaId: z
        .string()
        .regex(/^[a-f0-9]{64}$/, "janelaId deve ser o recibo de uma janela entregue."),
    })
    .strict(),
  z.object({ v: z.literal(1), tipo: z.literal("retomada") }).strict(),
]);

export type SlaQueueClientMessage = z.infer<typeof slaQueueClientMessageSchema>;
