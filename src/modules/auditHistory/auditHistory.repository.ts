import db from "../../database/conection.ts";
import type { AuditHistoryQuery } from "../DTOs/auditHistory/AuditHistory.dto.ts";
import { auditActionLabels, auditCatalog } from "../../shared/audit/auditCatalog.ts";
import { AUDIT_TIME_ZONE } from "./auditHistory.presentation.ts";

interface AuditSummaryRow {
  audit_id: number;
  entity_type: string;
  entity_id: string;
  note: string | null;
  action_type: string;
  user_id: number | null;
  actor_name: string | null;
  occurred_at: Date;
}

interface AuditCountRow {
  total: number | string;
}

interface AuditHistoryDetailRow {
  audit_id: number | string;
  entity_type: string;
  entity_id: string;
  action_type: string;
  user_id: number | string | null;
  actor_name: string | null;
  previous_value: string | null;
  new_value: string | null;
  note: string | null;
  last_technical_message: string | null;
  ip_address: string | null;
  change_origin: string | null;
  occurred_at: Date | string;
}

const ACTOR_NAME = "CASE WHEN a.user_id IS NULL THEN 'Sistema' ELSE COALESCE(u.full_name, '—') END";

function literalPattern(value: string): string {
  return "%" + value.replace(/[!%_]/g, "!$&") + "%";
}

/** Normaliza texto para comparar rótulos sem diferenciar caixa ou acento. */
function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/**
 * Códigos cujos rótulos contêm o termo. A busca precisa encontrar o que a tela
 * exibe ("Solicitação atribuída"), não só o código persistido ("request.assign").
 */
function findLabelMatches(term: string): { actionTypes: string[]; entityTypes: string[] } {
  const normalizedTerm = normalizeSearchText(term);

  return {
    actionTypes: Object.entries(auditActionLabels)
      .filter(([, label]) => normalizeSearchText(label).includes(normalizedTerm))
      .map(([actionType]) => actionType),
    entityTypes: Object.entries(auditCatalog)
      .filter(([, entity]) => normalizeSearchText(entity.label).includes(normalizedTerm))
      .map(([entityType]) => entityType),
  };
}

function filteredAuditHistory(filters: AuditHistoryQuery) {
  const query = db("audit_history as a").leftJoin("users as u", "u.user_id", "a.user_id");
  if (filters.entityType) query.where("a.entity_type", filters.entityType);
  if (filters.actionType) query.where("a.action_type", filters.actionType);
  if (filters.from) {
    query.whereRaw("a.occurred_at >= (?::date::timestamp AT TIME ZONE ?)", [
      filters.from,
      AUDIT_TIME_ZONE,
    ]);
  }
  if (filters.to) {
    query.whereRaw("a.occurred_at < ((?::date + 1)::timestamp AT TIME ZONE ?)", [
      filters.to,
      AUDIT_TIME_ZONE,
    ]);
  }
  if (filters.user) {
    query.whereRaw(`${ACTOR_NAME} ILIKE ? ESCAPE '!'`, [literalPattern(filters.user)]);
  }
  if (filters.search) {
    const pattern = literalPattern(filters.search);
    const labelMatches = findLabelMatches(filters.search);
    query.where((search) => {
      search.whereRaw(`${ACTOR_NAME} ILIKE ? ESCAPE '!'`, [pattern]);
      for (const column of [
        "a.action_type",
        "a.entity_type",
        "a.entity_id",
        "a.note",
        "a.audit_id",
      ]) {
        search.orWhereRaw("??::text ILIKE ? ESCAPE '!'", [column, pattern]);
      }
      if (labelMatches.actionTypes.length > 0) {
        search.orWhereIn("a.action_type", labelMatches.actionTypes);
      }
      if (labelMatches.entityTypes.length > 0) {
        search.orWhereIn("a.entity_type", labelMatches.entityTypes);
      }
    });
  }
  return query;
}

function selectAuditHistory(filters: AuditHistoryQuery) {
  const order = filters.order ?? "desc";
  return filteredAuditHistory(filters)
    .select<AuditSummaryRow[]>(
      "a.audit_id",
      "a.entity_type",
      "a.entity_id",
      "a.note",
      "a.action_type",
      "a.user_id",
      "u.full_name as actor_name",
      "a.occurred_at",
    )
    .orderBy("a.occurred_at", order)
    .orderBy("a.audit_id", order);
}

export async function listAuditHistory(
  filters: AuditHistoryQuery,
): Promise<{ items: AuditSummaryRow[]; total: number }> {
  const page = filters.page ?? 1;
  const limit = filters.limit ?? 20;
  const [items, count] = await Promise.all([
    selectAuditHistory(filters)
      .limit(limit)
      .offset((page - 1) * limit),
    filteredAuditHistory(filters).first<AuditCountRow>(db.raw("COUNT(*) AS total")),
  ]);
  return { items, total: Number(count?.total ?? 0) };
}

export async function listAuditHistoryForExport(
  filters: AuditHistoryQuery,
): Promise<AuditSummaryRow[]> {
  return selectAuditHistory(filters);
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
      "a.previous_value",
      "a.new_value",
      "a.note",
      "a.last_technical_message",
      "a.ip_address",
      "a.change_origin",
      "a.occurred_at",
    )
    .where("a.audit_id", auditId)
    .first<AuditHistoryDetailRow>();
}

/**
 * Timeline de auditoria de uma solicitação (alias `GET /audit-logs/:protocol`,
 * issue #124): registros `request.*` cujo `entity_id` é o protocolo, do mais
 * recente ao mais antigo.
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
      "a.previous_value",
      "a.new_value",
      "a.note",
      "a.last_technical_message",
      "a.ip_address",
      "a.change_origin",
      "a.occurred_at",
    )
    .where("a.entity_type", "request")
    .andWhere("a.entity_id", protocol)
    .orderBy("a.occurred_at", "desc")
    .orderBy("a.audit_id", "desc")
    .then((rows) => rows as AuditHistoryDetailRow[]);
}
