// Camada de dados do subfluxo de Mapeamento (issue #86).
//
// Agregado próprio (não estende queue.repository.ts — SRP): acesso a
// `mappings`, `mapping_participants` e ao contexto da solicitação necessário
// para autorização e conclusão (`requests` + `details_professional` + `users`).
//
// A busca de participantes na LEITURA faz LEFT JOIN com `users` para resolver
// nome/e-mail do cadastro (fonte fresca); na ESCRITA, o service resolve pelo
// cadastro e persiste os valores canônicos (divergência do payload ignorada).
import type { Knex } from "knex";
import db from "../../database/conection.ts";
import { profileHasAssignablePermissions } from "../../shared/access/assignability.ts";
import { CURRENT_MAPPING_ASSIGNEE_JOIN } from "../../shared/access/currentMapping.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { RequestStatus } from "../../shared/types/requests.ts";
import type {
  MappingAppointmentEventAction,
  MappingAppointmentStatus,
  MappingValues,
  ResolvedParticipant,
} from "../DTOs/queue/mapping.dto.ts";

/** Linha da tabela `mappings`. */
export interface MappingRow {
  mapping_id: string;
  request_id: string;
  professional_id: string | null;
  target_status_id: number | null;
  justification: string | null;
  last_technical_message: string | null;
  scheduled_for: Date | string | null;
  duration_minutes: number | null;
  modality: "REMOTE" | "IN_PERSON" | null;
  meeting_link: string | null;
  location: string | null;
  notes: string | null;
  is_concluded: boolean;
  concluded_at: Date | string | null;
  appointment_status: MappingAppointmentStatus | null;
  confirmed_at: Date | string | null;
  cancelled_at: Date | string | null;
  cancellation_reason: string | null;
  rescheduled_from_id: string | null;
  rescheduled_at: Date | string | null;
  reschedule_reason: string | null;
  created_at: Date | string;
  updated_at: Date | string | null;
}

/** Evento do histórico de agendamento com o nome do ator resolvido. */
export interface MappingAppointmentEventRow {
  event_id: string;
  mapping_id: string;
  action: MappingAppointmentEventAction;
  scheduled_for: Date | string | null;
  reason: string | null;
  actor_user_id: number | null;
  actor_name: string | null;
  created_at: Date | string;
}

/**
 * Participante lido para a resposta: `userId` é o `users.user_id` (null para
 * participante externo). `id` da resposta = `String(userId)` — o `mapping_id`
 * (uuid) pertence ao mapeamento, não ao participante.
 */
export interface MappingParticipantRow {
  userId: number | null;
  name: string;
  email: string;
}

/** Contexto da solicitação para autorização/conclusão do mapeamento. */
export interface MappingRequestContext {
  request_id: string;
  protocol: string;
  professional_id: string | null;
  mapping_professional_id: string | null;
  status: RequestStatus;
  /** `details_professional.user_id` do responsável (id de `users`, não UUID). */
  assignee_user_id: number | null;
  mapping_assignee_user_id: number | null;
  /** Conta que criou a solicitação; `null` nas linhas anônimas e legadas. */
  requester_user_id: number | null;
  /** E-mail declarado, para o canal de e-mail do RF31 em eventos públicos. */
  requester_email?: string | null;
  /** Motor de Status v4 (issue #124): flags do status vigente. */
  status_id: number | null;
  is_terminal: boolean;
  is_restricted: boolean;
  /** Título da solicitação — compõe a Allowlist do Evento de Agendamento. */
  title: string;
}

/** Candidato a designado do mapeamento (mínimo para elegibilidade + resposta). */
export interface MappingAssigneeCandidate {
  id: string;
  userId: number;
  name: string;
  email: string;
  jobTitle: string | null;
  professional_status: "active" | "inactive";
  user_is_active: boolean;
  profile_id: number;
  profile_is_active: boolean;
}

export async function lockMappingRequest(trx: Knex.Transaction, protocol: string): Promise<void> {
  await trx("requests").where({ protocol }).forNoKeyUpdate().first("request_id");
}

/**
 * Contexto da solicitação (protocolo → request) com o status atual e o
 * responsável vinculado. `null` quando o protocolo não existe.
 *
 * Aceita `queryable` (conexão `db` ou `trx`) — o service re-lê dentro da
 * transação para fechar a janela TOCTOU entre a checagem e o commit.
 */
