import type { Knex } from "knex";
import { AppError } from "../../shared/errors/AppError.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import {
  assertAssigneeTargetEligible,
  assigneeIsRequesterError,
  assigneeNotAssignableError,
  CODE_ASSIGNEE_IS_REQUESTER,
  CODE_ASSIGNEE_NOT_ASSIGNABLE,
} from "../../shared/access/assignability.ts";
import db from "../../database/conection.ts";
import { REQUEST_PRIORITIES } from "../../shared/types/requests.ts";
import type {
  RequestStatus,
  OperationalImpact,
  RequestPriority,
  RequesterBlock,
  DemandBlock,
  AssignmentCandidateRow,
  AssignmentContextRow,
  InternalRequestRow as TrackingRequestRow,
} from "../../shared/types/requests.ts";
import { STATUS_IDS } from "../../shared/types/status.ts";
import type { AuthenticatedUser } from "../../shared/types/user.ts";
import type {
  Meeting,
  PublicOperationalImpacts,
  PublicRequestDetails,
  RequesterAttachment,
  RequesterRequestDetails,
  TrackingDetailsResponse,
  TrackingMode,
} from "../DTOs/requests/RequestTracking.dto.ts";
import { checkDuplicates, findDuplicatesForRequest } from "../duplicates/duplicates.service.ts";
import type { DuplicateCheckResponse } from "../../shared/types/duplicates.ts";
import {
  createDuplicateSignaling,
  findCandidateRefsByPublicIds,
  findDuplicateSignalingByRequestId,
  findDuplicateSignalingByRequestIdInTransaction,
  findDuplicateSignalingCandidates,
  findSourceRecencyByProtocol,
  MAX_SIGNALING_CANDIDATES,
} from "../duplicates/duplicateSignaling.repository.ts";
import { getCachedSolicitationMode } from "../portalConfig/portalConfig.cache.ts";
import { attachmentDownloadUrl } from "../../shared/utils/attachmentUrl.ts";
import { describeFailure } from "../../shared/utils/describeFailure.ts";
import { assertPublicIdentity, PUBLIC_IDENTITY_ERROR } from "../../shared/access/publicIdentity.ts";
import type { SavedAttachment } from "../../shared/storage/fileStorage.ts";
import { removeFiles } from "../../shared/storage/fileStorage.ts";
import type {
  CreateRequestPayload,
  ListRequestsInput,
  UpdateInternalRequestPayload,
} from "../DTOs/requests/RequestRequests.dto.ts";
import { isRequesterUpdateEligible } from "./requests-requester-update.service.ts";
import * as pendingItemsRepo from "../pendingItems/pendingItems.repository.ts";
import type {
  AssignRequestResponse,
  AssigneeSummary,
  RequestDetail,
  RequestSummary,
} from "../DTOs/requests/RequestResponse.dto.ts";
import type {
  ComplementaryBlock,
  DuplicateSignaling,
  RequestInternalDetailDTO,
  YesNoDetail,
} from "../DTOs/requests/RequestInternalDetail.dto.ts";
import type { PaginatedResponse } from "../../shared/types/pagination.ts";
import {
  normalizeIsoDate,
  toDateOnly,
  toDateTimeMinutes,
  toSaoPauloDateOnly,
} from "../../shared/utils/date.ts";
import { getCachedAuthState } from "../auth/auth.cache.ts";
import * as repository from "./requests.repository.ts";
import { applyStatusTransition } from "./statusTransition.ts";
import { isReopenableStatus } from "./requests-reopen.service.ts";
import { publishCommittedNotifications } from "../../shared/notifications/notificationEmitter.ts";
import {
  emitStatusChangedNotification,
  type StatusTarget,
} from "../../shared/notifications/statusChangedNotification.ts";
import { emitResponsibleAssignedNotification } from "../../shared/notifications/responsibleAssignedNotification.ts";
import type { CommittedNotification } from "../../shared/notifications/emitNotification.ts";

import type {
  AssignAnalystPayload,
  AssignRequestPayload,
  CancelRequestPayload,
  UpdateRequestPayload,
  UpdateStatusPayload,
} from "./requests.schema.ts";
import {
  custodyFor,
  denyRequestAccess,
  hasAnyResponsibleCustody,
  hasResponsibleCustody,
  isRequesterOwner,
  recordAccessDeniedAttempt,
  requesterOwnershipFromRow,
  type PermissionActor,
} from "../../shared/access/requestAccess.ts";
import { hasAdministrativeAuditOrigin } from "../../shared/access/custody.ts";
import type { UpdateStatusResponse } from "../DTOs/requests/RequestRequests.dto.ts";
import type { PermissionKey } from "../../shared/catalog/permissionCatalog.ts";

interface AuthenticatedIdentity {
  fullName: string;
  email: string;
}

type RequestActor = PermissionActor;

interface RequestMutationAcknowledgement {
  readonly protocol: string;
  readonly updated: true;
}

export async function requireRequestCustody<T>(
  request: T | null | undefined,
  actor: RequestActor,
  protocol: string,
  ipAddress: string | undefined,
  detail: string,
  canAccess: (request: T) => boolean,
  deniedPermissionKeys: readonly PermissionKey[],
): Promise<T> {
  if (request === null || request === undefined) {
    // Recurso inexistente não é recusa de Permissão: nenhuma chave vai para a trilha.
    return denyRequestAccess(protocol, actor.id, ipAddress, detail);
  }

  if (!canAccess(request)) {
    return denyRequestAccess(protocol, actor.id, ipAddress, detail, deniedPermissionKeys);
  }

  return request;
}

/**
 * Resolve a identidade do usuário autenticado pelo cache de autenticação:
 * `name`/`email` do payload do JWT podem estar obsoletos após uma edição, mas
 * o cache é invalidado nas escritas de conta e tem TTL de 15s como rede de
 * segurança.
 */
async function resolveAuthenticatedIdentity(userId: number): Promise<AuthenticatedIdentity> {
  const user = await getCachedAuthState(userId);

  if (!user || !user.is_active || !user.profile_is_active) {
    throw new AppError("Sessão inválida", 401);
  }

  return { fullName: user.full_name, email: user.email };
}

export async function findRequest(
  protocol: string,
  authenticatedUserId?: number,
): Promise<RequestDetail> {
  const normalizedProtocol = protocol.trim();

  const found = await repository.findRequestByProtocolWithOwner(normalizedProtocol);

  if (!found) {
    throw new AppError("Protocolo não encontrado", 404);
  }

  // No modo AUTHENTICATED só o dono enxerga a solicitação. Retornamos 404 (e
  // não 403) para não revelar a existência de um protocolo de terceiros. A
  // Posse usa o vínculo `requester_user_id` e, em linhas legadas, o e-mail.
  if (authenticatedUserId !== undefined) {
    const identity = await resolveAuthenticatedIdentity(authenticatedUserId);
    const isOwner = isRequesterOwner(
      { id: authenticatedUserId, email: identity.email },
      {
        requesterUserId: found.requesterUserId,
        requesterEmail: found.requesterEmail,
      },
    );

    if (!isOwner) {
      throw new AppError("Protocolo não encontrado", 404);
    }
  }

  return found.detail;
}

export async function registerRequest(
  request: CreateRequestPayload,
  attachments: SavedAttachment[],
  authenticatedUserId?: number,
) {
  try {
    // No modo AUTHENTICATED a identidade vem do cadastro, não do payload —
    // evita que o solicitante se passe por outro e-mail/nome (spoofing).
    const payload =
      authenticatedUserId === undefined
        ? request
        : await withAuthenticatedIdentity(request, authenticatedUserId);

    const result = await repository.createRequest(payload, attachments, authenticatedUserId);

    // RF33 (issue #360): recalcula a detecção do RF16 após a criação. A Sinalização
    // só é criada quando a confiança é `high`. Falha, ausência de `high` ou flag
    // desligada não bloqueiam a criação nem geram Sinalização. Aguarda a conclusão
    // para que a Sinalização esteja pronta quando o 201 responder, mas nunca
    // propaga erro para o fluxo de criação.
    await createDuplicateSignalingAfterCreation(result.protocol, payload.demand);

    return result;
  } catch (err) {
    await removeFiles(attachments);
    throw err;
  }
}

/**
 * Após o commit da criação, recalcula a detecção do RF16 contra o corpus
 * vigente. Se `high`, persiste uma Sinalização pendente na Solicitação mais
 * nova com até três candidatas anteriores e grava Auditoria com ator de
 * sistema. Nunca bloqueia a criação da Solicitação: qualquer falha é registrada
 * e engolida aqui.
 */
