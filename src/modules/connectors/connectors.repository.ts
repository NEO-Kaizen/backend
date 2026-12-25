import { randomUUID } from "node:crypto";
import type { Knex } from "knex";
import db from "../../database/conection.ts";
import type { SealedCredential } from "../../shared/crypto/credentialCipher.ts";
import {
  insertNotifications,
  type InsertedNotification,
} from "../notifications/notifications.repository.ts";
import type { ConnectorErrorKind } from "../DTOs/connectors/EmailConnector.dto.ts";
import {
  CLOSED_OPERATION_STATUS,
  DUE_OPERATION_STATUSES,
  IN_FLIGHT_OPERATION_STATUS,
  PENDING_OPERATION_STATUS,
  REPROCESSABLE_OPERATION_STATUSES,
  type DeliveryAttemptStatus,
  type OperationOutcome,
  type OperationStatus,
} from "../DTOs/connectors/PendingEmailOperation.dto.ts";
import { connectorFailedPayloadSchema } from "../../shared/notifications/notificationEvents.ts";
import { sanitizeProviderError } from "./emailErrors.ts";

/** Fronteira de persistência do Conector de e-mail e da Operação durável. */

type Db = Knex | Knex.Transaction;

export const CONNECTOR_KIND_EMAIL = "email";

/** Tentativas de entrega do alerta in-app antes da quarentena. */
export const ALERT_MAX_ATTEMPTS = 3;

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
  readonly has_tested: boolean;
  readonly last_test_at: Date | string | null;
  readonly last_test_result: "success" | "failure" | null;
  readonly updated_by: number | null;
  readonly updated_at: Date | string;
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
  status: OperationStatus;
  claim_token: string | null;
  readonly leased_until: Date | string | null;
  readonly attempts: number;
  readonly next_attempt_at: Date | string;
  readonly last_error: string | null;
  readonly last_error_kind: ConnectorErrorKind | null;
  readonly alert_pending: boolean;
  readonly alert_reason: string | null;
  readonly alert_attempts: number;
  readonly alert_quarantined: boolean;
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
  readonly clearHealth?: boolean;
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
    .join("profiles", "profiles.profile_id", "users.profile_id")
    .whereIn("users.user_id", userIds)
    .where("users.is_active", true)
    .where("profiles.is_active", true)
    .select<{ user_id: number; email: string | null }[]>(["users.user_id", "users.email"]);

  return new Map(
    rows.flatMap((row) => (row.email ? [[Number(row.user_id), row.email] as const] : [])),
  );
}

export async function getConnectorConfig(source: Db = db): Promise<ConnectorConfigRow | undefined> {
  return source("connector_configs")
    .where({ kind: CONNECTOR_KIND_EMAIL })
    .first<ConnectorConfigRow>();
}

