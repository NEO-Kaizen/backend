import type { Knex } from "knex";
import { escapeLike } from "../../shared/utils/likePattern.ts";
import db from "../../database/conection.ts";
import { CURRENT_MAPPING_ASSIGNEE_JOIN } from "../../shared/access/currentMapping.ts";
import type {
  AuditHistoryFilters,
  AuditHistoryQuery,
} from "../DTOs/auditHistory/AuditHistory.dto.ts";
import { whereBusinessDayRange } from "../../shared/datetime/businessDay.ts";

/** Recorte de linhas da listagem administrativa; `null` = Custódia `all`. */
export interface AuditAccessScope {
  readonly responsibleUserId: number | null;
}

interface AuditSummaryRow {
  audit_id: number;
  entity_type: string;
  action_type: string;
  user_id: number | null;
  actor_name: string | null;
  actor_profile_id: number | null;
  actor_profile_name: string | null;
  change_origin: string | null;
  occurred_at: Date;
}

interface AuditCountRow {
  total: number | string;
}

export interface StatusRow {
  status_id: number;
  name: string;
  is_paused: boolean;
  is_terminal: boolean;
}

interface AuditHistoryDetailRow {
  audit_id: number | string;
  entity_type: string;
  entity_id: string;
  action_type: string;
  user_id: number | string | null;
  actor_name: string | null;
  actor_profile_id: number | null;
  actor_profile_name: string | null;
  request_protocol: string | null;
  previous_value: string | null;
  new_value: string | null;
  note: string | null;
  last_technical_message: string | null;
  previous_meeting: unknown;
  ip_address: string | null;
  change_origin: string | null;
  denied_permission_keys: string[] | null;
  occurred_at: Date | string;
  status_id: number | string | null;
  previous_status_id: number | string | null;
}

/** Protocolos das solicitações em que o ator é o Responsável da triagem. */
function responsibleProtocols(userId: number) {
  return db("requests as r")
    .join("details_professional as dp", "dp.professional_id", "r.professional_id")
    .where("dp.user_id", userId)
    .select("r.protocol");
}

/**
 * Protocolos em que o ator é o Responsável da fase ativa da Conversa: o
 * designado do mapeamento corrente ou, quando não há designação, o Responsável
 * da triagem. Mesma regra de `responsavelFaseAtiva` em conversations.service.
 */
function conversationResponsibleProtocols(userId: number) {
  return db("requests")
    .joinRaw(CURRENT_MAPPING_ASSIGNEE_JOIN)
    .leftJoin(
      "details_professional as triage_professional",
      "triage_professional.professional_id",
      "requests.professional_id",
    )
    .leftJoin("users as triage_user", "triage_user.user_id", "triage_professional.user_id")
    .whereRaw("COALESCE(mapping_user.user_id, triage_user.user_id) = ?", [userId])
    .select("requests.protocol");
}

/** `mapping_id` textual das solicitações sob a Custódia do ator. */
function responsibleMappingIds(userId: number) {
  return db("mappings as m")
    .join("requests as r", "r.request_id", "m.request_id")
    .join("details_professional as dp", "dp.professional_id", "r.professional_id")
    .where("dp.user_id", userId)
    .select(db.raw("m.mapping_id::text"));
}

/** `pending_item_id` textual das solicitações sob a Custódia do ator. */
function responsiblePendingItemIds(userId: number) {
  return db("pending_items as pi")
    .join("requests as r", "r.request_id", "pi.request_id")
    .join("details_professional as dp", "dp.professional_id", "r.professional_id")
    .where("dp.user_id", userId)
    .select(db.raw("pi.pending_item_id::text"));
}

/**
 * Aplica o recorte `assigned` à listagem. Eventos ligados a solicitações do
 * Responsável entram; entidades globais (`user`, `settings`) ficam fora. As
 * chaves de `pending_item` podem guardar o protocolo (criação) ou o id do item
 * (resposta/revisão), então as duas formas são aceitas.
 */
