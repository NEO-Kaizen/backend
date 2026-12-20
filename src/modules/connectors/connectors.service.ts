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
  ConnectorErrorKind,
  EmailConnectorConfigDto,
  UpdateEmailConfigInput,
} from "../DTOs/connectors/EmailConnector.dto.ts";
import {
  CLOSED_OPERATION_STATUS,
  DUE_OPERATION_STATUSES,
  type PendingOperationDto,
} from "../DTOs/connectors/PendingEmailOperation.dto.ts";
import {
  renderNotificationEmail,
  renderTestEmail,
  type EmailPresentation,
} from "../../shared/email/emailTemplate.ts";
import { sendEmail, type SmtpSettings } from "../../shared/email/smtpClient.ts";
import { notificationPayloadSchema } from "../../shared/notifications/notificationEvents.ts";
import {
  findOperation,
  getConnectorConfig,
  listPendingOperations as listPendingOperationsFromRepository,
  markSyncResult,
  resetOperations,
  upsertConnectorConfig,
  type ConnectorConfigRow,
} from "./connectors.repository.ts";
import { sealedCredentialOf } from "./credential.ts";
import { recordConnectorAudit } from "./connectors.audit.ts";
import { classifyFailure, sanitizeProviderError } from "./emailErrors.ts";

/** Regras de domínio do Conector de e-mail — sem HTTP e sem I/O fora da borda. */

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
    };
  }
  return toDto(row);
}

export async function updateEmailConfig(
  input: UpdateEmailConfigInput,
  actorId: number,
): Promise<EmailConnectorConfigDto> {
  return db.transaction(async (trx) => {
    const current = await getConnectorConfig(trx);
    const previous = current ? publicSnapshot(current) : null;
    const credentialValue = input.credential?.trim();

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

    const row = await upsertConnectorConfig({ ...next, credential, updatedBy: actorId }, trx);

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

  await db.transaction(async (trx) => {
    await recordConnectorAudit(trx, {
      actionType: "connector.test",
      userId: actorId,
      note: "Teste de envio do Conector de e-mail solicitado",
    });
  });

  const rendered = renderTestEmail(await buildEmailPresentation());

  let sendError: unknown;
  try {
    await sendEmail(await settingsOf(config, sealed), { to, ...rendered });
  } catch (error) {
    sendError = error;
  }

  if (sendError === undefined) {
    // Falha de banco aqui NÃO é erro do provedor: o envio já aconteceu.
    await markSyncResult({ lastSyncAt: new Date(), lastError: null, errorKind: null });
    return { sent: true, provider: config.provider };
  }

  const classification = classifyFailure(sendError);
  const errorKind: ConnectorErrorKind = classification.kind;
  await markSyncResult({
    lastSyncAt: new Date(),
    lastError: sanitizeProviderError(sendError),
    errorKind,
  });
  throw new AppError("Não foi possível enviar o e-mail de teste.", 502, "connector_send_failed");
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
      const operation = await findOperation(operationId, trx);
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
    }

    const reprocessed = await resetOperations(operationId ? [operationId] : null, trx);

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
