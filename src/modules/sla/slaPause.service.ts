import db from "../../database/conection.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import {
  denyRequestAccess,
  hasAnyResponsibleCustody,
  type PermissionActor,
} from "../../shared/access/requestAccess.ts";
import { hasAdministrativeAuditOrigin } from "../../shared/access/custody.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import type { PermissionKey } from "../../shared/catalog/permissionCatalog.ts";
import type {
  PauseSlaPayload,
  ResumeSlaPayload,
  SlaCurrentPause,
  SlaPauseHistoryEntry,
  SlaPauseStateResponse,
} from "../DTOs/sla/Sla.dto.ts";
import { summarizePauses } from "./slaPause.ts";
import * as repository from "./slaPause.repository.ts";
import { demandCurrentUpdate } from "./slaCurrentProgress.repository.ts";
import type { SlaPauseRecord, SlaRequestRef } from "./slaPause.repository.ts";

const READ_PERMISSION: PermissionKey = "request:read";
const PAUSE_PERMISSION: PermissionKey = "request:sla_pause";
const MINUTE_IN_MILLISECONDS = 60_000;

function toCurrentPause(pause: SlaPauseRecord): SlaCurrentPause {
  return {
    pauseId: pause.pauseId,
    reason: pause.reason,
    justification: pause.justification,
    dependencyDescription: pause.dependencyDescription,
    supplierName: pause.supplierName,
    externalProtocol: pause.externalProtocol,
    statusAtPause: pause.statusAtPause,
    startedAt: pause.startedAt.toISOString(),
    createdBy: pause.createdBy,
  };
}

function hasEndedAt(pause: SlaPauseRecord): pause is SlaPauseRecord & { endedAt: Date } {
  return pause.endedAt !== null;
}

function toHistoryEntry(pause: SlaPauseRecord & { endedAt: Date }): SlaPauseHistoryEntry {
  const durationMinutes = Math.max(
    0,
    Math.floor((pause.endedAt.getTime() - pause.startedAt.getTime()) / MINUTE_IN_MILLISECONDS),
  );

  return {
    ...toCurrentPause(pause),
    endedAt: pause.endedAt.toISOString(),
    durationMinutes,
    endedBy: pause.endedBy,
    resumeNote: pause.resumeNote,
  };
}

function buildState(
  protocol: string,
  pauses: readonly SlaPauseRecord[],
  now: Date,
): SlaPauseStateResponse {
  const summary = summarizePauses(now, pauses);
  const current = pauses.find((pause) => pause.endedAt === null) ?? null;

  return {
    protocol,
    isPaused: current !== null,
    currentPause: current === null ? null : toCurrentPause(current),
    history: pauses.filter(hasEndedAt).map(toHistoryEntry),
    totalPausedMinutes: Math.floor(summary.pausedMilliseconds / MINUTE_IN_MILLISECONDS),
    calculatedAt: now.toISOString(),
  };
}

/**
 * Resolve a solicitação e aplica a Custódia da chave. Linha inexistente e
 * linha fora da custódia devolvem o mesmo `404` (anti-enumeração).
 */
async function requireSlaRequest(
  protocol: string,
  actor: PermissionActor,
  key: PermissionKey,
  ipAddress: string | undefined,
): Promise<SlaRequestRef> {
  const normalizedProtocol = protocol.trim();
  const request = await repository.findSlaRequestByProtocol(normalizedProtocol);

  if (!request) {
    return denyRequestAccess(normalizedProtocol, actor.id, ipAddress, `${key} sem solicitação`);
  }

  const hasCustody = hasAnyResponsibleCustody(actor, key, [
    request.responsibleUserId,
    request.mappingResponsibleUserId,
  ]);

  if (!hasCustody) {
    return denyRequestAccess(request.protocol, actor.id, ipAddress, `${key} sem custódia`, [key]);
  }

  return request;
}

function changeOriginFor(actor: PermissionActor): "admin" | "internal" {
  return hasAdministrativeAuditOrigin(actor.permissions) ? "admin" : "internal";
}

