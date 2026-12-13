import type { Knex } from "knex";
import db from "../../database/conection.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { STATUS_IDS } from "../../shared/types/status.ts";
import { toDateOnly, toDateTimeMinutes } from "../../shared/utils/date.ts";
import { MAX_ATTACHMENT_COUNT } from "../../shared/middleware/upload.ts";
import { removeFiles, saveFiles, type SavedAttachment } from "../../shared/storage/fileStorage.ts";
import {
  findActiveRequesterAttachmentsByIds,
  removeRequesterAttachments,
  type RequesterAttachmentRemovalRow,
} from "../attachments/attachments.repository.ts";
import type {
  ComplementaryBlock,
  YesNoDetail,
} from "../DTOs/requests/RequestInternalDetail.dto.ts";
import type { UpdateInternalRequestPayload } from "../DTOs/requests/RequestRequests.dto.ts";
import { assertRequesterUpdateDeadline, type RequesterUpdatePayload } from "./requests.schema.ts";
import {
  countAttachmentsByRequestId,
  findActiveCategoryId,
  findSchedulePreferencesByRequestId,
  lockRequestByDirectOwner,
  replaceTimePreferences,
  saveAttachments,
  updateRequestBlocks,
  updateRequesterEditable,
} from "./requests.repository.ts";
import {
  findRequesterUpdateContext,
  type RequesterUpdateContext,
} from "./requests-requester-update.repository.ts";

/** Resposta da edição pelo titular: `updated: false` quando nada mudou. */
export interface RequesterUpdateAck {
  protocol: string;
  updated: boolean;
}

type Leaf = string | number | boolean;
type AttachmentAuditValue = { id: string; fileName: string };
type AuditValue = Leaf | string[] | AttachmentAuditValue[] | null;
type Change = { previous: AuditValue; next: AuditValue };
type Changes = Record<string, Change>;

const REQUESTER_ATTACHMENT_REMOVAL_ERROR =
  "Um ou mais anexos não podem ser removidos desta solicitação.";

async function findRemovableAttachments(
  trx: Knex.Transaction,
  requestId: string,
  attachmentIds: string[],
): Promise<RequesterAttachmentRemovalRow[]> {
  const uniqueIds = [...new Set(attachmentIds)];
  const rows = await findActiveRequesterAttachmentsByIds(trx, requestId, uniqueIds);
  const rowsById = new Map(rows.map((row) => [row.attachment_id, row]));
  const orderedRows = uniqueIds.flatMap((id) => {
    const row = rowsById.get(id);
    return row ? [row] : [];
  });

  if (orderedRows.length !== uniqueIds.length) {
    throw new AppError(REQUESTER_ATTACHMENT_REMOVAL_ERROR, 400, "request_attachment_not_removable");
  }
  return orderedRows;
}

function assertRequesterAttachmentLimit(
  activeCount: number,
  removalCount: number,
  additionCount: number,
): void {
  if (
    (removalCount > 0 || additionCount > 0) &&
    activeCount - removalCount + additionCount > MAX_ATTACHMENT_COUNT
  ) {
    throw new AppError("Máximo de 5 anexos por solicitação.", 400);
  }
}

/** Elegibilidade da edição pelo titular: Status inicial e nenhuma triagem. */
export function isRequesterUpdateEligible(request: {
  status_id: number;
  has_triage: boolean;
}): boolean {
  return request.status_id === STATUS_IDS.requestSent && !request.has_triage;
}

function toYesNoDetail(hasFlag: boolean | null, detail: string | null): YesNoDetail | undefined {
  if (hasFlag === null || hasFlag === undefined) return undefined;
  if (hasFlag === false) return false;
  return detail ?? "";
}

function toRequiredYesNoDetail(flag: boolean, detail: string | null): YesNoDetail {
  if (flag === false) return false;
  return detail ?? "";
}

function hasComplementaryData(block: ComplementaryBlock): boolean {
  return Object.values(block).some((value) => value !== undefined);
}

