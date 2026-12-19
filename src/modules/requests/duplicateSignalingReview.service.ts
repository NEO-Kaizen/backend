import type { Knex } from "knex";
import db from "../../database/conection.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import { hasAdministrativeAuditOrigin } from "../../shared/access/custody.ts";
import {
  hasAnyResponsibleCustody,
  type PermissionActor,
} from "../../shared/access/requestAccess.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import * as requestsRepository from "./requests.repository.ts";
import type { RequestStatusContext } from "./requests.repository.ts";
import { requireRequestCustody } from "./requests.service.ts";
import {
  SIGNALING_STATUS_PENDING,
  SIGNALING_STATUS_RESOLVED,
  countNonRejectedCandidates,
  findDuplicateSignalingByRequestId,
  findDuplicateSignalingByRequestIdInTransaction,
  findNonRejectedCandidateByRequestId,
  markCandidateRejected,
  markSignalingDiscarded,
} from "../duplicates/duplicateSignaling.repository.ts";

/** Chave de Permissão exigida para rejeitar candidata e descartar Sinalização. */
const STATUS_CHANGE_PERMISSION = "request:status_change";

function hasStatusChangeCustody(actor: PermissionActor, request: RequestStatusContext): boolean {
  return hasAnyResponsibleCustody(actor, STATUS_CHANGE_PERMISSION, [
    request.assignee_user_id,
    request.mapping_assignee_user_id,
  ]);
}

function justificationObrigatoria(justification: string): string {
  const value = justification.trim();
  if (value === "") {
    throw new AppError(
      "Justificativa é obrigatória.",
      400,
      "duplicate_signaling_justification_required",
    );
  }
  return value;
}

function assertProtocol(value: string, field: string): string {
  const protocol = value.trim();
  if (protocol === "") {
    throw new AppError(`${field} é obrigatório.`, 400);
  }
  return protocol;
}

/** Resultado da validação pré-transação: fonte observada e Sinalização vigente. */
interface PreTxValidation {
  source: string;
  requestId: string;
  observedSource: RequestStatusContext;
  signaling: { signaling_id: string; discarded_at: Date | null };
  candidateRequestId: string | undefined;
}

/**
 * Valida a Solicitação-fonte (custódia) e a Sinalização vigente fora da
 * transação. Retorna os dados observados para o bloqueio/recheck dentro da
 * transação.
 */
async function validateSignalingReview(
  sourceProtocol: string,
  candidateProtocol: string | undefined,
  actor: PermissionActor,
): Promise<PreTxValidation> {
  const source = assertProtocol(sourceProtocol, "Protocolo da Solicitação-fonte");

  const observedSource = await requireRequestCustody(
    await requestsRepository.findRequestStatusContext(source),
    actor,
    source,
    undefined,
    "request:status_change sem custódia na Solicitação-fonte da Sinalização",
    (row: RequestStatusContext) => hasStatusChangeCustody(actor, row),
    [STATUS_CHANGE_PERMISSION],
  );

  let candidateRequestId: string | undefined;
  if (candidateProtocol !== undefined) {
    const observedCandidate = await requestsRepository.findRequestStatusContext(candidateProtocol);
    if (!observedCandidate) {
      // Anti-enumeração: candidata inexistente recebe o mesmo 404 da fonte.
      throw new AppError("Solicitação não encontrada", 404, "request_not_found");
    }
    candidateRequestId = observedCandidate.request_id;
  }

  const signaling = await findDuplicateSignalingByRequestId(observedSource.request_id);
  if (!signaling) {
    throw new AppError("Solicitação não encontrada", 404, "request_not_found");
  }
  if (signaling.status !== SIGNALING_STATUS_PENDING || signaling.discarded_at !== null) {
    throw new AppError(
      "A Sinalização desta Solicitação já foi encerrada.",
      409,
      "duplicate_signaling_closed",
    );
  }

  return {
    source,
    requestId: observedSource.request_id,
    observedSource,
    signaling,
    candidateRequestId,
  };
}

/**
 * Bloqueia a Sinalização e revalida dentro da transação. Retorna o estado
 * atual para que o chamador siga com a gravação.
 */
async function lockAndRecheck(
  trx: Knex.Transaction,
  signalingId: string,
  source: string,
): Promise<void> {
  await trx("duplicate_signaling").where({ signaling_id: signalingId }).forUpdate();

  const current = await findDuplicateSignalingByRequestIdInTransaction(trx, source);
  if (!current || current.signaling_id !== signalingId) {
    throw new AppError("Solicitação não encontrada", 404, "request_not_found");
  }
  if (current.status !== SIGNALING_STATUS_PENDING || current.discarded_at !== null) {
    throw new AppError(
      "A Sinalização desta Solicitação já foi encerrada.",
      409,
      "duplicate_signaling_closed",
    );
  }
}

