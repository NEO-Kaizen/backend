import type { Knex } from "knex";
import type { NotificationEventType, NotificationPayload } from "./notificationEvents.ts";

export interface NotificationToDeliver {
  recipientUserId: number;
  eventType: NotificationEventType;
  /** Chave do evento de negócio — viajada no contrato, não extraída da dedup key. */
  eventKey: string;
  requestId: string;
  payload: NotificationPayload;
  dedupKey: string;
}

export interface NotificationDelivery {
  notificationId: string;
  recipientUserId: number;
}

/**
 * Canal de entrega de Notificação. A entrega é em lote: uma consulta/insert
 * agrupado por varredura, em vez de N+1 por destinatário (§6.2).
 */
export interface NotificationChannel {
  readonly name: string;
  deliverBatch(
    trx: Knex.Transaction,
    notifications: readonly NotificationToDeliver[],
  ): Promise<NotificationDelivery[]>;
}