function applyAuditScope(builder: Knex.QueryBuilder, scope: AuditAccessScope): void {
  if (scope.responsibleUserId === null) return;

  const userId = scope.responsibleUserId;

  builder.where((where) => {
    where
      .where((requestScope) => {
        requestScope
          .whereIn("a.entity_type", ["request", "prioritization", "sla_pause"])
          .whereIn("a.entity_id", responsibleProtocols(userId));
      })
      .orWhere((mappingScope) => {
        mappingScope
          .where("a.entity_type", "mapping")
          .whereIn("a.entity_id", responsibleMappingIds(userId));
      })
      .orWhere((pendingScope) => {
        pendingScope.where("a.entity_type", "pending_item").where((pendingTarget) => {
          pendingTarget
            .whereIn("a.entity_id", responsibleProtocols(userId))
            .orWhereIn("a.entity_id", responsiblePendingItemIds(userId));
        });
      })
      .orWhere((conversationScope) => {
        conversationScope
          .whereIn("a.entity_type", ["conversation", "conversation_message"])
          .whereIn("a.request_protocol", conversationResponsibleProtocols(userId));
      });
  });
}

/** Ids de mapeamento textual da solicitação, para o filtro por protocolo. */
function mappingIdsForProtocol(protocol: string) {
  return db("mappings as m")
    .join("requests as r", "r.request_id", "m.request_id")
    .where("r.protocol", protocol)
    .select(db.raw("m.mapping_id::text"));
}

/** Ids de pendência textual da solicitação, para o filtro por protocolo. */
function pendingItemIdsForProtocol(protocol: string) {
  return db("pending_items as pi")
    .join("requests as r", "r.request_id", "pi.request_id")
    .where("r.protocol", protocol)
    .select(db.raw("pi.pending_item_id::text"));
}

/**
 * Recorte por solicitação na listagem administrativa. O vínculo explícito
 * (`request_protocol`) cobre os eventos da Conversa; as entidades históricas
 * continuam resolvidas pelas suas próprias chaves.
 */
function applyProtocolFilter(builder: Knex.QueryBuilder, protocol: string): void {
  builder.where((where) => {
    where
      .where("a.request_protocol", protocol)
      .orWhere((requestScope) => {
        requestScope
          .whereIn("a.entity_type", ["request", "prioritization"])
          .where("a.entity_id", protocol);
      })
      .orWhere((mappingScope) => {
        mappingScope
          .where("a.entity_type", "mapping")
          .whereIn("a.entity_id", mappingIdsForProtocol(protocol));
      })
      .orWhere((pendingScope) => {
        pendingScope.where("a.entity_type", "pending_item").where((pendingTarget) => {
          pendingTarget
            .where("a.entity_id", protocol)
            .orWhereIn("a.entity_id", pendingItemIdsForProtocol(protocol));
        });
      });
  });
}

/** Escapa curingas do LIKE para que a busca do usuário seja literal. */
function likePattern(term: string): string {
  return `%${escapeLike(term)}%`;
}

/**
 * Filtros comuns da listagem, da contagem e da exportação. Exige os aliases
 * `a` (audit_history) e `u` (users, ator) na consulta.
 */
function applyAuditFilters(builder: Knex.QueryBuilder, filters: AuditHistoryFilters): void {
  if (filters.entityType) {
    builder.where("a.entity_type", filters.entityType);
  }
  if (filters.actorId) {
    builder.where("a.user_id", filters.actorId);
  }
  if (filters.actionType) {
    builder.where("a.action_type", filters.actionType);
  }
  if (filters.user) {
    builder.whereRaw("u.full_name ILIKE ?", [likePattern(filters.user)]);
  }
  if (filters.from || filters.to) {
    whereBusinessDayRange(builder, "a.occurred_at", { from: filters.from, to: filters.to });
  }
  if (filters.search) {
    const pattern = likePattern(filters.search);
    builder.where((search) => {
      search
        .whereRaw("u.full_name ILIKE ?", [pattern])
        .orWhereRaw("a.action_type ILIKE ?", [pattern])
        .orWhereRaw("a.entity_type ILIKE ?", [pattern])
        .orWhereRaw("a.entity_id ILIKE ?", [pattern])
        .orWhereRaw("a.request_protocol ILIKE ?", [pattern])
        .orWhereRaw("a.note ILIKE ?", [pattern]);
    });
  }
}

