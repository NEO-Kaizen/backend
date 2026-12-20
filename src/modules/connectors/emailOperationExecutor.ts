import Config from "../../configs.ts";
import { sendEmail } from "../../shared/email/smtpClient.ts";
import { connectorFailedPayloadSchema } from "../../shared/notifications/notificationEvents.ts";
import { publishCommittedNotifications } from "../../shared/notifications/notificationEmitter.ts";
import type { OperationRow } from "./connectors.repository.ts";
import {
  claimDueOperations,
  getConnectorConfig,
  markSyncResult,
  recordAttempt,
  recordTerminalAttemptWithAlert,
  type ConnectorConfigRow,
} from "./connectors.repository.ts";
import {
  CLOSED_OPERATION_STATUS,
  type DeliveryAttemptStatus,
  type OperationStatus,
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
const ALERT_REASON_CONFIGURATION = "Configuração do Conector incompleta";

/** Registro sem segredo/PII de falha que não pode ser classificada nem gravada. */
function logUnexpectedFailure(scope: string, error: unknown): void {
  console.error(
    `[operações duráveis] falha inesperada em ${scope}: ${sanitizeProviderError(error)}`,
  );
}

function alertPayload(operation: OperationRow, reason: string) {
  return connectorFailedPayloadSchema.parse({
    type: "connector_failed",
    connector: "email",
    reason,
    operationId: operation.operation_id,
  });
}

async function processOne(operation: OperationRow, config: ConnectorConfigRow): Promise<void> {
  const attempts = operation.attempts + 1;
  const sealed = sealedCredentialOf(config);

  if (!isConfiguredConnector(config) || !sealed) {
    const error = "Configuração incompleta: host, porta, remetente ou credencial ausentes";
    const deliveries = await recordTerminalAttemptWithAlert(
      operation,
      { status: "permanent_failure", error, providerMessageId: null },
      { status: "failed_permanent", attempts, nextAttemptAt: null, isCompleted: false },
      {
        reason: ALERT_REASON_CONFIGURATION,
        requestId: operation.request_id,
        payload: alertPayload(operation, ALERT_REASON_CONFIGURATION),
      },
    );
    await markSyncResult({ lastSyncAt: new Date(), lastError: error, errorKind: "configuration" });
    publishCommittedNotifications(deliveries);
    return;
  }

  // Apenas render/envio dentro do try: falha de persistência não pode ser
  // reclassificada como falha do provedor depois de um envio bem-sucedido.
  let providerMessageId: string | undefined;
  let sendError: unknown;
  try {
    const rendered = await renderOperationEmail(operation.payload);
    if (!rendered) throw new Error("Payload de operação fora da allowlist");
    const result = await sendEmail(await settingsOf(config, sealed), {
      to: operation.recipient_email,
      ...rendered,
    });
    providerMessageId = result.providerMessageId;
  } catch (error) {
    sendError = error;
  }

  if (sendError === undefined && providerMessageId !== undefined) {
    await recordAttempt(
      operation,
      { status: CLOSED_OPERATION_STATUS, error: null, providerMessageId },
      { status: CLOSED_OPERATION_STATUS, attempts, nextAttemptAt: null, isCompleted: true },
    );
    await markSyncResult({ lastSyncAt: new Date(), lastError: null, errorKind: null });
    return;
  }

  const classification = classifyFailure(sendError);
  const errorText = classification.isCredentialFailure
    ? ALERT_REASON_INVALID
    : sanitizeProviderError(sendError);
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
  const nextState = {
    status,
    attempts,
    nextAttemptAt: delay === null ? null : new Date(Date.now() + delay),
    isCompleted: false,
  };
  const outcome = { status: deliveryStatus, error: errorText, providerMessageId: null };

  if (isExhausted) {
    const reason = classification.isCredentialFailure
      ? ALERT_REASON_INVALID
      : ALERT_REASON_EXHAUSTED;
    const deliveries = await recordTerminalAttemptWithAlert(operation, outcome, nextState, {
      reason,
      requestId: operation.request_id,
      payload: alertPayload(operation, reason),
    });
    publishCommittedNotifications(deliveries);
  } else {
    await recordAttempt(operation, outcome, nextState);
  }

  await markSyncResult({
    lastSyncAt: new Date(),
    lastError: errorText,
    errorKind: classification.kind,
  });
}

/** Uma varredura: devolve quantas operações foram processadas. */
export async function processDueOperations(limit = CLAIM_LIMIT): Promise<number> {
  const config = await getConnectorConfig();
  if (!config?.is_active) return 0;

  const operations = await claimDueOperations(limit, STALE_IN_FLIGHT_MS);

  for (const operation of operations) {
    try {
      await processOne(operation, config);
    } catch (error) {
      // `processOne` já classifica e grava as falhas de envio esperadas. Aqui
      // só chega erro inesperado de infraestrutura; não gravamos outra tentativa.
      logUnexpectedFailure(operation.operation_id, error);
    }
  }

  return operations.length;
}

export function startOperationExecutor(): void {
  if (!Config.EMAIL_OPERATIONS_ENABLED || Config.NODE_ENV === "test") return;

  const tick = () => {
    void processDueOperations().catch((error) => logUnexpectedFailure("varredura", error));
  };

  const timer = setInterval(tick, Config.EMAIL_OPERATIONS_POLL_MS);
  timer.unref();
  tick();
}
