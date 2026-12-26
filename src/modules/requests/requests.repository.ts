import type { Knex } from "knex";
import db from "../../database/conection.ts";
import { demandCurrentUpdate } from "../sla/slaCurrentProgress.repository.ts";
import {
  findAssignableProfileIds,
  profileHasAssignablePermissions,
} from "../../shared/access/assignability.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { generateProtocol } from "../../shared/protocol/generateProtocol.ts";
import type { SavedAttachment } from "../../shared/storage/fileStorage.ts";
import {
  normalizeIsoDate,
  normalizeIsoDateOnly,
  toSaoPauloDateOnly,
} from "../../shared/utils/date.ts";
import type {
  RequestPriority,
  RequestStatus,
  RequesterBlock,
  RequesterTable,
  YesNoDetail,
  AssignmentCandidateRow,
  AssignmentContextRow,
  InternalRequestRow,
} from "../../shared/types/requests.ts";
import type { StatusMode } from "../../shared/types/portalConfig.ts";
import type {
  CreateRequestPayload,
  ListRequestsQuery,
  RequestDraftPayload,
} from "../DTOs/requests/RequestRequests.dto.ts";
import type {
  UpdateInternalRequestPayload,
  UpdateRequesterBlock,
} from "../DTOs/requests/RequestRequests.dto.ts";
import type { RequestDetail } from "../DTOs/requests/RequestResponse.dto.ts";
import type {
  AssigneeSummary,
  CreateRequestResponse,
  RequestSummary,
} from "../DTOs/requests/RequestResponse.dto.ts";
import type { PaginatedResponse } from "../../shared/types/pagination.ts";
import { publishRequestProjection } from "../duplicates/projection.ts";
import { buildConcludedAtUpdate } from "./concludedAt.ts";
import { requestDraftPayloadSchema } from "./requests.schema.ts";

export const INITIAL_REQUEST_STATUS = "Solicitação enviada";
import { applyStatusTransition } from "./statusTransition.ts";

interface LockedRequestClosure {
  request_id: string;
  status_id: number;
  closure_ref: string | null;
  meeting_scheduled_for: string | null;
  meeting_link: string | null;
}

export async function lockRequestByDirectOwner(
  trx: Knex.Transaction,
  protocol: string,
  requesterUserId: number,
): Promise<LockedRequestClosure | undefined> {
  return trx<LockedRequestClosure>("requests")
    .where("protocol", protocol)
    .andWhere("requester_user_id", requesterUserId)
    .forNoKeyUpdate()
    .select(trx.raw("to_json(meeting_scheduled_for) #>> '{}' AS meeting_scheduled_for"))
    .first("request_id", "status_id", "closure_ref", "meeting_link");
}

interface RequestWriteState {
  status_id: number;
  closure_ref: string | null;
  reopen_ref: string | null;
  professional_id: string | null;
  mapping_professional_id: string | null;
}

export async function lockRequestForWrite(
  trx: Knex.Transaction,
  requestId: string,
): Promise<RequestWriteState | undefined> {
  return trx<RequestWriteState>("requests")
    .where("request_id", requestId)
    .forNoKeyUpdate()
    .select(trx.raw("reopen_ref"))
    .first("status_id", "closure_ref", "professional_id", "mapping_professional_id");
}

export async function clearReopenedRequestProjections(
  trx: Knex.Transaction,
  request: LockedRequestClosure,
): Promise<{ scheduledFor: string | null; link: string | null } | undefined> {
  const { request_id, meeting_scheduled_for, meeting_link } = request;
  let previousMeeting: { scheduledFor: string | null; link: string | null } | undefined;
  if (meeting_scheduled_for !== null || meeting_link !== null) {
    const mapping = await trx("mappings")
      .where({ request_id, scheduled_for: meeting_scheduled_for, meeting_link })
      .first("mapping_id");
    if (!mapping) {
      previousMeeting = { scheduledFor: meeting_scheduled_for, link: meeting_link };
    }
  }
  // O relógio da transação pode ser anterior à aquisição do lock.
  const reopenedAt = trx.raw("statement_timestamp()");
  await trx("requests")
    .where({ request_id })
    .update({
      professional_id: null,
      mapping_professional_id: null,
      meeting_scheduled_for: null,
      meeting_link: null,
      priority_id: null,
      screening_result: null,
      last_reopened_at: reopenedAt,
      // Identidade imutável do ciclo: não depende do relógio nem do fuso.
      reopen_ref: trx.raw("gen_random_uuid()"),
      updated_at: reopenedAt,
      last_external_update_at: reopenedAt,
    });
  return previousMeeting;
}

interface YesNoDetailColumns {
  flag: boolean | null;
  detail: string | null;
}

function yesNoDetail(value: YesNoDetail | undefined): YesNoDetailColumns {
  if (typeof value === "string") {
    return { flag: true, detail: value };
  }

  if (value === false) {
    return { flag: false, detail: null };
  }

  return { flag: null, detail: null };
}

export async function findActiveCategoryId(
  name: string,
  trx: Knex.Transaction,
): Promise<number | null> {
  const row: { category_id: number } | undefined = await trx("categories")
    .where({ name, status: "active" })
    .first("category_id");

  return row?.category_id ?? null;
}

async function findStatusId(name: string, trx: Knex.Transaction): Promise<number> {
  const row: { status_id: number } | undefined = await trx("statuses")
    .where({ name })
    .first("status_id");

  if (!row) {
    throw new Error(`Status não encontrado: ${name}.`);
  }

  return row.status_id;
}