function applyAuditOrder(builder: Knex.QueryBuilder, order: "asc" | "desc" | undefined): void {
  const direction = order ?? "desc";
  builder.orderBy("a.occurred_at", direction).orderBy("a.audit_id", direction);
}

export async function listAuditHistory(
  filters: AuditHistoryQuery,
  scope: AuditAccessScope,
): Promise<{ items: AuditSummaryRow[]; total: number }> {
  const query = db("audit_history as a")
    .leftJoin("users as u", "u.user_id", "a.user_id")
    .select(
      "a.audit_id",
      "a.entity_type",
      "a.action_type",
      "a.user_id",
      "u.full_name as actor_name",
      "a.actor_profile_id",
      "a.actor_profile_name",
      "a.change_origin",
      "a.occurred_at",
    );

  applyAuditOrder(query, filters.order);
  applyAuditFilters(query, filters);
  if (filters.protocol) {
    applyProtocolFilter(query, filters.protocol);
  }
  applyAuditScope(query, scope);

  const countQuery = db("audit_history as a").leftJoin("users as u", "u.user_id", "a.user_id");
  applyAuditFilters(countQuery, filters);
  if (filters.protocol) {
    applyProtocolFilter(countQuery, filters.protocol);
  }
  applyAuditScope(countQuery, scope);

  const totalRow = await countQuery.first<AuditCountRow>(db.raw("COUNT(*)::int AS total"));
  const total = Number(totalRow?.total ?? 0);

  const page = filters.page ?? 1;
  const limit = filters.limit ?? 20;
  const offset = (page - 1) * limit;
  const items = (await query.limit(limit).offset(offset)) as AuditSummaryRow[];

  return { items, total };
}

export async function listAuditActors(
  filters: Pick<AuditHistoryQuery, "entityType" | "protocol">,
  scope: AuditAccessScope,
): Promise<Array<{ user_id: number | string; full_name: string | null }>> {
  const query = db("audit_history as a")
    .join("users as u", "u.user_id", "a.user_id")
    .whereNotNull("a.user_id")
    .distinct("a.user_id", "u.full_name")
    .orderBy("u.full_name", "asc");

  if (filters.entityType) {
    query.where("a.entity_type", filters.entityType);
  }
  if (filters.protocol) {
    applyProtocolFilter(query, filters.protocol);
  }
  applyAuditScope(query, scope);

  return (await query) as Array<{ user_id: number | string; full_name: string | null }>;
}

export async function listAuditHistoryForExport(
  filters: AuditHistoryFilters,
  scope: AuditAccessScope,
): Promise<AuditHistoryDetailRow[]> {
  const query = db("audit_history as a")
    .leftJoin("users as u", "u.user_id", "a.user_id")
    .select(
      "a.audit_id",
      "a.entity_type",
      "a.entity_id",
      "a.action_type",
      "a.user_id",
      "u.full_name as actor_name",
      "a.previous_value",
      "a.new_value",
      "a.note",
      "a.last_technical_message",
      "a.ip_address",
      "a.change_origin",
      "a.occurred_at",
    );

  applyAuditOrder(query, filters.order);
  applyAuditFilters(query, filters);
  applyAuditScope(query, scope);

  return query as Promise<AuditHistoryDetailRow[]>;
}

export async function findAuditHistoryById(
  auditId: number,
): Promise<AuditHistoryDetailRow | undefined> {
  return db("audit_history as a")
    .leftJoin("users as u", "u.user_id", "a.user_id")
    .select(
      "a.audit_id",
      "a.entity_type",
      "a.entity_id",
      "a.action_type",
      "a.user_id",
      "u.full_name as actor_name",
      "a.actor_profile_id",
      "a.actor_profile_name",
      "a.request_protocol",
      "a.previous_value",
      "a.new_value",
      "a.note",
      "a.last_technical_message",
      "a.previous_meeting",
      "a.ip_address",
      "a.change_origin",
      "a.denied_permission_keys",
      "a.occurred_at",
      "a.status_id",
      "a.previous_status_id",
    )
    .where("a.audit_id", auditId)
    .first<AuditHistoryDetailRow>();
}

