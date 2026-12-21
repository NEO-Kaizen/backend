// Regras de negócio do subfluxo de Mapeamento (issue #86).
//
// MODELO: o designado para EXECUTAR o mapeamento é um vínculo próprio e
// distinto do responsável pela solicitação (ambos são profissionais; podem
// ser a mesma pessoa, mas são atribuições independentes).
//
// Fluxo do `PUT` (tudo na MESMA transação — fecha janela TOCTOU):
// 1. re-lê contexto da solicitação (status + responsável);
// 2. localiza o alvo (`id` explícito ou mapeamento aberto mais recente);
// 3. aplica a designação (`mappingAssigneeId`) se fornecida — `request:assign`;
// 4. autoriza leitura e escrita pela chave e pela Custódia do mapeamento
//    corrente (a triagem não edita o mapeamento);
// 5. mescla os campos (ausente mantém / `null` limpa);
// 6. resolve participantes, persiste, audita e (se concluir) avança o status
//    para `Mapeamento agendado`;
// 7. se concluiu para `Mapeamento agendado`, emite a Notificação de Agendamento
//    (issue #160) na mesma transação e publica o aviso pós-commit.
import db from "../../database/conection.ts";
import {
  assertAssigneeTargetEligible,
  assigneeIsRequesterError,
  assigneeNotAssignableError,
} from "../../shared/access/assignability.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { ValidationError } from "../../shared/errors/ValidationError.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import { recordAccessDeniedAttempt } from "../../shared/audit/accessDenied.ts";
import type { PermissionKey } from "../../shared/catalog/permissionCatalog.ts";
import { hasAdministrativeAuditOrigin, hasPermissionCustody } from "../../shared/access/custody.ts";
import { applyStatusTransition } from "../requests/statusTransition.ts";
import { STATUS_IDS } from "../../shared/types/status.ts";
import { emitMappingScheduledNotification } from "../../shared/notifications/mappingScheduledNotification.ts";
import type { CommittedNotification } from "../../shared/notifications/emitNotification.ts";
import { publishCommittedNotifications } from "../../shared/notifications/notificationEmitter.ts";
import type {
  CancelMappingAppointmentPayload,
  CreateMappingAppointmentPayload,
  MappingActor,
  MappingAppointment,
  MappingAppointmentHistoryEntry,
  MappingAppointmentStatus,
  MappingAppointmentsResponseDTO,
  MappingAssignee,
  MappingParticipantInput,
  MappingResponseDTO,
  MappingValues,
  RescheduleMappingAppointmentPayload,
  ResolvedParticipant,
} from "../DTOs/queue/mapping.dto.ts";
import type { MappingPayload } from "./mapping.schemas.ts";
import * as repository from "./mapping.repository.ts";
import type { MappingRow } from "./mapping.repository.ts";
import type { Knex } from "knex";

/** Opções internas do upsert usadas pelo endpoint de criação de agendamento. */
export interface UpsertMappingOptions {
  /**
   * Criação dedicada de agendamento (POST): exige que não exista agendamento
   * vigente e impede que uma conclusão concorrente vire reagendamento
   * implícito. No `PUT` legado, a conclusão para o Status 6 continua criando o
   * agendamento e, se já existir um vigente, o anterior é reagendado.
   */
  createAppointment?: boolean;
}

/**
 * Conclusão do Mapeamento para o Status `Mapeamento agendado` — a única que
 * gera Evento `mapping_scheduled`; nomea a regra que se repetia no service.
 */
function isSchedulingConclusion(concludeTarget: repository.MappingTargetRow | null): boolean {
  return concludeTarget?.status_id === STATUS_IDS.mappingScheduled;
}

/** Audita tentativa negada no PUT de mapeamento (trilha forense completa). */
async function recordMappingAccessDenied(
  trx: Knex.Transaction,
  protocol: string,
  actorId: number,
  detail: string,
  ipAddress?: string,
  deniedPermissionKeys: readonly PermissionKey[] = ["mapping:write"],
): Promise<void> {
  await recordAudit(trx, {
    entityType: "request",
    actionType: "request.access_denied",
    entityId: protocol,
    userId: actorId,
    previousValue: null,
    newValue: null,
    note: `Mapping negado: ${detail}`,
    ipAddress,
    changeOrigin: "system",
    deniedPermissionKeys,
  });
}

function hasMappingWriteCustody(
  actor: MappingActor,
  mappingAssigneeUserId: number | null,
): boolean {
  return hasPermissionCustody(
    actor.permissions,
    "mapping:write",
    { userId: actor.id, email: actor.email },
    [mappingAssigneeUserId],
  );
}

/** Leitura do Mapeamento vale para o Responsável da triagem ou do mapeamento corrente. */
function hasMappingReadCustody(
  actor: MappingActor,
  context: repository.MappingRequestContext,
): boolean {
  return hasPermissionCustody(
    actor.permissions,
    "mapping:read",
    { userId: actor.id, email: actor.email },
    [context.assignee_user_id, context.mapping_assignee_user_id],
  );
}

/**
 * Designar o executor do mapeamento é `request:assign` + Custódia da linha
 * (Responsável da triagem ou do mapeamento corrente), não `mapping:write`:
 * quem edita o conteúdo não escolhe o designado.
 */
function hasAssignCustody(actor: MappingActor, context: repository.MappingRequestContext): boolean {
  return hasPermissionCustody(
    actor.permissions,
    "request:assign",
    { userId: actor.id, email: actor.email },
    [context.assignee_user_id, context.mapping_assignee_user_id],
  );
}

/**
 * Checagens comuns de escrita do Mapeamento/agendamento. Devolve o `AppError`
 * (em vez de lançar) para que o `recordMappingAccessDenied` seja confirmado na
 * transação, preservando a trilha forense — mesmo padrão do `upsert`.
 */
async function mappingWriteAccessError(
  trx: Knex.Transaction,
  context: repository.MappingRequestContext,
  actor: MappingActor,
  ipAddress?: string,
): Promise<AppError | null> {
  if (!hasMappingWriteCustody(actor, context.mapping_assignee_user_id)) {
    await recordMappingAccessDenied(
      trx,
      context.protocol,
      actor.id,
      "sem custódia para escrever no mapeamento",
      ipAddress,
    );
    return new AppError(
      "Você não tem permissão ou Custódia para alterar este Mapeamento.",
      403,
      "INSUFFICIENT_ROLE_PERMISSIONS",
    );
  }

  if (context.is_terminal) {
    await recordMappingAccessDenied(
      trx,
      context.protocol,
      actor.id,
      "demanda encerrada",
      ipAddress,
    );
    return new AppError("Solicitação encerrada.", 422);
  }

  if (context.is_restricted) {
    await recordMappingAccessDenied(
      trx,
      context.protocol,
      actor.id,
      "demanda priorizada",
      ipAddress,
    );
    return new AppError(
      "Esta solicitação está em status restrito e não pode receber alterações de mapeamento.",
      403,
      "INSUFFICIENT_ROLE_PERMISSIONS",
    );
  }

  return null;
}

