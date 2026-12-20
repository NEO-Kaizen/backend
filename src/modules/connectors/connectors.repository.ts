import type { Knex } from "knex";
import db from "../../database/conection.ts";
import type { SealedCredential } from "../../shared/crypto/credentialCipher.ts";
import type { ConnectorErrorKind } from "../DTOs/connectors/EmailConnector.dto.ts";
import {
  CLOSED_OPERATION_STATUS,
  DUE_OPERATION_STATUSES,
  REPROCESSABLE_OPERATION_STATUSES,
  type DeliveryAttemptStatus,
  type OperationOutcome,
  type OperationStatus,
} from "../DTOs/connectors/PendingEmailOperation.dto.ts";

/** Fronteira de persistência do Conector de e-mail e da Operação durável. */

type Db = Knex | Knex.Transaction;

export const CONNECTOR_KIND_EMAIL = "email";

/** Sentinela explícita para operações sem próxima tentativa. */
export const NO_NEXT_ATTEMPT_AT = new Date("1970-01-01T00:00:00.000Z");

export interface ConnectorConfigRow {
  readonly connector_id: string;
  readonly kind: string;
  readonly provider: string;
  readonly host: string | null;
  readonly port: number | null;
  readonly sender_email: string | null;
  readonly sender_name: string | null;
  readonly credential_ciphertext: string | null;
  readonly credential_iv: string | null;
  readonly credential_tag: string | null;
  readonly is_active: boolean;
  readonly last_sync_at: Date | string | null;
  readonly last_error: string | null;
  readonly last_error_kind: ConnectorErrorKind | null;
  readonly updated_by: number | null;
}

export interface OperationRow {
  readonly operation_id: string;
  readonly connector_kind: string;
  readonly event_type: string;
  readonly event_key: string;
  readonly dedup_key: string;
  readonly recipient_email: string;
  readonly recipient_user_id: number | null;
  readonly request_id: string;
  readonly protocol: string | null;
  readonly payload: unknown;
  readonly status: OperationStatus;
  readonly attempts: number;
  readonly next_attempt_at: Date | string;
  readonly last_error: string | null;
  readonly provider_message_id: string | null;
  readonly created_at: Date | string;
  readonly completed_at: Date | string | null;
}

export interface InsertOperationInput {
  readonly eventType: string;
  readonly eventKey: string;
  readonly dedupKey: string;
  readonly recipientEmail: string;
  readonly recipientUserId: number | null;
  readonly requestId: string;
  readonly protocol: string | null;
  readonly payload: unknown;
}

export interface UpsertConfigInput {
  readonly provider: string;
  readonly host: string | null;
  readonly port: number | null;
  readonly senderEmail: string | null;
  readonly senderName: string | null;
  readonly credential: SealedCredential | null;
  readonly isActive: boolean;
  readonly updatedBy: number | null;
}

function requireRow<T>(rows: readonly T[]): T {
  const row = rows.at(0);
  if (!row) throw new Error("esperava uma linha do banco, mas a consulta não devolveu nenhuma");
  return row;
}

/** E-mails dos destinatários em uma única consulta (evita N+1 no canal). */
export async function findRecipientEmails(
  userIds: readonly number[],
  source: Db = db,
): Promise<Map<number, string>> {
  if (userIds.length === 0) return new Map();

  const rows = await source("users")
    .whereIn("user_id", userIds)
    .select<{ user_id: number; email: string | null }[]>(["user_id", "email"]);

  return new Map(
    rows.flatMap((row) => (row.email ? [[Number(row.user_id), row.email] as const] : [])),
  );
}

export async function getConnectorConfig(source: Db = db): Promise<ConnectorConfigRow | undefined> {
  return source("connector_configs")
    .where({ kind: CONNECTOR_KIND_EMAIL })
    .first<ConnectorConfigRow>();
}

export async function upsertConnectorConfig(
  input: UpsertConfigInput,
  source: Db = db,
): Promise<ConnectorConfigRow> {
  const values = {
    provider: input.provider,
    host: input.host,
    port: input.port,
    sender_email: input.senderEmail,
    sender_name: input.senderName,
    is_active: input.isActive,
    updated_by: input.updatedBy,
    updated_at: source.fn.now(),
    ...(input.credential
      ? {
          credential_ciphertext: input.credential.ciphertext,
          credential_iv: input.credential.iv,
          credential_tag: input.credential.tag,
        }
      : {}),
  };

  const rows = await source("connector_configs")
    .insert({ kind: CONNECTOR_KIND_EMAIL, ...values })
    .onConflict("kind")
    .merge(Object.keys(values))
    .returning<ConnectorConfigRow[]>("*");

  return requireRow(rows);
}

