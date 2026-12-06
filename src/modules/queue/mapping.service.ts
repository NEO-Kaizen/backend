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
  MappingActor,
  MappingAssignee,
  MappingParticipantInput,
  MappingResponseDTO,
  MappingValues,
  ResolvedParticipant,
} from "../DTOs/queue/mapping.dto.ts";
import type { MappingPayload } from "./mapping.schemas.ts";
import * as repository from "./mapping.repository.ts";
import type { MappingRow } from "./mapping.repository.ts";
import type { Knex } from "knex";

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

    // Status terminais não aceitam edição (não reabre fluxo encerrado).
    // Motor de Status v4: guard por `isTerminal` (não por lista de nomes).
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

    // Status restrito bloqueia o PUT; mudanças de status ocorrem via
    // `PATCH /status` (delta v4 §3.2: "Priorizado só via override" — ver
    // `docs/rules/requests-lifecycle.md`, seção Restrição e status terminal).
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

      await trx("requests")
        .where({ request_id: context.request_id })
        .update({
          meeting_scheduled_for: isSchedulingConclusion(concludeTarget)
            ? values.scheduledFor
            : null,
          meeting_link: isSchedulingConclusion(concludeTarget) ? values.meetingLink : null,
          last_external_update_at: trx.fn.now(),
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
        note: isSchedulingConclusion(concludeTarget) ? null : (payload.justification ?? null),
        lastTechnicalMessage: concludeTarget.isPublic
          ? (payload.lastTechnicalMessage ?? null)
          : null,
        ipAddress,
        changeOrigin: "system",
      });

      // Liberação automática do designado quando o mapeamento é concluído de
      // fato (`targetStatus !== 6`) — agendar (6) mantém o designado. Evento só
      // quando havia vínculo: `mapping.assign` com `newValue: null` = remoção.
      if (!isSchedulingConclusion(concludeTarget) && context.mapping_professional_id !== null) {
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
            requestMappingAssigneeUserId: context.mapping_assignee_user_id,
          })
        : [];

    const response = mappingResponseFromValues(
      context.protocol,
      mappingId,
      concludeTarget?.status_id ?? mapping?.target_status_id ?? null,
      values,
      savedParticipants,
      toMappingAssignee(assigneeCandidate),
    );

    return { response, committed: committedNotifications };
  });
  if (result instanceof AppError) throw result;

  // Aviso pós-commit: se a transação falhar, nada é publicado; o banco é a
  // fonte de verdade para quem reconectar via `Last-Event-ID`.
  publishCommittedNotifications(result.committed);

  return result.response;
};