async function upsertRequester(requester: RequesterBlock, trx: Knex.Transaction): Promise<string> {
  const email = requester.corporateEmail.trim().toLowerCase();

  await trx("requesters")
    .insert({
      full_name: requester.fullName,
      corporate_email: email,
      area: requester.area,
      department: requester.department ?? null,
      manager_name: requester.manager,
      additional_contact: requester.additionalContact ?? null,
      created_at: trx.fn.now(),
    })
    .onConflict("corporate_email")
    .ignore();

  const row: RequesterTable | undefined = await trx("requesters")
    .where({ corporate_email: email })
    .first();

  if (!row) {
    throw new Error("Failed to save the requester.");
  }

  return row.requester_id;
}

/**
 * Resolve o `requester_id` da solicitação (issue B #108).
 *
 * Modo **autenticado** (`requesterUserId !== null`): usa a extensão 1:1 de
 * `requesters` (criada no `POST /users`) e sincroniza os dados de contato
 * exibíveis (`area`, `department`, `manager_name`, `additional_contact`) a
 * partir do payload — `fullName`/`corporateEmail` são imutáveis por contrato
 * (o `POST /requests` autenticado já os sobrescreve com o cadastro). Evita
 * linha duplicada por e-mail (`uk_requesters_user` preserva o 1:1).
 *
 * Fallback: sem extensão (usuário legado criado antes da migration) ou fluxo
 * **anônimo**, cai no upsert por e-mail de hoje — e, no modo autenticado,
 * vincula o `user_id` à linha resolvida para curar o 1:1 progressivamente
 * (só linhas anônimas; nunca roubamos a extensão de outro dono).
 */
async function resolveRequesterId(
  requester: RequesterBlock,
  requesterUserId: number | null,
  trx: Knex.Transaction,
): Promise<string> {
  if (requesterUserId !== null) {
    const row = await trx("requesters").where({ user_id: requesterUserId }).first();
    if (row) {
      await trx("requesters")
        .where({ requester_id: row.requester_id })
        .update({
          area: requester.area,
          department: requester.department ?? null,
          manager_name: requester.manager,
          additional_contact: requester.additionalContact ?? null,
        });
      return row.requester_id;
    }
  }

  const requesterId = await upsertRequester(requester, trx);

  // Usuário legado (criado antes da extension) sem linha: o upsert por e-mail
  // resolve a linha; ligamos o `user_id` agora, curando o vínculo 1:1
  // progressivamente. A guarda `user_id IS NULL` protege o caso raro em que a
  // linha por e-mail já pertence a outro dono (nunca roubamos a extensão).
  if (requesterUserId !== null) {
    await trx("requesters")
      .where({ requester_id: requesterId })
      .whereNull("user_id")
      .update({ user_id: requesterUserId });
  }

  return requesterId;
}

interface RequestInsertReturning {
  request_id: string;
  protocol: string;
  created_at: Date;
}

async function nextRequestId(trx: Knex.Transaction): Promise<string> {
  const result = (await trx.raw("SELECT nextval('requests_request_seq') AS request_id")) as {
    rows: Array<{ request_id: string }>;
  };

  const row = result.rows[0];

  if (!row) {
    throw new Error("Failed to allocate the request id.");
  }

  return row.request_id;
}

async function insertRequest(
  request: CreateRequestPayload,
  requesterId: string,
  categoryId: number,
  statusId: number,
  requesterUserId: number | null,
  trx: Knex.Transaction,
): Promise<RequestInsertReturning> {
  const email = request.requester.corporateEmail.trim().toLowerCase();
  const requestId = await nextRequestId(trx);

  const manualControls = yesNoDetail(request.operational.hasManualControls);
  const processDocumentation = yesNoDetail(request.complementary?.hasProcessDocumentation);
  const similarSolution = yesNoDetail(request.complementary?.hasSimilarSolution);
  const otherAreas = yesNoDetail(request.complementary?.dependsOnOtherAreas);
  const restrictedInfo = yesNoDetail(request.complementary?.handlesRestrictedInfo);

  const insertedRows = (await trx("requests")
    .insert({
      request_id: requestId,
      protocol: generateProtocol(requestId),
      requester_id: requesterId,
      // Vínculo com o usuário autenticado (issue #53). Nulo em `PUBLIC` ou em
      // solicitações anônimas — a coluna é nullable por design.
      requester_user_id: requesterUserId,
      category_id: categoryId,
      status_id: statusId,
      last_public_status_id: statusId,
      priority_id: null,
      professional_id: null,

      // Demand block
      title: request.demand.title,
      request_type: request.demand.requestType,
      process_name: request.demand.processName,
      need_description: request.demand.description,
      problem_opportunity: request.demand.problem,
      expected_result: request.demand.expectedResult,
      justification: request.demand.justification,

      // Operational block
      process_description: request.operational.processDescription,
      process_steps: request.operational.processSteps,
      systems_used: request.operational.systemsUsed,
      execution_frequency: request.operational.executionFrequency,
      approximate_volume: request.operational.volumetry,
      people_involved: request.operational.peopleInvolved,
      average_duration: request.operational.averageExecutionTime,
      estimated_monthly_effort: request.operational.monthlyEffortHours,
      has_manual_controls: manualControls.flag,
      manual_controls_detail: manualControls.detail,
      main_risks: request.operational.mainRisks,
      client_impact: request.operational.clientImpact,
      operational_impact: request.operational.operationalImpact,
      desired_deadline: request.operational.desiredDeadline,
      perceived_criticality: request.operational.perceivedCriticality,

      // Complementary block (optional)
      has_process_documentation: processDocumentation.flag,
      process_documentation_detail: processDocumentation.detail,
      has_similar_solution: similarSolution.flag,
      similar_solution_detail: similarSolution.detail,
      depends_on_other_areas: otherAreas.flag,
      other_areas_detail: otherAreas.detail,
      handles_restricted_info: restrictedInfo.flag,
      restricted_info_detail: restrictedInfo.detail,
      additional_notes: request.complementary?.additionalNotes ?? null,

      created_by: email,
      updated_by: email,
      created_at: trx.fn.now(),
      updated_at: trx.fn.now(),
      last_external_update_at: trx.fn.now(),
    })
    .returning(["request_id", "protocol", "created_at"])) as RequestInsertReturning[];

  const row = insertedRows[0];

  if (!row) {
    throw new Error("Failed to save the request.");
  }

  return row;
}

