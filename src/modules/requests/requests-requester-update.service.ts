import db from "../../database/conection.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { STATUS_IDS } from "../../shared/types/status.ts";
import { toDateOnly } from "../../shared/utils/date.ts";
import type {
  ComplementaryBlock,
  YesNoDetail,
} from "../DTOs/requests/RequestInternalDetail.dto.ts";
import type { UpdateInternalRequestPayload } from "../DTOs/requests/RequestRequests.dto.ts";
import { assertRequesterUpdateDeadline, type UpdateRequestPayload } from "./requests.schema.ts";
import {
  findActiveCategoryId,
  lockRequestByDirectOwner,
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
type Change = { previous: Leaf | null; next: Leaf | null };
type Changes = Record<string, Change>;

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
  const previous: Record<string, Leaf | null> = {};
  const next: Record<string, Leaf | null> = {};
  for (const [path, change] of Object.entries(changes)) {
    previous[path] = change.previous;
    next[path] = change.next;
  }
  return { previous: JSON.stringify(previous), next: JSON.stringify(next) };
}

/**
 * `PATCH /requests/:protocol` (RF27, issue #261) — edição do titular,
 * separada da edição interna. Só a Posse por `requester_user_id` autoriza;
 * solicitações anônimas/legadas sem vínculo não são editáveis.
 *
 * Elegibilidade e gravação acontecem na mesma transação: o lock
 * `FOR NO KEY UPDATE` por protocolo+dono é adquirido antes da releitura de
 * `status_id`/`has_triage` (padrão RF07). A atribuição de analista não entra
 * na decisão — apenas o Status e a existência de avaliação em `triages`.
 */
export async function updateRequesterRequest(
  protocol: string,
  payload: UpdateRequestPayload,
  actor: { id: number; email: string },
  ipAddress: string | undefined,
): Promise<RequesterUpdateAck> {
  return db.transaction(async (trx) => {
    const locked = await lockRequestByDirectOwner(trx, protocol, actor.id);
    // Releia em um comando novo DEPOIS de esperar pelo lock: uma triagem que
    // tenha cometido enquanto esperávamos precisa ser vista como inelegível.
    const request = locked && (await findRequesterUpdateContext(locked.request_id, trx));

    if (!request || request.requester_user_id !== actor.id) {
      throw new AppError("Protocolo não encontrado", 404);
    }
    if (!isRequesterUpdateEligible(request)) {
      throw new AppError("Esta solicitação não pode mais ser editada.", 422, "rf27_not_eligible");
    }
    assertRequesterUpdateDeadline(payload, toDateOnly(request.desired_deadline));

    // A categoria viaja como nome e vira `category_id` aqui, com o mesmo erro
    // 400 do POST (`createRequest`). Sem resolução a edição descartava o campo.
    const categoryId = await findActiveCategoryId(payload.demand.category, trx);
    if (categoryId === null) {
      throw new AppError("Categoria inválida — selecione uma opção da lista.", 400);
    }

    const changes: Changes = {};
    collectChanges(previousEditableBlocks(request), payload, "", changes);

    // Sem alteração efetiva: nem UPDATE nem evento de auditoria.
    if (Object.keys(changes).length === 0) {
      return { protocol, updated: false };
    }

    await updateRequestBlocks(trx, request.request_id, payload, actor.email, {
      categoryId,
      // O acompanhamento do titular usa `last_external_update_at` como
      // "Última atualização" (requests.service.ts, buildPublicDetails); sem
      // isto o painel mostrava a data antiga após a edição.
      touchLastExternalUpdate: true,
    });
    await updateRequesterEditable(trx, request.requester_id, payload.requester);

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
  });
}
