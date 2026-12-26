import type { RequestPriority, RequestStatus } from "./requests.ts";
import type { PaginatedResponse } from "./pagination.ts";

export interface RequestSummary {
  protocol: string;
  createdAt: string;
  processName: string;
  priority: RequestPriority | null;
  status: RequestStatus;
  assignee: string | null;
  /**
   * Designado do mapeamento: custódia em `requests.mapping_professional_id`
   * (não o executor `mappings.professional_id` — `docs/rules/assignment.md`).
   */
  mappingAssignee: string | null;
  requesterName: string;
  /**
   * Foto de perfil (`users.avatar_url`) da conta vinculada ao solicitante.
   * `null` sem conta vinculada, sem foto ou na consulta anônima por e-mail.
   */
  requesterAvatarUrl: string | null;
}

/** Classificação publicada pelo Motor de SLA; nunca recalculada na fila. */
export type SlaClassification = "em-curso" | "no-limite" | "violado" | "cumprido";

/** Códigos estáveis da explicação de SLA indeterminado. */
export type SlaReasonCode =
  | "sem-avaliacao"
  | "sem-prioridade"
  | "aguardando-publicacao"
  | "politica-inaplicavel"
  | "configuracao-incompleta"
  | "historico-insuficiente"
  | "informacao-insuficiente"
  | "nao-classificado";

export interface SlaReason {
  code: SlaReasonCode;
  label: string;
  stage?: string;
  policyVersion?: string;
}

export interface QueueMetricsResponse {
  stoppedRequests?: number;
  /** Alias de compatibilidade com a mesma autoridade de `overdueRequests`. */
  slaOverdueRequests?: number | null;
  slaIndeterminateRequests?: number;
  /** Solicitações abertas sem publicação do motor disponível. */
  slaUnavailableRequests?: number;
  totalRequests: number;
  unassignedRequests: number;
  inProgressRequests: number;
  /** Indicador oficial de atrasadas; `null` quando o motor não está disponível. */
  overdueRequests: number | null;
}

export type QueuePriorityFilter = RequestPriority | "nenhum";

/** Campos de ordenação permitidos pela API da fila (contrato RF04). */
export const QUEUE_SORT_BY = ["createdAt", "protocol", "status", "priority"] as const;
export type QueueSortBy = (typeof QUEUE_SORT_BY)[number];

/** Direções de ordenação permitidas pela API da fila (issue #215). */
export const QUEUE_SORT_ORDER = ["asc", "desc"] as const;
export type QueueSortOrder = (typeof QUEUE_SORT_ORDER)[number];

/** Filtros compartilhados pela fila paginada e pela exportação CSV. */
export interface QueueFilterQuery {
  search?: string;
  status?: RequestStatus;
  priority?: QueuePriorityFilter;
  assigneeId?: string | "unassigned";
  unassigned?: boolean;
  /** Data inicial de abertura (`AAAA-MM-DD`), inclusiva em UTC. */
  createdFrom?: string;
  /** Data final de abertura (`AAAA-MM-DD`), inclusiva em UTC. */
  createdTo?: string;
  /** Departamento do solicitante, comparado de forma exata e case-insensitive. */
  department?: string;
}

/** Ordenação aceita somente pela fila paginada; a exportação CSV não a usa. */
export interface QueueSortQuery {
  sortBy?: QueueSortBy;
  sortOrder?: QueueSortOrder;
}

/** Filtros + ordenação aceitos pela exportação CSV (sem paginação). */
export type QueueExportQuery = QueueFilterQuery & QueueSortQuery;

/** Query completa aceita por `GET /queue` — validada por `queueQuerySchema`. */
export interface QueueQuery extends QueueFilterQuery, QueueSortQuery {
  monitoring?: "stopped" | "overdue" | "indeterminate";
  page: number;
  pageSize: number;
}

export interface QueueAssignee {
  id: string;
  name: string;
}

export interface QueueItem extends RequestSummary {
  monitoring?:
    | (import("../requestMonitoring.ts").RequestMonitoring & {
        entryOrder: number;
        isSlaOverdue: boolean | null;
        slaClassification?: SlaClassification | null;
        slaState?: "valid" | "indeterminate" | "unavailable";
        slaReasons?: SlaReason[] | null;
      })
    | null;
  requesterEmail: string;
  assigneeId: string | null;
}

export interface QueueResponse extends PaginatedResponse<QueueItem> {
  assignees: QueueAssignee[];
  /** Departamentos distintos e globais do solicitante, ordenados. */
  departments: string[];
}