/**
 * Abre a transação do fluxo de agendamento com o mesmo lock/contexto do `PUT`.
 * O lock serializa criação, confirmação, cancelamento e reagendamento da mesma
 * solicitação, mantendo a invariante de um único agendamento vigente.
 */
async function runMappingMutation<T>(
  protocol: string,
  actor: MappingActor,
  ipAddress: string | undefined,
  handler: (
    trx: Knex.Transaction,
    context: repository.MappingRequestContext,
  ) => Promise<T | AppError>,
): Promise<T> {
  const result = await db.transaction<AppError | T>(async (trx) => {
    await repository.lockMappingRequest(trx, protocol.trim());
    const context = await repository.findMappingRequestContext(trx, protocol.trim());
    if (!context) {
      return new AppError("Solicitação não encontrada", 404);
    }

    const denied = await mappingWriteAccessError(trx, context, actor, ipAddress);
    if (denied) {
      return denied;
    }

    return handler(trx, context);
  });

  if (result instanceof AppError) {
    throw result;
  }

  return result;
}

/** Resposta da ação de agendamento com os campos de reunião e ciclo já atualizados. */
function updatedAppointmentRow(
  appointment: MappingRow,
  update: {
    appointment_status: MappingAppointmentStatus;
    confirmed_at?: Date | string | null;
    cancelled_at?: Date | string | null;
    cancellation_reason?: string | null;
    rescheduled_at?: Date | string | null;
    reschedule_reason?: string | null;
    rescheduled_from_id?: string | null;
  },
): MappingRow {
  return {
    ...appointment,
    ...update,
  };
}

/**
 * Serializa um agendamento para o endpoint de listagem. As linhas com
 * `appointment_status` são conclusões para o Status 6, que o Motor exige
 * completas — daí a asserção dos campos de reunião.
 */
function toAppointment(
  mapping: MappingRow,
  participants: repository.MappingParticipantRow[],
  mappingAssignee: MappingAssignee | null,
): MappingAppointment {
  if (
    mapping.appointment_status === null ||
    mapping.scheduled_for === null ||
    mapping.duration_minutes === null ||
    mapping.modality === null
  ) {
    throw new AppError("Agendamento inconsistente.", 500);
  }

  return {
    id: mapping.mapping_id,
    status: mapping.appointment_status,
    scheduledFor: toIsoSeconds(mapping.scheduled_for) as string,
    durationMinutes: mapping.duration_minutes,
    modality: mapping.modality,
    meetingLink: mapping.meeting_link,
    location: mapping.location,
    participants: participants.map((participant) => ({
      id: participantId(participant.userId),
      name: participant.name,
      email: participant.email,
    })),
    notes: mapping.notes,
    mappingAssignee,
    confirmedAt: toIsoSeconds(mapping.confirmed_at),
    cancelledAt: toIsoSeconds(mapping.cancelled_at),
    cancellationReason: mapping.cancellation_reason,
    rescheduledFromId: mapping.rescheduled_from_id,
    rescheduledAt: toIsoSeconds(mapping.rescheduled_at),
    rescheduleReason: mapping.reschedule_reason,
    createdAt: toIsoSeconds(mapping.created_at) as string,
    updatedAt: toIsoSeconds(mapping.updated_at),
  };
}

function toAppointmentHistoryEntry(
  row: repository.MappingAppointmentEventRow,
): MappingAppointmentHistoryEntry {
  return {
    id: row.event_id,
    appointmentId: row.mapping_id,
    action: row.action,
    scheduledFor: toIsoSeconds(row.scheduled_for),
    reason: row.reason,
    actor:
      row.actor_user_id === null ? null : { id: String(row.actor_user_id), name: row.actor_name },
    occurredAt: toIsoSeconds(row.created_at) as string,
  };
}

/** Valida o payload de reagendamento com os dados do agendamento vigente. */
function mergeRescheduleValues(
  current: MappingValues,
  payload: RescheduleMappingAppointmentPayload,
): MappingValues {
  const textField = (key: "meetingLink" | "location" | "notes", value?: string | null) => {
    if (value === undefined) return current[key];
    if (value === null || value.trim() === "") return null;
    return value.trim();
  };

  return {
    scheduledFor: payload.scheduledFor,
    durationMinutes: payload.durationMinutes ?? current.durationMinutes,
    modality: payload.modality ?? current.modality,
    meetingLink: textField("meetingLink", payload.meetingLink),
    location: textField("location", payload.location),
    notes: textField("notes", payload.notes),
  };
}

/** Serializa instante para ISO-8601 UTC com sufixo `Z` e precisão de segundos. */
function toIsoSeconds(value: Date | string | null): string | null {
  if (value === null) return null;

  const date = value instanceof Date ? value : new Date(value);
  return date.toISOString().replace(/\.\d+Z$/, "Z");
}

function emptyValues(): MappingValues {
  return {
    scheduledFor: null,
    durationMinutes: null,
    modality: null,
    meetingLink: null,
    location: null,
    notes: null,
  };
}

function rowToValues(mapping: MappingRow): MappingValues {
  return {
    scheduledFor: toIsoSeconds(mapping.scheduled_for),
    durationMinutes: mapping.duration_minutes,
    modality: mapping.modality,
    meetingLink: mapping.meeting_link,
    location: mapping.location,
    notes: mapping.notes,
  };
}

/** `users.user_id` serializado como `id`; participante externo → `null`. */
function participantId(userId: number | null): string | null {
  return userId !== null ? String(userId) : null;
}

/** Designado serializado para a resposta (`userId` para a comparação de `docs/rules/assignment.md`). */
function toMappingAssignee(
  candidate: repository.MappingAssigneeCandidate | null,
): MappingAssignee | null {
  if (candidate === null) {
    return null;
  }

  return {
    id: candidate.id,
    userId: String(candidate.userId),
    name: candidate.name,
    email: candidate.email,
    jobTitle: candidate.jobTitle,
  };
}