async function saveTimePreferences(
  requestId: string,
  preferences: string[] | undefined,
  trx: Knex.Transaction,
): Promise<void> {
  if (!preferences || preferences.length === 0) {
    return;
  }

  await trx("request_time_preferences").insert(
    preferences.map((scheduledFor) => ({
      request_id: requestId,
      scheduled_for: scheduledFor,
      created_at: trx.fn.now(),
    })),
  );
}

export async function replaceTimePreferences(
  requestId: string,
  preferences: string[],
  trx: Knex.Transaction,
): Promise<void> {
  await trx("request_time_preferences").where({ request_id: requestId }).delete();
  await saveTimePreferences(requestId, preferences, trx);
}

export async function saveAttachments(
  requestId: string,
  attachments: SavedAttachment[],
  uploadedBy: string,
  trx: Knex.Transaction,
): Promise<void> {
  if (attachments.length === 0) {
    return;
  }

  await trx("attachments").insert(
    attachments.map((attachment) => ({
      request_id: requestId,
      file_name: attachment.fileName,
      file_path: attachment.storageKey,
      content_type: attachment.mimeType,
      size_bytes: attachment.sizeBytes,
      uploaded_by: uploadedBy,
      uploaded_at: trx.fn.now(),
    })),
  );
}

export async function createRequest(
  request: CreateRequestPayload,
  attachments: SavedAttachment[],
  requesterUserId?: number,
): Promise<CreateRequestResponse> {
  return db.transaction(async (trx) => {
    const categoryId = await findActiveCategoryId(request.demand.category, trx);

    if (categoryId === null) {
      throw new AppError("Categoria inválida — selecione uma opção da lista.", 400);
    }

    const statusId = await findStatusId(INITIAL_REQUEST_STATUS, trx);
    const requesterId = await resolveRequesterId(request.requester, requesterUserId ?? null, trx);
    const saved = await insertRequest(
      request,
      requesterId,
      categoryId,
      statusId,
      requesterUserId ?? null,
      trx,
    );

    const email = request.requester.corporateEmail.trim().toLowerCase();

    await saveTimePreferences(saved.request_id, request.schedulePreferences, trx);

    await saveAttachments(saved.request_id, attachments, email, trx);

    // Projeção pública do RF16 na MESMA transação da criação (issue #209).
    await publishRequestProjection(trx, saved.request_id);

    // Evento de criação confirmado: antecipa a elegibilidade do produtor.
    await demandCurrentUpdate(trx, { now: Date.now(), requestIds: [saved.request_id] });

    return {
      protocol: saved.protocol,
      status: INITIAL_REQUEST_STATUS,
      createdAt: saved.created_at.toISOString(),
    } satisfies CreateRequestResponse;
  });
}

export async function findStatusByName(name: string): Promise<boolean> {
  const row = await db("statuses").where({ name, is_public: true }).first("status_id");

  return row !== undefined;
}

interface RequestSummaryRow {
  protocol: string;
  process_name: string;
  priority: RequestPriority | null;
  status: RequestStatus;
  assignee: string | null;
  mapping_assignee: string | null;
  requester_name: string;
  requester_avatar_url: string | null;
  created_at: Date;
}

const PUBLIC_STATUS_SUMMARY_SQL =
  "CASE WHEN statuses.is_public = TRUE THEN statuses.name WHEN public_status.is_public = TRUE THEN public_status.name ELSE (SELECT fallback.name FROM statuses AS fallback WHERE fallback.status_id = 1) END";

function baseSummaryQuery(query: ListRequestsQuery) {
  return db("requests")
    .join("requesters", "requesters.requester_id", "requests.requester_id")
    .join("statuses", "statuses.status_id", "requests.status_id")
    .leftJoin(
      "statuses as public_status",
      "public_status.status_id",
      "requests.last_public_status_id",
    )
    .leftJoin("priorities", "priorities.priority_id", "requests.priority_id")
    .leftJoin(
      "details_professional",
      "details_professional.professional_id",
      "requests.professional_id",
    )
    .leftJoin("users as assignee_user", "assignee_user.user_id", "details_professional.user_id")
    .leftJoin("users as requester_user", "requester_user.user_id", "requesters.user_id")
    .leftJoin(
      "details_professional as mapping_custodian",
      "mapping_custodian.professional_id",
      "requests.mapping_professional_id",
    )
    .leftJoin(
      "users as mapping_custodian_user",
      "mapping_custodian_user.user_id",
      "mapping_custodian.user_id",
    )
    .where("requesters.corporate_email", query.email)
    .modify((builder) => {
      if (query.status) {
        builder.whereRaw(`${PUBLIC_STATUS_SUMMARY_SQL} = ?`, [query.status]);
      }
    });
}

