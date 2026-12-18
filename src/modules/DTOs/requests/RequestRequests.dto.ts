import type {
  ComplementaryBlock,
  DemandBlock,
  OperationalBlock,
  RequesterBlock,
  SchedulePreferences,
} from "../../../shared/types/requests.ts";

export interface CreateRequestPayload {
  requester: RequesterBlock;
  demand: DemandBlock;
  operational: OperationalBlock;
  complementary?: ComplementaryBlock;
  schedulePreferences?: SchedulePreferences; // até 3 horários
}

// Bloco `requester` do PATCH /requests/:protocol/internal — apenas os campos
// editáveis. `fullName`/`corporateEmail` são imutáveis: o frontend os envia
// com o valor original e o backend os ignora (Zod strip no schema).
export interface UpdateRequesterBlock {
  area: string;
  department?: string;
  manager: string;
  additionalContact?: string;
}

// Payload do PATCH /requests/:protocol/internal — mesmos blocos do GET interno
// (issue #48), apenas os editáveis. Semântica de substituição completa: chave
// ausente = campo limpo (persistir NULL).
export interface UpdateInternalRequestPayload {
  requester: UpdateRequesterBlock;
  demand: DemandBlock;
  operational: OperationalBlock;
  complementary?: ComplementaryBlock;
}

export interface UpdateRequesterRequestPayload extends UpdateInternalRequestPayload {
  schedulePreferences?: SchedulePreferences;
  removeAttachmentIds?: string[];
}

export interface ListRequestsQuery {
  email: string;
  status?: string;
  page: number;
  pageSize: number;
  /**
   * Inclui a foto do solicitante. Só com sessão autenticada: na consulta
   * anônima por e-mail a foto não é exposta (evita associar rosto a e-mail).
   */
  includeRequesterAvatar?: boolean;
}

/**
 * Entrada do service de listagem. `email` é opcional porque no modo
 * `AUTHENTICATED` o e-mail vem da sessão (não da query); em `PUBLIC`, o
 * controller já garante a presença do parâmetro.
 */
export type ListRequestsInput = Omit<ListRequestsQuery, "email" | "includeRequesterAvatar"> & {
  email?: string;
};

/**
 * Resposta do `PATCH /requests/:protocol/status` (issue #124 — Motor de Status
 * v4; ver `docs/rules/requests-lifecycle.md`, seção Troca direta de status):
 * protocolo + nomes dos status anterior/novo + instante.
 */
export interface UpdateStatusResponse {
  protocol: string;
  status: string;
  previous: string;
  next: string;
  lastUpdate: string;
}

/** Payload da Marcação de duplicidade (RF25 — issue #304). */
export interface MarkDuplicatePayload {
  primaryProtocol: string;
}

/** Resposta de `POST /requests/:protocol/mark-duplicate`. */
export interface MarkDuplicateResponse {
  protocol: string;
  status: string;
  primaryProtocol: string;
}
