import db from "../../database/conection.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { canonicalJson } from "../../shared/utils/json.ts";
import { getPortalConfig } from "../portalConfig/portalConfig.service.ts";
import {
  decryptCredential,
  encryptCredential,
  maskCredential,
  type SealedCredential,
} from "../../shared/crypto/credentialCipher.ts";
import {
  renderNotificationEmail,
  renderTestEmail,
  type EmailPresentation,
} from "../../shared/email/emailTemplate.ts";
import { sendEmail, type SmtpSettings } from "../../shared/email/smtpClient.ts";
import { notificationPayloadSchema } from "../../shared/notifications/notificationEvents.ts";
import {
  CONNECTOR_KIND_EMAIL,
  countOperations,
  findOperation,
  getConnectorConfig,
  listOperations,
  markSyncResult,
  resetOperations,
  upsertConnectorConfig,
  type ConnectorConfigRow,
} from "./connectors.repository.ts";
import { recordConnectorAudit } from "./connectors.audit.ts";
import { sanitizeProviderError } from "./emailErrors.ts";

/** Regras de domínio do Conector de e-mail — sem HTTP e sem I/O fora da borda. */

export type ConnectorState = "inactive" | "active" | "error" | "invalid";

export interface EmailConnectorConfigDto {
  readonly connectorId: string;
  readonly kind: "email";
  readonly provider: string;
  readonly host: string | null;
  readonly port: number | null;
  readonly senderEmail: string | null;
  readonly senderName: string | null;
  readonly hasCredential: boolean;
  /** Sempre máscara ou nulo — o valor jamais sai da camada de domínio. */
  readonly credentialMask: string | null;
  readonly isActive: boolean;
  readonly state: ConnectorState;
  readonly lastSyncAt: string | null;
  readonly lastError: string | null;
}

export interface UpdateEmailConfigInput {
  readonly provider?: string;
  readonly host?: string | null;
  readonly port?: number | null;
  readonly senderEmail?: string | null;
  readonly senderName?: string | null;
  readonly isActive?: boolean;
  /** Escrita write-only: string vazia/ausente mantém a credencial atual. */
  readonly credential?: string | null;
}

export interface PendingOperationDto {
  readonly operationId: string;
  readonly eventType: string;
  readonly protocol: string | null;
  readonly recipientEmail: string;
  readonly status: string;
  readonly attempts: number;
  readonly nextAttemptAt: string | null;
  readonly lastError: string | null;
  readonly createdAt: string;
}

function toIso(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function stateOf(row: ConnectorConfigRow): ConnectorState {
  if (!row.is_active) return "inactive";
  const error = row.last_error?.toLowerCase() ?? "";
  if (error.includes("credencial") || error.includes("autentica")) return "invalid";
  if (error.length > 0) return "error";
  return "active";
}

function sealedCredential(row: ConnectorConfigRow | undefined): SealedCredential | null {
  if (!row?.credential_ciphertext || !row.credential_iv || !row.credential_tag) return null;
  return {
    ciphertext: row.credential_ciphertext,
    iv: row.credential_iv,
    tag: row.credential_tag,
  };
}

function toDto(row: ConnectorConfigRow): EmailConnectorConfigDto {
  const hasCredential = sealedCredential(row) !== null;
  return {
    connectorId: row.connector_id,
    kind: "email",
    provider: row.provider,
    host: row.host,
    port: row.port,
    senderEmail: row.sender_email,
    senderName: row.sender_name,
    hasCredential,
    credentialMask: maskCredential(hasCredential),
    isActive: row.is_active,
    state: stateOf(row),
    lastSyncAt: toIso(row.last_sync_at),
    lastError: row.last_error,
  };
}

function publicSnapshot(row: ConnectorConfigRow) {
  return {
    provider: row.provider,
    host: row.host,
    port: row.port,
    senderEmail: row.sender_email,
    senderName: row.sender_name,
    isActive: row.is_active,
    hasCredential: sealedCredential(row) !== null,
  };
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
      connectorId: "",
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

    const changedCredential = Boolean(credentialValue);
    const credential = changedCredential
      ? encryptCredential(credentialValue as string)
      : sealedCredential(current);

    if (next.isActive) {
      const incomplete = !next.host || !next.port || !next.senderEmail || credential === null;
      if (incomplete) {
        throw new AppError(
          "Configure host, porta, remetente e credencial antes de ativar o Conector.",
          422,
          "connector_incomplete",
        );
      }
    }

    const row = await upsertConnectorConfig({ ...next, credential, updatedBy: actorId }, trx);

    await recordConnectorAudit(trx, {
      actionType: "connector.configure",
      userId: actorId,
      previousValue: previous ? canonicalJson(previous) : null,
      newValue: canonicalJson(publicSnapshot(row)),
      note: "Configuração do Conector de e-mail atualizada",
    });

    if (changedCredential) {
      await recordConnectorAudit(trx, {
        actionType: "connector.credential_update",
        userId: actorId,
        note: "Credencial do Conector substituída (valor nunca registrado)",
      });
    }

    if (previous && previous.isActive !== next.isActive) {
      await recordConnectorAudit(trx, {
        actionType: next.isActive ? "connector.activate" : "connector.deactivate",
        userId: actorId,
        note: next.isActive ? "Conector de e-mail ativado" : "Conector de e-mail desativado",
      });
    }

    return toDto(row);
  });
}

/** Credencial decifrada somente no momento do envio, nunca persistida em claro. */
export function settingsOf(config: ConnectorConfigRow, sealed: SealedCredential): SmtpSettings {
  return {
    host: config.host as string,
    port: config.port as number,
    user: config.sender_email as string,
    password: decryptCredential(sealed),
    senderEmail: config.sender_email as string,
    senderName: config.sender_name ?? config.sender_email ?? "",
  };
}

/** Teste real ao destinatário escolhido pelo administrador: fora do outbox. */
export async function testEmailConnection(
  to: string,
  actorId: number,
): Promise<{ sent: true; provider: string }> {
  const config = await getConnectorConfig();
  const sealed = sealedCredential(config);

  if (!config?.host || !config.port || !config.sender_email || !sealed) {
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

  try {
    await sendEmail(settingsOf(config, sealed), { to, ...rendered });
    await markSyncResult({ lastSyncAt: new Date(), lastError: null });
    return { sent: true, provider: config.provider };
  } catch (error) {
    await markSyncResult({ lastSyncAt: new Date(), lastError: sanitizeProviderError(error) });
    throw new AppError("Não foi possível enviar o e-mail de teste.", 502, "connector_send_failed");
  }
}

export async function listPendingOperations(limit: number): Promise<PendingOperationDto[]> {
  const rows = await listOperations({ limit });
  return rows
    .filter((row) => row.status !== "sent")
    .map((row) => ({
      operationId: row.operation_id,
      eventType: row.event_type,
      protocol: row.protocol,
      recipientEmail: row.recipient_email,
      status: row.status,
      attempts: row.attempts,
      nextAttemptAt:
        row.status === "pending" || row.status === "failed_transient"
          ? toIso(row.next_attempt_at)
          : null,
      lastError: row.last_error,
      createdAt: toIso(row.created_at) as string,
    }));
}

export async function countPendingOperations(): Promise<number> {
  return countOperations("exhausted");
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
      if (operation.status === "sent") {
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

export { CONNECTOR_KIND_EMAIL };