async function createDuplicateSignalingAfterCreation(
  protocol: string,
  demand: DemandBlock,
): Promise<void> {
  try {
    const duplicateResult = await checkDuplicates(demand);

    if (duplicateResult.confidence !== "high" || duplicateResult.items.length === 0) {
      return;
    }

    await db.transaction(async (trx) => {
      // Resolve as candidatas preservando a ordem de ranking do RF16.
      const candidateRefs = await findCandidateRefsByPublicIds(
        trx,
        duplicateResult.items.map((item) => item.publicId),
      );

      if (candidateRefs.length === 0) {
        return;
      }

      // Busca a recência da Solicitação-fonte.
      const source = await findSourceRecencyByProtocol(trx, protocol);

      if (!source) {
        return;
      }

      // RF33.2 (issue #361): se a fonte já teve a Sinalização descartada
      // (rejeitar todas), nunca recria — o descarte é permanente, mesmo após
      // edição ou mudança material. Usa a variante transacional para não
      // ler fora da `trx` lockada.
      const existing = await findDuplicateSignalingByRequestIdInTransaction(trx, source.requestId);
      if (existing && existing.discarded_at != null) {
        return;
      }

      // Filtra apenas candidatas anteriores à fonte:
      // created_at estritamente menor, ou empate de created_at com request_id
      // menor (desempate numérico, não lexicográfico — request_id é BIGINT).
      // Nunca inclui a própria Solicitação-fonte.
      const previousCandidates: string[] = [];
      for (const ref of candidateRefs) {
        if (ref.requestId === source.requestId) {
          continue;
        }

        const isEarlier =
          ref.createdAt < source.createdAt ||
          (ref.createdAt.getTime() === source.createdAt.getTime() &&
            Number(ref.requestId) < Number(source.requestId));

        if (isEarlier) {
          previousCandidates.push(ref.requestId);
        }

        if (previousCandidates.length >= MAX_SIGNALING_CANDIDATES) {
          break;
        }
      }

      if (previousCandidates.length === 0) {
        return;
      }

      await createDuplicateSignaling(trx, source.requestId, previousCandidates);

      await recordAudit(trx, {
        entityType: "request",
        entityId: protocol,
        actionType: "request.duplicate_signaling_created",
        userId: null,
        changeOrigin: "system",
        requestProtocol: protocol,
      });
    });
  } catch (err) {
    // Falha na detecção, consulta ou persistência: não bloqueia a criação da
    // Solicitação, mas a causa é registrada uma vez aqui (a exceção não sobe).
    console.error(
      "[duplicates] falha ao registrar Sinalização de duplicidade",
      describeFailure(err),
    );
  }
}

async function withAuthenticatedIdentity(
  request: CreateRequestPayload,
  authenticatedUserId: number,
): Promise<CreateRequestPayload> {
  const identity = await resolveAuthenticatedIdentity(authenticatedUserId);

  return {
    ...request,
    requester: {
      ...request.requester,
      fullName: identity.fullName,
      corporateEmail: identity.email,
    },
  };
}

export async function listRequestsByEmail(
  input: ListRequestsInput,
  authenticatedUserId?: number,
): Promise<PaginatedResponse<RequestSummary>> {
  // No modo AUTHENTICATED o e-mail vem da sessão; em PUBLIC, da query.
  const email =
    authenticatedUserId === undefined
      ? input.email
      : (await resolveAuthenticatedIdentity(authenticatedUserId)).email;

  if (!email) {
    throw new AppError("Parâmetro obrigatório ausente: email", 400);
  }

  const normalizedEmail = email.trim().toLowerCase();

  if (input.status && !(await repository.findStatusByName(input.status))) {
    throw new AppError("Status inválido.", 400);
  }

  return repository.findRequestsByRequesterEmail({
    email: normalizedEmail,
    status: input.status,
    page: input.page,
    pageSize: input.pageSize,
    includeRequesterAvatar: authenticatedUserId !== undefined,
  });
}

// --- Consulta administrativa/interna (issue #48) ---------------------------
// Difere de findRequest (pública, issue #34): retorna o DTO interno completo,
// nunca o público. Ver docs/requests-internal-query-contract.md.

// Resposta "Sim/Não (+ detalhamento)": undefined quando o campo não foi
// respondido (Bloco 4 é opcional — o contrato espera a chave ausente, não
// null; res.json/JSON.stringify já removem chaves com valor undefined),
// false para "Não", string com o detalhe para "Sim".
function toYesNoDetail(hasFlag: boolean | null, detail: string | null): YesNoDetail | undefined {
  if (hasFlag === null || hasFlag === undefined) return undefined;
  if (hasFlag === false) return false;
  return detail ?? "";
}

// Variante para o Bloco 3, cujo campo é obrigatório (NOT NULL no schema):
// a flag nunca é null e o retorno nunca é undefined — dispensa o `as`.
function toRequiredYesNoDetail(flag: boolean, detail: string | null): YesNoDetail {
  if (flag === false) return false;
  return detail ?? "";
}

function hasComplementaryData(block: ComplementaryBlock): boolean {
  return Object.values(block).some((value) => value !== undefined);
}

