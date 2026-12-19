import type { Knex } from "knex";
import { AppError } from "../errors/AppError.ts";
import { notificationPayloadSchema, type NotificationPayload } from "./notificationEvents.ts";

/**
 * Porta do canal de e-mail (RF31).
 *
 * O domínio das notificações não conhece o módulo de Conectores: a implementação
 * da porta é registrada pelo módulo na inicialização. Sem implementação, a
 * emissão segue apenas com o canal in-app — nenhum I/O e nenhuma dependência
 * transversal de módulo de domínio.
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
  enqueue(trx: Knex.Transaction, input: EmailOperationInput): Promise<string | null>;
  resolveRecipientEmail(trx: Knex.Transaction, userId: number): Promise<string | null>;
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

export async function enqueueEmailOperation(
  trx: Knex.Transaction,
  input: EmailOperationInput,
): Promise<string | null> {
  return requireSink().enqueue(trx, input);
}

export async function resolveRecipientEmail(
  trx: Knex.Transaction,
  userId: number,
): Promise<string | null> {
  return requireSink().resolveRecipientEmail(trx, userId);
}

/** Chave estável do destinatário anônimo, sem conta nem id de usuário. */
export function anonymousEmailDedupKey(eventKey: string): string {
  return `${eventKey}:anonymous`;
}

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

export function assertAllowlistedPayload(payload: NotificationPayload): NotificationPayload {
  const parsed = notificationPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    throw new AppError("Payload de e-mail fora da allowlist.", 500);
  }
  return parsed.data;
}
