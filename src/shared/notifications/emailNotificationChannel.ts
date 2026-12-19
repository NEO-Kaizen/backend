import type { Knex } from "knex";
import { AppError } from "../errors/AppError.ts";
import {
  getConnectorConfig,
  insertOperation,
} from "../../modules/connectors/connectors.repository.ts";
import type {
  NotificationChannel,
  NotificationDelivery,
  NotificationToDeliver,
} from "./notificationChannel.ts";
import { notificationPayloadSchema, type NotificationPayload } from "./notificationEvents.ts";

/**
 * Canal de e-mail do RF31: consome os mesmos Eventos e a mesma Matriz de
 * audiência do canal in-app. Dentro da transação ele apenas grava a operação
 * durável — nenhum I/O externo acontece aqui (ADR 0019).
 */

export interface EmailOperationInput {
  readonly eventType: string;
  readonly eventKey: string;
  readonly dedupKey: string;
  readonly recipientEmail: string;
  readonly recipientUserId: number | null;
  readonly requestId: string;
  readonly payload: NotificationPayload;
}

export async function enqueueEmailOperation(
  trx: Knex.Transaction,
  input: EmailOperationInput,
): Promise<string | null> {
  const config = await getConnectorConfig(trx);

  // Conector inativo/não configurado não cria operação: evita rajada de e-mails
  // antigos no dia da ativação (épico RF31).
  if (!config?.is_active) return null;

  return insertOperation(trx, {
    eventType: input.eventType,
    eventKey: input.eventKey,
    dedupKey: `email:${input.dedupKey}`,
    recipientEmail: input.recipientEmail,
    recipientUserId: input.recipientUserId,
    requestId: input.requestId,
    protocol: "protocol" in input.payload ? input.payload.protocol : null,
    payload: input.payload,
  });
}

async function recipientEmailOf(trx: Knex.Transaction, userId: number): Promise<string | null> {
  const row = await trx("users")
    .where({ user_id: userId })
    .first<{ email: string | null }>("email");
  return row?.email ?? null;
}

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
    const parsed = notificationPayloadSchema.safeParse(notification.payload);
    if (!parsed.success) {
      throw new AppError("Payload de e-mail fora da allowlist.", 500);
    }

    const email = await recipientEmailOf(trx, notification.recipientUserId);
    if (!email) return null;

    await enqueueEmailOperation(trx, {
      eventType: notification.eventType,
      eventKey: eventKeyFromDedupKey(notification.dedupKey),
      dedupKey: notification.dedupKey,
      recipientEmail: email,
      recipientUserId: notification.recipientUserId,
      requestId: notification.requestId,
      payload: parsed.data,
    });

    // O id devolvido ao emissor alimenta apenas o SSE in-app. Esta entrega não
    // é Notificação in-app, por isso não entra em `CommittedNotification`.
    return null;
  },
};

/**
 * Extensão de audiência do RF31: o Solicitante anônimo recebe por e-mail, no
 * endereço declarado, os Eventos públicos que iriam ao Solicitante autenticado.
 * O Payload continua sendo a Allowlist — nunca texto de Mensagem, nota interna,
 * Status interno/restrito ou campos de triagem.
 */
export async function enqueueAnonymousRequesterEmail(
  trx: Knex.Transaction,
  input: Omit<EmailOperationInput, "recipientEmail" | "recipientUserId"> & {
    readonly recipientEmail: string | null | undefined;
  },
): Promise<string | null> {
  // O e-mail declarado já vem no contexto da Solicitação: nenhuma consulta
  // extra dentro da transação e nenhum dado cru vem do cliente.
  if (!input.recipientEmail) return null;

  return enqueueEmailOperation(trx, {
    eventType: input.eventType,
    eventKey: input.eventKey,
    dedupKey: input.dedupKey,
    requestId: input.requestId,
    payload: input.payload,
    recipientEmail: input.recipientEmail,
    recipientUserId: null,
  });
}