export async function findRequestsByRequesterEmail(
  query: ListRequestsQuery,
): Promise<PaginatedResponse<RequestSummary>> {
  const countRows = (await baseSummaryQuery(query).count<
    {
      count: string;
    }[]
  >("*")) as { count: string }[];

  const total = Number(countRows[0]?.count ?? 0);

  const rows = (await baseSummaryQuery(query)
    .select({
      protocol: "requests.protocol",
      process_name: "requests.process_name",
      priority: "priorities.level",
      status: db.raw(PUBLIC_STATUS_SUMMARY_SQL),
      assignee: "assignee_user.full_name",
      mapping_assignee: "mapping_custodian_user.full_name",
      requester_name: "requesters.full_name",
      requester_avatar_url: "requester_user.avatar_url",
      created_at: "requests.created_at",
    })
    .orderBy("requests.created_at", "desc")
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize)) as RequestSummaryRow[];

  return {
    data: rows.map((row) => ({
      protocol: row.protocol,
      createdAt: row.created_at.toISOString(),
      processName: row.process_name,
      priority: row.priority,
      status: row.status,
      assignee: row.assignee,
      mappingAssignee: row.mapping_assignee,
      requesterName: row.requester_name,
      requesterAvatarUrl: query.includeRequesterAvatar ? row.requester_avatar_url : null,
    })),
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
  };
}

/** Detalhe público + e-mail do dono, para o owner-check da consulta. */
export interface RequestWithOwner {
  detail: RequestDetail;
  requesterEmail: string;
  requesterUserId: number | null;
}

export async function findRequestByProtocolWithOwner(
  protocol: string,
): Promise<RequestWithOwner | null> {
  const response = await db("requests as r")
    .leftJoin("requesters as requester", "requester.requester_id", "r.requester_id")
    .leftJoin(
      "details_professional as professional",
      "professional.professional_id",
      "r.professional_id",
    )
    .leftJoin("users as assignee_user", "assignee_user.user_id", "professional.user_id")
    .leftJoin("statuses as status", "status.status_id", "r.status_id")
    .leftJoin("statuses as public_status", "public_status.status_id", "r.last_public_status_id")
    .select(
      "r.protocol as protocol",
      "r.title as demandTitle",
      "r.process_name as processName",
      db.raw(
        "CASE WHEN status.is_public = TRUE THEN status.name WHEN public_status.is_public = TRUE THEN public_status.name ELSE (SELECT fallback.name FROM statuses AS fallback WHERE fallback.status_id = 1) END as status",
      ),
      "assignee_user.full_name as assigneeName",
      "r.created_at as openedAt",
      "r.estimated_completion as estimatedCompletion",
      "r.next_steps as nextSteps",
      "r.last_technical_message as lastTechnicalMessage",
      "r.meeting_scheduled_for as meetingScheduledFor",
      "r.meeting_link as meetingLink",
      "r.last_external_update_at as lastUpdate",
      "requester.corporate_email as requesterEmail",
      "r.requester_user_id as requesterUserId",
    )
    .where("r.protocol", protocol)
    .first();

  if (!response) return null;

  const meetingScheduledFor = normalizeIsoDate(response.meetingScheduledFor);

  const meeting = meetingScheduledFor
    ? { scheduledFor: meetingScheduledFor, link: response.meetingLink ?? null }
    : null;

  const openedAt = normalizeIsoDate(response.openedAt) ?? new Date().toISOString();

  return {
    detail: {
      protocol: response.protocol,
      demandTitle: response.demandTitle ?? "",
      processName: response.processName ?? "",
      status: response.status,
      assigneeName: response.assigneeName ?? null,
      openedAt,
      estimatedCompletion: normalizeIsoDateOnly(response.estimatedCompletion),
      mappingDate: meetingScheduledFor ? toSaoPauloDateOnly(meetingScheduledFor) : null,
      meeting,
      pendingIssues: [],
      nextStep: response.nextSteps ?? "Aguarde o contato do analista",
      lastTechnicalMessage: response.lastTechnicalMessage ?? null,
      lastUpdate: normalizeIsoDate(response.lastUpdate) ?? openedAt,
      conclusion: null,
    } satisfies RequestDetail,
    requesterEmail: response.requesterEmail ?? "",
    requesterUserId: response.requesterUserId ?? null,
  };
}

// --- Consulta administrativa/interna (issue #48 + docs/rules/assignment.md) ---

/** Anexo de solicitação — projeção de `attachments` usada no detalhe. */
export interface RequestAttachmentRow {
  attachment_id: string;
  pending_item_id: string | null;
  file_name: string;
  content_type: string;
  size_bytes: string; // bigint do pg
}

/** Preferência de agendamento — projeção de `request_time_preferences`. */
export interface SchedulePreferenceRow {
  scheduled_for: Date | string;
}

