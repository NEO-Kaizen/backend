import type { Knex } from "knex";
import type { NotificationEventType } from "./notificationEvents.ts";

/** Inserção idempotente de Notificações — única fonte do formato da linha. */
export interface NotificationInsert {
  readonly recipientUserId: number;
  readonly eventType: NotificationEventType;
  readonly requestId: string;
  readonly payload: unknown;
  readonly dedupKey: string;
}

export interface InsertedNotification {
  readonly notificationId: string;
  readonly recipientUserId: number;
}

export async function insertNotifications(
  trx: Knex | Knex.Transaction,
  rows: readonly NotificationInsert[],
): Promise<InsertedNotification[]> {
  if (rows.length === 0) return [];

  const inserted = await trx("notifications")
    .insert(
      rows.map((row) => ({
        recipient_user_id: row.recipientUserId,
        event_type: row.eventType,
        request_id: row.requestId,
        payload: row.payload,
        dedup_key: row.dedupKey,
      })),
    )
    .onConflict("dedup_key")
    .ignore()
    .returning<{ notification_id: string; recipient_user_id: number }[]>([
      "notification_id",
      "recipient_user_id",
    ]);

  return inserted.map((row) => ({
    notificationId: row.notification_id,
    recipientUserId: Number(row.recipient_user_id),
  }));
}
