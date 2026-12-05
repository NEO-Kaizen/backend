import type { Knex } from "knex";
import { emitNotification, type CommittedNotification } from "./emitNotification.ts";
import type { RequestPointer } from "./notificationEvents.ts";

/** Identidade mínima do ator da Conversa exposta no Payload ponteiro. */
export interface ConversationNotificationActor {
  readonly id: number;
  readonly name: string;
  readonly kind: "requester" | "responsible";
}

interface ConversationNotificationBase {
  /** `audit_id` do evento de negócio; junto do prefixo forma a `eventKey`. */
  readonly auditId: string;
  readonly requestId: string;
  readonly requestPointer: RequestPointer;
  readonly actor: ConversationNotificationActor;
  /** Destinatários resolvidos pelo service; o emissor remove o ator. */
  readonly recipientUserIds: readonly number[];
}

export interface ConversationMessageNotificationInput extends ConversationNotificationBase {
  readonly eventType:
    "conversation_message_from_responsible" | "conversation_message_from_requester";
}

export interface ConversationResponseNotificationInput extends ConversationNotificationBase {
  readonly unlocked: boolean;
}

function actorPayload(actor: ConversationNotificationActor): {
  id: string;
  name: string;
  kind: "requester" | "responsible";
} {
  return {
    id: String(actor.id),
    name: actor.name,
    kind: actor.kind,
  };
}

function recipientsOf(input: ConversationNotificationBase): number[] {
  return [...new Set(input.recipientUserIds)];
}

/**
 * Emite o Evento de Mensagem da Conversa na mesma transação da criação.
 *
 * O Payload é um ponteiro (protocolo, título, tipo e autor) e nunca contém o
 * texto da Mensagem. O emissor remove o ator; lista vazia (por exemplo,
 * Solicitante anônimo) não grava Notificação in-app.
 */
export async function emitConversationMessageNotification(
  trx: Knex.Transaction,
  input: ConversationMessageNotificationInput,
): Promise<CommittedNotification[]> {
  const recipientUserIds = recipientsOf(input);
  if (recipientUserIds.length === 0) return [];

  if (input.eventType === "conversation_message_from_responsible") {
    return emitNotification(trx, {
      type: "conversation_message_from_responsible",
      eventKey: `conversation_message.create:${input.auditId}`,
      requestId: input.requestId,
      actorUserId: input.actor.id,
      recipientUserIds,
      payload: {
        type: "conversation_message_from_responsible",
        ...input.requestPointer,
        actor: actorPayload(input.actor),
      },
    });
  }

  return emitNotification(trx, {
    type: "conversation_message_from_requester",
    eventKey: `conversation_message.create:${input.auditId}`,
    requestId: input.requestId,
    actorUserId: input.actor.id,
    recipientUserIds,
    payload: {
      type: "conversation_message_from_requester",
      ...input.requestPointer,
      actor: actorPayload(input.actor),
    },
  });
}

/** Emite o Evento de liberação/bloqueio da resposta na mesma transação do gate. */
export async function emitConversationResponseNotification(
  trx: Knex.Transaction,
  input: ConversationResponseNotificationInput,
): Promise<CommittedNotification[]> {
  const recipientUserIds = recipientsOf(input);
  if (recipientUserIds.length === 0) return [];

  if (input.unlocked) {
    return emitNotification(trx, {
      type: "conversation_unlocked",
      eventKey: `conversation.unlock:${input.auditId}`,
      requestId: input.requestId,
      actorUserId: input.actor.id,
      recipientUserIds,
      payload: {
        type: "conversation_unlocked",
        ...input.requestPointer,
        actor: actorPayload(input.actor),
      },
    });
  }

  return emitNotification(trx, {
    type: "conversation_locked",
    eventKey: `conversation.lock:${input.auditId}`,
    requestId: input.requestId,
    actorUserId: input.actor.id,
    recipientUserIds,
    payload: {
      type: "conversation_locked",
      ...input.requestPointer,
      actor: actorPayload(input.actor),
    },
  });
}
