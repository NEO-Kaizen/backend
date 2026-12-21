import type { Knex } from "knex";
import type {
  NotificationChannel,
  NotificationDelivery,
  NotificationToDeliver,
} from "./notificationChannel.ts";
import { insertNotifications } from "../../modules/notifications/notifications.repository.ts";

/**
 * Canal in-app: a entrega é a própria gravação da Notificação na transação do
 * evento. `dedup_key` garante idempotência e a linha existente não é reenviada.
 */
export const inAppNotificationChannel: NotificationChannel = {
  async deliverBatch(
    trx: Knex.Transaction,
    notifications: readonly NotificationToDeliver[],
  ): Promise<NotificationDelivery[]> {
    return insertNotifications(
      trx,
      notifications.map((notification) => ({
        recipientUserId: notification.recipientUserId,
        eventType: notification.eventType,
        requestId: notification.requestId,
        payload: notification.payload,
        dedupKey: notification.dedupKey,
      })),
    );
  },
};