export async function findInternalByProtocol(
  protocol: string,
  actor: RequestActor,
  ipAddress?: string,
): Promise<RequestInternalDetailDTO> {
  const request = await requireRequestCustody(
    (await repository.findInternalRequestByProtocol(protocol)) as unknown as Record<
      string,
      unknown
    > | null,
    actor,
    protocol,
    ipAddress,
    "request:read sem custódia",
    // A visão interna é legível pelo Responsável da triagem **ou** do
    // Mapeamento corrente: designar o mapeamento zera `professional_id` por
    // exclusividade, e o designado não pode perder a leitura da linha.
    (row) =>
      hasAnyResponsibleCustody(actor, "request:read", [
        row["assignee_user_id"],
        row["mapping_user_id"],
      ]),
    ["request:read"],
  );

  // Blocos sensíveis do DTO seguem as chaves próprias: o designado do
  // mapeamento lê a solicitação, mas não Observações internas nem Pendências.
  const canReadInternalNotes = hasAnyResponsibleCustody(actor, "internal_note:read", [
    request["assignee_user_id"],
    request["mapping_user_id"],
  ]);
  const canReadPendingItems = hasResponsibleCustody(
    actor,
    "pending_item:read",
    request["assignee_user_id"],
  );

  const requestId = request["request_id"] as string;
  const [attachments, schedulePreferences, evaluation] = await Promise.all([
    repository.findAttachmentsByRequestId(requestId),
    repository.findSchedulePreferencesByRequestId(requestId),
    repository.findEvaluationByProtocol(protocol),
  ]);

  // Sinalização de duplicidade: nunca bloqueia a leitura do detalhe. Se a
  // tabela não estiver disponível (ex.: repositories mockados em testes), a
  // Sinalização simplesmente não é exposta. Sinalizações descartadas e
  // candidatas rejeitadas não aparecem (RF33.2 — issue #361).
  let duplicateSignaling: DuplicateSignaling | null = null;
  try {
    const signaling = await findDuplicateSignalingByRequestId(requestId);
    if (signaling && signaling.status === "pending" && signaling.discarded_at === null) {
      const candidates = (await findDuplicateSignalingCandidates(signaling.signaling_id)).filter(
        (c) => c.rejected_at === null,
      );
      if (candidates.length > 0) {
        duplicateSignaling = {
          status: signaling.status,
          candidates: candidates.map((c) => ({
            protocol: c.protocol,
            title: c.title,
            status: c.status,
          })),
        };
      }
    }
  } catch (err) {
    console.error(
      "[RF33] Falha ao ler Sinalização de duplicidade:",
      err instanceof Error ? err.message : String(err),
    );
    duplicateSignaling = null;
  }

  const meetingScheduledFor: string | null = request["meeting_scheduled_for"]
    ? new Date(request["meeting_scheduled_for"] as string).toISOString()
    : null;
  const meeting = meetingScheduledFor
    ? {
        scheduledFor: meetingScheduledFor,
        link: (request["meeting_link"] as string | null) ?? null,
      }
    : null;

  // Pendências (contract-pendencias_03): pendingSummary/unread/correctionAlert
  // derivados sem tabela de leitura. Sem `pending_item:read` na linha, o bloco
  // sai vazio em vez de expor a existência de pendências.
  const pendingSummary = await (async () => {
    if (!canReadPendingItems) {
      return {
        summary: { total: 0, requested: 0, responded: 0, validated: 0 },
        correctionAlert: null,
        unread: { count: 0, hasUnread: false, lastUnreadAt: null as string | null },
      };
    }

    try {
      const summary = await pendingItemsRepo.pendingSummaryByRequestId(requestId);
      const correctionAlert = await pendingItemsRepo.findCorrectionAlert(requestId);
      const unreadRaw = await pendingItemsRepo.unreadForInternal(requestId);
      return {
        summary,
        correctionAlert,
        unread: {
          count: unreadRaw.count,
          hasUnread: unreadRaw.count > 0,
          lastUnreadAt: unreadRaw.lastUnreadAt,
        },
      };
    } catch {
      return {
        summary: { total: 0, requested: 0, responded: 0, validated: 0 },
        correctionAlert: null,
        unread: { count: 0, hasUnread: false, lastUnreadAt: null as string | null },
      };
    }
  })();

  const complementary: ComplementaryBlock = {
    hasProcessDocumentation: toYesNoDetail(
      request["has_process_documentation"] as boolean | null,
      request["process_documentation_detail"] as string | null,
    ),
    hasSimilarSolution: toYesNoDetail(
      request["has_similar_solution"] as boolean | null,
      request["similar_solution_detail"] as string | null,
    ),
    dependsOnOtherAreas: toYesNoDetail(
      request["depends_on_other_areas"] as boolean | null,
      request["other_areas_detail"] as string | null,
    ),
    handlesRestrictedInfo: toYesNoDetail(
      request["handles_restricted_info"] as boolean | null,
      request["restricted_info_detail"] as string | null,
    ),
    additionalNotes: (request["additional_notes"] as string | null) ?? undefined,
  };

  const openedAt = normalizeIsoDate(request["created_at"]) ?? new Date().toISOString();
  const lastUpdate = normalizeIsoDate(request["updated_at"]) ?? openedAt;

  const assigneeUserId = request["assignee_user_id"] as number | null;
  const mappingUserId = request["mapping_user_id"] as number | null;

  const assignee =
    assigneeUserId !== null && assigneeUserId !== undefined && request["professional_name"]
      ? {
          id: String(assigneeUserId),
          name: request["professional_name"] as string,
          email: (request["professional_email"] as string | null) ?? null,
        }
      : null;

  const mappingAssignee =
    mappingUserId !== null && mappingUserId !== undefined && request["mapping_name"]
      ? {
          id: String(mappingUserId),
          name: request["mapping_name"] as string,
          email: (request["mapping_email"] as string | null) ?? null,
        }
      : null;

  return {
    protocol: request["protocol"] as string,
    status: request["status"] as string,
    priority: parseRequestPriority((request["priority"] as string | null) ?? null),
    prioritization: {
      score: evaluation ? evaluation.score : null,
      maxScore: 50,
      label: evaluation ? evaluation.classification : null,
    },
    assignee,
    mappingAssignee: mappingAssignee ?? null,

    correctionAlert: pendingSummary.correctionAlert,
    pendingSummary: pendingSummary.summary,
    unread: pendingSummary.unread,
    requester: {
      fullName: request["requester_name"] as string,
      corporateEmail: request["requester_email"] as string,
      area: (request["requester_area"] as string | null) ?? "",
      department: (request["requester_department"] as string | null) ?? undefined,
      manager: (request["requester_manager"] as string | null) ?? "",
      additionalContact: (request["requester_additional_contact"] as string | null) ?? undefined,
    },
    demand: {
      title: request["title"] as string,
      requestType: request["request_type"] as string,
      category: request["category"] as string,
      processName: request["process_name"] as string,
      description: request["need_description"] as string,
      problem: request["problem_opportunity"] as string,
      expectedResult: request["expected_result"] as string,
      justification: request["justification"] as string,
    },
    operational: {
      processDescription: request["process_description"] as string,
      processSteps: request["process_steps"] as string,
      systemsUsed: request["systems_used"] as string,
      executionFrequency: request["execution_frequency"] as string,
      volumetry: request["approximate_volume"] as string,
      peopleInvolved: request["people_involved"] as number,
      averageExecutionTime: request["average_duration"] as string,
      monthlyEffortHours: Number(request["estimated_monthly_effort"]),
      hasManualControls: toRequiredYesNoDetail(
        request["has_manual_controls"] as boolean,
        request["manual_controls_detail"] as string | null,
      ),
      mainRisks: request["main_risks"] as string,
      clientImpact: request["client_impact"] as string,
      operationalImpact: request["operational_impact"] as OperationalImpact,
      desiredDeadline: toDateOnly(request["desired_deadline"] as string | Date),
      perceivedCriticality: request["perceived_criticality"] as RequestPriority,
    },
    complementary: hasComplementaryData(complementary) ? complementary : undefined,
    schedulePreferences:
      schedulePreferences.length > 0
        ? schedulePreferences.map((row) => toDateTimeMinutes(row.scheduled_for))
        : null,
    mappingDate: meetingScheduledFor ? toSaoPauloDateOnly(meetingScheduledFor) : null,
    meeting,
    attachments: attachments.map((attachment) =>
      mapRequestAttachment(request["protocol"] as string, attachment),
    ),
    openedAt,
    lastUpdate,
    duplicateSignaling,
    internalObservations: canReadInternalNotes
      ? extractInternalObservations(request["internal_notes"] as string | null)
      : null,
  };
}

/**
 * Extrai as observações internas puras de `requests.internal_notes`,
 * descartando o wrapper legado da triagem (`__triage`) quando presente.
 *
 * A partir da v2.0 a triagem vive na tabela `triages` (não escreve mais neste
 * campo); o strip de `__triage` permanece apenas defensivo para dados legados.
 * O texto bruto restante — observações não-JSON (guardadas sob `observations`)
 * ou qualquer outra chave customizada — continua sendo o `internalObservations`
 * do contrato.
 */
/**
 * A coluna `priority` é texto livre no banco; só os valores do vocabulário
 * conhecido viram `RequestPriority` na resposta (histórico pode estar fora).
 */
function parseRequestPriority(value: string | null): RequestPriority | null {
  if (value === null) return null;
  return (REQUEST_PRIORITIES as readonly string[]).includes(value)
    ? (value as RequestPriority)
    : null;
}

function extractInternalObservations(raw: string | null | undefined): string | null {
  if (!raw) return null;

  const trimmed = raw.trim();
  if (trimmed === "") return null;

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
        const record = parsed as Record<string, unknown>;
        if (typeof record.observations === "string") {
          return record.observations;
        }
        const { __triage: _triage, observations: _obs, ...rest } = record;
        if (Object.keys(rest).length === 0) return null;
        return JSON.stringify(rest);
      }
    } catch {
      // Não-JSON: trata como texto comum de observação.
    }
  }

  return trimmed;
}

// --- Acompanhamento do solicitante (GET /requests/:protocol/tracking) -------
// Contrato em `../DTOs/requests/RequestTracking.dto.ts` (espelho fiel de
// `frontend/src/lib/types/requester-tracking.ts`). O `mode` é decidido pela
// credencial resolvida no middleware dual: cookie de sessão do dono →
// `authenticated`; header `X-Requester-Identity` verificado em modo PUBLIC →
// `public`. Nunca devolve dados internos (triagem, priorização, anotações).

/** Credencial resolvida por `shared/middleware/dualAuth.ts`. */
export interface TrackingCaller {
  user?: AuthenticatedUser;
  requesterIdentity?: { name: string; email: string } | null;
}

function mapTrackingMeeting(row: TrackingRequestRow): Meeting | null {
  const scheduledFor = row["meeting_scheduled_for"]
    ? new Date(row["meeting_scheduled_for"] as string).toISOString()
    : null;

  if (!scheduledFor) return null;

  return { scheduledFor, link: (row["meeting_link"] as string | null) ?? null };
}

function mapTrackingRequester(row: TrackingRequestRow): RequesterBlock {
  return {
    fullName: (row["requester_name"] as string) ?? "",
    corporateEmail: (row["requester_email"] as string) ?? "",
    area: (row["requester_area"] as string | null) ?? "",
    department: (row["requester_department"] as string | null) ?? undefined,
    manager: (row["requester_manager"] as string | null) ?? "",
    additionalContact: (row["requester_additional_contact"] as string | null) ?? undefined,
  };
}

