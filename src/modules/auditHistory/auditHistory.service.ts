import fs from "node:fs/promises";
import db from "../../database/conection.ts";
import type { PermissionActor } from "../../shared/access/requestAccess.ts";
import {
  custodyFor,
  denyRequestAccess,
  hasAnyResponsibleCustody,
  recordAccessDeniedAttempt,
} from "../../shared/access/requestAccess.ts";
import { hasAdministrativeAuditOrigin } from "../../shared/access/custody.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import { BUSINESS_TIME_ZONE } from "../../shared/datetime/businessDay.ts";
import { resolveExportLogo } from "../../shared/export/exportLogo.ts";
import {
  auditLogExportFields,
  canViewSensitiveExportFields,
  parseFieldsParam,
  resolveFields,
} from "../../shared/export/exportPolicy.ts";
import { buildXlsx, pruneEmptyColumns } from "../../shared/utils/xlsx.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { resolvePrivateAttachmentPath } from "../../shared/storage/fileStorage.ts";
import { z } from "zod";
import type {
  AuditActor,
  AuditHistoryQuery,
  AuditHistorySummary,
  AuditHistoryDetail,
  AuditHistoryListResponse,
  AuditLogExportRow,
  StatusTimeResponse,
} from "../DTOs/auditHistory/AuditHistory.dto.ts";
import * as repository from "./auditHistory.repository.ts";
import type { AuditAccessScope } from "./auditHistory.repository.ts";
import { auditCatalog, isAuditEntityName } from "../../shared/audit/auditCatalog.ts";
import {
  isRequestStatusTransitionAction,
  parseAuditedStatusName,
} from "../../shared/audit/statusTransition.ts";
import {
  findRequestStatusContext,
  INITIAL_REQUEST_STATUS,
  type RequestStatusContext,
} from "../requests/requests.repository.ts";
import {
  calculateStatusTime,
  StatusTimeHistoryDivergenceError,
  type StatusTimeSummary,
  type StatusTimeTransition,
} from "./statusTime.ts";
import { toActorProfileSnapshot } from "../../shared/types/profile.ts";

/** Rótulo do catálogo; valores históricos fora dele caem no próprio nome persistido. */
function entityTypeLabel(entityType: string): string {
  return isAuditEntityName(entityType) ? auditCatalog[entityType].label : entityType;
}

/**
 * Ator do evento: usuário autenticado, Solicitante anônimo (`requester`) ou
 * sistema. O anônimo é identificado pela origem `requester` sem `user_id`.
 */
function auditActorKind(userId: number | null, changeOrigin: string | null): AuditActor["kind"] {
  if (userId !== null) return "user";
  return changeOrigin === "requester" ? "requester" : "system";
}

/** Recorte da Custódia `audit:read` para as consultas administrativas. */
function auditScopeFor(actor: PermissionActor): AuditAccessScope {
  const custody = custodyFor(actor, "audit:read");

  if (custody === "all") {
    return { responsibleUserId: null };
  }
  if (custody === "assigned") {
    return { responsibleUserId: actor.id };
  }

  throw new AppError("Acesso restrito à permissão audit:read", 403);
}

export async function listAuditHistoryLogs(
  filters: AuditHistoryQuery,
  actor: PermissionActor,
): Promise<AuditHistoryListResponse> {
  const { items, total } = await repository.listAuditHistory(filters, auditScopeFor(actor));

  const formatted: AuditHistorySummary[] = items.map((row) => ({
    audit_id: Number(row.audit_id),
    // Valores históricos podem estar fora do catálogo atual; o contrato expõe
    // o valor persistido e o label cai no fallback.
    entity_type: row.entity_type,
    entity_type_label: entityTypeLabel(row.entity_type),
    action_type: row.action_type,
    actor: {
      kind: auditActorKind(row.user_id === null ? null : Number(row.user_id), row.change_origin),
      userId: row.user_id,
      displayName: row.actor_name,
      profile: toActorProfileSnapshot(row.actor_profile_id, row.actor_profile_name),
    },
    occurred_at: row.occurred_at instanceof Date ? row.occurred_at.toISOString() : row.occurred_at,
  }));

  return {
    items: formatted,
    total,
    page: filters.page ?? 1,
    limit: filters.limit ?? 20,
  };
}

const previousMeetingSchema = z.object({
  scheduledFor: z.string().nullable(),
  link: z.string().nullable(),
});

