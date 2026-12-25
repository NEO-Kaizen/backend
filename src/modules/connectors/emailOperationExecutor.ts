import Config from "../../configs.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { EmailDeliveryError, sendEmail } from "../../shared/email/smtpClient.ts";
import { publishCommittedNotifications } from "../../shared/notifications/notificationEmitter.ts";
import type { OperationRow } from "./connectors.repository.ts";
import {
  claimDueOperations,
  deliverPendingOperationAlerts,
  getConnectorConfig,
  markDeliverySuccess,
  releaseOperationClaim,
  renewOperationLease,
  recordAttempt,
  recordTerminalAttempt,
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
 * inválida; estados terminais mantêm alerta durável para uma etapa recuperável.
 */

const SEND_DEADLINE_MS = 30_000;
const LEASE_MS = SEND_DEADLINE_MS + 30_000;
const CLAIM_LIMIT = 20;
const ALERT_REASON_EXHAUSTED = "Tentativas de envio esgotadas";
const ALERT_REASON_INVALID = "Credencial do Conector inválida";
const ALERT_REASON_CONFIGURATION = "Configuração do Conector incompleta";
const ALERT_REASON_PERMANENT = "Falha permanente de entrega";
const ALERT_REASON_AMBIGUOUS = "Entrega ambígua após DATA; verificar antes de reprocessar";

let sweepInFlight: Promise<number> | undefined;
let sweepAbort: AbortController | undefined;
let isStopped = false;
/** Shutdown não é falha do provedor: não consome retry nem gera alerta. */
let isShuttingDown = false;

function isAbortedForShutdown(): boolean {
  return isShuttingDown || Boolean(sweepAbort?.signal.aborted);
}

function logUnexpectedFailure(scope: string, error: unknown): void {
  console.error(
    `[operações duráveis] falha inesperada em ${scope}: ${sanitizeProviderError(error)}`,
  );
}

interface PreparedEmail {
  readonly settings: Awaited<ReturnType<typeof settingsOf>>;
  readonly message: {
    readonly to: string;
    readonly subject: string;
    readonly html: string;
    readonly text: string;
  };
}

async function prepareEmail(
  operation: OperationRow,
  config: ConnectorConfigRow,
  sealed: NonNullable<ReturnType<typeof sealedCredentialOf>>,
): Promise<PreparedEmail> {
  const rendered = await renderOperationEmail(operation.payload);
  if (!rendered) {
    throw new AppError("Payload da Operação fora da Allowlist.", 500, "connector_payload_invalid");
  }
  if (!isConfiguredConnector(config)) {
    throw new AppError("Configuração do Conector incompleta.", 500, "connector_incomplete");
  }
  const settings = await settingsOf(config, sealed);
  await renewOperationLease(operation, LEASE_MS);
  return { settings, message: { to: operation.recipient_email, ...rendered } };
}

async function sendPreparedEmail(prepared: PreparedEmail) {
  const deadline = AbortSignal.timeout(SEND_DEADLINE_MS);
  const signal = sweepAbort ? AbortSignal.any([deadline, sweepAbort.signal]) : deadline;
  return sendEmail(prepared.settings, prepared.message, { signal });
}

function failureState(
  config: ConnectorConfigRow,
  classification: ReturnType<typeof classifyFailure>,
  attempts: number,
  errorText: string,
) {
  const isAttemptLimitReached = classification.isTransient && attempts >= MAX_ATTEMPTS;
  const isTerminal = !classification.isTransient || isAttemptLimitReached;
  const status: OperationStatus = classification.isTransient
    ? isAttemptLimitReached
      ? EXHAUSTED_STATUS
      : FAILED_TRANSIENT_STATUS
    : FAILED_PERMANENT_STATUS;
  const deliveryStatus: DeliveryAttemptStatus = classification.isTransient
    ? TRANSIENT_FAILURE_STATUS
    : PERMANENT_FAILURE_STATUS;
  const delay = isTerminal ? null : nextRetryDelayMs(attempts);

  return {
    isTerminal,
    outcome: { status: deliveryStatus, error: errorText, providerMessageId: null },
    nextState: {
      status,
      attempts,
      nextAttemptAt: delay === null ? null : new Date(Date.now() + delay),
      isCompleted: false,
      errorKind: classification.kind,
      alertReason: isTerminal
        ? classification.isAmbiguous
          ? ALERT_REASON_AMBIGUOUS
          : classification.isCredentialFailure
            ? ALERT_REASON_INVALID
            : classification.kind === "configuration"
              ? ALERT_REASON_CONFIGURATION
              : classification.isTransient
                ? ALERT_REASON_EXHAUSTED
                : ALERT_REASON_PERMANENT
        : null,
      connectorSnapshot: config,
    },
  };
}

function preparationClassification(error: unknown): ReturnType<typeof classifyFailure> {
  if (
    error instanceof AppError &&
    (error.code === "connector_credential_undecryptable" ||
      error.code === "connector_encryption_key_invalid")
  ) {
    return classifyFailure(error);
  }
  if (
    error instanceof AppError &&
    (error.code === "connector_payload_invalid" || error.code === "connector_incomplete")
  ) {
    // Payload/configuração são falhas de preparação, não rejeição do provedor:
    // nunca viram `provider`/permanente sem retentativa.
    return { kind: "configuration", isTransient: false, isCredentialFailure: false };
  }
  return { kind: "transient", isTransient: true, isCredentialFailure: false };
}

async function persistFailure(
  operation: OperationRow,
  config: ConnectorConfigRow,
  classification: ReturnType<typeof classifyFailure>,
  attempts: number,
  errorText: string,
): Promise<void> {
  const { isTerminal, outcome, nextState } = failureState(
    config,
    classification,
    attempts,
    errorText,
  );
  if (isTerminal) {
    await recordTerminalAttempt(operation, outcome, nextState);
  } else {
    await recordAttempt(operation, outcome, nextState);
  }
}

async function releaseIfAborted(operation: OperationRow): Promise<boolean> {
  if (!isAbortedForShutdown()) return false;
  await releaseOperationClaim(operation);
  return true;
}

async function processOne(operation: OperationRow, config: ConnectorConfigRow): Promise<void> {
  const attempts = operation.attempts + 1;
  const sealed = sealedCredentialOf(config);
  if (!sealed) {
    await persistFailure(
      operation,
      config,
      { kind: "configuration", isTransient: false, isCredentialFailure: false },
      attempts,
      ALERT_REASON_CONFIGURATION,
    );
    return;
  }

  let prepared: PreparedEmail;
  try {
    prepared = await prepareEmail(operation, config, sealed);
  } catch (error) {
    if (await releaseIfAborted(operation)) return;
    const classification = preparationClassification(error);
    await persistFailure(
      operation,
      config,
      classification,
      attempts,
      classification.isCredentialFailure
        ? ALERT_REASON_INVALID
        : classification.kind === "configuration"
          ? ALERT_REASON_CONFIGURATION
          : "Falha temporária ao preparar o e-mail",
    );
    return;
  }

  let delivery: Awaited<ReturnType<typeof sendPreparedEmail>>;
  try {
    delivery = await sendPreparedEmail(prepared);
  } catch (error) {
    // Shutdown antes do DATA devolve o claim; após o DATA a entrega é
    // ambígua e precisa ser registrada, nunca silently reenfileirada.
    if (!(error instanceof EmailDeliveryError && error.afterData)) {
      if (await releaseIfAborted(operation)) return;
    }
    const classification = classifyFailure(error);
    await persistFailure(
      operation,
      config,
      classification,
      attempts,
      classification.isCredentialFailure ? ALERT_REASON_INVALID : sanitizeProviderError(error),
    );
    return;
  }

  await recordAttempt(
    operation,
    { status: CLOSED_OPERATION_STATUS, error: null, providerMessageId: delivery.providerMessageId },
    { status: CLOSED_OPERATION_STATUS, attempts, nextAttemptAt: null, isCompleted: true },
  );
  await markDeliverySuccess();
}

async function flushPendingAlerts(limit: number): Promise<void> {
  try {
    const deliveries = await deliverPendingOperationAlerts(limit);
    if (deliveries.length > 0) publishCommittedNotifications(deliveries);
  } catch (error) {
    // Falha na etapa de alerta nunca impede o envio das operações.
    logUnexpectedFailure("alertas", error);
  }
}

async function runSweep(limit: number): Promise<number> {
  const abort = new AbortController();
  sweepAbort = abort;
  await flushPendingAlerts(limit);

  let processed = 0;
  try {
    // Claim one at a time: each operation gets a fresh lease, and the config
    // is reloaded before each send so a PATCH/deactivate during the sweep is
    // honored by the remaining operations.
    while (processed < limit && !isStopped && !abort.signal.aborted) {
      const config = await getConnectorConfig();
      if (!config?.is_active) break;
      const [operation] = await claimDueOperations(1, LEASE_MS);
      if (!operation) break;
      if (isAbortedForShutdown()) {
        await releaseOperationClaim(operation);
        break;
      }
      processed += 1;
      try {
        await processOne(operation, config);
        // Publica alertas gerados nesta operação sem esperar o fim do lote.
        await flushPendingAlerts(limit);
      } catch (error) {
        // Falha de persistência após o envio não é reclassificada: o lease expira
        // e a varredura seguinte reivindica a operação.
        logUnexpectedFailure(operation.operation_id, error);
      }
    }
    // Varredura de recuperação para alertas pendentes de execuções anteriores.
    await flushPendingAlerts(limit);
  } finally {
    if (sweepAbort === abort) sweepAbort = undefined;
  }
  return processed;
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

/** Interrompe a varredura atual; usado pelo stop e por testes de shutdown. */
export function abortActiveSweepForShutdown(): void {
  isShuttingDown = true;
  sweepAbort?.abort();
}

export function startOperationExecutor(): () => Promise<void> {
  isStopped = false;
  isShuttingDown = false;
  if (!Config.EMAIL_OPERATIONS_ENABLED || Config.NODE_ENV === "test") {
    return async () => {};
  }
  const tick = () => {
    void processDueOperations().catch((error) => logUnexpectedFailure("varredura", error));
  };

  const timer = setInterval(tick, Config.EMAIL_OPERATIONS_POLL_MS);
  timer.unref();
  tick();

  return async () => {
    isStopped = true;
    abortActiveSweepForShutdown();
    clearInterval(timer);
    if (sweepInFlight) await sweepInFlight.catch(() => {});
  };
}