function toMappingResponse(
  protocol: string,
  mapping: MappingRow,
  participants: repository.MappingParticipantRow[],
  mappingAssignee: MappingAssignee | null,
): MappingResponseDTO {
  return {
    protocol,
    id: mapping.mapping_id,
    targetStatus: mapping.target_status_id,
    scheduledFor: toIsoSeconds(mapping.scheduled_for),
    durationMinutes: mapping.duration_minutes,
    modality: mapping.modality,
    meetingLink: mapping.meeting_link,
    location: mapping.location,
    participants: participants.map((participant) => ({
      id: participantId(participant.userId),
      name: participant.name,
      email: participant.email,
    })),
    notes: mapping.notes,
    mappingAssignee,
    appointmentStatus: mapping.appointment_status,
    confirmedAt: toIsoSeconds(mapping.confirmed_at),
    cancelledAt: toIsoSeconds(mapping.cancelled_at),
    cancellationReason: mapping.cancellation_reason,
    rescheduledFromId: mapping.rescheduled_from_id,
    rescheduledAt: toIsoSeconds(mapping.rescheduled_at),
    rescheduleReason: mapping.reschedule_reason,
  };
}

interface AppointmentResponseFields {
  status: MappingAppointmentStatus | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  rescheduledFromId: string | null;
  rescheduledAt: string | null;
  rescheduleReason: string | null;
}

function emptyAppointmentFields(): AppointmentResponseFields {
  return {
    status: null,
    confirmedAt: null,
    cancelledAt: null,
    cancellationReason: null,
    rescheduledFromId: null,
    rescheduledAt: null,
    rescheduleReason: null,
  };
}

/**
 * Resposta do `PUT` montada a partir dos valores em memória (já persistidos na
 * transação) — evita reload e asserção não-nula. `scheduledFor` é normalizado
 * para UTC `Z` (idempotente para valores vindos do banco).
 */
function mappingResponseFromValues(
  protocol: string,
  mappingId: string,
  targetStatus: number | null,
  values: MappingValues,
  participants: repository.MappingParticipantRow[],
  mappingAssignee: MappingAssignee | null,
  appointment: AppointmentResponseFields,
): MappingResponseDTO {
  return {
    protocol,
    id: mappingId,
    targetStatus,
    scheduledFor: toIsoSeconds(values.scheduledFor),
    durationMinutes: values.durationMinutes,
    modality: values.modality,
    meetingLink: values.meetingLink,
    location: values.location,
    participants: participants.map((participant) => ({
      id: participantId(participant.userId),
      name: participant.name,
      email: participant.email,
    })),
    notes: values.notes,
    mappingAssignee,
    appointmentStatus: appointment.status,
    confirmedAt: appointment.confirmedAt,
    cancelledAt: appointment.cancelledAt,
    cancellationReason: appointment.cancellationReason,
    rescheduledFromId: appointment.rescheduledFromId,
    rescheduledAt: appointment.rescheduledAt,
    rescheduleReason: appointment.rescheduleReason,
  };
}

function emptyMappingResponse(protocol: string): MappingResponseDTO {
  return {
    protocol,
    id: null,
    targetStatus: null,
    scheduledFor: null,
    durationMinutes: null,
    modality: null,
    meetingLink: null,
    location: null,
    participants: [],
    notes: null,
    mappingAssignee: null,
    appointmentStatus: null,
    confirmedAt: null,
    cancelledAt: null,
    cancellationReason: null,
    rescheduledFromId: null,
    rescheduledAt: null,
    rescheduleReason: null,
  };
}

/**
 * Merge PATCH-like. `undefined` = campo ausente (mantém o atual); `null` ou
 * string vazia = limpa; valor presente = sobrescreve.
 */
function mergeValues(current: MappingValues, payload: MappingPayload): MappingValues {
  const textField = (key: "meetingLink" | "location" | "notes"): string | null => {
    const next = payload[key];
    const normalized =
      next === undefined ? undefined : next === null || next.trim() === "" ? null : next.trim();

    return normalized === undefined ? current[key] : normalized;
  };

  return {
    scheduledFor: payload.scheduledFor === undefined ? current.scheduledFor : payload.scheduledFor,
    durationMinutes:
      payload.durationMinutes === undefined ? current.durationMinutes : payload.durationMinutes,
    modality: payload.modality === undefined ? current.modality : payload.modality,
    meetingLink: textField("meetingLink"),
    location: textField("location"),
    notes: textField("notes"),
  };
}

/** Modalidade × local/link — vale tanto no rascunho quanto na conclusão. */
function validateModality(values: MappingValues): void {
  if (values.modality === "REMOTE" && !values.meetingLink) {
    throw new AppError("Modalidade remota exige o link da reunião (meetingLink).", 422);
  }
  if (values.modality === "IN_PERSON" && !values.location) {
    throw new AppError("Modalidade presencial exige o local da reunião (location).", 422);
  }
}

/** Primeiro campo ausente para concluir o mapeamento — `null` se completo. */
function missingFieldForCompletion(values: MappingValues): string | null {
  if (values.modality === null) return "modality";
  if (values.scheduledFor === null) return "scheduledFor";
  if (values.durationMinutes === null) return "durationMinutes";
  if (values.modality === "REMOTE" && !values.meetingLink) return "meetingLink";
  if (values.modality === "IN_PERSON" && !values.location) return "location";
  return null;
}

/**
 * Resolve participantes: com `id`, nome/e-mail vêm do cadastro (divergência
 * do payload ignorada); sem `id`, persiste o participante externo como
 * enviado. Unicidade verificada novamente após a resolução (cobre id + e-mail
 * do mesmo usuário, que o zod não enxerga).
 */
async function resolveParticipants(
  queryable: Knex,
  participants: MappingParticipantInput[],
): Promise<ResolvedParticipant[]> {
  const userIds = participants.flatMap((participant) =>
    participant.id === undefined ? [] : [Number(participant.id)],
  );

  const usersById = await repository.resolveParticipantUsers(queryable, userIds);

  const resolved = participants.map((participant): ResolvedParticipant => {
    if (participant.id === undefined) {
      return { userId: null, name: participant.name, email: participant.email.toLowerCase() };
    }

    const user = usersById.get(Number(participant.id));
    if (!user) {
      throw new AppError("Participante inválido: usuário inexistente ou inativo.", 422);
    }
    return { userId: user.user_id, name: user.full_name, email: user.email };
  });

  const seenEmails = new Set<string>();
  const seenUserIds = new Set<number>();
  for (const participant of resolved) {
    const emailKey = participant.email.trim().toLowerCase();
    if (seenEmails.has(emailKey)) {
      throw new AppError("Participantes duplicados não são permitidos.", 422);
    }
    seenEmails.add(emailKey);

    if (participant.userId !== null) {
      if (seenUserIds.has(participant.userId)) {
        throw new AppError("Participantes duplicados não são permitidos.", 422);
      }
      seenUserIds.add(participant.userId);
    }
  }

  return resolved;
}