export async function lockConnectorConfig(
  trx: Knex.Transaction,
): Promise<ConnectorConfigRow | undefined> {
  return trx("connector_configs")
    .where({ kind: CONNECTOR_KIND_EMAIL })
    .forUpdate()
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
    ...(input.clearHealth
      ? {
          last_error: null,
          last_error_kind: null,
          // Resultado de teste só vale para a configuração vigente.
          has_tested: false,
          last_test_at: null,
          last_test_result: null,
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

/** Atualiza apenas o instante de entrega; não limpa erro de saúde do Conector. */
export async function markDeliverySuccess(source: Db = db): Promise<void> {
  await source("connector_configs")
    .where({ kind: CONNECTOR_KIND_EMAIL })
    .update({ last_sync_at: source.fn.now() });
}

/** Mapa único entre o input de domínio e as colunas da operação. */
function toOperationRow(input: InsertOperationInput) {
  return {
    connector_kind: CONNECTOR_KIND_EMAIL,
    event_type: input.eventType,
    event_key: input.eventKey,
    dedup_key: input.dedupKey,
    recipient_email: input.recipientEmail,
    recipient_user_id: input.recipientUserId,
    request_id: input.requestId,
    protocol: input.protocol,
    payload: input.payload,
  };
}

/**
 * Resultado de teste real tem campos próprios e nunca altera `last_error*` nem
 * `last_sync_at` da operação. Só vale se a configuração testada ainda for a
 * vigente.
 */
export async function recordConnectorTestResult(
  result: "success" | "failure",
  input: { readonly snapshot: ConnectorConfigRow },
  source: Db = db,
): Promise<void> {
  await source.transaction(async (trx: Knex.Transaction) => {
    const current = await trx("connector_configs")
      .where({ kind: CONNECTOR_KIND_EMAIL })
      .forUpdate()
      .first<ConnectorConfigRow>();
    if (!current || !isSameConnectorConfiguration(current, input.snapshot)) return;

    await trx("connector_configs").where({ kind: CONNECTOR_KIND_EMAIL }).update({
      has_tested: true,
      last_test_at: trx.fn.now(),
      last_test_result: result,
    });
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
  const ids = await insertOperations(trx, [input]);
  return ids.at(0) ?? null;
}

/** Insere várias operações em lote, idempotente por `dedup_key`. */
export async function insertOperations(
  trx: Knex.Transaction,
  inputs: readonly InsertOperationInput[],
): Promise<string[]> {
  if (inputs.length === 0) return [];

  const rows = await trx("external_operations")
    .insert(inputs.map(toOperationRow))
    .onConflict("dedup_key")
    .ignore()
    .returning<{ operation_id: string }[]>("operation_id");

  return rows.map((row) => row.operation_id);
}

/** Pega operações vencidas de e-mail com lock e lease; sem I/O externo aqui. */
export async function claimDueOperations(
  limit: number,
  leaseMs: number,
  source: Db = db,
): Promise<OperationRow[]> {
  return source.transaction(async (trx: Knex.Transaction) => {
    const rows = await trx("external_operations")
      .where("connector_kind", CONNECTOR_KIND_EMAIL)
      .where((builder) => {
        builder
          .where((due) =>
            due
              .whereIn("status", [...DUE_OPERATION_STATUSES])
              .where("next_attempt_at", "<=", trx.fn.now()),
          )
          .orWhere((stale) =>
            stale.where("status", IN_FLIGHT_OPERATION_STATUS).where((lease) =>
              lease
                .where("leased_until", "<", trx.fn.now())
                .orWhereNull("leased_until")
                .where("updated_at", "<", new Date(Date.now() - leaseMs).toISOString()),
            ),
          );
      })
      .orderBy("next_attempt_at", "asc")
      .limit(limit)
      .forUpdate()
      .skipLocked()
      .select<OperationRow[]>("*");

    for (const row of rows) {
      const claimToken = randomUUID();
      const updated = await trx("external_operations")
        .where({ operation_id: row.operation_id, status: row.status })
        .update({
          status: IN_FLIGHT_OPERATION_STATUS,
          claim_token: claimToken,
          leased_until: new Date(Date.now() + leaseMs),
          updated_at: trx.fn.now(),
        });
      if (updated !== 1) continue;
      row.claim_token = claimToken;
      row.status = IN_FLIGHT_OPERATION_STATUS;
    }

    return rows;
  });
}

export async function renewOperationLease(
  operation: OperationRow,
  leaseMs: number,
  source: Db = db,
): Promise<void> {
  const updated = await source("external_operations")
    .where({
      operation_id: operation.operation_id,
      connector_kind: CONNECTOR_KIND_EMAIL,
      status: IN_FLIGHT_OPERATION_STATUS,
      claim_token: operation.claim_token,
    })
    .update({
      leased_until: new Date(Date.now() + leaseMs),
      updated_at: source.fn.now(),
    });
  if (updated !== 1) throw new Error("lease expirado antes do envio SMTP");
}

/**
 * Devolve ao pool uma operação cujo envio foi abortado por shutdown: não
 * registra tentativa, não consome retry e não gera alerta.
 */
export async function releaseOperationClaim(
  operation: OperationRow,
  source: Db = db,
): Promise<void> {
  await source("external_operations")
    .where({
      operation_id: operation.operation_id,
      connector_kind: CONNECTOR_KIND_EMAIL,
      status: IN_FLIGHT_OPERATION_STATUS,
      claim_token: operation.claim_token,
    })
    .update({
      status: PENDING_OPERATION_STATUS,
      claim_token: null,
      leased_until: null,
      next_attempt_at: source.fn.now(),
      updated_at: source.fn.now(),
    });
}

export interface NextOperationState {
  readonly status: OperationStatus;
  readonly attempts: number;
  readonly nextAttemptAt: Date | null;
  readonly isCompleted: boolean;
  readonly errorKind?: ConnectorErrorKind | null;
  readonly alertReason?: string | null;
  /** Configuração usada no envio: impede que uma falha de auth sobrescreva troca concorrente. */
  readonly connectorSnapshot?: ConnectorConfigRow;
}

/** Compara a configuração efetivamente usada no envio com a linha atual. */
function isSameConnectorConfiguration(
  current: ConnectorConfigRow,
  snapshot: ConnectorConfigRow,
): boolean {
  return (
    current.provider === snapshot.provider &&
    current.host === snapshot.host &&
    current.port === snapshot.port &&
    current.sender_email === snapshot.sender_email &&
    current.sender_name === snapshot.sender_name &&
    current.credential_ciphertext === snapshot.credential_ciphertext &&
    current.credential_iv === snapshot.credential_iv &&
    current.credential_tag === snapshot.credential_tag
  );
}

async function writeAttempt(
  trx: Knex.Transaction,
  operation: OperationRow,
  outcome: OperationOutcome,
  nextState: NextOperationState,
): Promise<void> {
  // Lock da linha e validação do lease: só quem reivindicou pode gravar.
  const locked = await trx("external_operations")
    .where({
      operation_id: operation.operation_id,
      status: IN_FLIGHT_OPERATION_STATUS,
      claim_token: operation.claim_token,
    })
    .where("leased_until", ">", trx.fn.now())
    .forUpdate()
    .first("operation_id");

  if (!locked) {
    throw new Error("claim expirado: operação não pode mais ser gravada");
  }

  // Monotônico entre ciclos, calculado sob o lock da operação.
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

  const updated = await trx("external_operations")
    .where({
      operation_id: operation.operation_id,
      status: IN_FLIGHT_OPERATION_STATUS,
      claim_token: operation.claim_token,
    })
    .where("leased_until", ">", trx.fn.now())
    .update({
      status: nextState.status,
      attempts: nextState.attempts,
      next_attempt_at: nextState.nextAttemptAt ?? NO_NEXT_ATTEMPT_AT,
      last_error: outcome.error,
      last_error_kind: nextState.errorKind ?? null,
      alert_pending: Boolean(nextState.alertReason),
      alert_reason: nextState.alertReason ?? null,
      ...(nextState.alertReason ? { alert_attempts: 0, alert_quarantined: false } : {}),
      provider_message_id: outcome.providerMessageId ?? operation.provider_message_id,
      completed_at: nextState.isCompleted ? trx.fn.now() : null,
      claim_token: null,
      leased_until: null,
      updated_at: trx.fn.now(),
    });
  if (updated !== 1) throw new Error("lease expirado: tentativa não foi persistida");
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
 * Estado terminal e saúde do Conector na mesma transação. A saúde só é
 * atualizada se a configuração usada no envio ainda for a vigente — uma troca
 * concorrente de credencial nunca é sobrescrita por falha antiga.
 */
export async function recordTerminalAttempt(
  operation: OperationRow,
  outcome: OperationOutcome,
  nextState: NextOperationState,
  source: Db = db,
): Promise<void> {
  return source.transaction(async (trx: Knex.Transaction) => {
    await writeAttempt(trx, operation, outcome, nextState);
    if (nextState.errorKind !== "auth" || !nextState.connectorSnapshot) return;

    const current = await trx("connector_configs")
      .where({ kind: CONNECTOR_KIND_EMAIL })
      .forUpdate()
      .first<ConnectorConfigRow>();
    if (!current || !isSameConnectorConfiguration(current, nextState.connectorSnapshot)) return;

    await trx("connector_configs")
      .where({ kind: CONNECTOR_KIND_EMAIL })
      .update({
        last_error: outcome.error ?? "Credencial do Conector inválida",
        last_error_kind: "auth",
        updated_at: trx.fn.now(),
      });
  });
}

/**
 * Entrega em transação separada os alertas pendentes. Cada operação tem seu
 * próprio savepoint: uma linha problemática não desfaz as demais. Após 3
 * falhas a linha é etiquetada `alert_quarantined` e sai da fila, para não
 * bloquear indefinidamente os alertas seguintes.
 */
export async function deliverPendingOperationAlerts(
  limit: number,
  source: Db = db,
): Promise<InsertedNotification[]> {
  return source.transaction(async (trx: Knex.Transaction) => {
    // Sem detentores da permissão não há destinatário: adiar sem consumir o
    // limite evita que linhas antigas escondam alertas novos.
    const userIds = await findConnectorPermissionHolderUserIds(trx);
    if (userIds.length === 0) return [];

    const operations = await trx("external_operations")
      .where({
        connector_kind: CONNECTOR_KIND_EMAIL,
        alert_pending: true,
        alert_quarantined: false,
      })
      .orderBy("created_at", "asc")
      .limit(limit)
      .forUpdate()
      .skipLocked()
      .select<OperationRow[]>("*");

    const deliveries: InsertedNotification[] = [];
    for (const operation of operations) {
      try {
        const inserted = await trx.transaction(async (savepoint: Knex.Transaction) => {
          const payload = connectorFailedPayloadSchema.parse({
            type: "connector_failed",
            connector: "email",
            reason: operation.alert_reason ?? "Falha na entrega de e-mail",
            operationId: operation.operation_id,
          });
          const rows = await insertConnectorAlertNotifications(
            {
              operationId: operation.operation_id,
              requestId: operation.request_id,
              userIds,
              payload,
            },
            savepoint,
          );
          await savepoint("external_operations")
            .where({ operation_id: operation.operation_id, alert_pending: true })
            .update({ alert_pending: false, updated_at: savepoint.fn.now() });
          return rows;
        });
        deliveries.push(...inserted);
      } catch (error) {
        const attempts = operation.alert_attempts + 1;
        await trx("external_operations")
          .where({ operation_id: operation.operation_id })
          .update({
            alert_attempts: attempts,
            alert_quarantined: attempts >= ALERT_MAX_ATTEMPTS,
            updated_at: trx.fn.now(),
          });
        console.error(
          `[alertas] falha ao entregar ${operation.operation_id}: ${sanitizeProviderError(error)}`,
        );
      }
    }
    return deliveries;
  });
}

/** Pendências de e-mail mais antigas primeiro: o `limit` não esconde as antigas. */
export async function listPendingOperations(
  limit: number,
  source: Db = db,
): Promise<OperationRow[]> {
  return source("external_operations")
    .where("connector_kind", CONNECTOR_KIND_EMAIL)
    .whereNot("status", CLOSED_OPERATION_STATUS)
    .orderBy("created_at", "asc")
    .limit(limit)
    .select<OperationRow[]>("*");
}

export async function findOperation(
  operationId: string,
  source: Db = db,
): Promise<OperationRow | undefined> {
  return source("external_operations")
    .where({ operation_id: operationId, connector_kind: CONNECTOR_KIND_EMAIL })
    .first<OperationRow>();
}

export async function lockEmailOperation(
  operationId: string,
  trx: Knex.Transaction,
): Promise<OperationRow | undefined> {
  return trx("external_operations")
    .where({ operation_id: operationId, connector_kind: CONNECTOR_KIND_EMAIL })
    .forUpdate()
    .first<OperationRow>();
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
export async function insertConnectorAlertNotifications(
  input: {
    readonly operationId: string;
    readonly requestId: string;
    readonly userIds: readonly number[];
    readonly payload: unknown;
  },
  source: Db = db,
): Promise<InsertedNotification[]> {
  if (input.userIds.length === 0) return [];

  // O inseridor devolve recipient_user_id: associe pelo destinatário real,
  // nunca pela posição do array (inserts ignorados pelo dedup encolhem a lista).
  return insertNotifications(
    source,
    input.userIds.map((userId) => ({
      recipientUserId: userId,
      eventType: "connector_failed",
      requestId: input.requestId,
      payload: input.payload,
      dedupKey: `connector_failed:${input.operationId}:${userId}`,
    })),
  );
}

/** Novo ciclo de retentativas para operações pendentes. */
export async function resetOperations(
  operationIds: readonly string[] | null,
  source: Db = db,
): Promise<number> {
  let query = source("external_operations")
    .where("connector_kind", CONNECTOR_KIND_EMAIL)
    .whereIn("status", [...REPROCESSABLE_OPERATION_STATUSES]);

  if (operationIds) query = query.whereIn("operation_id", operationIds);

  return query.update({
    status: PENDING_OPERATION_STATUS,
    attempts: 0,
    claim_token: null,
    leased_until: null,
    next_attempt_at: source.fn.now(),
    last_error: null,
    last_error_kind: null,
    // Um novo ciclo não pode reenviar o alerta do estado terminal anterior.
    alert_pending: false,
    alert_reason: null,
    alert_attempts: 0,
    alert_quarantined: false,
    completed_at: null,
    updated_at: source.fn.now(),
  });
}
