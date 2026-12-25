import type { Knex } from "knex";
import { AppError } from "../errors/AppError.ts";
import {
  NOTIFICATION_EVENT_TYPES,
  notificationPayloadSchema,
  type NotificationEventType,
  type NotificationPayload,
} from "./notificationEvents.ts";

/**
 * Porta do canal de e-mail (RF31).
 *
 * O domínio das notificações não conhece o módulo de Conectores: a implementação
 * é registrada explicitamente pela composição da aplicação (`app.ts`). Sem
 * registro, a emissão falha de forma clara — nunca entrega silenciosamente.
 */

export interface EmailOperationInput {
  readonly eventType: NotificationEventType;
  readonly eventKey: string;
  readonly dedupKey: string;
  readonly recipientEmail: string;
  readonly recipientUserId: number | null;
  readonly requestId: string;
  readonly payload: NotificationPayload;
}

export interface EmailOperationSink {
  resolveRecipientEmails(
    trx: Knex.Transaction,
    userIds: readonly number[],
  ): Promise<Map<number, string>>;
  enqueueBatch(trx: Knex.Transaction, inputs: readonly EmailOperationInput[]): Promise<void>;
}

let sink: EmailOperationSink | undefined;

export function registerEmailOperationSink(implementation: EmailOperationSink): void {
  sink = implementation;
}

/** Falha explicitamente: entrega silenciosa é pior que erro de configuração. */
function requireSink(): EmailOperationSink {
  if (!sink) {
    throw new AppError(
      "Porta do canal de e-mail não registrada. Chame bootstrapConnectors().",
      500,
      "email_sink_not_registered",
    );
  }
  return sink;
}

/**
 * A porta é o ponto único (autenticado e anônimo): valida o Evento e a
 * allowlist do Payload antes de gravar qualquer Operação durável.
 */
function assertAllowlistedOperation(input: EmailOperationInput): EmailOperationInput {
  const payload = assertAllowlistedPayload(input.payload);
  const invalidEvent =
    !NOTIFICATION_EVENT_TYPES.some((type) => type === input.eventType) ||
    input.eventType !== payload.type ||
    input.eventKey.trim().length === 0 ||
    input.eventKey.length > 120 ||
    input.dedupKey.trim().length === 0 ||
    input.dedupKey.length > 500 ||
    input.requestId.trim().length === 0 ||
    input.requestId.length > 32 ||
    input.recipientEmail.trim().length === 0 ||
    input.recipientEmail.length > 320;
  if (invalidEvent) {
    throw new AppError("Evento de e-mail fora do contrato.", 500, "connector_payload_invalid");
  }
  return { ...input, payload };
}

export async function enqueueEmailOperations(
  trx: Knex.Transaction,
  inputs: readonly EmailOperationInput[],
): Promise<void> {
  if (inputs.length === 0) return;
  await requireSink().enqueueBatch(trx, inputs.map(assertAllowlistedOperation));
}

export async function resolveRecipientEmails(
  trx: Knex.Transaction,
  userIds: readonly number[],
): Promise<Map<number, string>> {
  if (userIds.length === 0) return new Map();
  return requireSink().resolveRecipientEmails(trx, userIds);
}

/** Chave estável do destinatário anônimo, sem conta nem id de usuário. */
export function anonymousEmailDedupKey(eventKey: string): string {
  return `${eventKey}:anonymous`;
}

/**
 * Enfileiramento anônimo: um único ponto monta a chave dedup e o destinatário,
 * evitando divergência entre os emissores de Eventos públicos.
 */
export async function enqueueAnonymousRequesterEmail(
  trx: Knex.Transaction,
  input: Omit<EmailOperationInput, "recipientEmail" | "recipientUserId" | "dedupKey"> & {
    readonly recipientEmail: string | null | undefined;
  },
): Promise<void> {
  if (!input.recipientEmail) return;

  await enqueueEmailOperations(trx, [
    {
      eventType: input.eventType,
      eventKey: input.eventKey,
      dedupKey: anonymousEmailDedupKey(input.eventKey),
      requestId: input.requestId,
      payload: input.payload,
      recipientEmail: input.recipientEmail,
      recipientUserId: null,
    },
  ]);
}

export function assertAllowlistedPayload(payload: NotificationPayload): NotificationPayload {
  const parsed = notificationPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    throw new AppError("Payload de e-mail fora da allowlist.", 500, "connector_payload_invalid");
  }
  return parsed.data;
}