/** Valida Atribuibilidade do candidato conforme flag e predicado RBAC. */
async function assertCandidateEligible(
  queryable: Knex,
  candidate: repository.MappingAssigneeCandidate | null,
): Promise<void> {
  assertAssigneeTargetEligible(candidate);
  if (!(await repository.isMappingAssigneeProfileAssignable(queryable, candidate.profile_id))) {
    throw assigneeNotAssignableError();
  }
}

export const getMappingService = async (
  protocol: string,
  actor: MappingActor,
  ipAddress?: string,
): Promise<MappingResponseDTO> => {
  const context = await repository.findMappingRequestContext(db, protocol.trim());
  if (!context) {
    throw new AppError("Solicitação não encontrada", 404);
  }

  if (!hasMappingReadCustody(actor, context)) {
    await recordAccessDeniedAttempt({
      entityType: "request",
      entityId: context.protocol,
      userId: actor.id,
      note: "Mapeamento negado: sem custódia para ler o mapeamento",
      ipAddress,
      deniedPermissionKeys: ["mapping:read"],
    });
    throw new AppError("Acesso negado a esta solicitação", 403);
  }

  const mapping = await repository.findCurrentMapping(db, context.request_id);
  if (!mapping) {
    return emptyMappingResponse(context.protocol);
  }

  const [participants, assigneeCandidate] = await Promise.all([
    repository.findMappingParticipants(db, mapping.mapping_id),
    repository.findMappingAssigneeCandidate(db, mapping.professional_id),
  ]);

  return toMappingResponse(
    context.protocol,
    mapping,
    participants,
    toMappingAssignee(assigneeCandidate),
  );
};

