import type { Knex } from "knex";
import { AppError } from "../errors/AppError.ts";
import { notificationEventSchema, type NotificationEvent } from "./notificationEvents.ts";
import type { NotificationChannel, NotificationToDeliver } from "./notificationChannel.ts";
import { inAppNotificationChannel } from "./inAppNotificationChannel.ts";
import { emailNotificationChannel } from "./emailNotificationChannel.ts";

// O canal de e-mail (RF31) consome os mesmos Eventos e audiências. A gravação
// da operação durável acontece dentro desta transação; o envio é pós-commit.
const channels: readonly NotificationChannel[] = [
  inAppNotificationChannel,
  emailNotificationChannel,
];

export interface CommittedNotification {
  notificationId: string;
  recipientUserId: number;
}

/**
 * Seam transacional de emissão, no molde de `recordAudit`.
 *
 * A Notificação é gravada na MESMA transação do evento de negócio: se o
 * evento falhar, nada é gravado; se a emissão falhar, o evento também sofre
 * rollback. O aviso pós-commit é responsabilidade de
 * `publishCommittedNotifications`.
 *
 * Regras transversais da matriz de audiência:
 * - o ator nunca recebe Notificação da própria ação;
 * - cada destinatário recebe no máximo uma Notificação por Evento
 *   (`dedup_key` = evento + destinatário);
 * - o Evento é validado pelo schema antes de qualquer gravação;
 * - canais entregam em lote, evitando N+1 de consultas/inserts.
 */
export async function emitNotification(
  trx: Knex.Transaction,
  event: NotificationEvent,
): Promise<CommittedNotification[]> {
  const parsed = notificationEventSchema.safeParse(event);

  if (!parsed.success) {
    throw new AppError("Evento de notificação inválido.", 500);
  }

  const data = parsed.data;
  const recipients = [...new Set(data.recipientUserIds)].filter(
    (userId) => userId !== data.actorUserId,
  );

  const notifications: NotificationToDeliver[] = recipients.map((recipientUserId) => ({
    recipientUserId,
    eventType: data.type,
    eventKey: data.eventKey,
    requestId: data.requestId,
    payload: data.payload,
    dedupKey: `${data.eventKey}:${recipientUserId}`,
  }));

  const committed: CommittedNotification[] = [];
  for (const channel of channels) {
    committed.push(...(await channel.deliverBatch(trx, notifications)));
  }

  return committed;
}