export async function markSyncResult(
  input: { lastSyncAt: Date; lastError: string | null; errorKind: ConnectorErrorKind | null },
  source: Db = db,
): Promise<void> {
  await source("connector_configs").where({ kind: CONNECTOR_KIND_EMAIL }).update({
    last_sync_at: input.lastSyncAt,
    last_error: input.lastError,
    last_error_kind: input.errorKind,
    updated_at: source.fn.now(),
  });
}

/**
 * Grava a operação na transação do ato de domínio. `onConflict().ignore()`
 * garante uma única entrega por evento×destinatário mesmo sob retentativa.
 */
export async function insertOperation(
  trx: Knex.Transaction,
  input: InsertOperationInput,
): Promise<string | null> {
  const rows = await trx("external_operations")
    .insert({
      connector_kind: CONNECTOR_KIND_EMAIL,
      event_type: input.eventType,
      event_key: input.eventKey,
      dedup_key: input.dedupKey,
      recipient_email: input.recipientEmail,
      recipient_user_id: input.recipientUserId,
      request_id: input.requestId,
      protocol: input.protocol,
      payload: input.payload,
    })
    .onConflict("dedup_key")
    .ignore()
    .returning<{ operation_id: string }[]>("operation_id");

  return rows.at(0)?.operation_id ?? null;
}

/** Insere várias operações em lote, idempotente por `dedup_key`. */
export async function insertOperations(
  trx: Knex.Transaction,
  inputs: readonly InsertOperationInput[],
): Promise<string[]> {
  if (inputs.length === 0) return [];

  const rows = await trx("external_operations")
    .insert(
      inputs.map((input) => ({
        connector_kind: CONNECTOR_KIND_EMAIL,
        event_type: input.eventType,
        event_key: input.eventKey,
        dedup_key: input.dedupKey,
        recipient_email: input.recipientEmail,
        recipient_user_id: input.recipientUserId,
        request_id: input.requestId,
        protocol: input.protocol,
        payload: input.payload,
      })),
    )
    .onConflict("dedup_key")
    .ignore()
    .returning<{ operation_id: string }[]>("operation_id");

  return rows.map((row) => row.operation_id);
}

/** Pega operações vencidas com lock otimista; não faz I/O externo aqui. */
export async function claimDueOperations(
  limit: number,
  staleInFlightMs: number,
  source: Db = db,
): Promise<OperationRow[]> {
  return source.transaction(async (trx: Knex.Transaction) => {
    const staleBefore = new Date(Date.now() - staleInFlightMs).toISOString();
    const rows = await trx("external_operations")
      .where((builder) => {
        builder
          .whereIn("status", [...DUE_OPERATION_STATUSES])
          .where("next_attempt_at", "<=", trx.fn.now())
          .orWhere((stale) =>
            stale.where("status", "in_flight").where("updated_at", "<", staleBefore),
          );
      })
      .orderBy("next_attempt_at", "asc")
      .limit(limit)
      .forUpdate()
      .skipLocked()
      .select<OperationRow[]>("*");

    if (rows.length > 0) {
      await trx("external_operations")
        .whereIn(
          "operation_id",
          rows.map((row) => row.operation_id),
        )
        .update({ status: "in_flight", updated_at: trx.fn.now() });
    }

    return rows;
  });
}

export interface NextOperationState {
  readonly status: OperationStatus;
  readonly attempts: number;
  readonly nextAttemptAt: Date | null;
  readonly isCompleted: boolean;
}

async function writeAttempt(
  trx: Knex.Transaction,
  operation: OperationRow,
  outcome: OperationOutcome,
  nextState: NextOperationState,
): Promise<void> {
  // Monotônico entre ciclos: reprocessar zera `attempts`, mas não reescreve o
  // histórico de entregas (a chave única é operation_id + attempt_number).
  const current = await trx("delivery_attempts")
    .where({ operation_id: operation.operation_id })
    .max<{ max: string | number | null }[]>("attempt_number as max");
  const attemptNumber = Number(requireRow(current).max ?? 0) + 1;
  const deliveryStatus: DeliveryAttemptStatus = outcome.status;

  await trx("delivery_attempts").insert({
    operation_id: operation.operation_id,
    attempt_number: attemptNumber,
    status: deliveryStatus,
    error_sanitized: outcome.error,
    provider_message_id: outcome.providerMessageId,
  });

  await trx("external_operations")
    .where({ operation_id: operation.operation_id })
    .update({
      status: nextState.status,
      attempts: nextState.attempts,
      next_attempt_at: nextState.nextAttemptAt ?? NO_NEXT_ATTEMPT_AT,
      last_error: outcome.error,
      provider_message_id: outcome.providerMessageId ?? operation.provider_message_id,
      completed_at: nextState.isCompleted ? trx.fn.now() : null,
      updated_at: trx.fn.now(),
    });
}

