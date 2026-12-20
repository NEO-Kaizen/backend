import type { Knex } from "knex";
import type {
  NotificationChannel,
  NotificationDelivery,
  NotificationToDeliver,
} from "./notificationChannel.ts";
import {
  assertAllowlistedPayload,
  enqueueEmailOperations,
  resolveRecipientEmails,
} from "./emailOperationPort.ts";

/**
 * Canal de e-mail do RF31: consome os mesmos Eventos e a mesma Matriz de
 * audiência do canal in-app. Dentro da transação ele grava as Operações duráveis
 * em lote — nenhum SMTP é chamado aqui. A persistência vem da porta registrada
 * pelo módulo de Conectores, mantendo `src/shared/` livre de dependência de
 * domínio.
 */
export const emailNotificationChannel: NotificationChannel = {
  name: "email",

  async deliverBatch(
    trx: Knex.Transaction,
    notifications: readonly NotificationToDeliver[],
  ): Promise<NotificationDelivery[]> {
    const payloads = notifications.map((notification) => ({
      notification,
      payload: assertAllowlistedPayload(notification.payload),
    }));

    const emails = await resolveRecipientEmails(
      trx,
      payloads.map((item) => item.notification.recipientUserId),
    );

    await enqueueEmailOperations(
      trx,
      payloads.flatMap(({ notification, payload }) => {
        const recipientEmail = emails.get(notification.recipientUserId);
        if (!recipientEmail) return [];
        return [
          {
            eventType: notification.eventType,
            eventKey: notification.eventKey,
            dedupKey: notification.dedupKey,
            recipientEmail,
            recipientUserId: notification.recipientUserId,
            requestId: notification.requestId,
            payload,
          },
        ];
      }),
    );

    // O id devolvido ao emissor alimenta apenas o SSE in-app. Esta entrega não
    // é Notificação in-app, por isso não entra em `CommittedNotification`.
    return [];
  },
};