/** Resposta de rejeição individual de candidata. */
export interface RejectSignalingCandidateResponse {
  protocol: string;
  candidateProtocol: string;
  status: typeof SIGNALING_STATUS_PENDING | typeof SIGNALING_STATUS_RESOLVED;
  remainingCandidates: number;
}

/** Resposta de descarte total da Sinalização. */
export interface DiscardSignalingResponse {
  protocol: string;
  status: "discarded";
}

/**
 * RF33.2 (issue #361) — rejeita individualmente uma candidata da Sinalização da
 * Solicitação-fonte. Remove apenas a candidata daquele par, mantém as demais e
 * persiste a rejeição para o par fonte–candidata. Quando é a última candidata,
 * a Sinalização sai da Fila/detalhe (status `resolved`) sem impedir futura
 * Sinalização por candidata diferente. Exige `request:status_change`, Custódia
 * e justificativa; grava Auditoria na mesma transação.
 */
export async function rejectDuplicateSignalingCandidate(
  sourceProtocol: string,
  candidateProtocol: string,
  actor: PermissionActor,
  justification: string,
  ipAddress?: string,
): Promise<RejectSignalingCandidateResponse> {
  const candidate = assertProtocol(candidateProtocol, "Protocolo da candidata");
  const note = justificationObrigatoria(justification);
  const { source, requestId, signaling, candidateRequestId } = await validateSignalingReview(
    sourceProtocol,
    candidateProtocol,
    actor,
  );

  return db.transaction(async (trx) => {
    await lockAndRecheck(trx, signaling.signaling_id, requestId);

    const now = new Date();

    if (!candidateRequestId) {
      throw new AppError("Solicitação não encontrada", 404, "request_not_found");
    }

    const candidateRow = await findNonRejectedCandidateByRequestId(
      trx,
      signaling.signaling_id,
      candidateRequestId,
    );
    if (!candidateRow) {
      throw new AppError(
        "Candidata não encontrada nesta Sinalização ou já rejeitada.",
        404,
        "request_not_found",
      );
    }

    await markCandidateRejected(
      trx,
      signaling.signaling_id,
      candidateRow.candidate_request_id,
      now,
    );

    const remaining = await countNonRejectedCandidates(trx, signaling.signaling_id);

    let status: typeof SIGNALING_STATUS_PENDING | typeof SIGNALING_STATUS_RESOLVED =
      SIGNALING_STATUS_PENDING;
    if (remaining === 0) {
      // Última candidata rejeita: encerra a revisão, mas não descarta a fonte.
      await trx("duplicate_signaling")
        .where({ signaling_id: signaling.signaling_id })
        .update({ status: SIGNALING_STATUS_RESOLVED });
      status = SIGNALING_STATUS_RESOLVED;
    }

    await recordAudit(trx, {
      entityType: "request",
      entityId: source,
      requestProtocol: source,
      actionType: "request.duplicate_signaling_candidate_rejected",
      userId: actor.id,
      previousValue: null,
      newValue: JSON.stringify({
        candidate_protocol: candidate,
        rejected_at: now.toISOString(),
      }),
      note,
      ipAddress,
      changeOrigin: hasAdministrativeAuditOrigin(actor.permissions) ? "admin" : "internal",
    });

    return {
      protocol: source,
      candidateProtocol: candidate,
      status,
      remainingCandidates: remaining,
    };
  });
}

/**
 * RF33.2 (issue #361) — descarta permanentemente a Sinalização da
 * Solicitação-fonte (rejeitar todas). Rejeita candidatas atuais e futuras,
 * impedindo qualquer nova Sinalização para a fonte mesmo após edição ou
 * mudança material. Exige `request:status_change`, Custódia e justificativa;
 * grava Auditoria na mesma transação.
 */
export async function discardDuplicateSignaling(
  sourceProtocol: string,
  actor: PermissionActor,
  justification: string,
  ipAddress?: string,
): Promise<DiscardSignalingResponse> {
  const note = justificationObrigatoria(justification);
  const { source, requestId, signaling } = await validateSignalingReview(
    sourceProtocol,
    undefined,
    actor,
  );

  const discardedAt = new Date();

  return db.transaction(async (trx) => {
    await lockAndRecheck(trx, signaling.signaling_id, requestId);

    // Rejeita todas as candidatas ainda não rejeitadas.
    await trx("duplicate_signaling_candidates")
      .where({ signaling_id: signaling.signaling_id })
      .whereNull("rejected_at")
      .update({ rejected_at: discardedAt });

    await markSignalingDiscarded(trx, signaling.signaling_id, discardedAt);

    await recordAudit(trx, {
      entityType: "request",
      entityId: source,
      requestProtocol: source,
      actionType: "request.duplicate_signaling_discarded",
      userId: actor.id,
      previousValue: null,
      newValue: JSON.stringify({
        discarded_at: discardedAt.toISOString(),
      }),
      note,
      ipAddress,
      changeOrigin: hasAdministrativeAuditOrigin(actor.permissions) ? "admin" : "internal",
    });

    return { protocol: source, status: "discarded" };
  });
}
