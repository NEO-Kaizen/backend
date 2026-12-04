// DTOs do subfluxo de Mapeamento (`/queue/requests/:protocol/mapping`).
// Contrato HTTP na especificação OpenAPI (`src/docs/paths/queue.ts`; issue #86).
//
// `id` do participante referencia `users.user_id`; quando ausente, o
// participante é externo (nome/e-mail enviados no payload). O `id` do
// mapeamento (`MappingResponse.id`) é o `mapping_id` (uuid).
import type { PermissionActor } from "../../../shared/access/permissionActor.ts";

export type MappingModality = "REMOTE" | "IN_PERSON";

/** Ciclo de vida do agendamento de reunião (RF06). */
export type MappingAppointmentStatus = "SCHEDULED" | "CONFIRMED" | "CANCELLED" | "RESCHEDULED";

/** Ação registrada no histórico do agendamento. */
export type MappingAppointmentEventAction = "CREATED" | "CONFIRMED" | "CANCELLED" | "RESCHEDULED";

/**
 * Participante na RESPOSTA (GET/PUT): `id` é o `users.user_id` serializado
 * como string quando cadastrado; `null` para participante externo (não há
 * identidade cadastrada para ecoar de volta ao PUT).
 */
export interface MappingParticipant {
  id: string | null;
  name: string;
  email: string;
}

/**
 * Participante no PAYLOAD do PUT: `id` opcional — quando presente, referencia
 * `users.user_id` (usuário cadastrado — o banco resolve nome/e-mail do
 * cadastro); ausente = participante externo.
 */
export interface MappingParticipantInput {
  id?: string;
  name: string;
  email: string;
}

/** Valores do mapeamento já mesclados (campos simples, sem participantes). */
export interface MappingValues {
  scheduledFor: string | null;
  durationMinutes: number | null;
  modality: MappingModality | null;
  meetingLink: string | null;
  location: string | null;
  notes: string | null;
}

/** Participante resolvido para persistência (id de usuário ou externo). */
export interface ResolvedParticipant {
  userId: number | null;
  name: string;
  email: string;
}

/**
 * Designado para EXECUTAR o mapeamento — vínculo próprio e distinto do
 * responsável pela solicitação (ambos são profissionais; podem ser a mesma
 * pessoa, mas são atribuições independentes).
 *
 * `id` = `details_professional.professional_id` (uuid) — ecoável no
 * `mappingAssigneeId` do payload. `userId` = `users.user_id` (int, string) —
 * usado na comparação `mappingAssigneeId === currentUser.id` (ver
 * `docs/rules/assignment.md`).
 */
export interface MappingAssignee {
  id: string;
  userId: string;
  name: string;
  email: string;
  jobTitle: string | null;
}

/** Resposta de `GET`/`PUT` — `id` identifica o mapeamento (para o PUT direcionar).
 * `null` no estado vazio (sem mapeamento registrado).
 * `mappingAssignee` é o designado do mapeamento (ou `null`); ao criar um
 * mapeamento, ele herda o responsável da solicitação até ser re-designado. */
export interface MappingResponseDTO {
  protocol: string;
  id: string | null;
  targetStatus: number | null;
  scheduledFor: string | null;
  durationMinutes: number | null;
  modality: MappingModality | null;
  meetingLink: string | null;
  location: string | null;
  participants: MappingParticipant[];
  notes: string | null;
  justification?: string | null;
  lastTechnicalMessage?: string | null;
  mappingAssignee: MappingAssignee | null;
  appointmentStatus: MappingAppointmentStatus | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  rescheduledFromId: string | null;
  rescheduledAt: string | null;
  rescheduleReason: string | null;
}

/**
 * Agendamento exposto por `/mapping/appointments`. O `id` é o `mapping_id` que
 * guarda a reunião; `status` é o ciclo do agendamento, independente do Status
 * da solicitação.
 */
export interface MappingAppointment {
  id: string;
  status: MappingAppointmentStatus;
  scheduledFor: string;
  durationMinutes: number;
  modality: MappingModality;
  meetingLink: string | null;
  location: string | null;
  participants: MappingParticipant[];
  notes: string | null;
  mappingAssignee: MappingAssignee | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  rescheduledFromId: string | null;
  rescheduledAt: string | null;
  rescheduleReason: string | null;
  createdAt: string;
  updatedAt: string | null;
}

/** Evento do histórico de agendamento (append-only). */
export interface MappingAppointmentHistoryEntry {
  id: string;
  appointmentId: string;
  action: MappingAppointmentEventAction;
  scheduledFor: string | null;
  reason: string | null;
  actor: {
    id: string | null;
    name: string | null;
  } | null;
  occurredAt: string;
}

/** Resposta de `GET /queue/requests/:protocol/mapping/appointments`. */
export interface MappingAppointmentsResponseDTO {
  protocol: string;
  appointments: MappingAppointment[];
  history: MappingAppointmentHistoryEntry[];
}

/** Payload de criação de agendamento (reunião completa). */
export interface CreateMappingAppointmentPayload {
  scheduledFor: string;
  durationMinutes: number;
  modality: MappingModality;
  meetingLink?: string | null;
  location?: string | null;
  participants?: MappingParticipantInput[];
  notes?: string | null;
  mappingAssigneeId?: string | null;
}

/** Payload de cancelamento — o motivo é obrigatório e fica no histórico. */
export interface CancelMappingAppointmentPayload {
  reason: string;
}

/**
 * Payload de reagendamento. Campos ausentes herdam o agendamento vigente; o
 * `scheduledFor` é sempre obrigatório.
 */
export interface RescheduleMappingAppointmentPayload {
  scheduledFor: string;
  durationMinutes?: number;
  modality?: MappingModality;
  meetingLink?: string | null;
  location?: string | null;
  participants?: MappingParticipantInput[];
  notes?: string | null;
  mappingAssigneeId?: string | null;
  reason?: string;
}

/**
 * Payload do `PUT`. Semântica: campo **ausente** mantém o valor atual;
 * `null` limpa; `participants` presente substitui a lista por completo.
 * `mappingAssigneeId` (uuid de `details_professional`) designa/substitui/
 * remove o profissional que executará o mapeamento — ausente mantém o atual;
 * permitido apenas ao responsável da solicitação ou Administrador.
 * `completeMapping` é exclusivo do `PUT` (não aparece na resposta).
 * `targetStatus` (PortalStatus.id) é obrigatório quando `completeMapping:true`
 * — status de destino do fluxo de mapeamento (ver
 * `docs/rules/requests-lifecycle.md`, seção Mapeamento).
 * `justification` (1..4000) é obrigatória quando `completeMapping:true` —
 * toda mudança de status exige justificativa (ver
 * `docs/rules/requests-lifecycle.md`, seção Troca direta de status).
 */
export interface MappingPayloadDTO {
  id?: string;
  /** UUID de `details_professional.professional_id`; validado por `mapping.schemas.ts`. */
  mappingAssigneeId?: string | null;
  scheduledFor?: string | null;
  durationMinutes?: number | null;
  modality?: MappingModality | null;
  meetingLink?: string | null;
  location?: string | null;
  participants?: MappingParticipantInput[];
  notes?: string | null;
  completeMapping: boolean;
  targetStatus?: number;
  justification?: string;
  lastTechnicalMessage?: string | null;
}

export type MappingActor = PermissionActor;
