import type { Knex } from "knex";
import type {
  NotificationChannel,
  NotificationDelivery,
  NotificationToDeliver,
} from "./notificationChannel.ts";
import {
  assertAllowlistedPayload,
  enqueueEmailOperation,
  resolveRecipientEmail,
} from "./emailOperationPort.ts";

/**
 * Canal de e-mail do RF31: consome os mesmos Eventos e a mesma Matriz de
 * audiência do canal in-app. Dentro da transação ele grava a Operação durável —
 * nenhum SMTP é chamado aqui. A persistência vem da porta registrada pelo módulo
 * de Conectores, mantendo `src/shared/` livre de dependência de domínio.
 */

/** `dedupKey` do in-app é `<eventKey>:<userId>`; o evento é o prefixo. */
function eventKeyFromDedupKey(dedupKey: string): string {
  const separator = dedupKey.lastIndexOf(":");
  return separator > 0 ? dedupKey.slice(0, separator) : dedupKey;
}

export const emailNotificationChannel: NotificationChannel = {
  name: "email",

  async deliver(
    trx: Knex.Transaction,
    notification: NotificationToDeliver,
  ): Promise<NotificationDelivery | null> {
    const payload = assertAllowlistedPayload(notification.payload);
    const email = await resolveRecipientEmail(trx, notification.recipientUserId);
    if (!email) return null;

    await enqueueEmailOperation(trx, {
      eventType: notification.eventType,
      eventKey: eventKeyFromDedupKey(notification.dedupKey),
      dedupKey: notification.dedupKey,
      recipientEmail: email,
      recipientUserId: notification.recipientUserId,
      requestId: notification.requestId,
      payload,
    });

    // O id devolvido ao emissor alimenta apenas o SSE in-app. Esta entrega não
    // é Notificação in-app, por isso não entra em `CommittedNotification`.
    return null;
  },
};
