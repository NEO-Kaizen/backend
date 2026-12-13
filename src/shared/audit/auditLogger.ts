import type { Knex } from "knex";
import { AppError } from "../errors/AppError.ts";
import type { PermissionKey } from "../catalog/permissionCatalog.ts";
import {
  auditCatalog,
  isAuditEntityName,
  isComposedAuditAction,
  type AuditEntityType,
  type ChangeOrigin,
  type ComposedAuditAction,
} from "./auditCatalog.ts";
import { isRequestStatusTransitionAction, parseAuditedStatusName } from "./statusTransition.ts";

export interface AuditEntryBase {
  /** Identificador da entidade afetada. */
  entityId: string;
  /** Ator (quem executou). Nulo para ações de sistema. */
  userId: number | null;
  /** Valor anterior (texto livre), ex.: is_active antes. */
  previousValue?: string | null;
  newValue?: string | null;
  /** Justificativa interna da transição (nunca o retorno público). */
  note?: string | null;
  /** Snapshot do retorno público submetido na transição (só status público). */
  lastTechnicalMessage?: string | null;
  ipAddress?: string | null;
  previousMeeting?: { scheduledFor: string | null; link: string | null };
  /** Origem da alteração — restrita aos valores gravados pelo sistema. */
  changeOrigin?: ChangeOrigin | null;
  /**
   * Protocolo da solicitação vinculada ao evento. Obrigatório na prática para
   * entidades da Conversa, que não carregam o protocolo no `entityId`.
   */
  requestProtocol?: string | null;
  /**
   * Chaves de Permissão avaliadas na recusa (`*.access_denied`): ausentes no
   * gate ou presentes sem o vínculo suficiente (Custódia ou Posse) na linha.
   * Vazio nas demais ações: a chave que **autorizou** não é registrada.
   */
  deniedPermissionKeys?: readonly PermissionKey[];
}

async function findStatusIdByName(
  trx: Knex.Transaction,
  statusName: string | null,
): Promise<number | null> {
  if (!statusName) return null;
  const row = await trx("statuses")
    .where({ name: statusName })
    .first<{ status_id: number }>("status_id");
  return row?.status_id ?? null;
}

/**
 * Evento de auditoria tipado: `actionType` é restrito às ações válidas
 * da `entityType` escolhida (veja `auditCatalog`).
 */
export type AuditEntry<
  E extends AuditEntityType = AuditEntityType,
  A extends ComposedAuditAction<E> = ComposedAuditAction<E>,
> = AuditEntryBase & { entityType: E; actionType: A };

interface ActorProfileRow {
  profile_id: number;
  name: string;
}

/** Guard de linha do banco: `recordAudit` não confia em shape sem validar. */
function isActorProfileRow(value: unknown): value is ActorProfileRow {
  if (typeof value !== "object" || value === null) return false;
  if (!("profile_id" in value) || !("name" in value)) return false;
  return Number.isInteger(value.profile_id) && typeof value.name === "string";
}

/**
 * Snapshot do Perfil do ator no momento do evento. O nome fica congelado; o
 * ID é a identidade estável. Ações de sistema (`userId` nulo) não têm Perfil.
 */
async function resolveActorProfile(
  trx: Knex.Transaction,
  userId: number | null,
): Promise<ActorProfileRow | null> {
  if (userId === null) {
    return null;
  }

  const row: unknown = await trx("users as u")
    .join("profiles as p", "p.profile_id", "u.profile_id")
    .where("u.user_id", userId)
    .first("p.profile_id", "p.name");

  return isActorProfileRow(row) ? row : null;
}

/**
 * Registra um evento de auditoria na `audit_history`, dentro da MESMA
 * transação da operação de negócio (`trx`).
 *
 * A gravação é atômica com a operação: se o evento falhar, a exceção é
 * propagada e o service realiza rollback — a alteração nunca fica sem
 * histórico (e o contrário também não ocorre).
 *
 * Tipos inválidos (fora do `auditCatalog`) são erro de programação e também
 * lançam exceção para abortar a transação.
 *
 * Retorna o `audit_id` gerado — chave natural para correlacionar o evento de
 * negócio com outras projeções gravadas na mesma transação (ex.: Notificação).
 */
export async function recordAudit<E extends AuditEntityType, A extends ComposedAuditAction<E>>(
  trx: Knex.Transaction,
  entry: AuditEntryBase & { entityType: E; actionType: A },
): Promise<string> {
  if (
    !isAuditEntityName(entry.entityType) ||
    !isComposedAuditAction(entry.entityType, entry.actionType)
  ) {
    throw new AppError(
      `Evento de auditoria desconhecido: "${entry.entityType}" / "${entry.actionType}"`,
      500,
    );
  }

  const isStatusTransition =
    entry.entityType === "request" && isRequestStatusTransitionAction(entry.actionType);
  const [statusId, previousStatusId] = isStatusTransition
    ? await Promise.all([
        findStatusIdByName(trx, parseAuditedStatusName(entry.newValue)),
        findStatusIdByName(trx, parseAuditedStatusName(entry.previousValue)),
      ])
    : [null, null];

  if (isStatusTransition && statusId === null) {
    throw new AppError("Status de destino da transição não encontrado.", 500);
  }
  const actorProfile = await resolveActorProfile(trx, entry.userId);

  const rows = await trx("audit_history")
    .insert({
      entity_type: entry.entityType,
      entity_id: entry.entityId,
      action_type: entry.actionType,
      user_id: entry.userId,
      previous_value: entry.previousValue ?? null,
      new_value: entry.newValue ?? null,
      note: entry.note ?? null,
      last_technical_message: entry.lastTechnicalMessage ?? null,
      ip_address: entry.ipAddress ?? null,
      change_origin: entry.changeOrigin ?? null,
      request_protocol: entry.requestProtocol ?? null,
      status_id: statusId,
      previous_status_id: previousStatusId,
      transaction_id: trx.raw("pg_current_xact_id()"),
      ...(entry.previousMeeting && { previous_meeting: entry.previousMeeting }),
      ...(entry.actionType === "request.reopen" && { occurred_at: trx.raw("clock_timestamp()") }),
      actor_profile_id: actorProfile?.profile_id ?? null,
      actor_profile_name: actorProfile?.name ?? null,
      denied_permission_keys: entry.deniedPermissionKeys ? [...entry.deniedPermissionKeys] : [],
    })
    .returning("audit_id");

  const row = rows[0] as { audit_id: string | number } | undefined;
  if (!row) {
    throw new AppError("Não foi possível registrar o evento de auditoria.", 500);
  }

  return String(row.audit_id);
}

export { auditCatalog };
export type { AuditEntityType, ComposedAuditAction } from "./auditCatalog.ts";