export async function getSlaPauseState(
  protocol: string,
  actor: PermissionActor,
  ipAddress: string | undefined,
  now: Date = new Date(),
): Promise<SlaPauseStateResponse> {
  const request = await requireSlaRequest(protocol, actor, READ_PERMISSION, ipAddress);
  const pauses = await repository.listPauses(request.requestId);
  return buildState(request.protocol, pauses, now);
}

export async function pauseSla(
  protocol: string,
  payload: PauseSlaPayload,
  actor: PermissionActor,
  ipAddress: string | undefined,
  now: Date = new Date(),
): Promise<SlaPauseStateResponse> {
  const request = await requireSlaRequest(protocol, actor, PAUSE_PERMISSION, ipAddress);

  return db.transaction(async (trx) => {
    const locked = await repository.lockSlaRequest(trx, request.requestId);
    if (!locked) {
      throw new AppError("Solicitação não encontrada", 404, "request_not_found");
    }

    if (locked.isTerminal) {
      throw new AppError(
        "A solicitação está encerrada e não pode ter o SLA pausado.",
        409,
        "sla_request_closed",
      );
    }

    const open = await repository.findOpenPause(locked.requestId, trx);
    if (open) {
      throw new AppError("A solicitação já está com o SLA pausado.", 409, "sla_already_paused");
    }

    const created = await repository.insertPause(trx, {
      requestId: locked.requestId,
      reason: payload.reason,
      justification: payload.justification,
      dependencyDescription: payload.dependencyDescription,
      supplierName: payload.supplierName ?? null,
      externalProtocol: payload.externalProtocol ?? null,
      statusId: locked.statusId,
      statusName: locked.statusName,
      createdByUserId: actor.id,
    });

    await recordAudit(trx, {
      entityType: "sla_pause",
      entityId: locked.protocol,
      actionType: "sla_pause.pause",
      userId: actor.id,
      previousValue: null,
      newValue: repository.pauseAuditSnapshot(created),
      note: payload.justification,
      ipAddress: ipAddress ?? null,
      changeOrigin: changeOriginFor(actor),
    });
    await demandCurrentUpdate(trx, { now: now.getTime(), requestIds: [Number(locked.requestId)] });

    const pauses = await repository.listPauses(locked.requestId, trx);
    return buildState(locked.protocol, pauses, now);
  });
}

export async function resumeSla(
  protocol: string,
  payload: ResumeSlaPayload,
  actor: PermissionActor,
  ipAddress: string | undefined,
  now: Date = new Date(),
): Promise<SlaPauseStateResponse> {
  const request = await requireSlaRequest(protocol, actor, PAUSE_PERMISSION, ipAddress);

  return db.transaction(async (trx) => {
    const locked = await repository.lockSlaRequest(trx, request.requestId);
    if (!locked) {
      throw new AppError("Solicitação não encontrada", 404, "request_not_found");
    }

    const open = await repository.findOpenPause(locked.requestId, trx);
    if (!open) {
      throw new AppError("A solicitação não está com o SLA pausado.", 409, "sla_not_paused");
    }

    const closed = await repository.closePause(trx, open.pauseId, {
      endedAt: now,
      endedByUserId: actor.id,
      resumeNote: payload.resumeNote ?? null,
    });

    if (!closed) {
      throw new AppError("A solicitação não está com o SLA pausado.", 409, "sla_not_paused");
    }

    await recordAudit(trx, {
      entityType: "sla_pause",
      entityId: locked.protocol,
      actionType: "sla_pause.resume",
      userId: actor.id,
      previousValue: repository.pauseAuditSnapshot(open),
      newValue: repository.pauseAuditSnapshot(closed),
      note: payload.resumeNote ?? null,
      ipAddress: ipAddress ?? null,
      changeOrigin: changeOriginFor(actor),
    });
    await demandCurrentUpdate(trx, { now: now.getTime(), requestIds: [Number(locked.requestId)] });

    const pauses = await repository.listPauses(locked.requestId, trx);
    return buildState(locked.protocol, pauses, now);
  });
}
