import type {
  ComplementaryBlock,
  DemandBlock,
  OperationalBlock,
  OperationalImpact,
  RequestPriority,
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

// ---- Rascunho retomável (RF19) ---------------------------------------------
// Espelha o estado do formulário de solicitação do frontend (blocos 1–4).
// Diferente do POST /requests, os campos aceitam string vazia (formulário em
// preenchimento) e os blocos são completos, sem chaves opcionais.

export const REQUEST_DRAFT_YES_NO_VALUES = ["Sim", "Não", ""] as const;

export type RequestDraftYesNo = (typeof REQUEST_DRAFT_YES_NO_VALUES)[number];

export interface RequestDraftFile {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface RequestDraftIdentification {
  fullName: string;
  corporateEmail: string;
  area: string;
  department: string;
  manager: string;
  additionalContact: string;
}

export interface RequestDraftDemand {
  title: string;
  category: string;
  processName: string;
  requestType: string;
  description: string;
  problem: string;
  justification: string;
  expectedResult: string;
}

export interface RequestDraftOperational {
  processDescription: string;
  processSteps: string;
  systemsUsed: string;
  executionFrequency: string;
  volumetry: string;
  peopleInvolved: string;
  averageExecutionTime: string;
  monthlyEffortHours: string;
  hasManualControls: RequestDraftYesNo;
  hasManualControlsDetail: string;
  mainRisks: string;
  clientImpact: string;
  operationalImpact: OperationalImpact | "";
  desiredDeadline: string;
  perceivedCriticality: RequestPriority | "";
}

export interface RequestDraftComplementary {
  hasProcessDocumentation: RequestDraftYesNo;
  hasProcessDocumentationDetail: string;
  hasSimilarSolution: RequestDraftYesNo;
  hasSimilarSolutionDetail: string;
  dependsOnOtherAreas: RequestDraftYesNo;
  dependsOnOtherAreasDetail: string;
  handlesRestrictedInfo: RequestDraftYesNo;
  handlesRestrictedInfoDetail: string;
  additionalNotes: string;
  files: RequestDraftFile[];
  preferredSchedule: string[];
}

export interface RequestDraftPayload {
  version: 1;
  identification: RequestDraftIdentification;
  demand: RequestDraftDemand;
  operational: RequestDraftOperational;
  complementary: RequestDraftComplementary;
  currentStep: number;
  completedSteps: number[];
  visitedSteps: number[];
}

export interface SaveRequestDraftPayload {
  draft: RequestDraftPayload;
}

export interface RequestDraftResponse {
  draft: RequestDraftPayload | null;
  updatedAt: string | null;
}
