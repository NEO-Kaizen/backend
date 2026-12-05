import type { Knex } from "knex";
import { emitNotification, type CommittedNotification } from "./emitNotification.ts";
import type {
  NotificationEvent,
  NotificationEventBase,
  RequestPointer,
} from "./notificationEvents.ts";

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

interface ConversationPayloadActor {
  id: string;
  name: string;
  kind: "requester" | "responsible";
}

type EventBuilder = (
  base: NotificationEventBase,
  requestPointer: RequestPointer,
  actor: ConversationPayloadActor,
) => NotificationEvent;

const MESSAGE_EVENT_BUILDERS = {
  conversation_message_from_responsible: (base, requestPointer, actor) => ({
    ...base,
    type: "conversation_message_from_responsible",
    payload: {
      type: "conversation_message_from_responsible",
      ...requestPointer,
      actor,
    },
  }),
  conversation_message_from_requester: (base, requestPointer, actor) => ({
    ...base,
    type: "conversation_message_from_requester",
    payload: {
      type: "conversation_message_from_requester",
      ...requestPointer,
      actor,
    },
  }),
} satisfies Record<ConversationMessageNotificationInput["eventType"], EventBuilder>;

const RESPONSE_EVENT_BUILDERS = {
  unlock: (base, requestPointer, actor) => ({
    ...base,
    type: "conversation_unlocked",
    payload: { type: "conversation_unlocked", ...requestPointer, actor },
  }),
  lock: (base, requestPointer, actor) => ({
    ...base,
    type: "conversation_locked",
    payload: { type: "conversation_locked", ...requestPointer, actor },
  }),
} satisfies Record<"unlock" | "lock", EventBuilder>;

function actorPayload(actor: ConversationNotificationActor): ConversationPayloadActor {
  return {
    id: String(actor.id),
    name: actor.name,
    kind: actor.kind,
  };
}

function recipientsOf(input: ConversationNotificationBase): number[] {
  return [...new Set(input.recipientUserIds)];
}

function eventBase(input: ConversationNotificationBase, eventKey: string): NotificationEventBase {
  return {
    eventKey,
    requestId: input.requestId,
    actorUserId: input.actor.id,
    recipientUserIds: recipientsOf(input),
  };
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
  const base = eventBase(input, `conversation_message.create:${input.auditId}`);
  if (base.recipientUserIds.length === 0) return [];

  return emitNotification(
    trx,
    MESSAGE_EVENT_BUILDERS[input.eventType](base, input.requestPointer, actorPayload(input.actor)),
  );
}

/** Emite o Evento de liberação/bloqueio da resposta na mesma transação do gate. */
export async function emitConversationResponseNotification(
  trx: Knex.Transaction,
  input: ConversationResponseNotificationInput,
): Promise<CommittedNotification[]> {
  const action = input.unlocked ? "unlock" : "lock";
  const base = eventBase(input, `conversation.${action}:${input.auditId}`);
  if (base.recipientUserIds.length === 0) return [];

  return emitNotification(
    trx,
    RESPONSE_EVENT_BUILDERS[action](base, input.requestPointer, actorPayload(input.actor)),
  );
}