export const findMappingRequestContext = async (
  queryable: Knex,
  protocol: string,
): Promise<MappingRequestContext | null> => {
  const row = await queryable("requests")
    .join("statuses as s", "s.status_id", "requests.status_id")
    .leftJoin("details_professional as dp", "dp.professional_id", "requests.professional_id")
    .leftJoin("requesters", "requesters.requester_id", "requests.requester_id")
    // A atribuição do Mapeamento vigente vem da linha aberta mais recente;
    // sem linha aberta (inclusive depois da conclusão), vale a designação de
    // requests.mapping_professional_id. Agendar mantém essa designação para
    // operar o agendamento (RF06).
    .joinRaw(CURRENT_MAPPING_ASSIGNEE_JOIN)
    .where("requests.protocol", protocol)
    .forUpdate("requests")
    .first({
      request_id: "requests.request_id",
      protocol: "requests.protocol",
      professional_id: "requests.professional_id",
      mapping_professional_id: "requests.mapping_professional_id",
      status: "s.name",
      assignee_user_id: "dp.user_id",
      mapping_assignee_user_id: "mapping_user.user_id",
      requester_user_id: "requests.requester_user_id",
      requester_email: "requesters.corporate_email",
      status_id: "requests.status_id",
      is_terminal: "s.is_terminal",
      is_restricted: "s.is_restricted",
      title: "requests.title",
    });

  return row ?? null;
};

/**
 * Usuário destinatário de `mapping_scheduled` lido do estado persistido depois
 * das escritas da transação. A audiência é `requests.mapping_professional_id`
 * (Responsável do Mapeamento); o executor do mapeamento (`mappings.professional_id`)
 * é apenas fallback quando não há esse vínculo.
 */
export const findMappingScheduledAssigneeUserId = async (
  queryable: Knex,
  requestId: string,
): Promise<number | null> => {
  const row = await queryable("requests")
    .joinRaw(
      `
      LEFT JOIN LATERAL (
        SELECT COALESCE(
          requests.mapping_professional_id,
          (
            SELECT latest_mapping.professional_id
            FROM mappings AS latest_mapping
            WHERE latest_mapping.request_id = requests.request_id
            ORDER BY latest_mapping.created_at DESC, latest_mapping.updated_at DESC
            LIMIT 1
          )
        ) AS professional_id
      ) AS scheduled_assignee ON TRUE
      `,
    )
    .leftJoin(
      "details_professional as scheduled_assignee_dp",
      "scheduled_assignee_dp.professional_id",
      "scheduled_assignee.professional_id",
    )
    .where("requests.request_id", requestId)
    .first<{ user_id: number | null }>("scheduled_assignee_dp.user_id as user_id");

  return row?.user_id ?? null;
};

/**
 * Status de destino da conclusão do mapeamento (ver
 * `docs/rules/requests-lifecycle.md`, seção Mapeamento): projeção com
 * eligible check `isActive && isRestricted===false && mappingMode` em
 * `conclusion_only`/`free`. `undefined` = inativo/restrito/modo inadequado.
 */
export interface MappingTargetRow {
  status_id: number;
  name: string;
  isPublic: boolean;
  isTerminal: boolean;
}

export const resolveMappingTarget = async (
  queryable: Knex,
  statusId: number,
): Promise<MappingTargetRow | undefined> => {
  if (!Number.isSafeInteger(statusId) || statusId <= 0) return undefined;
  return queryable("statuses")
    .where({ is_active: true, is_restricted: false })
    .where({ mapping_mode: "conclusion_only" })
    .andWhere("status_id", statusId)
    .first("status_id as status_id", "name", "is_public", "is_terminal")
    .then(
      (
        row:
          { status_id: number; name: string; is_public: boolean; is_terminal: boolean } | undefined,
      ) =>
        row
          ? {
              status_id: row.status_id,
              name: row.name,
              isPublic: row.is_public,
              isTerminal: row.is_terminal,
            }
          : undefined,
    ) as Promise<MappingTargetRow | undefined>;
};

/**
 * Candidato a designado do mapeamento por `professional_id` (uuid). Elegibilidade
 * mínima devolvida (sem filtro) — o service aplica o motivo da rejeição,
 * mesmo padrão do `findAssignmentCandidateById` do módulo `requests`.
 * Aceita `queryable` (conexão `db` ou `trx`) para leituras consistentes
 * dentro da transação do `PUT`.
 */