function toDetail(
  row: NonNullable<Awaited<ReturnType<typeof repository.findAuditHistoryById>>>,
): AuditHistoryDetail {
  const occurredAt =
    row.occurred_at instanceof Date ? row.occurred_at.toISOString() : String(row.occurred_at);
  const userId = row.user_id === null ? null : Number(row.user_id);
  const previousMeeting =
    row.action_type === "request.reopen"
      ? previousMeetingSchema.safeParse(row.previous_meeting)
      : undefined;
  return {
    audit_id: Number(row.audit_id),
    entity_type: row.entity_type,
    entity_id: row.entity_id,
    action_type: row.action_type,
    actor: {
      kind: auditActorKind(userId, row.change_origin),
      userId,
      displayName: row.actor_name,
      profile: toActorProfileSnapshot(row.actor_profile_id, row.actor_profile_name),
    },
    previous_value: row.previous_value,
    new_value: row.new_value,
    note: row.note,
    last_technical_message: row.last_technical_message ?? null,
    ...(previousMeeting?.success ? { previous_meeting: previousMeeting.data } : {}),
    ip_address: row.ip_address ?? null,
    change_origin: row.change_origin,
    denied_permission_keys: row.denied_permission_keys ?? [],
    occurred_at: occurredAt,
  };
}

/**
 * Em `assigned`, o evento precisa pertencer a uma solicitação sob a Custódia
 * do ator. O vínculo explícito (`request_protocol`) cobre os eventos da
 * Conversa; as entidades antigas continuam resolvidas pela linha.
 */
async function assertAuditRowVisible(
  row: NonNullable<Awaited<ReturnType<typeof repository.findAuditHistoryById>>>,
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<void> {
  const scope = auditScopeFor(actor);
  if (scope.responsibleUserId === null) return;

  const protocol =
    row.request_protocol ??
    (await repository.findAuditTargetProtocol(row.entity_type, row.entity_id));
  const request = protocol ? await findRequestStatusContext(protocol) : undefined;
  const isVisible =
    request !== undefined &&
    hasAnyResponsibleCustody(actor, "audit:read", [
      request.assignee_user_id,
      request.mapping_assignee_user_id,
    ]);

  if (!isVisible) {
    await recordAccessDeniedAttempt(
      protocol ?? `audit:${row.audit_id}`,
      actor.id,
      ipAddress,
      "audit:read sem custódia",
      ["audit:read"],
    );
    throw new AppError("Log não encontrado", 404);
  }
}

/**
 * Detalhe administrativo. Em `assigned`, o evento precisa pertencer a uma
 * solicitação sob a Custódia do ator; a recusa é o mesmo 404 do id inexistente.
 */
export async function getAuditHistoryDetail(
  auditId: number,
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<AuditHistoryDetail> {
  const row = await repository.findAuditHistoryById(auditId);
  if (!row) {
    await recordAccessDeniedAttempt(
      `audit:${auditId}`,
      actor.id,
      ipAddress,
      "audit:read log inexistente",
    );
    throw new AppError("Log não encontrado", 404);
  }

  await assertAuditRowVisible(row, actor, ipAddress);
  return toDetail(row);
}

/**
 * Extrai os ids de anexo do snapshot canônico de um evento da Conversa. O
 * evento prova o vínculo: só o anexo que aparece no `previous_value` ou no
 * `new_value` pode ser baixado pela Auditoria.
 */
function snapshotAttachmentIds(value: string | null): Set<string> {
  const ids = new Set<string>();
  if (!value) return ids;

  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return ids;
  }

  if (typeof parsed !== "object" || parsed === null || !("attachments" in parsed)) return ids;
  const attachments: unknown = (parsed as { attachments?: unknown }).attachments;
  if (!Array.isArray(attachments)) return ids;

  for (const attachment of attachments as unknown[]) {
    if (
      typeof attachment === "object" &&
      attachment !== null &&
      "id" in attachment &&
      typeof (attachment as { id?: unknown }).id === "string"
    ) {
      ids.add((attachment as { id: string }).id);
    }
  }

  return ids;
}

/**
 * Download do binário de um anexo pela Auditoria. Exige `audit:read` + Custódia
 * do evento e valida que o UUID pertence ao snapshot daquele evento. Anexo
 * removido da Conversa continua no armazenamento privado e só sai por aqui.
 */
export async function getAuditAttachmentDownload(
  auditId: number,
  attachmentId: string,
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<{ filePath: string; fileName: string; mimeType: string }> {
  const row = await repository.findAuditHistoryById(auditId);
  if (!row) {
    await recordAccessDeniedAttempt(
      `audit:${auditId}`,
      actor.id,
      ipAddress,
      "audit:read log inexistente",
    );
    throw new AppError("Log não encontrado", 404);
  }

  await assertAuditRowVisible(row, actor, ipAddress);

  if (row.entity_type !== "conversation_message") {
    throw new AppError("Anexo não encontrado", 404);
  }

  const linkedAttachmentIds = new Set([
    ...snapshotAttachmentIds(row.previous_value),
    ...snapshotAttachmentIds(row.new_value),
  ]);
  if (!linkedAttachmentIds.has(attachmentId)) {
    throw new AppError("Anexo não encontrado", 404);
  }

  const attachment = await repository.findAuditAttachment(attachmentId, row.entity_id);
  if (!attachment) throw new AppError("Anexo não encontrado", 404);

  const filePath = resolvePrivateAttachmentPath(attachment.file_path);
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) throw new Error("not a file");
  } catch {
    throw new AppError("Anexo não encontrado", 404);
  }

  return {
    filePath,
    fileName: attachment.file_name,
    mimeType: attachment.content_type,
  };
}

