import type { Knex } from "knex";
import db from "../../database/conection.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import { hasAdministrativeAuditOrigin } from "../../shared/access/custody.ts";
import {
  denyRequestAccess,
  hasAnyResponsibleCustody,
  type PermissionActor,
} from "../../shared/access/requestAccess.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { PermissionKey } from "../../shared/catalog/permissionCatalog.ts";
import { DUPLICATE_STATUS_ID, STATUS_IDS } from "../../shared/types/status.ts";
import * as requestsRepository from "./requests.repository.ts";
import type { RequestStatusContext } from "./requests.repository.ts";
import * as repository from "./requestDuplicates.repository.ts";
import type { DuplicateStatusRow } from "./requestDuplicates.repository.ts";
import type { MarkDuplicateResponse } from "../DTOs/requests/RequestRequests.dto.ts";
import { applyStatusTransition } from "./statusTransition.ts";

export type { MarkDuplicateResponse };

const TERMINAL_DUPLICATE_STATUS_IDS = new Set<number>([
  STATUS_IDS.completed,
  STATUS_IDS.canceled,
  DUPLICATE_STATUS_ID,
]);

async function requireRequestCustody<T>(
  request: T | null | undefined,
  actor: PermissionActor,
  protocol: string,
  ipAddress: string | undefined,
  detail: string,
  canAccess: (request: T) => boolean,
  deniedPermissionKeys: readonly PermissionKey[],
): Promise<T> {
  if (request === null || request === undefined) {
    return denyRequestAccess(protocol, actor.id, ipAddress, detail);
  }

  if (!canAccess(request)) {
    return denyRequestAccess(protocol, actor.id, ipAddress, detail, deniedPermissionKeys);
  }

  return request;
}

function hasStatusChangeCustody(actor: PermissionActor, request: RequestStatusContext): boolean {
  return hasAnyResponsibleCustody(actor, "request:status_change", [
    request.assignee_user_id,
    request.mapping_assignee_user_id,
  ]);
}

function isTerminalForDuplicateMarking(request: RequestStatusContext): boolean {
  return (
    request.current_is_terminal ||
    (request.current_status_id !== null &&
      TERMINAL_DUPLICATE_STATUS_IDS.has(request.current_status_id))
  );
}

function duplicateStatusUnavailable(): AppError {
  return new AppError(
    "O Status Duplicada está indisponível ou com configuração incompatível.",
    409,
    "rf25_status_unavailable",
  );
}

function isDuplicateStatusAvailable(
  status: DuplicateStatusRow | undefined,
): status is DuplicateStatusRow {
  return (
    status !== undefined &&
    status.is_active === true &&
    status.is_terminal === true &&
    status.is_restricted === false &&
    status.is_duplicate_corpus_eligible === false &&
    status.triage_mode === "none" &&
    status.mapping_mode === "none"
  );
}

function hasConcurrentChange(
  current: RequestStatusContext,
  observed: RequestStatusContext,
): boolean {
  return (
    current.request_id !== observed.request_id ||
    current.current_status_id !== observed.current_status_id ||
    current.current_is_terminal !== observed.current_is_terminal ||
    current.current_is_restricted !== observed.current_is_restricted ||
    current.closure_ref !== observed.closure_ref ||
    current.reopen_ref !== observed.reopen_ref ||
    current.assignee_user_id !== observed.assignee_user_id ||
    current.mapping_assignee_user_id !== observed.mapping_assignee_user_id
  );
}

async function assertDuplicateInvariants(
  duplicate: RequestStatusContext,
  primary: RequestStatusContext,
  source?: Knex | Knex.Transaction,
): Promise<void> {
  if (duplicate.request_id === primary.request_id) {
    throw new AppError(
      "A Solicitação principal não pode ser a própria Solicitação duplicada.",
      422,
      "rf25_self_duplicate",
    );
  }

  if (isTerminalForDuplicateMarking(duplicate)) {
    throw new AppError(
      "Solicitação em Status terminal não pode ser marcada como duplicada.",
      409,
      "rf25_duplicate_terminal",
    );
  }

  if (await repository.hasDuplicateLink(primary.request_id, source)) {
    throw new AppError(
      "A Solicitação principal já é duplicada de outra Solicitação.",
      409,
      "rf25_primary_is_duplicate",
    );
  }

  if (await repository.hasDuplicatesAsPrimary(duplicate.request_id, source)) {
    throw new AppError(
      "A Solicitação duplicada já é principal de outra Solicitação.",
      409,
      "rf25_duplicate_has_duplicates",
    );
  }

  if (await repository.hasDuplicateLink(duplicate.request_id, source)) {
    throw new AppError(
      "A Solicitação já foi marcada como duplicada.",
      409,
      "rf25_already_duplicate",
    );
  }
}