function mapTrackingDemand(row: TrackingRequestRow): DemandBlock {
  return {
    title: row["title"] as string,
    requestType: row["request_type"] as string,
    category: (row["category"] as string | null) ?? "",
    processName: row["process_name"] as string,
    description: row["need_description"] as string,
    problem: row["problem_opportunity"] as string,
    expectedResult: row["expected_result"] as string,
    justification: row["justification"] as string,
  };
}

function mapTrackingImpacts(row: TrackingRequestRow): PublicOperationalImpacts {
  return {
    mainRisks: row["main_risks"] as string,
    clientImpact: row["client_impact"] as string,
    operationalImpact: row["operational_impact"] as OperationalImpact,
    perceivedCriticality: row["perceived_criticality"] as RequestPriority,
    desiredDeadline: toDateOnly(row["desired_deadline"] as string | Date),
  };
}

function mapTrackingComplementary(row: TrackingRequestRow): ComplementaryBlock {
  return {
    hasProcessDocumentation: toYesNoDetail(
      row["has_process_documentation"] as boolean | null,
      row["process_documentation_detail"] as string | null,
    ),
    hasSimilarSolution: toYesNoDetail(
      row["has_similar_solution"] as boolean | null,
      row["similar_solution_detail"] as string | null,
    ),
    dependsOnOtherAreas: toYesNoDetail(
      row["depends_on_other_areas"] as boolean | null,
      row["other_areas_detail"] as string | null,
    ),
    handlesRestrictedInfo: toYesNoDetail(
      row["handles_restricted_info"] as boolean | null,
      row["restricted_info_detail"] as string | null,
    ),
    additionalNotes: (row["additional_notes"] as string | null) ?? undefined,
  };
}

function mapRequestAttachment(
  protocol: string,
  attachment: repository.RequestAttachmentRow,
): RequesterAttachment {
  return {
    id: attachment.attachment_id,
    fileName: attachment.file_name,
    mimeType: attachment.content_type,
    sizeBytes: Number(attachment.size_bytes),
    origin: attachment.pending_item_id ? "pending_item" : "request",
    downloadUrl: attachmentDownloadUrl(protocol, attachment.attachment_id),
    canDownload: true,
  };
}

function buildPublicDetails(
  row: TrackingRequestRow,
  attachments: repository.RequestAttachmentRow[],
): PublicRequestDetails {
  const openedAt = normalizeIsoDate(row["created_at"]) ?? new Date().toISOString();
  const protocol = row["protocol"] as string;

  return {
    protocol,
    status: (row["public_status"] as string | null) ?? "Solicitação enviada",
    openedAt,
    lastUpdate:
      normalizeIsoDate(row["last_external_update_at"]) ??
      normalizeIsoDate(row["updated_at"]) ??
      openedAt,
    lastTechnicalMessage: (row["last_technical_message"] as string | null) ?? null,
    meeting: mapTrackingMeeting(row),
    requester: mapTrackingRequester(row),
    demand: mapTrackingDemand(row),
    impacts: mapTrackingImpacts(row),
    attachments: attachments.map((attachment) => mapRequestAttachment(protocol, attachment)),
  };
}

const INITIAL_CANCEL_CYCLE = "initial";

function isCancellationEligible(request: { status_id: number; has_triage: boolean }): boolean {
  return request.status_id === STATUS_IDS.requestSent && !request.has_triage;
}

export async function cancelRequest(
  protocol: string,
  payload: CancelRequestPayload,
  actor: { id: number; email: string },
  ipAddress: string | undefined,
): Promise<{ status: "Cancelado" }> {
  return db.transaction(async (trx) => {
    const locked = await repository.lockRequestForCancellation(trx, protocol, actor.id);
    // Consulte triages em um novo comando após qualquer espera pelo bloqueio.
    const request = locked && (await repository.findCancellationContext(locked.request_id, trx));
    if (!request || request.requester_user_id !== actor.id) {
      throw new AppError("Protocolo não encontrado", 404);
    }
    if (!isCancellationEligible(request)) {
      throw new AppError("Esta solicitação não pode mais ser cancelada.", 422, "rf07_not_eligible");
    }

    if (
      (payload.cancelCycleRef ?? INITIAL_CANCEL_CYCLE) !==
      (request.reopen_ref ?? INITIAL_CANCEL_CYCLE)
    ) {
      throw new AppError(
        "O ciclo da solicitação mudou. Atualize o acompanhamento.",
        409,
        "rf07_cycle_conflict",
      );
    }

    const lastTechnicalMessage = "Solicitação cancelada pelo titular.";
    await applyStatusTransition(trx, {
      requestId: request.request_id,
      target: {
        status_id: STATUS_IDS.canceled,
        name: "Cancelado",
        isPublic: true,
        isTerminal: true,
      },
      updatedBy: actor.email,
      lastTechnicalMessage,
      expectedStatusId: STATUS_IDS.requestSent,
    });
    await recordAudit(trx, {
      entityType: "request",
      entityId: request.protocol,
      actionType: "request.status_change",
      userId: actor.id,
      previousValue: "Solicitação enviada",
      newValue: "Cancelado",
      note: payload.justification,
      lastTechnicalMessage,
      ipAddress,
      changeOrigin: "requester",
    });

    return { status: "Cancelado" };
  });
}

async function buildAuthenticatedDetails(
  row: TrackingRequestRow,
  requesterUserId: number,
): Promise<RequesterRequestDetails> {
  const requestId = row.request_id;
  const [attachments, schedulePreferences] = await Promise.all([
    repository.findAttachmentsByRequestId(requestId),
    repository.findSchedulePreferencesByRequestId(requestId),
  ]);

  const meeting = mapTrackingMeeting(row);
  const complementary = mapTrackingComplementary(row);
  // O modo autenticado não tem `impacts`: os mesmos campos vivem dentro de
  // `operational` (`RequesterOperational extends PublicOperationalImpacts`).
  const { impacts, ...base } = buildPublicDetails(row, attachments);
  const closureRef =
    row.requester_user_id === requesterUserId && isReopenableStatus(row.status_id)
      ? row.closure_ref
      : null;

  const canCancel = row.requester_user_id === requesterUserId && isCancellationEligible(row);
  return {
    ...base,
    canCancel,
    ...(canCancel ? { cancelCycleRef: row.reopen_ref ?? INITIAL_CANCEL_CYCLE } : {}),
    canReopen: Boolean(closureRef),
    canEdit: row.requester_user_id === requesterUserId && isRequesterUpdateEligible(row),
    ...(closureRef ? { closureRef } : {}),
    operational: {
      ...impacts,
      processDescription: row["process_description"] as string,
      processSteps: row["process_steps"] as string,
      systemsUsed: row["systems_used"] as string,
      executionFrequency: row["execution_frequency"] as string,
      volumetry: row["approximate_volume"] as string,
      peopleInvolved: row["people_involved"] as number,
      averageExecutionTime: row["average_duration"] as string,
      monthlyEffortHours: Number(row["estimated_monthly_effort"]),
      hasManualControls: toRequiredYesNoDetail(
        row["has_manual_controls"] as boolean,
        row["manual_controls_detail"] as string | null,
      ),
    },
    complementary: hasComplementaryData(complementary) ? complementary : undefined,
    schedulePreferences:
      schedulePreferences.length > 0
        ? schedulePreferences.map((preference) => toDateTimeMinutes(preference.scheduled_for))
        : null,
    mappingDate: meeting ? toSaoPauloDateOnly(meeting.scheduledFor) : null,
  };
}

/**
 * Dono da solicitação na sessão autenticada.
 *
 * A fonte primária é o vínculo direto `requests.requester_user_id` (gravado no
 * `POST /requests` em modo AUTHENTICATED), imune a uma troca posterior de
 * e-mail/nome no cadastro.
 */
function isTrackingOwner(row: TrackingRequestRow, user: AuthenticatedUser): boolean {
  return isRequesterOwner(
    { id: Number(user.id), email: user.email },
    requesterOwnershipFromRow({
      requester_user_id: row["requester_user_id"] as number | null | undefined,
      requester_email: row["requester_email"] as string | null | undefined,
    }),
  );
}

function normalizeTrackingProtocol(protocol: string): string {
  const normalizedProtocol = protocol.trim();

  if (normalizedProtocol === "") {
    throw new AppError("Protocolo é obrigatório", 400);
  }

  return normalizedProtocol;
}