export const findMappingAssigneeCandidate = async (
  queryable: Knex,
  professionalId: string | null,
): Promise<MappingAssigneeCandidate | null> => {
  if (professionalId === null) {
    return null;
  }

  const row = await queryable("details_professional as dp")
    .join("users as u", "u.user_id", "dp.user_id")
    .join("profiles as p", "p.profile_id", "u.profile_id")
    .where("dp.professional_id", professionalId)
    .first({
      id: "dp.professional_id",
      userId: "dp.user_id",
      name: "u.full_name",
      email: "u.email",
      jobTitle: "dp.job_title",
      professional_status: "dp.status",
      user_is_active: "u.is_active",
      profile_id: "p.profile_id",
      profile_is_active: "p.is_active",
    });

  return row ?? null;
};

function currentMappingRows(queryable: Knex, requestId: string) {
  return queryable("mappings")
    .where("mappings.request_id", requestId)
    .whereExists(
      queryable("requests")
        .select(queryable.raw("1"))
        .where("requests.request_id", requestId)
        .andWhere((query) => {
          query
            .whereNull("requests.last_reopened_at")
            .orWhereRaw("?? >= ??", ["mappings.created_at", "requests.last_reopened_at"]);
        }),
    );
}

export async function isMappingAssigneeProfileAssignable(
  queryable: Knex,
  profileId: number,
): Promise<boolean> {
  return profileHasAssignablePermissions(profileId, "mapping", {
    queryable,
    requireFlag: true,
    requireActive: true,
  });
}

/** Mapeamento mais recente da solicitação (inclusive concluído) — resposta do GET. */
export const findCurrentMapping = async (
  queryable: Knex,
  requestId: string,
): Promise<MappingRow | null> => {
  const row = await currentMappingRows(queryable, requestId)
    .orderBy("created_at", "desc")
    .orderBy("updated_at", "desc")
    .first();

  return row ?? null;
};

/** Mapeamento aberto (não concluído) mais recente — alvo do PUT sem `id`. */
export const findLatestOpenMapping = async (
  queryable: Knex,
  requestId: string,
): Promise<MappingRow | null> => {
  const row = await currentMappingRows(queryable, requestId)
    .where({ is_concluded: false })
    .orderBy("created_at", "desc")
    .orderBy("updated_at", "desc")
    .first();

  return row ?? null;
};

/** Mapeamento por id, restrito à solicitação — alvo do PUT com `id`. */
export const findMappingById = async (
  queryable: Knex,
  requestId: string,
  mappingId: string,
): Promise<MappingRow | null> => {
  const row = await currentMappingRows(queryable, requestId)
    .where({ mapping_id: mappingId })
    .first();

  return row ?? null;
};

/**
 * Agendamento vigente (`SCHEDULED`/`CONFIRMED`) do ciclo atual. O lock de
 * escrita serializa reagendamentos concorrentes da mesma solicitação.
 */
export const findLatestActiveAppointment = async (
  queryable: Knex,
  requestId: string,
  options: { forUpdate?: boolean } = {},
): Promise<MappingRow | null> => {
  const query = currentMappingRows(queryable, requestId)
    .whereIn("mappings.appointment_status", ["SCHEDULED", "CONFIRMED"])
    .orderBy("mappings.created_at", "desc")
    .orderBy("mappings.updated_at", "desc");

  if (options.forUpdate) {
    query.forUpdate();
  }

  const row = await query.first();
  return row ?? null;
};

/** Agendamento por id, restrito ao ciclo atual. */
export const findAppointmentById = async (
  queryable: Knex,
  requestId: string,
  appointmentId: string,
  options: { forUpdate?: boolean } = {},
): Promise<MappingRow | null> => {
  const query = currentMappingRows(queryable, requestId)
    .where({ mapping_id: appointmentId })
    .whereNotNull("mappings.appointment_status");

  if (options.forUpdate) {
    query.forUpdate();
  }

  return (await query.first()) ?? null;
};

/**
 * Todos os agendamentos do ciclo atual, do mais recente para o mais antigo.
 * A reabertura arquiva o ciclo anterior: agendamentos de antes de
 * `requests.last_reopened_at` ficam fora da listagem vigente.
 */