export async function findInternalRequestByProtocol(
  protocol: string,
  source: Knex | Knex.Transaction = db,
): Promise<InternalRequestRow | null> {
  const hasMapping = await source.schema.hasColumn("requests", "mapping_professional_id");

  let query = source("requests")
    .where({ "requests.protocol": protocol })
    .leftJoin("requesters", "requesters.requester_id", "requests.requester_id")
    .leftJoin("categories", "categories.category_id", "requests.category_id")
    .leftJoin("statuses", "statuses.status_id", "requests.status_id")
    .leftJoin(
      "statuses as public_status",
      "public_status.status_id",
      "requests.last_public_status_id",
    )
    .leftJoin("priorities", "priorities.priority_id", "requests.priority_id")
    .leftJoin(
      "details_professional as dp_assignee",
      "dp_assignee.professional_id",
      "requests.professional_id",
    )
    .leftJoin("users as assignee_user", "assignee_user.user_id", "dp_assignee.user_id");

  if (hasMapping) {
    query = query
      .leftJoin(
        "details_professional as dp_mapping",
        "dp_mapping.professional_id",
        "requests.mapping_professional_id",
      )
      .leftJoin("users as mapping_user", "mapping_user.user_id", "dp_mapping.user_id");
  }

  const baseSelect = [
    "requests.request_id",

    // Necessários pelo PATCH interno (issue #88)
    "requests.requester_id",
    "requests.professional_id",

    // Dono da solicitação quando criada em modo AUTHENTICATED (#53) — base do
    // owner-check do acompanhamento (GET /requests/:protocol/tracking).
    "requests.requester_user_id",
    "requests.status_id",
    "requests.closure_ref",
    hasHistoricalTriage(source),
    "requests.reopen_ref",

    "requests.protocol",
    "requests.title",
    "requests.request_type",
    "requests.process_name",
    "requests.need_description",
    "requests.problem_opportunity",
    "requests.expected_result",
    "requests.justification",
    "requests.process_description",
    "requests.process_steps",
    "requests.systems_used",
    "requests.execution_frequency",
    "requests.approximate_volume",
    "requests.people_involved",
    "requests.average_duration",
    "requests.estimated_monthly_effort",
    "requests.has_manual_controls",
    "requests.manual_controls_detail",
    "requests.main_risks",
    "requests.client_impact",
    "requests.operational_impact",
    "requests.desired_deadline",
    "requests.perceived_criticality",
    "requests.has_process_documentation",
    "requests.process_documentation_detail",
    "requests.has_similar_solution",
    "requests.similar_solution_detail",
    "requests.depends_on_other_areas",
    "requests.other_areas_detail",
    "requests.handles_restricted_info",
    "requests.restricted_info_detail",
    "requests.additional_notes",
    "requests.internal_notes",
    "requests.meeting_scheduled_for",
    "requests.meeting_link",
    "requests.last_technical_message",
    "requests.last_external_update_at",
    "requests.created_at",
    "requests.updated_at",
    "categories.name as category",
    "statuses.name as status",
    source.raw(
      "CASE WHEN statuses.is_public = TRUE THEN statuses.name ELSE COALESCE(public_status.name, (SELECT fallback.name FROM statuses AS fallback WHERE fallback.status_id = 1)) END as public_status",
    ),
    "priorities.level as priority",
    "assignee_user.user_id as assignee_user_id",
    "assignee_user.full_name as professional_name",
    "assignee_user.email as professional_email",
    "requesters.full_name as requester_name",
    "requesters.corporate_email as requester_email",
    "requesters.area as requester_area",
    "requesters.department as requester_department",
    "requesters.manager_name as requester_manager",
    "requesters.additional_contact as requester_additional_contact",
  ];

  const mappingSelect = hasMapping
    ? [
        "requests.mapping_professional_id",
        "mapping_user.user_id as mapping_user_id",
        "mapping_user.full_name as mapping_name",
        "mapping_user.email as mapping_email",
      ]
    : [
        source.raw("NULL::uuid as mapping_professional_id"),
        source.raw("NULL::int as mapping_user_id"),
        source.raw("NULL::text as mapping_name"),
        source.raw("NULL::text as mapping_email"),
      ];

  const request: InternalRequestRow | undefined = await query
    .select([...baseSelect, ...mappingSelect])
    .first();

  return request ?? null;
}

export async function findAttachmentsByRequestId(
  requestId: string,
  source: Knex | Knex.Transaction = db,
): Promise<RequestAttachmentRow[]> {
  // Somente origens `request` e `pending_item`. Anexos de Mensagem da Conversa
  // ficam na própria Conversa, inclusive os removidos.
  const rows: RequestAttachmentRow[] = await source("attachments")
    .where({ request_id: requestId })
    .whereNull("conversation_message_id")
    .whereNull("removed_at")
    .select("attachment_id", "pending_item_id", "file_name", "content_type", "size_bytes")
    .orderBy("uploaded_at", "asc");
  return rows;
}

export async function findSchedulePreferencesByRequestId(
  requestId: string,
  trx?: Knex.Transaction,
): Promise<SchedulePreferenceRow[]> {
  const query = trx ? trx("request_time_preferences") : db("request_time_preferences");
  const rows: SchedulePreferenceRow[] = await query
    .where({ request_id: requestId })
    .select("scheduled_for")
    .orderBy("scheduled_for", "asc");
  return rows;
}

export async function countAttachmentsByRequestId(
  requestId: string,
  trx: Knex.Transaction,
): Promise<number> {
  const row = await trx("attachments")
    .where({ request_id: requestId })
    .whereNull("removed_at")
    .count({ count: "attachment_id" })
    .first();
  return Number(row?.count ?? 0);
}

export async function findEvaluationByProtocol(
  protocol: string,
): Promise<{ score: number; classification: string } | undefined> {
  const row = await db("prioritization_evaluations")
    .join("requests", "requests.protocol", "prioritization_evaluations.protocol")
    .where("requests.protocol", protocol)
    .andWhere((query) => {
      query
        .whereNull("requests.last_reopened_at")
        .orWhereRaw("?? >= ??", [
          "prioritization_evaluations.calculated_at",
          "requests.last_reopened_at",
        ]);
    })
    .first("prioritization_evaluations.score", "prioritization_evaluations.classification");

  if (!row) return undefined;

  return {
    score: Number(row.score),
    classification: row.classification,
  };
}

/**
 * Diretório de `GET /requests/assignees`: é global de propósito, porque a Fila
 * usa a mesma lista para filtrar por responsável. A omissão do criador da
 * solicitação vive no diretório de `GET /users/analysts?protocol=`, que é o
 * usado pelo modal de atribuição.
 */
export async function findActiveAssignees(): Promise<AssigneeSummary[]> {
  const profileIds = await findAssignableProfileIds();
  if (profileIds.length === 0) return [];

  return db("details_professional as dp")
    .join("users as u", "u.user_id", "dp.user_id")
    .join("profiles as p", "p.profile_id", "u.profile_id")
    .where("dp.status", "active")
    .andWhere("u.is_active", true)
    .andWhere("p.is_active", true)
    .whereIn("p.profile_id", profileIds)
    .select({
      id: "dp.professional_id",
      name: "u.full_name",
      email: "u.email",
      jobTitle: "dp.job_title",
      capacity: "dp.capacity",
    })
    .orderBy("u.full_name", "asc");
}

