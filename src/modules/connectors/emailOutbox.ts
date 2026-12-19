import Config from "../../configs.ts";
import db from "../../database/conection.ts";
import type { SealedCredential } from "../../shared/crypto/credentialCipher.ts";
import { sendEmail } from "../../shared/email/smtpClient.ts";
import { connectorFailedPayloadSchema } from "../../shared/notifications/notificationEvents.ts";
import {
  claimDueOperations,
  findConnectorPermissionHolderUserIds,
  getConnectorConfig,
  insertConnectorAlertNotifications,
  markSyncResult,
  recordAttempt,
  type ConnectorConfigRow,
  type OperationRow,
} from "./connectors.repository.ts";
import { renderOperationEmail, settingsOf } from "./connectors.service.ts";
import {
  classifyDeliveryError,
  MAX_ATTEMPTS,
  nextRetryDelayMs,
  sanitizeProviderError,
} from "./emailErrors.ts";

/**
 * Executor do outbox no próprio processo (RF31 / ADR 0019).
 *
 * A operação já foi gravada na transação do ato de domínio. Aqui ela é
 * reivindicada com lock, enviada FORA de qualquer transação e o resultado é
 * gravado em transação nova. Falha transitória reenvia em 1/5/15 min; falha
 * permanente e esgotamento viram pendência reprocessável — nunca bloqueiam o
 * fluxo de domínio nem fingem sucesso.
 */

const STALE_IN_FLIGHT_MS = 5 * 60_000;
const CLAIM_LIMIT = 20;
const ALERT_REASON_EXHAUSTED = "Tentativas de envio esgotadas";
const ALERT_REASON_INVALID = "Credencial do Conector inválida";

function sealedCredential(row: ConnectorConfigRow): SealedCredential | null {
  if (!row.credential_ciphertext || !row.credential_iv || !row.credential_tag) return null;
  return {
    ciphertext: row.credential_ciphertext,
    iv: row.credential_iv,
    tag: row.credential_tag,
  };
}

async function alertHolders(operation: OperationRow, reason: string): Promise<void> {
  if (!operation.request_id) return;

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
        requestId: operation.request_id as string,
        userIds,
        payload,
      },
      trx,
    );
  });
}

async function processOne(
  operation: OperationRow,
  config: ConnectorConfigRow,
  sealed: SealedCredential,
): Promise<void> {
  const attempts = operation.attempts + 1;

  try {
    const rendered = await renderOperationEmail(operation.payload);
    if (!rendered) {
      throw new Error("Payload de operação fora da allowlist");
    }

    const result = await sendEmail(settingsOf(config, sealed), {
      to: operation.recipient_email,
      ...rendered,
    });

    await recordAttempt(
      operation,
      {
        status: "sent",
        error: null,
        providerMessageId: result.providerMessageId,
      },
      { status: "sent", attempts, nextAttemptAt: null, completed: true },
    );
    await markSyncResult({ lastSyncAt: new Date(), lastError: null });
    return;
  } catch (error) {
    const failureKind = classifyDeliveryError(error);
    const isCredentialFailure =
      error instanceof Error && error.message.includes("credencial do Conector");
    const errorText = isCredentialFailure
      ? "Credencial do Conector inválida"
      : sanitizeProviderError(error);

    const exhausted = failureKind === "permanent" || attempts >= MAX_ATTEMPTS;
    const status = exhausted
      ? failureKind === "permanent"
        ? "failed_permanent"
        : "exhausted"
      : "failed_transient";
    const delay = exhausted ? null : nextRetryDelayMs(attempts);

    await recordAttempt(
      operation,
      {
        status: failureKind === "permanent" ? "failed_permanent" : "failed_transient",
        error: errorText,
        providerMessageId: null,
      },
      {
        status,
        attempts,
        nextAttemptAt: delay === null ? null : new Date(Date.now() + delay),
        completed: false,
      },
    );

    await markSyncResult({ lastSyncAt: new Date(), lastError: errorText });
    if (exhausted) {
      await alertHolders(
        operation,
        isCredentialFailure ? ALERT_REASON_INVALID : ALERT_REASON_EXHAUSTED,
      );
    }
  }
}

/** Uma varredura: devolve quantas operações foram processadas. */
export async function processDueEmailOperations(limit = CLAIM_LIMIT): Promise<number> {
  const config = await getConnectorConfig();
  if (!config?.is_active) return 0;

  const sealed = sealedCredential(config);
  if (!sealed) return 0;

  const operations = await claimDueOperations(limit, STALE_IN_FLIGHT_MS);

  for (const operation of operations) {
    try {
      await processOne(operation, config, sealed);
    } catch {
      // Um erro inesperado não derruba o executor: a operação volta ao estado
      // `in_flight` e é recuperada pelo lock expirado na próxima varredura.
    }
  }

  return operations.length;
}

export function startEmailOutboxWorker(): void {
  if (!Config.EMAIL_OUTBOX_ENABLED || Config.NODE_ENV === "test") return;

  const tick = () => {
    void processDueEmailOperations().catch(() => {
      // Erro de infraestrutura é logado de forma genérica: nenhum segredo ou
      // dado pessoal entra no log da borda.
      console.error("[outbox] falha na varredura de operações de e-mail");
    });
  };

  const timer = setInterval(tick, Config.EMAIL_OUTBOX_POLL_MS);
  timer.unref();
  tick();
}