export const upsertMappingService = async (
  protocol: string,
  payload: MappingPayload,
  actor: MappingActor,
  ipAddress?: string,
  options: UpsertMappingOptions = {},
): Promise<MappingResponseDTO> => {
  const result = await db.transaction<
    | AppError
    | {
        response: MappingResponseDTO;
        committed: CommittedNotification[];
      }
  >(async (trx) => {
    await repository.lockMappingRequest(trx, protocol.trim());
    // Reler o contexto depois do lock mantém status e custódia do mesmo ciclo.
    const context = await repository.findMappingRequestContext(trx, protocol.trim());
    if (!context) {
      throw new AppError("Solicitação não encontrada", 404);
    }

    const denied = await mappingWriteAccessError(trx, context, actor, ipAddress);
    if (denied) {
      return denied;
    }

    // Criação dedicada não pode esconder um reagendamento: com agendamento
    // vigente, o front-end precisa chamar o endpoint de reagendamento.
    const activeAppointment = await repository.findLatestActiveAppointment(trx, context.request_id);
    if (options.createAppointment && activeAppointment) {
      return new AppError(
        "Já existe um agendamento vigente para esta solicitação. Use o reagendamento.",
        409,
        "MAPPING_APPOINTMENT_ACTIVE",
      );
    }

    const mapping = payload.id
      ? await repository.findMappingById(trx, context.request_id, payload.id)
      : await repository.findLatestOpenMapping(trx, context.request_id);

    if (payload.id !== undefined && !mapping) {
      throw new AppError("Mapeamento não encontrado.", 404);
    }
    if (mapping && mapping.is_concluded) {
      throw new AppError("Este mapeamento já foi concluído e não pode ser editado.", 422);
    }

    const previousProfessionalId = mapping ? mapping.professional_id : null;

    // Designação e conteúdo são ações independentes: conteúdo exige
    // `mapping:write` com Custódia do mapeamento corrente; designação exige
    // `request:assign` com Custódia da linha (ver `docs/rules/assignment.md`).
    // - `mappingAssigneeId: null` em CRIAÇÃO não tem o que remover: equivale a
    //   herdar o responsável (evita mapeamento órfão que ninguém edita).
    const explicitDesignation = payload.mappingAssigneeId !== undefined;
    const isNullOnCreate = !mapping && explicitDesignation && payload.mappingAssigneeId === null;
    const designationAction = explicitDesignation && !isNullOnCreate;

    // A chave custodial `mapping:write` autoriza conteúdo apenas quando o ator
    // é o Designado do mapeamento corrente (ou Admin).
    const contentAction =
      payload.scheduledFor !== undefined ||
      payload.durationMinutes !== undefined ||
      payload.modality !== undefined ||
      payload.meetingLink !== undefined ||
      payload.location !== undefined ||
      payload.notes !== undefined ||
      payload.participants !== undefined ||
      payload.targetStatus !== undefined ||
      payload.justification !== undefined ||
      payload.lastTechnicalMessage !== undefined ||
      payload.completeMapping === true;

    if (!contentAction && !designationAction) {
      throw new AppError("Informe ao menos um campo para atualizar o mapeamento.", 400);
    }

    // Designação efetiva: `mappingAssigneeId` (uuid de details_professional).
    // Ausente (ou `null` em criação) = mantém o atual / herda o responsável.
    let effectiveProfessionalId: string | null;
    if (payload.mappingAssigneeId !== undefined && !isNullOnCreate) {
      if (!hasAssignCustody(actor, context)) {
        await recordMappingAccessDenied(
          trx,
          context.protocol,
          actor.id,
          "sem permissão para designar o mapeamento",
          ipAddress,
          ["request:assign"],
        );
        return new AppError(
          "Você não tem permissão para designar o responsável do mapeamento.",
          403,
          "INSUFFICIENT_ROLE_PERMISSIONS",
        );
      }

      const candidate = await repository.findMappingAssigneeCandidate(
        trx,
        payload.mappingAssigneeId,
      );
      if (payload.mappingAssigneeId !== null) {
        await assertCandidateEligible(trx, candidate);

        // Solicitante e Responsável são papéis distintos também no Mapeamento:
        // o criador não assume a própria solicitação. O diretório já o omite
        // com `?protocol=`; a recusa aqui cobre chamadas diretas ao PUT. A
        // checagem vem depois da elegibilidade para manter a recusa padrão de
        // alvo inválido (`assignee_not_assignable`) como precedente.
        if (candidate !== null && candidate.userId === context.requester_user_id) {
          await recordMappingAccessDenied(
            trx,
            context.protocol,
            actor.id,
            "criador da solicitação como responsável",
            ipAddress,
          );
          return assigneeIsRequesterError();
        }
      }

      effectiveProfessionalId = payload.mappingAssigneeId;
    } else {
      // Sem designação explícita: mantém o atual; ao CRIAR, herda o responsável
      // pela solicitação (ponto de partida — a delegação vem depois).
      effectiveProfessionalId = mapping
        ? mapping.professional_id
        : (context.mapping_professional_id ?? context.professional_id);
    }

    const currentValues = mapping ? rowToValues(mapping) : emptyValues();
    let values = mergeValues(currentValues, payload);

    const concluding = payload.completeMapping;
    let concludeTarget: repository.MappingTargetRow | null = null;
    if (concluding) {
      if (payload.targetStatus === undefined) {
        throw new ValidationError(
          { targetStatus: "Informe o status de destino ao concluir o mapeamento" },
          "Validação falhou",
        );
      }

      const target = await repository.resolveMappingTarget(trx, payload.targetStatus);
      if (!target) {
        throw new ValidationError(
          {
            targetStatus: "Status deve ter mappingMode conclusion_only e isRestricted=false",
          },
          "Validação falhou",
        );
      }
      if (!isSchedulingConclusion(target)) {
        if (payload.justification === undefined) {
          throw new ValidationError(
            {
              justification:
                "Justificativa obrigatória ao concluir o mapeamento (1..4000 caracteres).",
            },
            "Validação falhou",
          );
        }
        if (target.isPublic && payload.lastTechnicalMessage == null) {
          throw new ValidationError(
            {
              lastTechnicalMessage:
                "Retorno ao solicitante obrigatório para status público (1..4000 caracteres).",
            },
            "Validação falhou",
          );
        }
        values = emptyValues();
      } else {
        validateModality(values);
        const missing = missingFieldForCompletion(values);
        if (missing) {
          throw new AppError(`Revise os campos do mapeamento: informe "${missing}".`, 422);
        }
      }
      concludeTarget = target;

      // A criação dedicada só existe para o Status `Mapeamento agendado`; a
      // conclusão em outros destinos continua exclusiva do `PUT` legado.
      if (options.createAppointment && !isSchedulingConclusion(target)) {
        throw new AppError(
          "A criação de agendamento exige o status Mapeamento agendado.",
          400,
          "MAPPING_APPOINTMENT_TARGET",
        );
      }
    } else {
      validateModality(values);
    }

    const resolvedParticipants =
      concluding && !isSchedulingConclusion(concludeTarget)
        ? []
        : payload.participants !== undefined
          ? await resolveParticipants(trx, payload.participants)
          : undefined;

    const designationChanged =
      designationAction && effectiveProfessionalId !== previousProfessionalId;

    let mappingId: string;
    if (mapping) {
      mappingId = mapping.mapping_id;
    } else {
      mappingId = await repository.insertMapping(trx, {
        requestId: context.request_id,
        professionalId: effectiveProfessionalId,
        values,
        targetStatus: concludeTarget?.status_id ?? null,
        justification:
          concludeTarget && !isSchedulingConclusion(concludeTarget) ? payload.justification : null,
        lastTechnicalMessage: concludeTarget?.isPublic ? payload.lastTechnicalMessage : null,
        createdBy: actor.email,
      });
    }

    await repository.updateMapping(
      trx,
      mappingId,
      values,
      actor.email,
      concluding,
      designationAction ? effectiveProfessionalId : undefined,
      concludeTarget?.status_id ?? null,
      concludeTarget && !isSchedulingConclusion(concludeTarget) ? payload.justification : null,
      concludeTarget?.isPublic ? payload.lastTechnicalMessage : null,
    );

    if (resolvedParticipants) {
      await repository.replaceMappingParticipants(trx, mappingId, resolvedParticipants);
    }

    // Ciclo do agendamento: toda conclusão para o Status 6 cria o agendamento
    // vigente. No `PUT` legado, se já havia um agendamento vigente no ciclo, a
    // nova conclusão é um reagendamento implícito (compatibilidade com o fluxo
    // anterior, que apenas criava outro mapeamento concluído).
    let appointment = emptyAppointmentFields();
    if (concluding && isSchedulingConclusion(concludeTarget)) {
      const now = new Date();
      let rescheduledFromId: string | null = null;

      if (activeAppointment) {
        await repository.updateMappingAppointment(
          trx,
          activeAppointment.mapping_id,
          { status: "RESCHEDULED", rescheduledAt: now, rescheduleReason: null },
          actor.email,
        );
        await repository.insertMappingAppointmentEvent(trx, {
          mappingId: activeAppointment.mapping_id,
          action: "RESCHEDULED",
          scheduledFor: activeAppointment.scheduled_for,
          reason: null,
          actorUserId: actor.id,
        });
        rescheduledFromId = activeAppointment.mapping_id;
      }

      await repository.updateMappingAppointment(
        trx,
        mappingId,
        { status: "SCHEDULED", rescheduledFromId },
        actor.email,
      );
      await repository.insertMappingAppointmentEvent(trx, {
        mappingId,
        action: "CREATED",
        scheduledFor: values.scheduledFor,
        actorUserId: actor.id,
      });

      appointment = {
        status: "SCHEDULED",
        confirmedAt: null,
        cancelledAt: null,
        cancellationReason: null,
        rescheduledFromId,
        rescheduledAt: null,
        rescheduleReason: null,
      };
    }

    const changeOrigin = hasAdministrativeAuditOrigin(actor.permissions) ? "admin" : "internal";

    // Diff completo inclui o designado vigente: cada save registra quem executa,
    // além da mudança pontual de designação (`mapping.assign`).
    const previousAuditValues = mapping
      ? {
          ...currentValues,
          mappingAssigneeId: mapping.professional_id,
          targetStatus: mapping.target_status_id ?? null,
        }
      : null;
    const nextAuditValues = {
      ...values,
      mappingAssigneeId: effectiveProfessionalId,
      targetStatus: concludeTarget?.status_id ?? mapping?.target_status_id ?? null,
      justification: isSchedulingConclusion(concludeTarget)
        ? null
        : (payload.justification ?? null),
      lastTechnicalMessage: concludeTarget?.isPublic
        ? (payload.lastTechnicalMessage ?? null)
        : null,
    };

    const mappingAuditId = await recordAudit(trx, {
      entityType: "mapping",
      actionType: concluding ? "mapping.complete" : "mapping.save",
      entityId: mappingId,
      userId: actor.id,
      previousValue: previousAuditValues ? JSON.stringify(previousAuditValues) : null,
      newValue: JSON.stringify(nextAuditValues),
      ipAddress,
      changeOrigin,
    });

    if (designationChanged) {
      await recordAudit(trx, {
        entityType: "mapping",
        actionType: "mapping.assign",
        entityId: mappingId,
        userId: actor.id,
        previousValue: previousProfessionalId,
        newValue: effectiveProfessionalId,
        ipAddress,
        changeOrigin,
      });
    }

    if (concluding && concludeTarget) {
      const scheduling = isSchedulingConclusion(concludeTarget);

      // Status já é o destino (ex.: novo agendamento depois de um
      // cancelamento): não reescreve a transição nem duplica a auditoria.
      if (context.status_id !== concludeTarget.status_id) {
        await applyStatusTransition(trx, {
          requestId: context.request_id,
          target: {
            status_id: concludeTarget.status_id,
            name: concludeTarget.name,
            isPublic: concludeTarget.isPublic,
            isTerminal: concludeTarget.isTerminal,
          },
          updatedBy: actor.email,
          lastTechnicalMessage: concludeTarget.isPublic ? payload.lastTechnicalMessage : null,
          expectedStatusId: context.status_id,
        });

        await recordAudit(trx, {
          entityType: "request",
          actionType: "request.status_change",
          entityId: context.protocol,
          userId: actor.id,
          previousValue: context.status,
          newValue: concludeTarget.name,
          // `note` = justificativa interna (id 6 não exige); o retorno público
          // vira snapshot dedicado apenas quando o destino é público.
          note: scheduling ? null : (payload.justification ?? null),
          lastTechnicalMessage: concludeTarget.isPublic
            ? (payload.lastTechnicalMessage ?? null)
            : null,
          ipAddress,
          changeOrigin: "system",
        });
      }

      await repository.updateRequestMappingMeeting(
        trx,
        context.request_id,
        {
          scheduledFor: scheduling ? values.scheduledFor : null,
          meetingLink: scheduling ? values.meetingLink : null,
        },
        actor.email,
      );

      // Liberação automática do designado quando o mapeamento é concluído de
      // fato (`targetStatus !== 6`) — agendar (6) mantém o designado. Evento só
      // quando havia vínculo: `mapping.assign` com `newValue: null` = remoção.
      if (!scheduling && context.mapping_professional_id !== null) {
        await repository.clearRequestMappingAssignee(trx, context.request_id, actor.email);
        await recordAudit(trx, {
          entityType: "mapping",
          actionType: "mapping.assign",
          entityId: mappingId,
          userId: actor.id,
          previousValue: context.mapping_professional_id,
          newValue: null,
          ipAddress,
          changeOrigin: "system",
        });
      }
    }

    // Resposta construída sem reload: participantes enviados (já resolvidos)
    // ou a lista persistida (quando o payload não os trouxe).
    const savedParticipants: repository.MappingParticipantRow[] = resolvedParticipants
      ? resolvedParticipants.map((participant) => ({
          userId: participant.userId,
          name: participant.name,
          email: participant.email,
        }))
      : await repository.findMappingParticipants(trx, mappingId);

    const assigneeCandidate = await repository.findMappingAssigneeCandidate(
      trx,
      effectiveProfessionalId,
    );

    // Notificação de Agendamento (issue #160): só na conclusão para o Status
    // `Mapeamento agendado`. Rascunho não notifica; conclusão para outros Status
    // (mapeamento concluído de fato) também não — o Evento é o Agendamento.
    // Reagendamento nasce como novo Mapeamento concluído: novo `mapping.complete`
    // (novo `eventKey`) → nova Notificação.
    const scheduledAt = toIsoSeconds(values.scheduledFor);
    // A audiência é resolvida do estado persistido pós-escrita, depois de
    // designação/conclusão na mesma transação.
    const scheduledAssigneeUserId =
      concluding && isSchedulingConclusion(concludeTarget) && scheduledAt !== null
        ? await repository.findMappingScheduledAssigneeUserId(trx, context.request_id)
        : null;
    const committedNotifications =
      concluding && isSchedulingConclusion(concludeTarget) && scheduledAt !== null
        ? await emitMappingScheduledNotification(trx, {
            auditId: mappingAuditId,
            requestId: context.request_id,
            protocol: context.protocol,
            title: context.title,
            scheduledAt,
            actorUserId: actor.id,
            requesterUserId: context.requester_user_id,
            requesterEmail: context.requester_email,
            requestMappingAssigneeUserId: scheduledAssigneeUserId,
          })
        : [];

    const response = mappingResponseFromValues(
      context.protocol,
      mappingId,
      concludeTarget?.status_id ?? mapping?.target_status_id ?? null,
      values,
      savedParticipants,
      toMappingAssignee(assigneeCandidate),
      appointment,
    );

    return { response, committed: committedNotifications };
  });
  if (result instanceof AppError) throw result;

  // Aviso pós-commit: se a transação falhar, nada é publicado; o banco é a
  // fonte de verdade para quem reconectar via `Last-Event-ID`.
  publishCommittedNotifications(result.committed);

  return result.response;
};

