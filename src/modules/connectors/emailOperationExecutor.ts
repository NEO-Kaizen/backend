import Config from "../../configs.ts";
import { sendEmail } from "../../shared/email/smtpClient.ts";
import { connectorFailedPayloadSchema } from "../../shared/notifications/notificationEvents.ts";
import { publishCommittedNotifications } from "../../shared/notifications/notificationEmitter.ts";
import type { OperationRow } from "./connectors.repository.ts";
import {
  claimDueOperations,
  getConnectorConfig,
  markCredentialFailure,
  recordAttempt,
  recordTerminalAttemptWithAlert,
  type ConnectorConfigRow,
} from "./connectors.repository.ts";
import {
  CLOSED_OPERATION_STATUS,
  EXHAUSTED_STATUS,
  FAILED_PERMANENT_STATUS,
  FAILED_TRANSIENT_STATUS,
  PERMANENT_FAILURE_STATUS,
  TRANSIENT_FAILURE_STATUS,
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
 * Uma varredura por vez (single-flight), com lease por operação e deadline total
 * por envio. Falha transitória reenvia em 1/5/15 min; autenticação é credencial
 * inválida; esgotado vira pendência reprocessável com alerta atômico.
 */

const SEND_DEADLINE_MS = 30_000;
const LEASE_MS = SEND_DEADLINE_MS + 30_000;
const CLAIM_LIMIT = 20;
const ALERT_REASON_EXHAUSTED = "Tentativas de envio esgotadas";
const ALERT_REASON_INVALID = "Credencial do Conector inválida";
const ALERT_REASON_CONFIGURATION = "Configuração do Conector incompleta";

let sweepInFlight: Promise<number> | undefined;
let isStopped = false;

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

async function sendOnce(
  operation: OperationRow,
  config: ConnectorConfigRow,
  sealed: NonNullable<ReturnType<typeof sealedCredentialOf>>,
) {
  const rendered = await renderOperationEmail(operation.payload);
  if (!rendered) throw new Error("Payload de operação fora da allowlist");
  if (!isConfiguredConnector(config)) throw new Error("Configuração incompleta");

  return sendEmail(
    await settingsOf(config, sealed),
    { to: operation.recipient_email, ...rendered },
    { signal: AbortSignal.timeout(SEND_DEADLINE_MS) },
  );
}

function failureState(
  operation: OperationRow,
  classification: ReturnType<typeof classifyFailure>,
  attempts: number,
  errorText: string,
) {
  const isExhausted = !classification.isTransient || attempts >= MAX_ATTEMPTS;
  const status: OperationStatus = classification.isTransient
    ? isExhausted
      ? EXHAUSTED_STATUS
      : FAILED_TRANSIENT_STATUS
    : FAILED_PERMANENT_STATUS;
  const deliveryStatus: DeliveryAttemptStatus = classification.isTransient
    ? TRANSIENT_FAILURE_STATUS
    : PERMANENT_FAILURE_STATUS;
  const delay = isExhausted ? null : nextRetryDelayMs(attempts);

  return {
    isExhausted,
    outcome: { status: deliveryStatus, error: errorText, providerMessageId: null },
    nextState: {
      status,
      attempts,
      nextAttemptAt: delay === null ? null : new Date(Date.now() + delay),
      isCompleted: false,
    },
  };
}

async function processOne(operation: OperationRow, config: ConnectorConfigRow): Promise<void> {
  const attempts = operation.attempts + 1;
  const sealed = sealedCredentialOf(config);

  if (!isConfiguredConnector(config) || !sealed) {
    const error = "Configuração incompleta: host, porta, remetente ou credencial ausentes";
    const deliveries = await recordTerminalAttemptWithAlert(
      operation,
      { status: PERMANENT_FAILURE_STATUS, error, providerMessageId: null },
      { status: FAILED_PERMANENT_STATUS, attempts, nextAttemptAt: null, isCompleted: false },
      {
        reason: ALERT_REASON_CONFIGURATION,
        requestId: operation.request_id,
        payload: alertPayload(operation, ALERT_REASON_CONFIGURATION),
      },
    );
    // Publica imediatamente após o commit do estado terminal.
    publishCommittedNotifications(deliveries);
    return;
  }

  let providerMessageId: string | undefined;
  let sendError: unknown;
  try {
    providerMessageId = (await sendOnce(operation, config, sealed)).providerMessageId;
  } catch (error) {
    sendError = error;
  }

  if (sendError === undefined && providerMessageId !== undefined) {
    await recordAttempt(
      operation,
      { status: CLOSED_OPERATION_STATUS, error: null, providerMessageId },
      { status: CLOSED_OPERATION_STATUS, attempts, nextAttemptAt: null, isCompleted: true },
    );
    return;
  }

  const classification = classifyFailure(sendError);
  const errorText = classification.isCredentialFailure
    ? ALERT_REASON_INVALID
    : sanitizeProviderError(sendError);
  const { isExhausted, outcome, nextState } = failureState(
    operation,
    classification,
    attempts,
    errorText,
  );

  if (isExhausted) {
    const reason = classification.isCredentialFailure
      ? ALERT_REASON_INVALID
      : ALERT_REASON_EXHAUSTED;
    const deliveries = await recordTerminalAttemptWithAlert(operation, outcome, nextState, {
      reason,
      requestId: operation.request_id,
      payload: alertPayload(operation, reason),
    });
    if (classification.isCredentialFailure) await markCredentialFailure(errorText);
    publishCommittedNotifications(deliveries);
    return;
  }

  await recordAttempt(operation, outcome, nextState);
}

async function runSweep(limit: number): Promise<number> {
  const config = await getConnectorConfig();
  if (!config?.is_active) return 0;

  const operations = await claimDueOperations(limit, LEASE_MS);
  for (const operation of operations) {
    try {
      await processOne(operation, config);
    } catch (error) {
      // Falha de persistência após o envio não é reclassificada: o lease expira
      // e a varredura seguinte reivindica a operação.
      logUnexpectedFailure(operation.operation_id, error);
    }
  }
  return operations.length;
}

/** Uma varredura por vez: ticks sobrepostos reaproveitam a promise em curso. */
export async function processDueOperations(limit = CLAIM_LIMIT): Promise<number> {
  if (isStopped) return 0;
  if (sweepInFlight) return sweepInFlight;

  const sweep = runSweep(limit).finally(() => {
    sweepInFlight = undefined;
  });
  sweepInFlight = sweep;
  return sweep;
}

export function startOperationExecutor(): () => void {
  if (!Config.EMAIL_OPERATIONS_ENABLED || Config.NODE_ENV === "test") {
    return () => {};
  }

  const tick = () => {
    void processDueOperations().catch((error) => logUnexpectedFailure("varredura", error));
  };

  const timer = setInterval(tick, Config.EMAIL_OPERATIONS_POLL_MS);
  timer.unref();
  tick();

  return () => {
    isStopped = true;
    clearInterval(timer);
  };
}