export { profileHasAssignablePermissions };

/** Candidato a responsável por user_id (contrato usa users.user_id string). */
export async function findAssignmentCandidateByUserId(
  userId: string,
): Promise<AssignmentCandidateRow | undefined> {
  const numericId = Number(userId);

  if (!Number.isInteger(numericId) || numericId <= 0) {
    return undefined;
  }

  return db("details_professional as dp")
    .join("users as u", "u.user_id", "dp.user_id")
    .join("profiles as p", "p.profile_id", "u.profile_id")
    .where("u.user_id", numericId)
    .first({
      id: "u.user_id",
      professional_id: "dp.professional_id",
      user_id: "u.user_id",
      name: "u.full_name",
      email: "u.email",
      professional_status: "dp.status",
      user_is_active: "u.is_active",
      profile_id: "p.profile_id",
      profile_is_active: "p.is_active",
      is_assignable_triage: "p.is_assignable_triage",
      is_assignable_mapping: "p.is_assignable_mapping",
    });
}

/** Legado: busca por professional_id (mantido para compat). */
export async function findAssignmentCandidateById(
  professionalId: string,
): Promise<AssignmentCandidateRow | undefined> {
  return db("details_professional as dp")
    .join("users as u", "u.user_id", "dp.user_id")
    .join("profiles as p", "p.profile_id", "u.profile_id")
    .where("dp.professional_id", professionalId)
    .first({
      id: "u.user_id",
      professional_id: "dp.professional_id",
      user_id: "u.user_id",
      name: "u.full_name",
      email: "u.email",
      professional_status: "dp.status",
      user_is_active: "u.is_active",
      profile_id: "p.profile_id",
      profile_is_active: "p.is_active",
      is_assignable_triage: "p.is_assignable_triage",
      is_assignable_mapping: "p.is_assignable_mapping",
    });
}

export async function findAssignmentContextByProtocol(
  protocol: string,
  source: Knex | Knex.Transaction = db,
): Promise<AssignmentContextRow | undefined> {
  const hasMapping = await source.schema.hasColumn("requests", "mapping_professional_id");

  const columns: Record<string, string> = {
    request_id: "requests.request_id",
    protocol: "requests.protocol",
    created_at: "requests.created_at",
    title: "requests.title",
    professional_id: "requests.professional_id",
    status: "statuses.name",
    status_id: "requests.status_id",
    closure_ref: "requests.closure_ref",
    category: "categories.name",
    screening_result: "requests.screening_result",
    requester_user_id: "requests.requester_user_id",
    assignee_user_id: "dp.user_id",
  };

  if (hasMapping) {
    columns["mapping_professional_id"] = "requests.mapping_professional_id";
    columns["mapping_assignee_user_id"] = "dpm.user_id";
  }

  const query = source("requests")
    .join("statuses", "statuses.status_id", "requests.status_id")
    .join("categories", "categories.category_id", "requests.category_id")
    .leftJoin("details_professional as dp", "dp.professional_id", "requests.professional_id");
  if (hasMapping) {
    query.leftJoin(
      "details_professional as dpm",
      "dpm.professional_id",
      "requests.mapping_professional_id",
    );
  }

  const row = await query
    .where("requests.protocol", protocol)
    .select(source.raw("requests.reopen_ref"))
    .first(columns);

  if (!row) return undefined;

  if (!hasMapping) {
    (row as AssignmentContextRow).mapping_professional_id = null;
    (row as AssignmentContextRow).mapping_assignee_user_id = null;
  }

  return row as AssignmentContextRow;
}

export async function updateAssignee(
  trx: Knex.Transaction,
  requestId: string,
  professionalId: string | null,
  updatedBy: string,
): Promise<void> {
  await trx("requests").where({ request_id: requestId }).update({
    professional_id: professionalId,
    updated_by: updatedBy,
    updated_at: trx.fn.now(),
  });
}

export async function updateMappingAssignee(
  trx: Knex.Transaction,
  requestId: string,
  professionalId: string | null,
  updatedBy: string,
): Promise<void> {
  await trx("requests").where({ request_id: requestId }).update({
    mapping_professional_id: professionalId,
    updated_by: updatedBy,
    updated_at: trx.fn.now(),
  });
}

export async function updateStatus(
  trx: Knex.Transaction,
  requestId: string,
  statusName: RequestStatus,
  expectedStatusName: RequestStatus,
  updatedBy: string,
): Promise<void> {
  const statusId = await findStatusId(statusName, trx);
  const expectedStatusId = await findStatusId(expectedStatusName, trx);

  // A RN-010 mantém a projeção pública anterior; o helper compartilhado
  // atualiza `concluded_at` e reavalia a projeção de duplicidade.
  await applyStatusTransition(trx, {
    requestId,
    target: { status_id: statusId, name: statusName, isPublic: false, isTerminal: false },
    updatedBy,
    expectedStatusId,
  });
}

interface CancellationContext {
  request_id: string;
  protocol: string;
  requester_user_id: number | null;
  status_id: number;
  has_triage: boolean;
  reopen_ref: string | null;
}

export async function lockRequestForCancellation(
  trx: Knex.Transaction,
  protocol: string,
  requesterUserId: number,
): Promise<{ request_id: string } | undefined> {
  return trx("requests")
    .where({ protocol, requester_user_id: requesterUserId })
    .forNoKeyUpdate()
    .first("request_id");
}