interface TrackingAccess {
  mode: TrackingMode;
  row: TrackingRequestRow;
}

/**
 * Resolve a credencial e a Solicitação do Acompanhamento. Compartilhado por
 * `GET /requests/:protocol/tracking` e `GET /requests/:protocol/duplicates`
 * (issue #211), para que modo, autorização e mensagens genéricas sejam
 * idênticos nas duas rotas.
 */
async function resolveTrackingAccess(
  protocol: string,
  caller: TrackingCaller,
): Promise<TrackingAccess> {
  if (caller.user) {
    const row = await repository.findInternalRequestByProtocol(protocol);

    // Protocolo inexistente ou de terceiro: mesma resposta (404), para não
    // revelar a existência de solicitações alheias (anti-enumeração). A chave
    // `request:track` é o gate da rota; a linha é resolvida pela Posse — qualquer
    // Perfil que abriu a solicitação recebe a projeção do Solicitante.
    if (!row || !isTrackingOwner(row, caller.user)) {
      throw new AppError("Protocolo não encontrado", 404);
    }

    return { mode: "authenticated", row };
  }

  const mode = await getCachedSolicitationMode();

  if (mode !== "PUBLIC") {
    throw new AppError("Verificação indisponível no modo atual", 403);
  }

  const identity = caller.requesterIdentity ?? null;

  // Sem cookie e sem header válido: exige validação prévia (anti-enumeração).
  if (!identity) {
    throw new AppError(PUBLIC_IDENTITY_ERROR, 401);
  }

  const row = await repository.findInternalRequestByProtocol(protocol);

  // Inexistente ou divergente → mesmo 401 genérico: não revela qual dado
  // divergiu nem se o protocolo existe.
  if (!row) {
    throw new AppError(PUBLIC_IDENTITY_ERROR, 401);
  }

  assertPublicIdentity(identity, {
    requester_name: row["requester_name"] as string | null,
    requester_email: row["requester_email"] as string | null,
  });

  return { mode: "public", row };
}

/**
 * `GET /requests/:protocol/tracking` — detalhe bimodal do acompanhamento.
 * O `mode` é decidido pela credencial: sessão do dono → `authenticated`;
 * identidade pública em modo PUBLIC → `public`.
 */
export async function getTracking(
  protocol: string,
  caller: TrackingCaller,
): Promise<TrackingDetailsResponse> {
  const access = await resolveTrackingAccess(normalizeTrackingProtocol(protocol), caller);

  if (access.mode === "authenticated" && caller.user) {
    return {
      mode: "authenticated",
      details: await buildAuthenticatedDetails(access.row, Number(caller.user.id)),
    };
  }

  const attachments = await repository.findAttachmentsByRequestId(access.row.request_id as string);
  return { mode: "public", details: buildPublicDetails(access.row, attachments) };
}

/**
 * `GET /requests/:protocol/duplicates` (issue #211) — seção "Possíveis
 * duplicidades" do Acompanhamento. A autorização é a mesma do
 * `tracking`; a busca usa o corpus público e exclui a própria Solicitação.
 */
export async function getRequestDuplicates(
  protocol: string,
  caller: TrackingCaller,
): Promise<DuplicateCheckResponse> {
  const access = await resolveTrackingAccess(normalizeTrackingProtocol(protocol), caller);

  return findDuplicatesForRequest(access.row.request_id, mapTrackingDemand(access.row));
}

// --- Atualização interna dos blocos (issue #88) -----------------------------
// PATCH /requests/:protocol/internal. Semântica de SUBSTITUIÇÃO COMPLETA dos
// blocos editáveis (decisão de contrato): o payload descreve o estado final;
// chave ausente = campo limpo (NULL). `last_external_update_at` não é tocado.

/** Linha crua dos blocos de uma solicitação — mesmo shape de
 * `findInternalRequestByProtocol` (repository), usado pelo PATCH interno. */
interface InternalRequestRow {
  request_id: string;
  requester_id: string;
  professional_id: string | null;
  title: string;
  request_type: string;
  category: string;
  process_name: string;
  need_description: string;
  problem_opportunity: string;
  expected_result: string;
  justification: string;
  process_description: string;
  process_steps: string;
  systems_used: string;
  execution_frequency: string;
  approximate_volume: string;
  people_involved: number;
  average_duration: string;
  estimated_monthly_effort: string | number;
  has_manual_controls: boolean;
  manual_controls_detail: string | null;
  main_risks: string;
  client_impact: string;
  operational_impact: OperationalImpact;
  desired_deadline: Date | string;
  perceived_criticality: RequestPriority;
  has_process_documentation: boolean | null;
  process_documentation_detail: string | null;
  has_similar_solution: boolean | null;
  similar_solution_detail: string | null;
  depends_on_other_areas: boolean | null;
  other_areas_detail: string | null;
  handles_restricted_info: boolean | null;
  restricted_info_detail: string | null;
  additional_notes: string | null;
  requester_area: string | null;
  requester_department: string | null;
  requester_manager: string | null;
  requester_additional_contact: string | null;
}

/** Blocos editáveis no estado atual — usado como `previousValue` da auditoria. */
function editableBlocksFromRow(request: InternalRequestRow): UpdateInternalRequestPayload {
  const complementary: ComplementaryBlock = {
    hasProcessDocumentation: toYesNoDetail(
      request.has_process_documentation,
      request.process_documentation_detail,
    ),
    hasSimilarSolution: toYesNoDetail(
      request.has_similar_solution,
      request.similar_solution_detail,
    ),
    dependsOnOtherAreas: toYesNoDetail(request.depends_on_other_areas, request.other_areas_detail),
    handlesRestrictedInfo: toYesNoDetail(
      request.handles_restricted_info,
      request.restricted_info_detail,
    ),
    additionalNotes: request.additional_notes ?? undefined,
  };

  return {
    requester: {
      area: request.requester_area ?? "",
      department: request.requester_department ?? undefined,
      manager: request.requester_manager ?? "",
      additionalContact: request.requester_additional_contact ?? undefined,
    },
    demand: {
      title: request.title,
      requestType: request.request_type,
      category: request.category,
      processName: request.process_name,
      description: request.need_description,
      problem: request.problem_opportunity,
      expectedResult: request.expected_result,
      justification: request.justification,
    },
    operational: {
      processDescription: request.process_description,
      processSteps: request.process_steps,
      systemsUsed: request.systems_used,
      executionFrequency: request.execution_frequency,
      volumetry: request.approximate_volume,
      peopleInvolved: request.people_involved,
      averageExecutionTime: request.average_duration,
      monthlyEffortHours: Number(request.estimated_monthly_effort),
      hasManualControls: toRequiredYesNoDetail(
        request.has_manual_controls,
        request.manual_controls_detail,
      ),
      mainRisks: request.main_risks,
      clientImpact: request.client_impact,
      operationalImpact: request.operational_impact,
      desiredDeadline: toDateOnly(request.desired_deadline),
      perceivedCriticality: request.perceived_criticality,
    },
    complementary: hasComplementaryData(complementary) ? complementary : undefined,
  };
}

export async function updateInternalRequest(
  protocol: string,
  payload: UpdateRequestPayload,
  actor: RequestActor,
  ipAddress: string | undefined,
): Promise<RequestInternalDetailDTO | RequestMutationAcknowledgement> {
  const request = await requireRequestCustody(
    await repository.findInternalRequestByProtocol(protocol.trim()),
    actor,
    protocol.trim(),
    ipAddress,
    "request:write sem custódia",
    (row) =>
      hasAnyResponsibleCustody(actor, "request:write", [row.assignee_user_id, row.mapping_user_id]),
    ["request:write"],
  );

  await db.transaction(async (trx) => {
    await repository.updateRequestBlocks(trx, request.request_id, payload, actor.email);
    await repository.updateRequesterEditable(trx, request.requester_id, payload.requester);

    await recordAudit(trx, {
      entityType: "request",
      actionType: "request.update",
      entityId: protocol.trim(),
      userId: actor.id,
      previousValue: JSON.stringify(editableBlocksFromRow(request)),
      newValue: JSON.stringify(payload),
      ipAddress,
      changeOrigin: "admin",
    });
  });

  // Quando o ator também tem request:read com custódia sobre a linha, devolve
  // o DTO completo. Caso contrário (ex.: request:write sem request:read), cumpre
  // o contrato com 200 { protocol, updated: true } sem exigir leitura da linha.
  const updatedRequest = await repository.findAssignmentContextByProtocol(protocol.trim());
  if (
    updatedRequest &&
    hasAnyResponsibleCustody(actor, "request:read", [
      updatedRequest.assignee_user_id,
      updatedRequest.mapping_assignee_user_id,
    ])
  ) {
    return findInternalByProtocol(protocol.trim(), actor, ipAddress);
  }

  return { protocol: protocol.trim(), updated: true };
}

