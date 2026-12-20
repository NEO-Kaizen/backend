import type { Knex } from "knex";
import { AppError } from "../errors/AppError.ts";
import { notificationPayloadSchema, type NotificationPayload } from "./notificationEvents.ts";

/**
 * Porta do canal de e-mail (RF31).
 *
 * O domínio das notificações não conhece o módulo de Conectores: a implementação
 * é registrada explicitamente pela composição da aplicação (`app.ts`). Sem
 * registro, a emissão falha de forma clara — nunca entrega silenciosamente.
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

export interface EmailOperationSink {
  readonly name: string;
  resolveRecipientEmails(
    trx: Knex.Transaction,
    userIds: readonly number[],
  ): Promise<Map<number, string>>;
  enqueueBatch(trx: Knex.Transaction, inputs: readonly EmailOperationInput[]): Promise<string[]>;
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

export async function enqueueEmailOperations(
  trx: Knex.Transaction,
  inputs: readonly EmailOperationInput[],
): Promise<string[]> {
  if (inputs.length === 0) return [];
  return requireSink().enqueueBatch(trx, inputs);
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
): Promise<string | null> {
  if (!input.recipientEmail) return null;

  const ids = await enqueueEmailOperations(trx, [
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

  return ids.at(0) ?? null;
}

export function assertAllowlistedPayload(payload: NotificationPayload): NotificationPayload {
  const parsed = notificationPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    throw new AppError("Payload de e-mail fora da allowlist.", 500);
  }
  return parsed.data;
}