/**
 * Cria um agendamento dedicado. Reutiliza a conclusão do Mapeamento para o
 * Status `Mapeamento agendado` (id 6), que já valida reunião completa,
 * custódia, transição e Notificação — o que muda é o contrato de entrada e a
 * recusa de um segundo agendamento vigente (reagendamento tem endpoint próprio).
 */
export const createMappingAppointmentService = async (
  protocol: string,
  payload: CreateMappingAppointmentPayload,
  actor: MappingActor,
  ipAddress?: string,
): Promise<MappingResponseDTO> => {
  return upsertMappingService(
    protocol,
    {
      ...payload,
      completeMapping: true,
      targetStatus: STATUS_IDS.mappingScheduled,
    },
    actor,
    ipAddress,
    { createAppointment: true },
  );
};

/** Lista os agendamentos do ciclo atual e o histórico de ações (mais antigo primeiro). */
export const listMappingAppointmentsService = async (
  protocol: string,
  actor: MappingActor,
  ipAddress?: string,
): Promise<MappingAppointmentsResponseDTO> => {
  const context = await repository.findMappingRequestContext(db, protocol.trim());
  if (!context) {
    throw new AppError("Solicitação não encontrada", 404);
  }

  if (!hasMappingReadCustody(actor, context)) {
    await recordAccessDeniedAttempt({
      entityType: "request",
      entityId: context.protocol,
      userId: actor.id,
      note: "Mapeamento negado: sem custódia para ler os agendamentos",
      ipAddress,
      deniedPermissionKeys: ["mapping:read"],
    });
    throw new AppError("Acesso negado a esta solicitação", 403);
  }

  const [appointments, history] = await Promise.all([
    repository.listAppointments(db, context.request_id),
    repository.listAppointmentHistory(db, context.request_id),
  ]);

  const professionals = appointments.flatMap((appointment) =>
    appointment.professional_id === null ? [] : [appointment.professional_id],
  );
  const [participantsByMapping, assignees] = await Promise.all([
    repository.findMappingParticipantsByMappingIds(
      db,
      appointments.map((appointment) => appointment.mapping_id),
    ),
    repository.findMappingAssigneesByProfessionalIds(db, professionals),
  ]);

  return {
    protocol: context.protocol,
    appointments: appointments.map((appointment) =>
      toAppointment(
        appointment,
        participantsByMapping.get(appointment.mapping_id) ?? [],
        toMappingAssignee(
          appointment.professional_id === null
            ? null
            : (assignees.get(appointment.professional_id) ?? null),
        ),
      ),
    ),
    history: history.map(toAppointmentHistoryEntry),
  };
};