function hasHistoricalTriage(source: Knex | Knex.Transaction): Knex.Raw<boolean> {
  const triages = source("triages")
    .select("triages.request_id")
    .where("triages.request_id", source.ref("requests.request_id"));
  return source.raw("EXISTS (?) AS has_triage", [triages]);
}

export async function findCancellationContext(
  requestId: string,
  source: Knex | Knex.Transaction = db,
): Promise<CancellationContext | undefined> {
  return source("requests")
    .where({ request_id: requestId })
    .first(
      "request_id",
      "protocol",
      "requester_user_id",
      "status_id",
      hasHistoricalTriage(source),
      source.raw("requests.reopen_ref"),
    );
}

// --- Motor de Status v4 (issue #124) — PATCH /requests/:protocol/status ------

/** Contexto da solicitação (status atual + custódia triagem/mapeamento). */
export interface RequestStatusContext {
  request_id: string;
  protocol: string;
  created_at: Date | string;
  title: string;
  requester_user_id: number | null;
  /** E-mail declarado no cadastro — usado pelo canal de e-mail do RF31. */
  requester_email?: string | null;
  current_status_id: number | null;
  closure_ref: string | null;
  reopen_ref: string | null;
  current_status_name: string | null;
  current_is_terminal: boolean;
  current_is_restricted: boolean;
  /** `details_professional.user_id` do responsável pela triagem. */
  assignee_user_id: number | null;
  /** `details_professional.user_id` do designado do mapeamento. */
  mapping_assignee_user_id: number | null;
}

/** Status alvo — projeção para validar alcançabilidade (guards v4). */
export interface RequestStatusTarget {
  status_id: number;
  name: string;
  is_active: boolean;
  is_restricted: boolean;
  /** Alias camelCase mantido para os guards do serviço (projeção `is_public`). */
  isPublic: boolean;
  /** Status encerra a solicitação; dispara o fechamento da pausa de SLA. */
  isTerminal: boolean;
  triage_mode: StatusMode;
  mapping_mode: StatusMode;
}

export async function findRequestStatusContext(
  protocol: string,
  source: Knex | Knex.Transaction = db,
): Promise<RequestStatusContext | undefined> {
  const hasMappingColumn = await source.schema.hasColumn("requests", "mapping_professional_id");

  const columns: Record<string, string> = {
    request_id: "requests.request_id",
    protocol: "requests.protocol",
    created_at: "requests.created_at",
    title: "requests.title",
    requester_user_id: "requests.requester_user_id",
    requester_email: "requesters.corporate_email",
    current_status_id: "requests.status_id",
    closure_ref: "requests.closure_ref",
    current_status_name: "statuses.name",
    current_is_terminal: "statuses.is_terminal",
    current_is_restricted: "statuses.is_restricted",
    assignee_user_id: "dp.user_id",
  };
  if (hasMappingColumn) {
    columns["mapping_assignee_user_id"] = "dpm.user_id";
  }

  const query = source("requests")
    .join("statuses", "statuses.status_id", "requests.status_id")
    .join("categories", "categories.category_id", "requests.category_id")
    .leftJoin("details_professional as dp", "dp.professional_id", "requests.professional_id")
    .leftJoin("requesters", "requesters.requester_id", "requests.requester_id");
  if (hasMappingColumn) {
    query.leftJoin(
      "details_professional as dpm",
      "dpm.professional_id",
      "requests.mapping_professional_id",
    );
  }

  const row = await query
    .where("requests.protocol", protocol)
    .select(source.raw("requests.reopen_ref"))
    .first(columns);
  if (!row) return undefined;

  if (!hasMappingColumn) {
    (row as RequestStatusContext).mapping_assignee_user_id = null;
  }

  return row as RequestStatusContext;
}

export async function findRequestStatusTarget(
  statusId: number,
): Promise<RequestStatusTarget | undefined> {
  return db("statuses")
    .where({ status_id: statusId })
    .first(
      "status_id",
      "name",
      "is_active",
      "is_restricted",
      "is_public",
      "is_terminal",
      "triage_mode",
      "mapping_mode",
    )
    .then(
      (
        row:
          | {
              status_id: number;
              name: string;
              is_active: boolean;
              is_restricted: boolean;
              is_public: boolean;
              is_terminal: boolean;
              triage_mode: StatusMode;
              mapping_mode: StatusMode;
            }
          | undefined,
      ) =>
        row
          ? {
              status_id: row.status_id,
              name: row.name,
              is_active: row.is_active,
              is_restricted: row.is_restricted,
              isPublic: row.is_public,
              isTerminal: row.is_terminal,
              triage_mode: row.triage_mode,
              mapping_mode: row.mapping_mode,
            }
          : undefined,
    ) as Promise<RequestStatusTarget | undefined>;
}

export async function updateStatusById(
  trx: Knex.Transaction,
  requestId: string,
  statusId: number,
  updatedBy: string,
): Promise<void> {
  await trx("requests")
    .where({ request_id: requestId })
    .update({
      status_id: statusId,
      ...buildConcludedAtUpdate(trx, statusId),
      updated_by: updatedBy,
      updated_at: trx.fn.now(),
    });

  // Mudança de Status fora do Motor também republica/suprime a projeção.
  await publishRequestProjection(trx, requestId);
}

// --- Atualização interna dos blocos (issue #88) -----------------------------
// PATCH /requests/:protocol/internal — semântica de SUBSTITUIÇÃO COMPLETA dos
// blocos editáveis: chave ausente no payload = campo limpo (NULL), inclusive
// `complementary` omitido por inteiro. `last_external_update_at` NÃO é tocado
// (edição administrativa não altera a percepção pública de atualização).

/** Retorna o `details_professional` de um usuário (1:1 com `users`) — base da autorização #121. */
export async function findProfessionalByUserId(
  userId: number,
): Promise<{ professional_id: string } | undefined> {
  return db("details_professional").where({ user_id: userId }).first("professional_id");
}