function parseStatusTransition(
  value: string | null,
  snapshotStatusId: number | string | null,
  statusIdByName: ReadonlyMap<string, number>,
  statusNameById: ReadonlyMap<number, string>,
): { status: string | null; statusId: number | undefined } {
  const parsedStatusName = parseAuditedStatusName(value);
  if (parsedStatusName === null) return { status: null, statusId: undefined };

  const statusId = readStatusId(snapshotStatusId) ?? statusIdByName.get(parsedStatusName);
  return {
    status:
      statusId !== undefined
        ? (statusNameById.get(statusId) ?? parsedStatusName)
        : parsedStatusName,
    statusId,
  };
}

function readStatusId(value: number | string | null): number | undefined {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && Number.isInteger(Number(value))) return Number(value);
  return undefined;
}

async function calculateStatusTimeForRequest(
  request: NonNullable<Awaited<ReturnType<typeof findRequestStatusContext>>>,
  now: Date,
): Promise<StatusTimeSummary> {
  const [statuses, auditRows] = await Promise.all([
    repository.listStatuses(),
    repository.listAuditHistoryByProtocol(request.protocol),
  ]);
  const statusIdByName = new Map(statuses.map((status) => [status.name, status.status_id]));
  const statusNameById = new Map(statuses.map((status) => [status.status_id, status.name]));
  const pausedStatusIds = statuses
    .filter((status) => status.is_paused)
    .map((status) => status.status_id);
  const terminalStatusIds = statuses
    .filter((status) => status.is_terminal)
    .map((status) => status.status_id);

  const chronologicalRows = [...auditRows].reverse();
  const transitions: StatusTimeTransition[] = [];

  for (const row of chronologicalRows) {
    if (!isRequestStatusTransitionAction(row.action_type)) continue;

    const statusTransition = parseStatusTransition(
      row.new_value,
      row.status_id,
      statusIdByName,
      statusNameById,
    );
    if (!statusTransition.status) {
      throw new AppError(
        "A transição não contém um Status válido na auditoria.",
        409,
        "STATUS_HISTORY_DIVERGENCE",
      );
    }

    const occurredAt =
      row.occurred_at instanceof Date ? row.occurred_at : new Date(String(row.occurred_at));
    if (Number.isNaN(occurredAt.getTime())) {
      throw new AppError(
        "A transição contém uma data inválida na auditoria.",
        409,
        "STATUS_HISTORY_DIVERGENCE",
      );
    }

    transitions.push({
      status: statusTransition.status,
      statusId: statusTransition.statusId,
      occurredAt,
    });
  }

  const openedAt =
    request.created_at instanceof Date ? request.created_at : new Date(String(request.created_at));
  if (Number.isNaN(openedAt.getTime())) {
    throw new AppError("Data de abertura da solicitação inválida", 500);
  }

  const earliestAuditRow = chronologicalRows.find((row) =>
    isRequestStatusTransitionAction(row.action_type),
  );
  const previousStatus = parseStatusTransition(
    earliestAuditRow?.previous_value ?? null,
    earliestAuditRow?.previous_status_id ?? null,
    statusIdByName,
    statusNameById,
  );
  const currentStatus = request.current_status_name;
  if (!currentStatus) {
    throw new AppError("Status atual da solicitação inválido", 500);
  }
  const initialStatus = previousStatus.status ?? INITIAL_REQUEST_STATUS;
  if (!previousStatus.status && earliestAuditRow) {
    throw new AppError(
      "Não foi possível reconstruir o Status inicial a partir da auditoria.",
      409,
      "STATUS_HISTORY_DIVERGENCE",
    );
  }

  try {
    return calculateStatusTime({
      openedAt,
      initialStatus,
      initialStatusId: previousStatus.statusId ?? statusIdByName.get(INITIAL_REQUEST_STATUS),
      currentStatus,
      currentStatusId: request.current_status_id !== null ? request.current_status_id : undefined,
      currentIsTerminal: request.current_is_terminal,
      pausedStatusIds,
      terminalStatusIds,
      transitions,
      now,
    });
  } catch (error) {
    if (error instanceof StatusTimeHistoryDivergenceError) {
      throw new AppError(
        "A trilha de auditoria diverge do Status atual da solicitação.",
        409,
        "STATUS_HISTORY_DIVERGENCE",
      );
    }
    throw error;
  }
}

