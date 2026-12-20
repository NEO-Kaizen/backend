import type { Knex } from "knex";
import type {
  NotificationChannel,
  NotificationDelivery,
  NotificationToDeliver,
} from "./notificationChannel.ts";

interface InsertedNotificationRow {
  notification_id: string;
  recipient_user_id: number;
}

/**
 * Canal in-app: a entrega é a própria gravação da Notificação na transação do
 * evento. `onConflict(...).ignore()` torna a emissão idempotente pela
 * `dedup_key`; a linha já existente não é reenviada.
 */
export const inAppNotificationChannel: NotificationChannel = {
  name: "in_app",

  async deliverBatch(
    trx: Knex.Transaction,
    notifications: readonly NotificationToDeliver[],
  ): Promise<NotificationDelivery[]> {
    if (notifications.length === 0) return [];

    const rows = await trx("notifications")
      .insert(
        notifications.map((notification) => ({
          recipient_user_id: notification.recipientUserId,
          event_type: notification.eventType,
          request_id: notification.requestId,
          payload: notification.payload,
          dedup_key: notification.dedupKey,
        })),
      )
      .onConflict("dedup_key")
      .ignore()
      .returning<InsertedNotificationRow[]>(["notification_id", "recipient_user_id"]);

    return rows.map((row) => ({
      notificationId: row.notification_id,
      recipientUserId: Number(row.recipient_user_id),
    }));
  },
};