export const listAppointments = async (
  queryable: Knex,
  requestId: string,
): Promise<MappingRow[]> => {
  return currentMappingRows(queryable, requestId)
    .whereNotNull("mappings.appointment_status")
    .orderBy("mappings.created_at", "desc")
    .orderBy("mappings.mapping_id", "desc");
};

/** Histórico das ações do ciclo atual, em ordem cronológica (mais antigo primeiro). */
export const listAppointmentHistory = async (
  queryable: Knex,
  requestId: string,
): Promise<MappingAppointmentEventRow[]> => {
  return queryable("mapping_appointment_events as event")
    .join("mappings as mapping", "mapping.mapping_id", "event.mapping_id")
    .leftJoin("users as actor", "actor.user_id", "event.actor_user_id")
    .where(
      "event.mapping_id",
      "in",
      currentMappingRows(queryable, requestId).select("mappings.mapping_id"),
    )
    .orderBy("event.created_at", "asc")
    .orderBy("event.event_id", "asc")
    .select({
      event_id: "event.event_id",
      mapping_id: "event.mapping_id",
      action: "event.action",
      scheduled_for: "event.scheduled_for",
      reason: "event.reason",
      actor_user_id: "event.actor_user_id",
      actor_name: "actor.full_name",
      created_at: "event.created_at",
    });
};

/**
 * Participantes do mapeamento. Com `user_id`, nome/e-mail são resolvidos na
 * leitura pelo `users` (fonte fresca, divergências antigas nunca vazam); sem
 * `user_id`, retorna o participante externo como persistido.
 * Ordenação determinística: `created_at` (inserção) + `participant_id` como
 * tiebreaker (todos os `created_at` de uma transação são idênticos).
 */
export const findMappingParticipants = async (
  queryable: Knex,
  mappingId: string,
): Promise<MappingParticipantRow[]> => {
  return queryable("mapping_participants as mp")
    .leftJoin("users as u", "u.user_id", "mp.user_id")
    .where("mp.mapping_id", mappingId)
    .orderBy("mp.created_at", "asc")
    .orderBy("mp.participant_id", "asc")
    .select({
      userId: "mp.user_id",
      name: db.raw("COALESCE(u.full_name, mp.name)"),
      email: db.raw("COALESCE(u.email, mp.email)"),
    });
};

/**
 * Participantes de vários mapeamentos em uma consulta — usado pela listagem de
 * agendamentos para evitar N+1.
 */
export const findMappingParticipantsByMappingIds = async (
  queryable: Knex,
  mappingIds: readonly string[],
): Promise<Map<string, MappingParticipantRow[]>> => {
  const result = new Map<string, MappingParticipantRow[]>();
  if (mappingIds.length === 0) {
    return result;
  }

  const rows = (await queryable("mapping_participants as mp")
    .leftJoin("users as u", "u.user_id", "mp.user_id")
    .whereIn("mp.mapping_id", mappingIds)
    .orderBy("mp.created_at", "asc")
    .orderBy("mp.participant_id", "asc")
    .select({
      mappingId: "mp.mapping_id",
      userId: "mp.user_id",
      name: db.raw("COALESCE(u.full_name, mp.name)"),
      email: db.raw("COALESCE(u.email, mp.email)"),
    })) as Array<{ mappingId: string } & MappingParticipantRow>;

  for (const row of rows) {
    const list = result.get(row.mappingId) ?? [];
    list.push({ userId: row.userId, name: row.name, email: row.email });
    result.set(row.mappingId, list);
  }

  return result;
};

/**
 * Designados de vários mapeamentos em uma consulta — usado pela listagem de
 * agendamentos para evitar N+1.
 */
export const findMappingAssigneesByProfessionalIds = async (
  queryable: Knex,
  professionalIds: readonly string[],
): Promise<Map<string, MappingAssigneeCandidate>> => {
  const uniqueIds = [...new Set(professionalIds)];
  if (uniqueIds.length === 0) {
    return new Map();
  }

  const rows = (await queryable("details_professional as dp")
    .join("users as u", "u.user_id", "dp.user_id")
    .join("profiles as p", "p.profile_id", "u.profile_id")
    .whereIn("dp.professional_id", uniqueIds)
    .select({
      id: "dp.professional_id",
      userId: "dp.user_id",
      name: "u.full_name",
      email: "u.email",
      jobTitle: "dp.job_title",
      professional_status: "dp.status",
      user_is_active: "u.is_active",
      profile_id: "p.profile_id",
      profile_is_active: "p.is_active",
    })) as MappingAssigneeCandidate[];

  return new Map(rows.map((row) => [row.id, row]));
};