/** Resposta comum das ações sobre um agendamento já persistido. */
async function appointmentResponse(
  trx: Knex.Transaction,
  protocol: string,
  appointment: MappingRow,
  professionalId: string | null,
): Promise<MappingResponseDTO> {
  const [participants, assigneeCandidate] = await Promise.all([
    repository.findMappingParticipants(trx, appointment.mapping_id),
    repository.findMappingAssigneeCandidate(trx, professionalId),
  ]);

  return toMappingResponse(
    protocol,
    appointment,
    participants,
    toMappingAssignee(assigneeCandidate),
  );
}

export const confirmMappingAppointmentService = async (
  protocol: string,
  appointmentId: string,
  actor: MappingActor,
  ipAddress?: string,
): Promise<MappingResponseDTO> => {
  return runMappingMutation<MappingResponseDTO>(
    protocol,
    actor,
    ipAddress,
    async (trx, context) => {
      const appointment = await repository.findAppointmentById(
        trx,
        context.request_id,
        appointmentId,
        { forUpdate: true },
      );
      if (!appointment) {
        return new AppError("Agendamento não encontrado.", 404, "MAPPING_APPOINTMENT_NOT_FOUND");
      }

      // Confirmação repetida é idempotente: devolve o estado atual sem duplicar
      // histórico nem auditoria (protege o clique duplo da interface).
      if (appointment.appointment_status === "CONFIRMED") {
        return appointmentResponse(trx, context.protocol, appointment, appointment.professional_id);
      }

      if (appointment.appointment_status !== "SCHEDULED") {
        return new AppError(
          "Somente um agendamento pendente de confirmação pode ser confirmado.",
          409,
          "MAPPING_APPOINTMENT_STATE",
        );
      }

      const now = new Date();
      await repository.updateMappingAppointment(
        trx,
        appointment.mapping_id,
        { status: "CONFIRMED", confirmedAt: now },
        actor.email,
      );
      await repository.insertMappingAppointmentEvent(trx, {
        mappingId: appointment.mapping_id,
        action: "CONFIRMED",
        scheduledFor: appointment.scheduled_for,
        actorUserId: actor.id,
      });
      await recordAudit(trx, {
        entityType: "mapping",
        actionType: "mapping.appointment_confirmed",
        entityId: appointment.mapping_id,
        userId: actor.id,
        previousValue: "SCHEDULED",
        newValue: "CONFIRMED",
        ipAddress,
        changeOrigin: hasAdministrativeAuditOrigin(actor.permissions) ? "admin" : "internal",
      });

      const updated = updatedAppointmentRow(appointment, {
        appointment_status: "CONFIRMED",
        confirmed_at: now,
      });

      return appointmentResponse(trx, context.protocol, updated, updated.professional_id);
    },
  );
};

export const cancelMappingAppointmentService = async (
  protocol: string,
  appointmentId: string,
  payload: CancelMappingAppointmentPayload,
  actor: MappingActor,
  ipAddress?: string,
): Promise<MappingResponseDTO> => {
  return runMappingMutation<MappingResponseDTO>(
    protocol,
    actor,
    ipAddress,
    async (trx, context) => {
      const appointment = await repository.findAppointmentById(
        trx,
        context.request_id,
        appointmentId,
        { forUpdate: true },
      );
      if (!appointment) {
        return new AppError("Agendamento não encontrado.", 404, "MAPPING_APPOINTMENT_NOT_FOUND");
      }

      if (
        appointment.appointment_status !== "SCHEDULED" &&
        appointment.appointment_status !== "CONFIRMED"
      ) {
        return new AppError(
          "Somente um agendamento vigente pode ser cancelado.",
          409,
          "MAPPING_APPOINTMENT_STATE",
        );
      }

      const reason = payload.reason.trim();
      const now = new Date();
      await repository.updateMappingAppointment(
        trx,
        appointment.mapping_id,
        { status: "CANCELLED", cancelledAt: now, cancellationReason: reason },
        actor.email,
      );
      await repository.insertMappingAppointmentEvent(trx, {
        mappingId: appointment.mapping_id,
        action: "CANCELLED",
        scheduledFor: appointment.scheduled_for,
        reason,
        actorUserId: actor.id,
      });
      await recordAudit(trx, {
        entityType: "mapping",
        actionType: "mapping.appointment_cancelled",
        entityId: appointment.mapping_id,
        userId: actor.id,
        previousValue: appointment.appointment_status,
        newValue: "CANCELLED",
        note: reason,
        ipAddress,
        changeOrigin: hasAdministrativeAuditOrigin(actor.permissions) ? "admin" : "internal",
      });

      // Não há mais reunião vigente: limpa a projeção da solicitação sem mexer
      // no Status (o ciclo do agendamento é independente do Status atual).
      await repository.updateRequestMappingMeeting(
        trx,
        context.request_id,
        { scheduledFor: null, meetingLink: null },
        actor.email,
      );

      const updated = updatedAppointmentRow(appointment, {
        appointment_status: "CANCELLED",
        cancelled_at: now,
        cancellation_reason: reason,
      });

      return appointmentResponse(trx, context.protocol, updated, updated.professional_id);
    },
  );
};