/**
 * Extras da edição pelo titular (RF27): a rota nova grava `category_id`
 * (resolvido do nome no service, mesmo contrato do POST) e toca
 * `last_external_update_at` — a edição interna (/internal) não passa opções e
 * mantém a semântica descrita acima.
 */
export interface RequestBlocksUpdateOptions {
  categoryId?: number;
  touchLastExternalUpdate?: boolean;
}

export async function updateRequestBlocks(
  trx: Knex.Transaction,
  requestId: string,
  payload: UpdateInternalRequestPayload,
  updatedBy: string,
  options: RequestBlocksUpdateOptions = {},
): Promise<void> {
  const manualControls = yesNoDetail(payload.operational.hasManualControls);
  const processDocumentation = yesNoDetail(payload.complementary?.hasProcessDocumentation);
  const similarSolution = yesNoDetail(payload.complementary?.hasSimilarSolution);
  const otherAreas = yesNoDetail(payload.complementary?.dependsOnOtherAreas);
  const restrictedInfo = yesNoDetail(payload.complementary?.handlesRestrictedInfo);

  await trx("requests")
    .where({ request_id: requestId })
    .update({
      // Demand block
      ...(options.categoryId !== undefined ? { category_id: options.categoryId } : {}),
      title: payload.demand.title,
      request_type: payload.demand.requestType,
      process_name: payload.demand.processName,
      need_description: payload.demand.description,
      problem_opportunity: payload.demand.problem,
      expected_result: payload.demand.expectedResult,
      justification: payload.demand.justification,

      // Operational block
      process_description: payload.operational.processDescription,
      process_steps: payload.operational.processSteps,
      systems_used: payload.operational.systemsUsed,
      execution_frequency: payload.operational.executionFrequency,
      approximate_volume: payload.operational.volumetry,
      people_involved: payload.operational.peopleInvolved,
      average_duration: payload.operational.averageExecutionTime,
      estimated_monthly_effort: payload.operational.monthlyEffortHours,
      has_manual_controls: manualControls.flag,
      manual_controls_detail: manualControls.detail,
      main_risks: payload.operational.mainRisks,
      client_impact: payload.operational.clientImpact,
      operational_impact: payload.operational.operationalImpact,
      desired_deadline: payload.operational.desiredDeadline,
      perceived_criticality: payload.operational.perceivedCriticality,

      // Complementary block (substituição completa: ausente = limpo)
      has_process_documentation: processDocumentation.flag,
      process_documentation_detail: processDocumentation.detail,
      has_similar_solution: similarSolution.flag,
      similar_solution_detail: similarSolution.detail,
      depends_on_other_areas: otherAreas.flag,
      other_areas_detail: otherAreas.detail,
      handles_restricted_info: restrictedInfo.flag,
      restricted_info_detail: restrictedInfo.detail,
      additional_notes: payload.complementary?.additionalNotes ?? null,

      updated_by: updatedBy,
      updated_at: trx.fn.now(),
      ...(options.touchLastExternalUpdate ? { last_external_update_at: trx.fn.now() } : {}),
    });

  // Prazo/restrição (e demais campos do formulário) podem mudar a elegibilidade
  // da projeção pública — republica/suprime na mesma transação.
  await publishRequestProjection(trx, requestId);
}

export async function updateRequesterEditable(
  trx: Knex.Transaction,
  requesterId: string,
  requester: UpdateRequesterBlock,
): Promise<void> {
  await trx("requesters")
    .where({ requester_id: requesterId })
    .update({
      area: requester.area,
      department: requester.department ?? null,
      manager_name: requester.manager,
      additional_contact: requester.additionalContact ?? null,
    });
}

// ---- Rascunho retomável (RF19) ---------------------------------------------

export interface RequestDraftRecord {
  draft: RequestDraftPayload;
  updatedAt: Date;
}

interface RequestDraftRow {
  draft: unknown;
  updated_at: Date | string;
}

function parseRequestDraftPayload(draft: unknown): RequestDraftPayload | null {
  const parsed = requestDraftPayloadSchema.safeParse(draft);
  return parsed.success ? parsed.data : null;
}

function parseRequestDraftUpdatedAt(value: Date | string): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toRequestDraftRecord(row: RequestDraftRow, invalidMessage: string): RequestDraftRecord {
  const draft = parseRequestDraftPayload(row.draft);
  const updatedAt = parseRequestDraftUpdatedAt(row.updated_at);
  if (!draft || !updatedAt) {
    throw new AppError(invalidMessage, 500);
  }

  return { draft, updatedAt };
}

export async function getRequestDraftByUserId(userId: number): Promise<RequestDraftRecord | null> {
  const row = await db("request_drafts").where({ user_id: userId }).first<RequestDraftRow>();
  if (!row) return null;

  return toRequestDraftRecord(row, "Não foi possível carregar o rascunho.");
}

export async function upsertRequestDraft(
  userId: number,
  draft: RequestDraftPayload,
  now: Date = new Date(),
): Promise<RequestDraftRecord> {
  const [row] = await db("request_drafts")
    .insert({
      user_id: userId,
      draft,
      created_at: now,
      updated_at: now,
    })
    .onConflict("user_id")
    .merge({ draft, updated_at: now })
    .returning<RequestDraftRow[]>(["draft", "updated_at"]);

  if (!row) {
    throw new AppError("Não foi possível salvar o rascunho.", 500);
  }

  return toRequestDraftRecord(row, "Não foi possível salvar o rascunho.");
}

export async function deleteRequestDraftByUserId(userId: number): Promise<void> {
  await db("request_drafts").where({ user_id: userId }).del();
}