async function assertRequestCustody(
  protocol: string,
  request: RequestStatusContext | undefined,
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<RequestStatusContext> {
  if (!request) {
    await denyRequestAccess(protocol.trim(), actor.id, ipAddress, "request:read sem custódia", [
      "request:read",
    ]);
    throw new AppError("Solicitação não encontrada", 404);
  }

  if (
    !hasAnyResponsibleCustody(actor, "request:read", [
      request.assignee_user_id,
      request.mapping_assignee_user_id,
    ])
  ) {
    await denyRequestAccess(protocol.trim(), actor.id, ipAddress, "request:read sem custódia", [
      "request:read",
    ]);
  }
  return request;
}

async function findCustodiedRequest(
  protocol: string,
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<RequestStatusContext> {
  return assertRequestCustody(
    protocol,
    await findRequestStatusContext(protocol.trim()),
    actor,
    ipAddress,
  );
}

export async function getStatusTimesByProtocol(
  protocol: string,
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<StatusTimeResponse> {
  const request = await findCustodiedRequest(protocol, actor, ipAddress);

  const calculatedAt = new Date();
  const summary = await calculateStatusTimeForRequest(request, calculatedAt);

  return {
    protocol: request.protocol,
    calculatedAt: calculatedAt.toISOString(),
    intervals: summary.intervals,
    totalsByStatus: summary.totalsByStatus,
    totalActiveMilliseconds: summary.totalActiveMilliseconds,
    totalPausedMilliseconds: summary.totalPausedMilliseconds,
  };
}

/**
 * Timeline de auditoria por protocolo (`GET /audit-logs/:protocol`, issue
 * #124). Acesso: Administrador/Visualizador (admin-like) ou ANALYST_ASSIGNEE da
 * solicitação (responsável da triagem ou designado do mapeamento).
 */
export async function listAuditLogsByProtocol(
  protocol: string,
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<AuditHistoryDetail[]> {
  const request = await findCustodiedRequest(protocol, actor, ipAddress);

  const rows = await repository.listAuditHistoryByProtocol(request.protocol);
  return rows.map((row) => toDetail(row));
}

export interface AuditLogXlsxExport {
  buffer: Buffer;
  filename: string;
}

const filenameDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export async function exportAuditLogsXlsx(
  filters: Pick<AuditHistoryQuery, "entityType" | "actorId">,
  requestedFields: unknown,
  actor: PermissionActor,
  ipAddress: string | null,
  presetId: number | null,
): Promise<AuditLogXlsxExport> {
  const scope = auditScopeFor(actor);
  const columns = resolveFields(
    auditLogExportFields,
    canViewSensitiveExportFields(actor.permissions),
    parseFieldsParam(requestedFields),
  );

  const rows = (await repository.listAuditHistoryForExport(filters, scope)).map(
    (row): AuditLogExportRow => ({
      audit_id: Number(row.audit_id),
      occurred_at:
        row.occurred_at instanceof Date ? row.occurred_at.toISOString() : String(row.occurred_at),
      entity_type: row.entity_type,
      action_type: row.action_type,
      actor_name: row.actor_name,
      entity_id: row.entity_id,
      previous_value: row.previous_value,
      new_value: row.new_value,
      note: row.note,
      last_technical_message: row.last_technical_message ?? null,
      ip_address: row.ip_address ?? null,
      change_origin: row.change_origin,
    }),
  );

  // Remove colunas sem nenhum valor para evitar planilhas "brancas".
  const effectiveColumns = pruneEmptyColumns(columns, rows);
  const logo = await resolveExportLogo();
  const buffer = await buildXlsx("Histórico de Logs", effectiveColumns, rows, {
    title: "Histórico de Logs",
    logo,
  });

  await db.transaction(async (trx) => {
    await recordAudit(trx, {
      entityType: "report",
      actionType: "report.export_audit_logs",
      entityId: presetId ? `preset:${presetId}` : "audit_logs",
      userId: actor.id,
      newValue: JSON.stringify({
        format: "xlsx",
        rowCount: rows.length,
        fields: effectiveColumns.map((column) => column.key),
        filters,
        presetId,
      }),
      ipAddress,
      changeOrigin: hasAdministrativeAuditOrigin(actor.permissions) ? "admin" : "internal",
    });
  });

  return {
    buffer,
    filename: `audit-logs-${filenameDateFormatter.format(new Date())}.xlsx`,
  };
}