export async function listAssignees(): Promise<AssigneeSummary[]> {
  return repository.findActiveAssignees();
}

// RN-010 — ao salvar o responsável de uma demanda em triagem já aprovada como
// elegível, o status avança automaticamente para "Aguardando mapeamento".
const RN010_FROM_STATUS: RequestStatus = "Em triagem";
const RN010_TO_STATUS: RequestStatus = "Aguardando mapeamento";
const RN010_ELIGIBLE_SCREENING = "elegivel";

async function validateAssigneeCandidate(
  candidate: AssignmentCandidateRow | undefined,
  stage: "triage" | "mapping",
  requesterUserId: number | null,
): Promise<AssignmentCandidateRow> {
  assertAssigneeTargetEligible(candidate);

  // Flag e predicado são revalidados no banco: a flag da linha do candidato é a
  // mesma coluna do Perfil, então checá-la aqui de novo seria redundante.
  if (
    !(await repository.profileHasAssignablePermissions(candidate.profile_id, stage, {
      requireFlag: true,
      requireActive: true,
    }))
  ) {
    throw assigneeNotAssignableError();
  }

  // Solicitante e Responsável são papéis distintos: o criador nunca assume a
  // própria solicitação. O diretório já o omite quando recebe `?protocol=`; a
  // recusa aqui cobre chamadas diretas ao PATCH. A checagem vem depois da
  // elegibilidade para que um alvo que não pode ser escolhido receba a recusa
  // padrão de alvo inválido (`assignee_not_assignable`).
  if (requesterUserId !== null && candidate.user_id === requesterUserId) {
    throw assigneeIsRequesterError();
  }

  return candidate;
}

async function resolveAssigneeByUserId(
  userId: string,
  stage: "triage" | "mapping",
  requesterUserId: number | null,
): Promise<{ professionalId: string; id: string; name: string; email: string }> {
  const candidate = await repository.findAssignmentCandidateByUserId(userId);
  const assignable = await validateAssigneeCandidate(candidate, stage, requesterUserId);
  return {
    professionalId: assignable.professional_id,
    id: String(assignable.user_id),
    name: assignable.name,
    email: assignable.email,
  };
}

async function resolveAssignee(
  professionalId: string,
  stage: "triage" | "mapping",
  requesterUserId: number | null,
): Promise<{ professionalId: string; id: string; name: string; email: string }> {
  const candidate = await repository.findAssignmentCandidateById(professionalId);
  const assignable = await validateAssigneeCandidate(candidate, stage, requesterUserId);
  return {
    professionalId: assignable.professional_id,
    id: String(assignable.user_id),
    name: assignable.name,
    email: assignable.email,
  };
}

async function validateAssignmentTarget<T>(
  protocol: string,
  actor: RequestActor,
  ipAddress: string | undefined,
  resolve: () => Promise<T>,
): Promise<T> {
  try {
    return await resolve();
  } catch (error) {
    if (error instanceof AppError && error.code === CODE_ASSIGNEE_NOT_ASSIGNABLE) {
      await recordAccessDeniedAttempt(protocol, actor.id, ipAddress, "alvo de atribuição inválido");
    }

    if (error instanceof AppError && error.code === CODE_ASSIGNEE_IS_REQUESTER) {
      await recordAccessDeniedAttempt(
        protocol,
        actor.id,
        ipAddress,
        "criador da solicitação como responsável",
      );
    }

    throw error;
  }
}

export async function assignResponsible(
  protocol: string,
  payload: AssignRequestPayload,
  actor: RequestActor,
  ipAddress: string | undefined,
): Promise<AssignRequestResponse> {
  const request = await requireRequestCustody(
    await repository.findAssignmentContextByProtocol(protocol.trim()),
    actor,
    protocol.trim(),
    ipAddress,
    "request:assign sem custódia",
    (row) =>
      hasAnyResponsibleCustody(actor, "request:assign", [
        row.assignee_user_id,
        row.mapping_assignee_user_id,
      ]),
    ["request:assign"],
  );

  // A atribuição é autorizada por request:assign e Custódia, sem decisão por
  // Perfil. A validação do alvo ocorre no service para definir ou reatribuir.
  const assignee =
    payload.professionalId === null || payload.professionalId === undefined
      ? null
      : await validateAssignmentTarget(protocol.trim(), actor, ipAddress, () =>
          resolveAssignee(payload.professionalId as string, "triage", request.requester_user_id),
        );

  const previousId = request.professional_id;
  const nextId = assignee?.professionalId ?? null;
  // Para legado mantemos professional_id como valor de auditoria
  const auditNext = assignee?.id ?? null;
  const auditPrev = previousId
    ? ((await repository.findAssignmentCandidateById(previousId))?.user_id ?? null)
    : null;
  const action = auditNext === null ? "unassign" : auditPrev === null ? "assign" : "reassign";

  const shouldAdvanceStatus =
    auditNext !== null &&
    request.status === RN010_FROM_STATUS &&
    request.screening_result === RN010_ELIGIBLE_SCREENING;

  // Exclusividade triagem/mapeamento (issue #161): designar Responsável na
  // triagem desatribui o designado do mapeamento — mesmo contrato da rota
  // interna. Sem isso a rota legada deixaria os dois lados preenchidos.
  const previousMapping = request.mapping_professional_id;
  const auditPrevMapping = previousMapping
    ? ((await repository.findAssignmentCandidateById(previousMapping))?.user_id ?? null)
    : null;

  let committedNotifications: CommittedNotification[] = [];

  await db.transaction(async (trx) => {
    await assertAssignmentIsCurrent(trx, request, actor);
    await repository.updateAssignee(trx, request.request_id, nextId, actor.email);

    const auditId = await recordAudit(trx, {
      entityType: "request",
      entityId: request.protocol,
      actionType: `request.${action}`,
      userId: actor.id,
      previousValue: auditPrev ? String(auditPrev) : null,
      newValue: auditNext ? String(auditNext) : null,
      ipAddress,
      changeOrigin: "admin",
    });

    // Exclusividade: atribuir triagem desatribui mapeamento (apenas na
    // designação).
    if (auditNext !== null && previousMapping) {
      await repository.updateMappingAssignee(trx, request.request_id, null, actor.email);
      await recordAudit(trx, {
        entityType: "request",
        entityId: request.protocol,
        actionType: "request.unassign",
        userId: actor.id,
        previousValue: auditPrevMapping ? String(auditPrevMapping) : null,
        newValue: null,
        ipAddress,
        changeOrigin: "admin",
      });
    }

    if (shouldAdvanceStatus) {
      await repository.updateStatus(
        trx,
        request.request_id,
        RN010_TO_STATUS,
        RN010_FROM_STATUS,
        actor.email,
      );

      await recordAudit(trx, {
        entityType: "request",
        entityId: request.protocol,
        actionType: "request.status_change",
        userId: actor.id,
        previousValue: RN010_FROM_STATUS,
        newValue: RN010_TO_STATUS,
        note: "RN-010",
        changeOrigin: "system",
      });
    }

    // Designação de Responsável (issue #161): notifica o analista designado —
    // o ator que designou não recebe. Sem troca de designado, não há
    // Notificação duplicada.
    if (assignee !== null) {
      committedNotifications = await notifyResponsibleAssignedIfNeeded(trx, {
        auditId,
        requestId: request.request_id,
        actorUserId: actor.id,
        recipientUserId: Number(assignee.id),
        previousUserId: auditPrev,
        otherRoleUserId: auditPrevMapping,
        protocol: request.protocol,
        title: request.title,
        category: request.category,
        status: shouldAdvanceStatus ? RN010_TO_STATUS : request.status,
      });
    }
  });

  // Aviso pós-commit: se a transação falhar, nada é publicado; o banco é a
  // fonte de verdade para quem reconectar via `Last-Event-ID`.
  publishCommittedNotifications(committedNotifications);

  return {
    protocol: request.protocol,
    assignee,
    status: shouldAdvanceStatus ? RN010_TO_STATUS : request.status,
  };
}