/**
 * RF25 (issue #304) — marca a Solicitação `protocol` como duplicada da
 * principal informada. Vínculo, Status 19 e Auditoria são gravados na mesma
 * transação; falha em qualquer etapa desfaz tudo. Não há notificação.
 */
export async function markRequestAsDuplicate(
  protocol: string,
  primaryProtocol: string,
  actor: PermissionActor,
  ipAddress?: string,
): Promise<MarkDuplicateResponse> {
  const duplicateProtocol = protocol.trim();
  const primaryProtocolNormalized = primaryProtocol.trim();

  if (duplicateProtocol === "") {
    throw new AppError("Protocolo é obrigatório.", 400);
  }
  if (primaryProtocolNormalized === "") {
    throw new AppError("primaryProtocol é obrigatório.", 400);
  }

  const observedDuplicate = await requireRequestCustody(
    await requestsRepository.findRequestStatusContext(duplicateProtocol),
    actor,
    duplicateProtocol,
    ipAddress,
    "request:status_change sem custódia na Marcação de duplicidade",
    (row) => hasStatusChangeCustody(actor, row),
    ["request:status_change"],
  );

  const observedPrimary = await requireRequestCustody(
    await requestsRepository.findRequestStatusContext(primaryProtocolNormalized),
    actor,
    primaryProtocolNormalized,
    ipAddress,
    "request:status_change sem custódia na Solicitação principal",
    (row) => hasStatusChangeCustody(actor, row),
    ["request:status_change"],
  );

  await assertDuplicateInvariants(observedDuplicate, observedPrimary);

  const observedStatus = await repository.findDuplicateStatus();
  if (!isDuplicateStatusAvailable(observedStatus)) {
    throw duplicateStatusUnavailable();
  }

  return db.transaction(async (trx) => {
    await repository.lockRequestsForDuplicateMarking(trx, [
      observedDuplicate.request_id,
      observedPrimary.request_id,
    ]);

    const duplicate = await requestsRepository.findRequestStatusContext(duplicateProtocol, trx);
    const primary = await requestsRepository.findRequestStatusContext(
      primaryProtocolNormalized,
      trx,
    );
    if (!duplicate || !primary) {
      throw new AppError("Solicitação não encontrada", 404, "request_not_found");
    }

    if (
      hasConcurrentChange(duplicate, observedDuplicate) ||
      hasConcurrentChange(primary, observedPrimary)
    ) {
      throw new AppError(
        "A Solicitação foi atualizada por outra operação.",
        409,
        "rf25_concurrent_change",
      );
    }

    if (!hasStatusChangeCustody(actor, duplicate) || !hasStatusChangeCustody(actor, primary)) {
      throw new AppError(
        "A custódia da Solicitação mudou durante a operação.",
        409,
        "rf25_concurrent_change",
      );
    }

    await assertDuplicateInvariants(duplicate, primary, trx);

    const duplicateStatus = await repository.findDuplicateStatus(trx);
    if (!isDuplicateStatusAvailable(duplicateStatus)) {
      throw duplicateStatusUnavailable();
    }

    await repository.insertRequestDuplicate(trx, {
      duplicateRequestId: duplicate.request_id,
      primaryRequestId: primary.request_id,
      createdBy: actor.id,
    });

    try {
      await applyStatusTransition(trx, {
        requestId: duplicate.request_id,
        target: {
          status_id: DUPLICATE_STATUS_ID,
          name: duplicateStatus.name,
          isPublic: false,
          isTerminal: true,
        },
        updatedBy: actor.email,
        expectedStatusId: duplicate.current_status_id,
      });
    } catch (error) {
      if (error instanceof AppError && error.statusCode === 409) {
        throw new AppError(
          "A Solicitação foi atualizada por outra operação.",
          409,
          "rf25_concurrent_change",
        );
      }
      throw error;
    }

    await recordAudit(trx, {
      entityType: "request",
      entityId: duplicate.protocol,
      actionType: "request.mark_duplicate",
      userId: actor.id,
      previousValue: duplicate.current_status_name ?? "",
      newValue: JSON.stringify({
        status: duplicateStatus.name,
        primaryProtocol: primary.protocol,
      }),
      note: null,
      ipAddress,
      changeOrigin: hasAdministrativeAuditOrigin(actor.permissions) ? "admin" : "internal",
    });

    return {
      protocol: duplicate.protocol,
      status: duplicateStatus.name,
      primaryProtocol: primary.protocol,
    };
  });
}
