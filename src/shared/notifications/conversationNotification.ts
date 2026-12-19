import type { Knex } from "knex";
import { ANONYMOUS_AUTHOR_ID } from "../access/publicIdentity.ts";
import { emitNotification, type CommittedNotification } from "./emitNotification.ts";
import { anonymousEmailDedupKey, enqueueAnonymousRequesterEmail } from "./emailOperationPort.ts";
import type {
  NotificationEvent,
  NotificationEventBase,
  RequestPointer,
} from "./notificationEvents.ts";

/** Identidade mínima do ator da Conversa exposta no Payload ponteiro. */
export interface ConversationNotificationActor {
  /** Nulo no envio do Solicitante anônimo, sem conta. */
  readonly id: number | null;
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
  /** E-mail declarado do Solicitante anônimo, apenas para eventos públicos (RF31). */
  readonly anonymousRequesterEmail?: string | null;
}

export interface ConversationResponseNotificationInput extends ConversationNotificationBase {
  readonly unlocked: boolean;
}

interface ConversationPayloadActor {
  id: string;
  name: string;
  kind: "requester" | "responsible";
}

type MessageEventBase = Omit<NotificationEventBase, "actorUserId"> & {
  actorUserId: number | null;
};

type EventBuilder = (
  base: NotificationEventBase,
  requestPointer: RequestPointer,
  actor: ConversationPayloadActor,
) => NotificationEvent;

type MessageEventBuilder = (
  base: MessageEventBase,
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
} satisfies Record<ConversationMessageNotificationInput["eventType"], MessageEventBuilder>;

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
    id: actor.id === null ? ANONYMOUS_AUTHOR_ID : String(actor.id),
    name: actor.name,
    kind: actor.kind,
  };
}

function recipientsOf(input: ConversationNotificationBase): number[] {
  return [...new Set(input.recipientUserIds)];
}

function baseFields(
  input: ConversationNotificationBase,
  eventKey: string,
): Omit<NotificationEventBase, "actorUserId"> {
  return {
    eventKey,
    requestId: input.requestId,
    recipientUserIds: recipientsOf(input),
  };
}

function eventBase(input: ConversationNotificationBase, eventKey: string): NotificationEventBase {
  if (input.actor.id === null) {
    throw new Error("Notificação de resposta exige ator autenticado.");
  }

  return { ...baseFields(input, eventKey), actorUserId: input.actor.id };
}

function messageEventBase(input: ConversationNotificationBase, eventKey: string): MessageEventBase {
  return { ...baseFields(input, eventKey), actorUserId: input.actor.id };
}

/**
 * Emite o Evento de Mensagem da Conversa na mesma transação da criação.
 *
 * O Payload é um ponteiro (protocolo, título, tipo e autor) e nunca contém o
 * texto da Mensagem. O emissor remove o ator; lista de destinatários vazia não
 * grava Notificação in-app.
 */
export async function emitConversationMessageNotification(
  trx: Knex.Transaction,
  input: ConversationMessageNotificationInput,
): Promise<CommittedNotification[]> {
  const eventKey = `conversation_message.create:${input.auditId}`;
  const base = messageEventBase(input, eventKey);

  // RF31: a Mensagem do Responsável é um evento público destinado ao
  // Solicitante. Sem conta, o e-mail declarado é o único canal possível; o
  // Payload continua sendo ponteiro (nunca o texto da Mensagem).
  if (
    input.eventType === "conversation_message_from_responsible" &&
    input.anonymousRequesterEmail
  ) {
    const event = MESSAGE_EVENT_BUILDERS[input.eventType](
      base,
      input.requestPointer,
      actorPayload(input.actor),
    );
    await enqueueAnonymousRequesterEmail(trx, {
      eventType: event.type,
      eventKey,
      dedupKey: anonymousEmailDedupKey(eventKey),
      recipientEmail: input.anonymousRequesterEmail,
      requestId: input.requestId,
      payload: event.payload,
    });
  }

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
