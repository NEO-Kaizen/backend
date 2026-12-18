import type { AuditEntityType } from "../../../shared/audit/auditCatalog.ts";
import type { StatusTimeInterval, StatusTimeByStatus } from "../../auditHistory/statusTime.ts";
import type { ProfileReference } from "../../../shared/types/profile.ts";

export interface AuditHistoryQuery {
  page?: number;
  limit?: number;
  entityType?: AuditEntityType;
  protocol?: string;
  /** Filtro por usuário (ator). */
  actorId?: number;
}

export interface AuditActor {
  /** `requester` identifica a ação anônima (sem conta) do Solicitante. */
  kind: "system" | "user" | "requester";
  userId: number | null;
  displayName: string | null;
  /**
   * Snapshot do Perfil do ator no momento do evento. `null` em ações de
   * sistema e em eventos anteriores ao snapshot — nunca inferido do nome.
   */
  profile: ProfileReference | null;
}

export interface AuditHistorySummary {
  audit_id: number;
  /** Valor persistido em `audit_history.entity_type`; histórico pode estar fora do catálogo. */
  entity_type: string;
  entity_type_label: string;
  action_type: string; // histórico pode conter ações fora do catálogo atual
  actor: AuditActor;
  occurred_at: string;
}

export interface AuditHistoryDetail {
  audit_id: number;
  /** Valor persistido em `audit_history.entity_type`; histórico pode estar fora do catálogo. */
  entity_type: string;
  entity_id: string;
  action_type: string;
  actor: AuditActor;
  previous_value: string | null;
  new_value: string | null;
  /** Justificativa interna da transição. */
  note: string | null;
  /** Snapshot do retorno público da transição (nunca concatenado em `note`). */
  last_technical_message: string | null;
  /** Reunião legada arquivada na reabertura, quando havia apenas projeção vigente. */
  previous_meeting?: { scheduledFor: string | null; link: string | null };
  ip_address: string | null;
  /** Valor persistido em `audit_history.change_origin`; histórico pode estar fora de `ChangeOrigin`. */
  change_origin: string | null;
  /** Chaves exigidas e ausentes nas recusas; vazio nas demais ações. */
  denied_permission_keys: string[];
  occurred_at: string;
}

export interface AuditActorOption {
  userId: number;
  displayName: string | null;
}

export interface AuditHistoryListResponse {
  items: AuditHistorySummary[];
  total: number;
  page: number;
  limit: number;
  /** Atores distintos presentes na trilha visível (respeitam filtros e custódia). */
  actors: AuditActorOption[];
}

export interface AuditLogExportRow {
  audit_id: number;
  occurred_at: string;
  entity_type: string;
  action_type: string;
  actor_name: string | null;
  entity_id: string;
  previous_value: string | null;
  new_value: string | null;
  note: string | null;
  last_technical_message: string | null;
  ip_address: string | null;
  change_origin: string | null;
}

export type StatusTimeResponse = {
  protocol: string;
  calculatedAt: string;
  intervals: StatusTimeInterval[];
  totalsByStatus: StatusTimeByStatus[];
  totalActiveMilliseconds: number;
  totalPausedMilliseconds: number;
};

export type { StatusTimeInterval, StatusTimeByStatus };