/**
 * Resolve os usuários informados como participantes (via `users.user_id`).
 * Usuário inexistente ou inativo (`users.is_active` **ou** `profiles.is_active`
 * falso — o mesmo critério do `authMiddleware`) → `422`. Retorna mapa
 * `user_id → cadastro`.
 */
export const resolveParticipantUsers = async (
  queryable: Knex,
  userIds: number[],
): Promise<Map<number, { user_id: number; full_name: string; email: string }>> => {
  if (userIds.length === 0) {
    return new Map();
  }

  const rows = await queryable("users as u")
    .join("profiles as p", "p.profile_id", "u.profile_id")
    .whereIn("u.user_id", userIds)
    .select(
      "u.user_id",
      "u.full_name",
      "u.email",
      "u.is_active as user_is_active",
      "p.is_active as profile_is_active",
    );

  const invalid = userIds.filter((id) => {
    const row = rows.find((r) => r.user_id === id);
    return !row || !row.user_is_active || !row.profile_is_active;
  });

  if (invalid.length > 0) {
    throw new AppError("Participante inválido: usuário inexistente ou inativo.", 422);
  }

  return new Map(
    rows.map((row) => [
      row.user_id,
      { user_id: row.user_id, full_name: row.full_name, email: row.email },
    ]),
  );
};

export const insertMapping = async (
  trx: Knex.Transaction,
  args: {
    requestId: string;
    professionalId: string | null;
    values: MappingValues;
    targetStatus?: number | null;
    justification?: string | null;
    lastTechnicalMessage?: string | null;
    createdBy: string;
    appointmentStatus?: MappingAppointmentStatus | null;
    rescheduledFromId?: string | null;
  },
): Promise<string> => {
  const [row] = await trx("mappings")
    .insert({
      request_id: args.requestId,
      professional_id: args.professionalId,
      target_status_id: args.targetStatus ?? null,
      justification: args.justification ?? null,
      last_technical_message: args.lastTechnicalMessage ?? null,
      scheduled_for: args.values.scheduledFor,
      duration_minutes: args.values.durationMinutes,
      modality: args.values.modality,
      meeting_link: args.values.meetingLink,
      location: args.values.location,
      notes: args.values.notes,
      appointment_status: args.appointmentStatus ?? null,
      rescheduled_from_id: args.rescheduledFromId ?? null,
      // Agendamento nasce já concluído para o Status `Mapeamento agendado`;
      // o rascunho do PUT é concluído depois por `updateMapping`.
      is_concluded: args.appointmentStatus !== undefined && args.appointmentStatus !== null,
      concluded_at:
        args.appointmentStatus !== undefined && args.appointmentStatus !== null
          ? trx.raw("clock_timestamp()")
          : null,
      created_by: args.createdBy,
      created_at: trx.raw("clock_timestamp()"),
    })
    .returning("mapping_id");

  return row.mapping_id as string;
};

export const updateMapping = async (
  trx: Knex.Transaction,
  mappingId: string,
  values: MappingValues,
  updatedBy: string,
  conclude: boolean,
  professionalId?: string | null,
  targetStatus?: number | null,
  justification?: string | null,
  lastTechnicalMessage?: string | null,
): Promise<void> => {
  await trx("mappings")
    .where({ mapping_id: mappingId })
    .update({
      scheduled_for: values.scheduledFor,
      duration_minutes: values.durationMinutes,
      modality: values.modality,
      meeting_link: values.meetingLink,
      location: values.location,
      notes: values.notes,
      target_status_id: conclude ? (targetStatus ?? null) : undefined,
      justification: conclude ? (justification ?? null) : undefined,
      last_technical_message: conclude ? (lastTechnicalMessage ?? null) : undefined,
      updated_by: updatedBy,
      updated_at: trx.fn.now(),
      // Apenas a conclusão toca nos flags — rascunho não reescreve `concluded_at`.
      ...(conclude ? { is_concluded: true, concluded_at: trx.fn.now() } : {}),
      // Designação própria do mapeamento — `undefined` mantém o designado atual.
      ...(professionalId !== undefined ? { professional_id: professionalId } : {}),
    });
};