export const rescheduleMappingAppointmentService = async (
  protocol: string,
  appointmentId: string,
  payload: RescheduleMappingAppointmentPayload,
  actor: MappingActor,
  ipAddress?: string,
): Promise<MappingResponseDTO> => {
  const result = await runMappingMutation<{
    response: MappingResponseDTO;
    committed: CommittedNotification[];
  }>(protocol, actor, ipAddress, async (trx, context) => {
    const appointment = await repository.findAppointmentById(
      trx,
      context.request_id,
      appointmentId,
      { forUpdate: true },
    );
    if (!appointment) {
      return new AppError("Agendamento não encontrado.", 404, "MAPPING_APPOINTMENT_NOT_FOUND");
    }

    if (
      appointment.appointment_status !== "SCHEDULED" &&
      appointment.appointment_status !== "CONFIRMED"
    ) {
      return new AppError(
        "Somente um agendamento vigente pode ser reagendado.",
        409,
        "MAPPING_APPOINTMENT_STATE",
      );
    }

    const currentValues = rowToValues(appointment);
    const values = mergeRescheduleValues(currentValues, payload);
    validateModality(values);
    const missing = missingFieldForCompletion(values);
    if (missing) {
      return new AppError(`Revise os campos do agendamento: informe "${missing}".`, 422);
    }

    // Trocar o designado no reagendamento segue a mesma separação de ações do
    // `PUT`: designação exige `request:assign` + Custódia da linha.
    let professionalId = appointment.professional_id;
    let designationChanged = false;
    if (
      payload.mappingAssigneeId !== undefined &&
      payload.mappingAssigneeId !== appointment.professional_id
    ) {
      if (!hasAssignCustody(actor, context)) {
        await recordMappingAccessDenied(
          trx,
          context.protocol,
          actor.id,
          "sem permissão para designar o mapeamento",
          ipAddress,
          ["request:assign"],
        );
        return new AppError(
          "Você não tem permissão para designar o responsável do mapeamento.",
          403,
          "INSUFFICIENT_ROLE_PERMISSIONS",
        );
      }

      if (payload.mappingAssigneeId !== null) {
        const candidate = await repository.findMappingAssigneeCandidate(
          trx,
          payload.mappingAssigneeId,
        );
        await assertCandidateEligible(trx, candidate);
        if (candidate !== null && candidate.userId === context.requester_user_id) {
          await recordMappingAccessDenied(
            trx,
            context.protocol,
            actor.id,
            "criador da solicitação como responsável",
            ipAddress,
          );
          return assigneeIsRequesterError();
        }
      }

      professionalId = payload.mappingAssigneeId;
      designationChanged = true;
    }

    const participants =
      payload.participants !== undefined
        ? await resolveParticipants(trx, payload.participants)
        : (await repository.findMappingParticipants(trx, appointment.mapping_id)).map(
            (participant): ResolvedParticipant => ({
              userId: participant.userId,
              name: participant.name,
              email: participant.email,
            }),
          );

    const now = new Date();
    const reason = payload.reason?.trim() ? payload.reason.trim() : null;
    const changeOrigin = hasAdministrativeAuditOrigin(actor.permissions) ? "admin" : "internal";

    await repository.updateMappingAppointment(
      trx,
      appointment.mapping_id,
      { status: "RESCHEDULED", rescheduledAt: now, rescheduleReason: reason },
      actor.email,
    );
    await repository.insertMappingAppointmentEvent(trx, {
      mappingId: appointment.mapping_id,
      action: "RESCHEDULED",
      scheduledFor: appointment.scheduled_for,
      reason,
      actorUserId: actor.id,
    });

    const newMappingId = await repository.insertMapping(trx, {
      requestId: context.request_id,
      professionalId,
      values,
      targetStatus: STATUS_IDS.mappingScheduled,
      createdBy: actor.email,
      appointmentStatus: "SCHEDULED",
      rescheduledFromId: appointment.mapping_id,
    });
    await repository.replaceMappingParticipants(trx, newMappingId, participants);

    const previousAuditValues = {
      ...currentValues,
      mappingAssigneeId: appointment.professional_id,
      appointmentStatus: appointment.appointment_status,
      appointmentId: appointment.mapping_id,
    };
    const nextAuditValues = {
      ...values,
      mappingAssigneeId: professionalId,
      appointmentStatus: "SCHEDULED",
      appointmentId: newMappingId,
      rescheduledFromId: appointment.mapping_id,
    };

    await recordAudit(trx, {
      entityType: "mapping",
      actionType: "mapping.appointment_rescheduled",
      entityId: appointment.mapping_id,
      userId: actor.id,
      previousValue: JSON.stringify(previousAuditValues),
      newValue: JSON.stringify(nextAuditValues),
      note: reason,
      ipAddress,
      changeOrigin,
    });

    // `mapping.complete` no novo registro mantém a proveniência usada pela
    // Linha do tempo interna e fornece o `eventKey` da nova Notificação.
    const mappingAuditId = await recordAudit(trx, {
      entityType: "mapping",
      actionType: "mapping.complete",
      entityId: newMappingId,
      userId: actor.id,
      previousValue: JSON.stringify(previousAuditValues),
      newValue: JSON.stringify(nextAuditValues),
      ipAddress,
      changeOrigin,
    });

    if (designationChanged) {
      await recordAudit(trx, {
        entityType: "mapping",
        actionType: "mapping.assign",
        entityId: newMappingId,
        userId: actor.id,
        previousValue: appointment.professional_id,
        newValue: professionalId,
        ipAddress,
        changeOrigin,
      });
    }

    await repository.insertMappingAppointmentEvent(trx, {
      mappingId: newMappingId,
      action: "CREATED",
      scheduledFor: values.scheduledFor,
      actorUserId: actor.id,
    });

    await repository.updateRequestMappingMeeting(
      trx,
      context.request_id,
      { scheduledFor: values.scheduledFor, meetingLink: values.meetingLink },
      actor.email,
    );

    const scheduledAt = toIsoSeconds(values.scheduledFor);
    const scheduledAssigneeUserId =
      scheduledAt === null
        ? null
        : await repository.findMappingScheduledAssigneeUserId(trx, context.request_id);
    const committed =
      scheduledAt === null
        ? []
        : await emitMappingScheduledNotification(trx, {
            auditId: mappingAuditId,
            requestId: context.request_id,
            protocol: context.protocol,
            title: context.title,
            scheduledAt,
            actorUserId: actor.id,
            requesterUserId: context.requester_user_id,
            requesterEmail: context.requester_email,
            requestMappingAssigneeUserId: scheduledAssigneeUserId,
          });

    const created: MappingRow = {
      ...appointment,
      mapping_id: newMappingId,
      professional_id: professionalId,
      target_status_id: STATUS_IDS.mappingScheduled,
      justification: null,
      last_technical_message: null,
      scheduled_for: values.scheduledFor,
      duration_minutes: values.durationMinutes,
      modality: values.modality,
      meeting_link: values.meetingLink,
      location: values.location,
      notes: values.notes,
      is_concluded: true,
      concluded_at: now,
      appointment_status: "SCHEDULED",
      confirmed_at: null,
      cancelled_at: null,
      cancellation_reason: null,
      rescheduled_from_id: appointment.mapping_id,
      rescheduled_at: null,
      reschedule_reason: null,
      created_at: now,
      updated_at: now,
    };

    return {
      response: await appointmentResponse(trx, context.protocol, created, professionalId),
      committed,
    };
  });

  publishCommittedNotifications(result.committed);
  return result.response;
};