export async function recordAttempt(
  operation: OperationRow,
  outcome: OperationOutcome,
  nextState: NextOperationState,
  source: Db = db,
): Promise<void> {
  await source.transaction(async (trx: Knex.Transaction) => {
    await writeAttempt(trx, operation, outcome, nextState);
  });
}

/**
 * Estado terminal e alerta nascem na mesma transação: se o alerta falhar, o
 * status não é gravado e a operação volta a ser reivindicada na varredura.
 */
export async function recordTerminalAttemptWithAlert(
  operation: OperationRow,
  outcome: OperationOutcome,
  nextState: NextOperationState,
  alert: { readonly reason: string; readonly requestId: string; readonly payload: unknown },
  source: Db = db,
): Promise<AlertDelivery[]> {
  return source.transaction(async (trx: Knex.Transaction) => {
    await writeAttempt(trx, operation, outcome, nextState);
    const userIds = await findConnectorPermissionHolderUserIds(trx);
    return insertConnectorAlertNotifications(
      {
        operationId: operation.operation_id,
        requestId: alert.requestId,
        userIds,
        payload: alert.payload,
      },
      trx,
    );
  });
}

/** Pendências primeiro no SQL: o `limit` nunca esconde operações antigas. */
export async function listPendingOperations(
  limit: number,
  source: Db = db,
): Promise<OperationRow[]> {
  return source("external_operations")
    .whereNot("status", CLOSED_OPERATION_STATUS)
    .orderBy("created_at", "desc")
    .limit(limit)
    .select<OperationRow[]>("*");
}

export async function findOperation(
  operationId: string,
  source: Db = db,
): Promise<OperationRow | undefined> {
  return source("external_operations").where({ operation_id: operationId }).first<OperationRow>();
}

/** Detentores da permissão de Conectores (Administrador + Admin Root). */
export async function findConnectorPermissionHolderUserIds(source: Db = db): Promise<number[]> {
  const rows = await source("users")
    .join("profiles", "profiles.profile_id", "users.profile_id")
    .join("profile_permissions", "profile_permissions.profile_id", "profiles.profile_id")
    .where("profile_permissions.permission_key", "connector:manage")
    .where("profile_permissions.custody", "global")
    .where("profiles.is_active", true)
    .where("users.is_active", true)
    .distinct<{ user_id: number }[]>("users.user_id");

  return rows.map((row) => Number(row.user_id));
}

/**
 * Notificação in-app de esgotamento/invalidade. Gravada diretamente porque o
 * alerta não pode voltar pelo próprio canal de e-mail que falhou. A dedup por
 * operação garante um aviso por operação.
 */
export interface AlertDelivery {
  readonly notificationId: string;
  readonly recipientUserId: number;
}

export async function insertConnectorAlertNotifications(
  input: {
    readonly operationId: string;
    readonly requestId: string;
    readonly userIds: readonly number[];
    readonly payload: unknown;
  },
  source: Db = db,
): Promise<AlertDelivery[]> {
  if (input.userIds.length === 0) return [];

  const rows = await source("notifications")
    .insert(
      input.userIds.map((userId) => ({
        recipient_user_id: userId,
        event_type: "connector_failed",
        request_id: Number(input.requestId),
        payload: input.payload,
        dedup_key: `connector_failed:${input.operationId}:${userId}`,
      })),
    )
    .onConflict("dedup_key")
    .ignore()
    .returning<{ notification_id: string; recipient_user_id: number }[]>([
      "notification_id",
      "recipient_user_id",
    ]);

  // Alguns inserts podem ser ignorados pelo dedup_key: associe pelo destinatário
  // devolvido, nunca pela posição do array.
  return rows.map((row) => ({
    notificationId: row.notification_id,
    recipientUserId: Number(row.recipient_user_id),
  }));
}

/** Novo ciclo de retentativas para operações pendentes. */
export async function resetOperations(
  operationIds: readonly string[] | null,
  source: Db = db,
): Promise<number> {
  let query = source("external_operations").whereIn("status", [
    ...REPROCESSABLE_OPERATION_STATUSES,
  ]);

  if (operationIds) query = query.whereIn("operation_id", operationIds);

  return query.update({
    status: "pending",
    attempts: 0,
    next_attempt_at: source.fn.now(),
    last_error: null,
    completed_at: null,
    updated_at: source.fn.now(),
  });
}