/**
 * Resolve o protocolo da solicitação ligada ao evento. Entidades sem vínculo
 * de linha (`user`, `settings`) devolvem `null` — visíveis apenas em `all`.
 */
export async function findAuditTargetProtocol(
  entityType: string,
  entityId: string,
): Promise<string | null> {
  switch (entityType) {
    case "request":
    case "prioritization":
    case "sla_pause":
      return entityId;

    case "mapping": {
      const row = await db("mappings as m")
        .join("requests as r", "r.request_id", "m.request_id")
        .whereRaw("m.mapping_id::text = ?", [entityId])
        .first<{ protocol: string }>("r.protocol");
      return row?.protocol ?? null;
    }

    case "pending_item": {
      const byProtocol = await db("requests")
        .where({ protocol: entityId })
        .first<{ protocol: string }>("protocol");
      if (byProtocol) return byProtocol.protocol;

      const byItem = await db("pending_items as pi")
        .join("requests as r", "r.request_id", "pi.request_id")
        .whereRaw("pi.pending_item_id::text = ?", [entityId])
        .first<{ protocol: string }>("r.protocol");
      return byItem?.protocol ?? null;
    }

    case "conversation": {
      const row = await db("request_conversations as c")
        .join("requests as r", "r.request_id", "c.request_id")
        .whereRaw("c.conversation_id::text = ?", [entityId])
        .first<{ protocol: string }>("r.protocol");
      return row?.protocol ?? null;
    }

    case "conversation_message": {
      const row = await db("conversation_messages as m")
        .join("request_conversations as c", "c.conversation_id", "m.conversation_id")
        .join("requests as r", "r.request_id", "c.request_id")
        .whereRaw("m.message_id::text = ?", [entityId])
        .first<{ protocol: string }>("r.protocol");
      return row?.protocol ?? null;
    }

    default:
      return null;
  }
}

/**
 * Anexo vinculado à Mensagem de um evento de Auditoria. A rota de download
 * valida antes que o UUID aparece no snapshot do evento; aqui a linha é lida
 * mesmo quando `removed_at` está preenchido.
 */
export async function findAuditAttachment(
  attachmentId: string,
  messageId: string,
): Promise<{
  file_path: string;
  file_name: string;
  content_type: string;
} | null> {
  const row = await db("attachments")
    .where({ attachment_id: attachmentId, conversation_message_id: messageId })
    .first<{ file_path: string; file_name: string; content_type: string }>(
      "file_path",
      "file_name",
      "content_type",
    );

  return row ?? null;
}

/**
 * Timeline de auditoria de uma solicitação (alias `GET /audit-logs/:protocol`,
 * issue #124): eventos `request.*` cujo `entity_id` é o protocolo e eventos da
 * Conversa vinculados por `request_protocol`, do mais recente ao mais antigo.
 */
export async function listAuditHistoryByProtocol(
  protocol: string,
): Promise<AuditHistoryDetailRow[]> {
  return db("audit_history as a")
    .leftJoin("users as u", "u.user_id", "a.user_id")
    .select(
      "a.audit_id",
      "a.entity_type",
      "a.entity_id",
      "a.action_type",
      "a.user_id",
      "u.full_name as actor_name",
      "a.actor_profile_id",
      "a.actor_profile_name",
      "a.request_protocol",
      "a.previous_value",
      "a.new_value",
      "a.note",
      "a.last_technical_message",
      "a.previous_meeting",
      "a.ip_address",
      "a.change_origin",
      "a.denied_permission_keys",
      "a.occurred_at",
      "a.status_id",
      "a.previous_status_id",
    )
    .where((where) => {
      where.where("a.request_protocol", protocol).orWhere((requestScope) => {
        requestScope.where("a.entity_type", "request").andWhere("a.entity_id", protocol);
      });
    })
    .orderBy("a.occurred_at", "desc")
    .orderBy("a.audit_id", "desc")
    .then((rows) => rows as AuditHistoryDetailRow[]);
}

export async function listStatuses(): Promise<StatusRow[]> {
  return db("statuses")
    .select("status_id", "name", "is_paused", "is_terminal")
    .then((rows) => rows as StatusRow[]);
}