/** Estado anterior dos blocos editáveis, no mesmo formato do payload de update. */
function previousEditableBlocks(request: RequesterUpdateContext): UpdateInternalRequestPayload {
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `undefined` e `null` representam o mesmo valor ausente no contrato. */
function normalizeLeaf(value: unknown): Leaf | null {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  return null;
}

/** Caminhos pontilhados com folhas diferentes; ausente vira `null`. */
function collectChanges(previous: unknown, next: unknown, path: string, changes: Changes): void {
  if (!isRecord(previous) && !isRecord(next)) {
    const before = normalizeLeaf(previous);
    const after = normalizeLeaf(next);
    if (before !== after) {
      changes[path] = { previous: before, next: after };
    }
    return;
  }

  const before = isRecord(previous) ? previous : {};
  const after = isRecord(next) ? next : {};
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of keys) {
    collectChanges(before[key], after[key], path === "" ? key : `${path}.${key}`, changes);
  }
}

function auditValues(changes: Changes): { previous: string; next: string } {
  const previous: Record<string, AuditValue> = {};
  const next: Record<string, AuditValue> = {};
  for (const [path, change] of Object.entries(changes)) {
    previous[path] = change.previous;
    next[path] = change.next;
  }
  return { previous: JSON.stringify(previous), next: JSON.stringify(next) };
}

async function lockEligibleRequest(
  trx: Knex.Transaction,
  protocol: string,
  requesterUserId: number,
): Promise<RequesterUpdateContext> {
  const locked = await lockRequestByDirectOwner(trx, protocol, requesterUserId);
  const request = locked && (await findRequesterUpdateContext(locked.request_id, trx));

  if (!request || request.requester_user_id !== requesterUserId) {
    throw new AppError("Protocolo não encontrado", 404);
  }
  if (!isRequesterUpdateEligible(request)) {
    throw new AppError("Esta solicitação não pode mais ser editada.", 422, "rf27_not_eligible");
  }
  return request;
}

function sortedPreferences(preferences: string[]): string[] {
  return [...preferences].sort();
}

function collectRequesterChanges(
  request: RequesterUpdateContext,
  payload: RequesterUpdatePayload,
  currentPreferences: string[],
  addedAttachments: SavedAttachment[],
  removedAttachments: RequesterAttachmentRemovalRow[],
): Changes {
  const changes: Changes = {};
  const nextBlocks: UpdateInternalRequestPayload = {
    requester: payload.requester,
    demand: payload.demand,
    operational: payload.operational,
    ...(payload.complementary !== undefined ? { complementary: payload.complementary } : {}),
  };
  collectChanges(previousEditableBlocks(request), nextBlocks, "", changes);

  if (payload.schedulePreferences !== undefined) {
    const previous = sortedPreferences(currentPreferences);
    const next = sortedPreferences(payload.schedulePreferences);
    if (JSON.stringify(previous) !== JSON.stringify(next)) {
      changes.schedulePreferences = { previous, next };
    }
  }

  if (addedAttachments.length > 0) {
    changes.attachments = {
      previous: null,
      next: addedAttachments.map((attachment) => attachment.fileName),
    };
  }
  if (removedAttachments.length > 0) {
    changes.attachmentsRemoved = {
      previous: removedAttachments.map((attachment) => ({
        id: attachment.attachment_id,
        fileName: attachment.file_name,
      })),
      next: [],
    };
  }
  return changes;
}

