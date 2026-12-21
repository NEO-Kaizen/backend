import db from "../../database/conection.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { canonicalJson } from "../../shared/utils/json.ts";
import { getPortalConfig } from "../portalConfig/portalConfig.service.ts";
import {
  decryptCredential,
  encryptCredential,
  maskCredential,
} from "../../shared/crypto/credentialCipher.ts";
import type {
  EmailConnectorConfigDto,
  UpdateEmailConfigInput,
} from "../DTOs/connectors/EmailConnector.dto.ts";
import {
  CLOSED_OPERATION_STATUS,
  DUE_OPERATION_STATUSES,
  REPROCESSABLE_OPERATION_STATUSES,
  type PendingOperationDto,
} from "../DTOs/connectors/PendingEmailOperation.dto.ts";
import {
  renderNotificationEmail,
  renderTestEmail,
  type EmailPresentation,
} from "../../shared/email/emailTemplate.ts";
import type { SmtpSettings } from "../../shared/email/smtpClient.ts";
import { notificationPayloadSchema } from "../../shared/notifications/notificationEvents.ts";
import {
  getConnectorConfig,
  lockConnectorConfig,
  lockEmailOperation,
  listPendingOperations as listPendingOperationsFromRepository,
  recordConnectorTestResult,
  resetOperations,
  upsertConnectorConfig,
  type ConnectorConfigRow,
} from "./connectors.repository.ts";
import { sealedCredentialOf } from "./credential.ts";
import { recordConnectorAudit } from "./connectors.audit.ts";
import { sanitizeProviderError } from "./emailErrors.ts";
import { assertSmtpHostSyntax, sendEmail } from "../../shared/email/smtpClient.ts";

/** Regras de domínio do Conector de e-mail — sem HTTP e sem I/O fora da borda. */

const TEST_SEND_DEADLINE_MS = 30_000;

