import Config from "../../configs.ts";
import db from "../../database/conection.ts";
import { sendEmail } from "../../shared/email/smtpClient.ts";
import { connectorFailedPayloadSchema } from "../../shared/notifications/notificationEvents.ts";
import "./emailOperationSink.ts"; // registra a porta do canal na inicialização
import type { OperationRow } from "./connectors.repository.ts";
import {
  claimDueOperations,
  findConnectorPermissionHolderUserIds,
  getConnectorConfig,
  insertConnectorAlertNotifications,
  markSyncResult,
  recordAttempt,
  type ConnectorConfigRow,
} from "./connectors.repository.ts";
import type {
  DeliveryAttemptStatus,
  OperationStatus,
} from "../DTOs/connectors/PendingEmailOperation.dto.ts";
import { sealedCredentialOf } from "./credential.ts";
import { isConfiguredConnector, renderOperationEmail, settingsOf } from "./connectors.service.ts";
import {
  classifyFailure,
  MAX_ATTEMPTS,
  nextRetryDelayMs,
  sanitizeProviderError,
} from "./emailErrors.ts";

/**
 * Executor da Operação durável no próprio processo (RF31 / ADR 0019).
 *
 * A operação já foi gravada na transação do ato de domínio. Aqui ela é
 * reivindicada com lock, enviada FORA de qualquer transação, e o resultado é
 * gravado em transação nova. Falha transitória reenvia em 1/5/15 min; falha
 * de autenticação é credencial inválida; esgotado vira pendência reprocessável.
 */

const STALE_IN_FLIGHT_MS = 5 * 60_000;
const CLAIM_LIMIT = 20;
const ALERT_REASON_EXHAUSTED = "Tentativas de envio esgotadas";
const ALERT_REASON_INVALID = "Credencial do Conector inválida";

async function alertHolders(operation: OperationRow, reason: string): Promise<void> {
  const requestId = operation.request_id;
  if (!requestId) return;

  const payload = connectorFailedPayloadSchema.parse({
    type: "connector_failed",
    connector: "email",
    reason,
    operationId: operation.operation_id,
  });

  await db.transaction(async (trx) => {
    const userIds = await findConnectorPermissionHolderUserIds(trx);
    await insertConnectorAlertNotifications(
      {
        operationId: operation.operation_id,
        requestId,
        userIds,
        payload,
      },
      trx,
    );
  });
}

async function processOne(operation: OperationRow, config: ConnectorConfigRow): Promise<void> {
  const attempts = operation.attempts + 1;
  const sealed = sealedCredentialOf(config);

  if (!isConfiguredConnector(config) || !sealed) {
    const error = "Configuração incompleta: host, porta, remetente ou credencial ausentes";
    await recordAttempt(
      operation,
      { status: "permanent_failure", error, providerMessageId: null },
      { status: "failed_permanent", attempts, nextAttemptAt: null, completed: false },
    );
    await markSyncResult({ lastSyncAt: new Date(), lastError: error, errorKind: "configuration" });
    return;
  }

  try {
    const rendered = await renderOperationEmail(operation.payload);
    if (!rendered) throw new Error("Payload de operação fora da allowlist");

    const result = await sendEmail(settingsOf(config, sealed), {
      to: operation.recipient_email,
      ...rendered,
    });

    await recordAttempt(
      operation,
      { status: "sent", error: null, providerMessageId: result.providerMessageId },
      { status: "sent", attempts, nextAttemptAt: null, completed: true },
    );
    await markSyncResult({ lastSyncAt: new Date(), lastError: null, errorKind: null });
    return;
  } catch (error) {
    const classification = classifyFailure(error);
    const errorText = classification.isCredentialFailure
      ? ALERT_REASON_INVALID
      : sanitizeProviderError(error);
    const isExhausted = !classification.isTransient || attempts >= MAX_ATTEMPTS;
    const status: OperationStatus = classification.isTransient
      ? isExhausted
        ? "exhausted"
        : "failed_transient"
      : "failed_permanent";
    const deliveryStatus: DeliveryAttemptStatus = classification.isTransient
      ? "transient_failure"
      : "permanent_failure";
    const delay = isExhausted ? null : nextRetryDelayMs(attempts);

    await recordAttempt(
      operation,
      { status: deliveryStatus, error: errorText, providerMessageId: null },
      {
        status,
        attempts,
        nextAttemptAt: delay === null ? null : new Date(Date.now() + delay),
        completed: false,
      },
    );

    await markSyncResult({
      lastSyncAt: new Date(),
      lastError: errorText,
      errorKind: classification.kind,
    });
    if (isExhausted) {
      await alertHolders(
        operation,
        classification.isCredentialFailure ? ALERT_REASON_INVALID : ALERT_REASON_EXHAUSTED,
      );
    }
  }
}

/** Uma varredura: devolve quantas operações foram processadas. */
export async function processDueOperations(limit = CLAIM_LIMIT): Promise<number> {
  const config = await getConnectorConfig();
  if (!config?.is_active) return 0;

  const operations = await claimDueOperations(limit, STALE_IN_FLIGHT_MS);

  for (const operation of operations) {
    try {
      await processOne(operation, config);
    } catch {
      // Erro inesperado não derruba o executor: a operação volta para `in_flight`
      // e é recuperada pelo lock expirado na próxima varredura.
    }
  }

  return operations.length;
}

export function startOperationExecutor(): void {
  if (!Config.EMAIL_OPERATIONS_ENABLED || Config.NODE_ENV === "test") return;

  const tick = () => {
    void processDueOperations().catch(() => {
      console.error("[operações duráveis] falha na varredura de entregas de e-mail");
    });
  };

  const timer = setInterval(tick, Config.EMAIL_OPERATIONS_POLL_MS);
  timer.unref();
  tick();
}