export async function assignAnalyst(
  protocol: string,
  payload: AssignAnalystPayload,
  actor: RequestActor,
  ipAddress: string | undefined,
): Promise<RequestInternalDetailDTO | RequestMutationAcknowledgement> {
  const request = await requireRequestCustody(
    await repository.findAssignmentContextByProtocol(protocol.trim()),
    actor,
    protocol.trim(),
    ipAddress,
    "request:assign sem custódia",
    (row) =>
      hasAnyResponsibleCustody(actor, "request:assign", [
        row.assignee_user_id,
        row.mapping_assignee_user_id,
      ]),
    ["request:assign"],
  );

  // A atribuição é autorizada por request:assign e Custódia, sem decisão por
  // Perfil. A validação do alvo ocorre no service para definir ou reatribuir.
  const hasAssignee = Object.prototype.hasOwnProperty.call(payload, "assigneeId");
  const hasMapping = Object.prototype.hasOwnProperty.call(payload, "mappingAssigneeId");

  let committedNotifications: CommittedNotification[] = [];

  if (hasAssignee) {
    const raw = payload.assigneeId as string | null | undefined;
    if (raw === null) {
      const previous = request.professional_id;
      const auditPrev = previous
        ? ((await repository.findAssignmentCandidateById(previous))?.user_id ?? null)
        : null;
      await db.transaction(async (trx) => {
        await assertAssignmentIsCurrent(trx, request, actor);
        await repository.updateAssignee(trx, request.request_id, null, actor.email);
        await recordAudit(trx, {
          entityType: "request",
          entityId: request.protocol,
          actionType: "request.unassign",
          userId: actor.id,
          previousValue: auditPrev ? String(auditPrev) : null,
          newValue: null,
          ipAddress,
          changeOrigin: "admin",
        });
      });
    } else {
      if (raw === undefined || raw === null || String(raw).trim() === "") {
        throw new AppError("analystId vazio", 400);
      }
      const resolved = await validateAssignmentTarget(protocol.trim(), actor, ipAddress, () =>
        resolveAssigneeByUserId(String(raw), "triage", request.requester_user_id),
      );
      const previous = request.professional_id;
      const auditPrev = previous
        ? ((await repository.findAssignmentCandidateById(previous))?.user_id ?? null)
        : null;
      const previousMapping = request.mapping_professional_id;
      const auditPrevMapping = previousMapping
        ? ((await repository.findAssignmentCandidateById(previousMapping))?.user_id ?? null)
        : null;
      const action = auditPrev === null ? "assign" : "reassign";
      const shouldAdvance =
        request.status === RN010_FROM_STATUS &&
        request.screening_result === RN010_ELIGIBLE_SCREENING;
      await db.transaction(async (trx) => {
        await assertAssignmentIsCurrent(trx, request, actor);
        await repository.updateAssignee(
          trx,
          request.request_id,
          resolved.professionalId,
          actor.email,
        );
        const auditId = await recordAudit(trx, {
          entityType: "request",
          entityId: request.protocol,
          actionType: `request.${action}`,
          userId: actor.id,
          previousValue: auditPrev ? String(auditPrev) : null,
          newValue: resolved.id,
          ipAddress,
          changeOrigin: "admin",
        });
        // Exclusividade: atribuir triagem desatribui mapeamento
        if (previousMapping) {
          await repository.updateMappingAssignee(trx, request.request_id, null, actor.email);
          await recordAudit(trx, {
            entityType: "request",
            entityId: request.protocol,
            actionType: "request.unassign",
            userId: actor.id,
            previousValue: auditPrevMapping ? String(auditPrevMapping) : null,
            newValue: null,
            ipAddress,
            changeOrigin: "admin",
          });
        } else {
          await repository.updateMappingAssignee(trx, request.request_id, null, actor.email);
        }
        if (shouldAdvance) {
          await repository.updateStatus(
            trx,
            request.request_id,
            RN010_TO_STATUS,
            RN010_FROM_STATUS,
            actor.email,
          );
          await recordAudit(trx, {
            entityType: "request",
            entityId: request.protocol,
            actionType: "request.status_change",
            userId: actor.id,
            previousValue: RN010_FROM_STATUS,
            newValue: RN010_TO_STATUS,
            note: "RN-010",
            changeOrigin: "system",
          });
        }

        // Designação de Responsável (issue #161): notifica o analista
        // designado — o ator que designou não recebe.
        committedNotifications = await notifyResponsibleAssignedIfNeeded(trx, {
          auditId,
          requestId: request.request_id,
          actorUserId: actor.id,
          recipientUserId: Number(resolved.id),
          previousUserId: auditPrev,
          otherRoleUserId: auditPrevMapping,
          protocol: request.protocol,
          title: request.title,
          category: request.category,
          status: shouldAdvance ? RN010_TO_STATUS : request.status,
        });
      });
    }
  } else if (hasMapping) {
    const raw = payload.mappingAssigneeId as string | null | undefined;
    if (raw === null) {
      const previous = request.mapping_professional_id;
      const auditPrev = previous
        ? ((await repository.findAssignmentCandidateById(previous))?.user_id ?? null)
        : null;
      await db.transaction(async (trx) => {
        await assertAssignmentIsCurrent(trx, request, actor);
        await repository.updateMappingAssignee(trx, request.request_id, null, actor.email);
        await recordAudit(trx, {
          entityType: "request",
          entityId: request.protocol,
          actionType: "request.unassign",
          userId: actor.id,
          previousValue: auditPrev ? String(auditPrev) : null,
          newValue: null,
          ipAddress,
          changeOrigin: "admin",
        });
      });
    } else {
      if (raw === undefined || raw === null || String(raw).trim() === "") {
        throw new AppError("analystId vazio", 400);
      }
      const resolved = await validateAssignmentTarget(protocol.trim(), actor, ipAddress, () =>
        resolveAssigneeByUserId(String(raw), "mapping", request.requester_user_id),
      );
      const previous = request.mapping_professional_id;
      const auditPrev = previous
        ? ((await repository.findAssignmentCandidateById(previous))?.user_id ?? null)
        : null;
      const previousAssignee = request.professional_id;
      const auditPrevAssignee = previousAssignee
        ? ((await repository.findAssignmentCandidateById(previousAssignee))?.user_id ?? null)
        : null;
      const action = auditPrev === null ? "assign" : "reassign";
      await db.transaction(async (trx) => {
        await assertAssignmentIsCurrent(trx, request, actor);
        await repository.updateMappingAssignee(
          trx,
          request.request_id,
          resolved.professionalId,
          actor.email,
        );
        const auditId = await recordAudit(trx, {
          entityType: "request",
          entityId: request.protocol,
          actionType: `request.${action}`,
          userId: actor.id,
          previousValue: auditPrev ? String(auditPrev) : null,
          newValue: resolved.id,
          ipAddress,
          changeOrigin: "admin",
        });
        // Exclusividade: atribuir mapeamento desatribui triagem
        if (previousAssignee) {
          await repository.updateAssignee(trx, request.request_id, null, actor.email);
          await recordAudit(trx, {
            entityType: "request",
            entityId: request.protocol,
            actionType: "request.unassign",
            userId: actor.id,
            previousValue: auditPrevAssignee ? String(auditPrevAssignee) : null,
            newValue: null,
            ipAddress,
            changeOrigin: "admin",
          });
        } else {
          await repository.updateAssignee(trx, request.request_id, null, actor.email);
        }

        // Designação de Responsável (issue #161): notifica o analista
        // designado do mapeamento — o ator que designou não recebe.
        committedNotifications = await notifyResponsibleAssignedIfNeeded(trx, {
          auditId,
          requestId: request.request_id,
          actorUserId: actor.id,
          recipientUserId: Number(resolved.id),
          previousUserId: auditPrev,
          otherRoleUserId: auditPrevAssignee,
          protocol: request.protocol,
          title: request.title,
          category: request.category,
          status: request.status,
        });
      });
    }
  }

  // Aviso pós-commit: se a transação falhar, nada é publicado.
  publishCommittedNotifications(committedNotifications);

  const updatedRequest = await repository.findAssignmentContextByProtocol(protocol.trim());
  if (
    updatedRequest &&
    hasAnyResponsibleCustody(actor, "request:read", [
      updatedRequest.assignee_user_id,
      updatedRequest.mapping_assignee_user_id,
    ])
  ) {
    return findInternalByProtocol(protocol.trim(), actor, ipAddress);
  }

  return { protocol: protocol.trim(), updated: true };
}