function toIso(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

/** Estado vem da classificação estruturada do erro, nunca de texto livre. */
function stateOf(row: ConnectorConfigRow): EmailConnectorConfigDto["state"] {
  if (!row.is_active) return "inactive";
  if (row.last_error_kind === "auth") return "invalid";
  if (row.last_error !== null) return "error";
  return "active";
}

/** Campos comuns entre a resposta pública e o snapshot de auditoria. */
function configFields(row: ConnectorConfigRow) {
  return {
    provider: row.provider,
    host: row.host,
    port: row.port,
    senderEmail: row.sender_email,
    senderName: row.sender_name,
    isActive: row.is_active,
    hasCredential: sealedCredentialOf(row) !== null,
  };
}

function toDto(row: ConnectorConfigRow): EmailConnectorConfigDto {
  const fields = configFields(row);
  return {
    connectorId: row.connector_id,
    kind: "email",
    ...fields,
    credentialMask: maskCredential(fields.hasCredential),
    state: stateOf(row),
    lastSyncAt: toIso(row.last_sync_at),
    lastError: row.last_error,
    hasTested: row.has_tested,
    lastTestAt: toIso(row.last_test_at),
    lastTestResult: row.last_test_result,
  };
}

function publicSnapshot(row: ConnectorConfigRow) {
  return configFields(row);
}

/** Cor primária da Aparência clara e logo absoluto — identidade do template. */
export async function buildEmailPresentation(): Promise<EmailPresentation> {
  const portal = await getPortalConfig();
  return {
    primaryColor: portal.theme.light.primary,
    logoUrl: portal.assets.logoLightUrl,
    platformName: portal.platformName,
  };
}

export async function getEmailConfig(): Promise<EmailConnectorConfigDto> {
  const row = await getConnectorConfig();
  if (!row) {
    return {
      connectorId: null,
      kind: "email",
      provider: "smtp",
      host: null,
      port: null,
      senderEmail: null,
      senderName: null,
      hasCredential: false,
      credentialMask: null,
      isActive: false,
      state: "inactive",
      lastSyncAt: null,
      lastError: null,
      hasTested: false,
      lastTestAt: null,
      lastTestResult: null,
    };
  }
  return toDto(row);
}

export async function updateEmailConfig(
  input: UpdateEmailConfigInput,
  actorId: number,
): Promise<EmailConnectorConfigDto> {
  return db.transaction(async (trx) => {
    const current = await lockConnectorConfig(trx);
    const previous = current ? publicSnapshot(current) : null;
    const credentialValue = input.credential;

    const next = {
      provider: input.provider?.trim() || current?.provider || "smtp",
      host: input.host !== undefined ? input.host : (current?.host ?? null),
      port: input.port !== undefined ? input.port : (current?.port ?? null),
      senderEmail:
        input.senderEmail !== undefined ? input.senderEmail : (current?.sender_email ?? null),
      senderName:
        input.senderName !== undefined ? input.senderName : (current?.sender_name ?? null),
      isActive: input.isActive ?? current?.is_active ?? false,
    };

    if (next.host) {
      try {
        assertSmtpHostSyntax(next.host);
      } catch {
        throw new AppError("Host SMTP inválido ou não público.", 422, "connector_host_invalid");
      }
    }
    if (next.port !== null && (next.port < 1 || next.port > 65535)) {
      throw new AppError("Porta SMTP inválida.", 422, "connector_port_invalid");
    }

    const hasChangedCredential = typeof credentialValue === "string" && credentialValue.length > 0;
    const credential = hasChangedCredential
      ? await encryptCredential(credentialValue)
      : sealedCredentialOf(current);

    const isIncomplete = !next.host || !next.port || !next.senderEmail || credential === null;
    if (next.isActive && isIncomplete) {
      throw new AppError(
        "Configure host, porta, remetente e credencial antes de ativar o Conector.",
        422,
        "connector_incomplete",
      );
    }

    const previousSnapshot = current ? publicSnapshot(current) : null;
    const nextSnapshot = {
      provider: next.provider,
      host: next.host,
      port: next.port,
      senderEmail: next.senderEmail,
      senderName: next.senderName,
      isActive: next.isActive,
      hasCredential: credential !== null,
    };
    const hasConfigurationChanged = previousSnapshot
      ? canonicalJson(previousSnapshot) !== canonicalJson(nextSnapshot)
      : Boolean(next.host || next.port || next.senderEmail || next.senderName || next.isActive);
    // Ligar/desligar não corrige credencial/host: não limpa a saúde operacional.
    const hasHealthRelevantChange = previousSnapshot
      ? previousSnapshot.provider !== nextSnapshot.provider ||
        previousSnapshot.host !== nextSnapshot.host ||
        previousSnapshot.port !== nextSnapshot.port ||
        previousSnapshot.senderEmail !== nextSnapshot.senderEmail ||
        previousSnapshot.senderName !== nextSnapshot.senderName ||
        previousSnapshot.hasCredential !== nextSnapshot.hasCredential
      : Boolean(next.host || next.port || next.senderEmail || next.senderName);
    if (!hasChangedCredential && !hasConfigurationChanged) {
      throw new AppError("Nenhuma alteração foi informada.", 422, "connector_no_changes");
    }
    const row = await upsertConnectorConfig(
      {
        ...next,
        credential,
        updatedBy: actorId,
        clearHealth: hasChangedCredential || hasHealthRelevantChange,
      },
      trx,
    );

    await recordConnectorAudit(trx, {
      actionType: "connector.configure",
      userId: actorId,
      previousValue: previous ? canonicalJson(previous) : null,
      newValue: canonicalJson(publicSnapshot(row)),
      note: "Configuração do Conector de e-mail atualizada",
    });

    if (hasChangedCredential) {
      await recordConnectorAudit(trx, {
        actionType: "connector.credential_update",
        userId: actorId,
        note: "Credencial do Conector substituída (valor nunca registrado)",
      });
    }

    const wasActive = previous?.isActive ?? false;
    if (wasActive !== next.isActive) {
      await recordConnectorAudit(trx, {
        actionType: next.isActive ? "connector.activate" : "connector.deactivate",
        userId: actorId,
        note: next.isActive ? "Conector de e-mail ativado" : "Conector de e-mail desativado",
      });
    }

    return toDto(row);
  });
}

type ConfiguredConnector = ConnectorConfigRow & {
  readonly host: string;
  readonly port: number;
  readonly sender_email: string;
};

/** Narrow da configuração completa antes de qualquer envio. */
export function isConfiguredConnector(config: ConnectorConfigRow): config is ConfiguredConnector {
  return Boolean(config.host && config.port && config.sender_email);
}

/** Credencial decifrada somente no instante do envio, nunca persistida em claro. */
export async function settingsOf(
  config: ConfiguredConnector,
  sealed: NonNullable<ReturnType<typeof sealedCredentialOf>>,
): Promise<SmtpSettings> {
  return {
    host: config.host,
    port: config.port,
    user: config.sender_email,
    password: await decryptCredential(sealed),
    senderEmail: config.sender_email,
    senderName: config.sender_name ?? config.sender_email,
  };
}

/** Teste real ao destinatário escolhido pelo administrador: fora do registro operacional. */
export async function testEmailConnection(
  to: string,
  actorId: number,
): Promise<{ sent: true; provider: string }> {
  const config = await getConnectorConfig();
  const sealed = sealedCredentialOf(config);

  if (!config || !isConfiguredConnector(config) || !sealed) {
    throw new AppError(
      "Conector de e-mail incompleto: host, porta, remetente e credencial são obrigatórios.",
      422,
      "connector_incomplete",
    );
  }

  const rendered = renderTestEmail(await buildEmailPresentation());
  const resultPayload = JSON.stringify({ to, result: "failure" });
  const resultPayloadSuccess = JSON.stringify({ to, result: "success" });

  try {
    await sendEmail(
      await settingsOf(config, sealed),
      { to, ...rendered },
      { signal: AbortSignal.timeout(TEST_SEND_DEADLINE_MS) },
    );
  } catch (error) {
    await recordConnectorTestResult("failure", { snapshot: config });
    const sanitized = sanitizeProviderError(error);
    await db.transaction(async (trx) => {
      await recordConnectorAudit(trx, {
        actionType: "connector.test",
        userId: actorId,
        newValue: resultPayload,
        note: `Teste de e-mail: falha (${sanitized})`,
      });
    });
    throw new AppError("Não foi possível enviar o e-mail de teste.", 502, "connector_send_failed");
  }

  await recordConnectorTestResult("success", { snapshot: config });
  await db.transaction(async (trx) => {
    await recordConnectorAudit(trx, {
      actionType: "connector.test",
      userId: actorId,
      newValue: resultPayloadSuccess,
      note: "Teste de e-mail: sucesso",
    });
  });
  return { sent: true, provider: config.provider };
}

export async function listPendingOperations(limit: number): Promise<PendingOperationDto[]> {
  const rows = await listPendingOperationsFromRepository(limit);
  return rows.map((row) => ({
    operationId: row.operation_id,
    eventType: row.event_type,
    protocol: row.protocol,
    recipientEmail: row.recipient_email,
    status: row.status,
    attempts: row.attempts,
    nextAttemptAt: DUE_OPERATION_STATUSES.some((status) => status === row.status)
      ? toIso(row.next_attempt_at)
      : null,
    lastError: row.last_error,
    createdAt: toIso(row.created_at) ?? "",
  }));
}

export async function reprocessOperations(
  operationId: string | null,
  actorId: number,
): Promise<{ reprocessed: number }> {
  return db.transaction(async (trx) => {
    if (operationId) {
      const operation = await lockEmailOperation(operationId, trx);
      if (!operation) {
        throw new AppError("Operação não encontrada.", 404, "connector_operation_not_found");
      }
      if (operation.status === CLOSED_OPERATION_STATUS) {
        throw new AppError(
          "Não é possível reprocessar uma operação já concluída.",
          409,
          "connector_operation_already_sent",
        );
      }
      if (!REPROCESSABLE_OPERATION_STATUSES.some((status) => status === operation.status)) {
        throw new AppError(
          "Operação ainda não é elegível para reprocesso.",
          409,
          "connector_operation_not_reprocessable",
        );
      }
    }

    const reprocessed = await resetOperations(operationId ? [operationId] : null, trx);
    if (reprocessed === 0) {
      throw new AppError(
        "Não há operações pendentes elegíveis para reprocesso.",
        409,
        "connector_no_reprocessable_operations",
      );
    }

    await recordConnectorAudit(trx, {
      actionType: "connector.reprocess",
      userId: actorId,
      newValue: canonicalJson({ reprocessed, operationId }),
      note: "Novo ciclo de retentativas iniciado",
    });

    return { reprocessed };
  });
}

/** Renderiza o Payload já validado pela allowlist para o executor. */
export async function renderOperationEmail(payload: unknown): Promise<{
  subject: string;
  html: string;
  text: string;
} | null> {
  const parsed = notificationPayloadSchema.safeParse(payload);
  if (!parsed.success) return null;
  return renderNotificationEmail(parsed.data, await buildEmailPresentation());
}