async function applyRequesterUpdate(
  trx: Knex.Transaction,
  protocol: string,
  payload: RequesterUpdatePayload,
  files: SavedAttachment[],
  actor: { id: number; email: string },
  ipAddress: string | undefined,
): Promise<RequesterUpdateAck> {
  const request = await lockEligibleRequest(trx, protocol, actor.id);
  assertRequesterUpdateDeadline(payload, toDateOnly(request.desired_deadline));

  const categoryId = await findActiveCategoryId(payload.demand.category, trx);
  if (categoryId === null) {
    throw new AppError("Categoria inválida — selecione uma opção da lista.", 400);
  }

  const scheduleRows = await findSchedulePreferencesByRequestId(request.request_id, trx);
  const previousPreferences = sortedPreferences(
    scheduleRows.map((preference) => toDateTimeMinutes(preference.scheduled_for)),
  );
  const removedAttachments = await findRemovableAttachments(
    trx,
    request.request_id,
    payload.removeAttachmentIds ?? [],
  );
  const existingAttachmentCount = await countAttachmentsByRequestId(request.request_id, trx);
  assertRequesterAttachmentLimit(existingAttachmentCount, removedAttachments.length, files.length);

  const changes = collectRequesterChanges(
    request,
    payload,
    previousPreferences,
    files,
    removedAttachments,
  );
  if (Object.keys(changes).length === 0) {
    return { protocol, updated: false };
  }

  await updateRequestBlocks(trx, request.request_id, payload, actor.email, {
    categoryId,
    touchLastExternalUpdate: true,
  });
  await updateRequesterEditable(trx, request.requester_id, payload.requester);

  if (payload.schedulePreferences !== undefined && changes.schedulePreferences) {
    await replaceTimePreferences(
      request.request_id,
      sortedPreferences(payload.schedulePreferences),
      trx,
    );
  }
  await saveAttachments(request.request_id, files, actor.email.trim().toLowerCase(), trx);
  if (removedAttachments.length > 0) {
    const removedCount = await removeRequesterAttachments(
      trx,
      request.request_id,
      removedAttachments.map((attachment) => attachment.attachment_id),
    );
    if (removedCount !== removedAttachments.length) {
      throw new AppError(
        REQUESTER_ATTACHMENT_REMOVAL_ERROR,
        400,
        "request_attachment_not_removable",
      );
    }
  }

  const values = auditValues(changes);
  await recordAudit(trx, {
    entityType: "request",
    actionType: "request.update",
    entityId: request.protocol,
    userId: actor.id,
    previousValue: values.previous,
    newValue: values.next,
    ipAddress,
    changeOrigin: "requester",
  });

  return { protocol, updated: true };
}

/**
 * `PATCH /requests/:protocol` (RF27, issue #261) — edição do titular,
 * separada da edição interna. Só a Posse por `requester_user_id` autoriza;
 * solicitações anônimas/legadas sem vínculo não são editáveis.
 *
 * A elegibilidade é validada antes de gravar arquivos e revalidada na
 * transação que grava os dados: o lock `FOR NO KEY UPDATE` por protocolo+dono
 * precede a releitura de `status_id`/`has_triage` (padrão RF07). A atribuição
 * de analista não entra na decisão — apenas o Status e `triages`.
 */
export async function updateRequesterRequest(
  protocol: string,
  payload: RequesterUpdatePayload,
  attachments: Express.Multer.File[],
  actor: { id: number; email: string },
  ipAddress: string | undefined,
): Promise<RequesterUpdateAck> {
  if (attachments.length === 0) {
    return db.transaction((trx) =>
      applyRequesterUpdate(trx, protocol, payload, [], actor, ipAddress),
    );
  }

  // Validar posse, elegibilidade e limite total antes de gravar qualquer
  // arquivo. A transação final repete as verificações para cobrir concorrência.
  await db.transaction(async (trx) => {
    const request = await lockEligibleRequest(trx, protocol, actor.id);
    assertRequesterUpdateDeadline(payload, toDateOnly(request.desired_deadline));
    const categoryId = await findActiveCategoryId(payload.demand.category, trx);
    if (categoryId === null) {
      throw new AppError("Categoria inválida — selecione uma opção da lista.", 400);
    }
    const removedAttachments = await findRemovableAttachments(
      trx,
      request.request_id,
      payload.removeAttachmentIds ?? [],
    );
    const existingAttachmentCount = await countAttachmentsByRequestId(request.request_id, trx);
    assertRequesterAttachmentLimit(
      existingAttachmentCount,
      removedAttachments.length,
      attachments.length,
    );
  });

  const savedAttachments = await saveFiles(attachments);
  try {
    return await db.transaction((trx) =>
      applyRequesterUpdate(trx, protocol, payload, savedAttachments, actor, ipAddress),
    );
  } catch (error) {
    try {
      await removeFiles(savedAttachments);
    } catch (cleanupError) {
      throw new AggregateError(
        [error, cleanupError],
        "A atualização falhou e não foi possível remover os arquivos gravados.",
        { cause: cleanupError },
      );
    }
    throw error;
  }
}