/**
 * Atualiza a reunião vigente da solicitação (`requests.meeting_scheduled_for` /
 * `meeting_link`) e marca a atualização externa — usado na criação, no
 * reagendamento e no cancelamento do agendamento.
 */
export const updateRequestMappingMeeting = async (
  trx: Knex.Transaction,
  requestId: string,
  meeting: { scheduledFor: Date | string | null; meetingLink: string | null },
  updatedBy: string,
): Promise<void> => {
  await trx("requests").where({ request_id: requestId }).update({
    meeting_scheduled_for: meeting.scheduledFor,
    meeting_link: meeting.meetingLink,
    last_external_update_at: trx.fn.now(),
    updated_by: updatedBy,
    updated_at: trx.fn.now(),
  });
};

/**
 * Libera o responsável de mapeamento da solicitação (`requests.mapping_professional_id`).
 * Usado na conclusão real do mapeamento (`targetStatus !== 6`): a custódia volta a
 * ficar órfã e depende de nova atribuição. O snapshot do designado permanece em
 * `mappings.professional_id`.
 */
export const clearRequestMappingAssignee = async (
  trx: Knex.Transaction,
  requestId: string,
  updatedBy: string,
): Promise<void> => {
  await trx("requests").where({ request_id: requestId }).update({
    mapping_professional_id: null,
    updated_by: updatedBy,
    updated_at: trx.fn.now(),
  });
};

/** Substituição atômica dos participantes (delete + insert na mesma transação). */
export const replaceMappingParticipants = async (
  trx: Knex.Transaction,
  mappingId: string,
  participants: ResolvedParticipant[],
): Promise<void> => {
  await trx("mapping_participants").where({ mapping_id: mappingId }).del();

  if (participants.length === 0) {
    return;
  }

  await trx("mapping_participants").insert(
    participants.map((participant) => ({
      mapping_id: mappingId,
      user_id: participant.userId,
      name: participant.name,
      email: participant.email.toLowerCase(),
      created_at: trx.fn.now(),
    })),
  );
};

export interface MappingAppointmentUpdate {
  status?: MappingAppointmentStatus;
  confirmedAt?: Date | string | null;
  cancelledAt?: Date | string | null;
  cancellationReason?: string | null;
  rescheduledAt?: Date | string | null;
  rescheduleReason?: string | null;
  rescheduledFromId?: string | null;
}

/**
 * Atualiza somente o ciclo do agendamento. Campos de reunião do mapeamento
 * concluído continuam imutáveis; esta é a única escrita permitida depois da
 * conclusão.
 */
export const updateMappingAppointment = async (
  trx: Knex.Transaction,
  mappingId: string,
  update: MappingAppointmentUpdate,
  updatedBy: string,
): Promise<void> => {
  const changes: Record<string, unknown> = {
    updated_by: updatedBy,
    updated_at: trx.fn.now(),
  };

  if (update.status !== undefined) changes.appointment_status = update.status;
  if (update.confirmedAt !== undefined) changes.confirmed_at = update.confirmedAt;
  if (update.cancelledAt !== undefined) changes.cancelled_at = update.cancelledAt;
  if (update.cancellationReason !== undefined) {
    changes.cancellation_reason = update.cancellationReason;
  }
  if (update.rescheduledAt !== undefined) changes.rescheduled_at = update.rescheduledAt;
  if (update.rescheduleReason !== undefined) changes.reschedule_reason = update.rescheduleReason;
  if (update.rescheduledFromId !== undefined) {
    changes.rescheduled_from_id = update.rescheduledFromId;
  }

  await trx("mappings").where({ mapping_id: mappingId }).update(changes);
};

/** Registra um evento no histórico append-only do agendamento. */
export const insertMappingAppointmentEvent = async (
  trx: Knex.Transaction,
  event: {
    mappingId: string;
    action: MappingAppointmentEventAction;
    scheduledFor: Date | string | null;
    reason?: string | null;
    actorUserId: number | null;
  },
): Promise<void> => {
  await trx("mapping_appointment_events").insert({
    mapping_id: event.mappingId,
    action: event.action,
    scheduled_for: event.scheduledFor,
    reason: event.reason ?? null,
    actor_user_id: event.actorUserId,
    // `clock_timestamp()` (não `now()`) preserva a ordem de inserção dentro da
    // mesma transação — o reagendamento grava dois eventos e o histórico é
    // lido por `created_at`.
    created_at: trx.raw("clock_timestamp()"),
  });
};