/**
 * Designação real (primeira designação ou troca de designado) — a única
 * condição em que a emissão de "Designação de Responsável" (issue #161) acontece.
 */
async function notifyResponsibleAssignedIfNeeded(
  trx: Knex.Transaction,
  input: {
    auditId: string;
    requestId: string;
    actorUserId: number;
    recipientUserId: number;
    previousUserId: number | null;
    /** Usuário do papel oposto (triagem ↔ mapeamento) antes da exclusividade. */
    otherRoleUserId: number | null;
    protocol: string;
    title: string;
    category: string;
    status: string;
  },
): Promise<CommittedNotification[]> {
  if (!hasDesignationChanged(input.previousUserId, input.recipientUserId, input.otherRoleUserId)) {
    return [];
  }

  return emitResponsibleAssignedNotification(trx, {
    auditId: input.auditId,
    requestId: input.requestId,
    actorUserId: input.actorUserId,
    recipientUserId: input.recipientUserId,
    protocol: input.protocol,
    title: input.title,
    category: input.category,
    status: input.status,
  });
}

/**
 * Designação real: primeira atribuição ou troca de analista. Na troca de papel
 * (triagem ↔ mapeamento) o mesmo analista já era o designado do outro lado —
 * a exclusividade apenas move o vínculo, sem gerar nova Notificação (#161).
 */
function hasDesignationChanged(
  previousUserId: number | null,
  nextUserId: number,
  otherRoleUserId: number | null,
): boolean {
  if (otherRoleUserId === nextUserId) return false;
  return previousUserId === null || previousUserId !== nextUserId;
}

async function assertAssignmentIsCurrent(
  trx: Knex.Transaction,
  observed: AssignmentContextRow,
  actor: RequestActor,
): Promise<void> {
  await repository.lockRequestForWrite(trx, observed.request_id);
  const current = await repository.findAssignmentContextByProtocol(observed.protocol, trx);
  if (
    !current ||
    current.request_id !== observed.request_id ||
    !hasAnyResponsibleCustody(actor, "request:assign", [
      current.assignee_user_id,
      current.mapping_assignee_user_id,
    ]) ||
    current.status_id !== observed.status_id ||
    current.closure_ref !== observed.closure_ref ||
    current.reopen_ref !== observed.reopen_ref ||
    current.professional_id !== observed.professional_id ||
    current.mapping_professional_id !== observed.mapping_professional_id ||
    current.screening_result !== observed.screening_result
  ) {
    throw new AppError(
      "Estado ou custódia da solicitação mudou.",
      409,
      "request_assignment_conflict",
    );
  }
}

// --- PATCH /requests/:protocol/status (Motor de Status v4) -------------------
// request:status_change + Custódia libera alvos ativos não restritos no modo
// free. Alvos restritos ou fora desse modo exigem request:status_override
// global. As recusas são auditadas sem revelar solicitações fora da Custódia.

export async function updateRequestStatus(
  protocol: string,
  payload: UpdateStatusPayload,
  actor: RequestActor,
  ipAddress: string | undefined,
): Promise<UpdateStatusResponse> {
  const request = await requireRequestCustody(
    await repository.findRequestStatusContext(protocol.trim()),
    actor,
    protocol.trim(),
    ipAddress,
    "request:status_change sem custódia",
    (row) =>
      hasAnyResponsibleCustody(actor, "request:status_change", [
        row.assignee_user_id,
        row.mapping_assignee_user_id,
      ]),
    ["request:status_change"],
  );

  const target = await repository.findRequestStatusTarget(payload.targetStatus);
  if (!target) {
    throw new AppError("Status de destino não encontrado", 404);
  }

  if (
    (request.current_status_id === STATUS_IDS.completed ||
      request.current_status_id === STATUS_IDS.canceled) &&
    target.status_id !== STATUS_IDS.completed &&
    target.status_id !== STATUS_IDS.canceled
  ) {
    throw new AppError("Use a operação específica de reabertura.", 409, "rf02_use_reopen");
  }

  if (request.current_status_id !== null && request.current_status_id === target.status_id) {
    throw new AppError("A solicitação já está neste status.", 422);
  }

  if (!target.is_active) {
    await recordAccessDeniedAttempt(
      request.protocol,
      actor.id,
      ipAddress,
      `tentativa de definir status inativo (id ${target.status_id})`,
    );
    throw new AppError("Status inativo não pode ser alvo.", 409);
  }

  const requiresOverride =
    target.is_restricted || (target.triage_mode !== "free" && target.mapping_mode !== "free");
  const hasStatusOverride = custodyFor(actor, "request:status_override") === "global";
  if (requiresOverride && !hasStatusOverride) {
    await recordAccessDeniedAttempt(
      request.protocol,
      actor.id,
      ipAddress,
      "alvo de status exige request:status_override",
      ["request:status_override"],
    );
    throw new AppError(
      "O status de destino exige permissão de override.",
      403,
      "request_status_override_required",
    );
  }

  if (target.isPublic && payload.lastTechnicalMessage == null) {
    throw new AppError("Retorno ao solicitante obrigatório para status público.", 400);
  }

  const actionType: "request.status_change" | "request.status_override" = requiresOverride
    ? "request.status_override"
    : "request.status_change";
  const changeOrigin = hasAdministrativeAuditOrigin(actor.permissions) ? "admin" : "internal";

  const { lastUpdate, committed } = await db.transaction(async (trx) => {
    const locked = await repository.lockRequestForWrite(trx, request.request_id);
    if (
      !locked ||
      locked.status_id !== request.current_status_id ||
      locked.closure_ref !== request.closure_ref ||
      locked.reopen_ref !== request.reopen_ref
    ) {
      throw new AppError(
        "A solicitação foi atualizada por outra operação.",
        409,
        "rf02_closure_conflict",
      );
    }
    if (custodyFor(actor, "request:status_change") !== "all") {
      const current = await repository.findRequestStatusContext(protocol.trim(), trx);
      if (
        !current ||
        current.request_id !== request.request_id ||
        !hasAnyResponsibleCustody(actor, "request:status_change", [
          current.assignee_user_id,
          current.mapping_assignee_user_id,
        ])
      ) {
        throw new AppError("A custódia da solicitação mudou.", 409, "request_assignment_conflict");
      }
    }

    const persistedAt = await applyStatusTransition(trx, {
      requestId: request.request_id,
      target: {
        status_id: target.status_id,
        name: target.name,
        isPublic: target.isPublic,
        isTerminal: target.isTerminal,
      },
      updatedBy: actor.email,
      lastTechnicalMessage: payload.lastTechnicalMessage,
      expectedStatusId: request.current_status_id,
    });

    const auditId = await recordAudit(trx, {
      entityType: "request",
      entityId: request.protocol,
      actionType,
      userId: actor.id,
      previousValue: request.current_status_name,
      newValue: target.name,
      // `note` = justificativa interna; o retorno público é snapshot próprio
      // (nunca concatenado), persistido apenas quando o destino é público.
      note: payload.justification ?? null,
      lastTechnicalMessage: target.isPublic ? (payload.lastTechnicalMessage ?? null) : null,
      ipAddress,
      changeOrigin,
    });

    const statusTarget: StatusTarget = {
      statusId: target.status_id,
      isPublic: target.isPublic,
      isRestricted: target.is_restricted,
    };

    // A mudança efetiva e a elegibilidade (Status público e não restrito,
    // solicitante autenticado) são decididas por
    // `emitStatusChangedNotification`; transições internas ou restritas
    // continuam sem Notificação.
    const committedNotifications = await emitStatusChangedNotification(trx, {
      source: "status_patch",
      auditId,
      requestId: request.request_id,
      protocol: request.protocol,
      title: request.title,
      newStatus: target.name,
      actorUserId: actor.id,
      requesterUserId: request.requester_user_id,
      previousStatusId: request.current_status_id,
      targetStatus: statusTarget,
    });

    return { lastUpdate: persistedAt, committed: committedNotifications };
  });

  // Aviso pós-commit: se a transação falhar, nada é publicado; o banco é a
  // fonte de verdade para quem reconectar via `Last-Event-ID`.
  publishCommittedNotifications(committed);

  return {
    protocol: request.protocol,
    status: target.name,
    previous: request.current_status_name ?? "",
    next: target.name,
    lastUpdate,
  };
}
