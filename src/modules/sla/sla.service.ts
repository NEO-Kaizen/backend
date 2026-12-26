import type { Knex } from "knex";
import db from "../../database/conection.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import {
  getViolationConstraint,
  isCheckViolation,
  isUniqueViolation,
} from "../../shared/errors/databaseErrors.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { IANA_TIMEZONES } from "../../shared/datetime/timezones.ts";
import type { PaginatedResponse } from "../../shared/types/pagination.ts";
import { canonicalJson } from "../../shared/utils/json.ts";
import type {
  SlaPolicyActiveResponseDTO,
  SlaPolicyVersionDTO,
  SlaPolicyVersionSummaryDTO,
  SlaTimezoneListResponseDTO,
} from "../DTOs/sla/SlaPolicy.dto.ts";
import { auditSlaVersionBlocks } from "./sla.audit.ts";
import { demandCurrentUpdate } from "./slaCurrentProgress.repository.ts";
import { getCachedActivePolicy, invalidateActivePolicyCache } from "./sla.cache.ts";
import {
  toSlaPolicyActiveResponse,
  toSlaPolicyVersion,
  toSlaPolicyVersionSummary,
} from "./sla.mappers.ts";
import type { SlaPolicySnapshot } from "./sla.repository.ts";
import * as repository from "./sla.repository.ts";
import type {
  ActivateSlaPolicyVersionInput,
  CreateSlaPolicyVersionInput,
  ListSlaPolicyVersionsQuery,
} from "./sla.schema.ts";
import { toSlaPolicyVersionWrite } from "./sla.validation.ts";

/** A invalidação só roda depois do commit: rollback não pode descartar cache válido. */
async function runSlaWriteWithCacheInvalidation<T>(
  operation: (trx: Knex.Transaction) => Promise<T>,
): Promise<T> {
  const result = await db.transaction(operation);
  invalidateActivePolicyCache();
  return result;
}

function createVersionNotFoundError(): AppError {
  return new AppError(
    "Versão da Política de SLA não encontrada.",
    404,
    "sla_policy_version_not_found",
  );
}

function requireVersionSnapshot(snapshot: SlaPolicySnapshot | null | undefined): SlaPolicySnapshot {
  if (!snapshot) {
    throw new AppError("Versão da Política de SLA incompleta.", 500);
  }
  return snapshot;
}

/** Defesa em profundidade: CHECK do banco violado vira erro de domínio, não 500. */
function checkViolationError(error: unknown): AppError | undefined {
  if (!isCheckViolation(error)) return undefined;

  const constraint = getViolationConstraint(error) ?? "";
  if (constraint.startsWith("ck_sla_development")) {
    return new AppError(
      "Limites de desenvolvimento inconsistentes.",
      400,
      "sla_development_bounds_invalid",
    );
  }
  if (constraint.startsWith("ck_sla_targets")) {
    return new AppError("Meta ou contexto inválido.", 400, "sla_target_incomplete");
  }
  if (constraint.startsWith("ck_sla_alert_rules")) {
    return new AppError("Limiar de consumo inválido.", 400, "sla_threshold_invalid");
  }
  return new AppError("Payload da Política de SLA inválido.", 400, "validation_error");
}

async function loadActivePolicy(): Promise<SlaPolicyActiveResponseDTO> {
  const snapshot = await repository.getActivePolicySnapshot();

  if (!snapshot) {
    throw new AppError(
      "Nenhuma versão vigente da Política de SLA.",
      404,
      "sla_policy_no_active_version",
    );
  }

  return toSlaPolicyActiveResponse(snapshot);
}

export async function getActivePolicy(): Promise<SlaPolicyActiveResponseDTO> {
  return getCachedActivePolicy(loadActivePolicy);
}

/**
 * Formas canônicas dos fusos IANA aceitos no calendário — derivadas do ICU em
 * tempo de execução, sem catálogo próprio para manter. Um alias que
 * canonicaliza para uma destas formas também é aceito na criação e gravado
 * na forma canônica.
 */
export function listTimezones(): SlaTimezoneListResponseDTO {
  return { data: [...IANA_TIMEZONES] };
}

/** Cria uma versão em rascunho com o payload atômico completo. */
export async function createVersion(
  input: CreateSlaPolicyVersionInput,
  actorId: number,
): Promise<SlaPolicyVersionDTO> {
  try {
    return await db.transaction(async (trx) => {
      await repository.lockVersionWrites(trx);

      // A matriz é validada contra as prioridades reais do catálogo, não contra ids fixos.
      const write = toSlaPolicyVersionWrite(input, await repository.listPriorityIds(trx));
      const previousSnapshot = await repository.loadActiveVersionSnapshot(trx);
      const versionRow = await repository.insertVersion(trx, {
        versionNumber: await repository.getNextVersionNumber(trx),
        justification: write.justification,
        createdBy: String(actorId),
      });

      await repository.insertVersionBlocks(
        trx,
        versionRow.policy_version_id,
        write,
        String(actorId),
      );

      const snapshot = requireVersionSnapshot(
        await repository.loadVersionSnapshot(trx, versionRow.policy_version_id),
      );
      const response = toSlaPolicyVersion(snapshot);
      await recordAudit(trx, {
        entityType: "sla_policy",
        entityId: String(versionRow.policy_version_id),
        actionType: "sla_policy.create",
        userId: actorId,
        newValue: canonicalJson(response),
        note: write.justification,
        changeOrigin: "user",
      });
      await auditSlaVersionBlocks(trx, {
        previous: previousSnapshot ? toSlaPolicyVersion(previousSnapshot) : null,
        next: response,
        actorId,
        justification: write.justification,
      });

      return response;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(
        "Número de versão da Política de SLA já existe.",
        409,
        "sla_policy_version_conflict",
      );
    }
    throw checkViolationError(error) ?? error;
  }
}

export async function listVersions(
  query: ListSlaPolicyVersionsQuery,
): Promise<PaginatedResponse<SlaPolicyVersionSummaryDTO>> {
  const { rows, total } = await repository.listVersionRows(query);

  return {
    data: rows.map(toSlaPolicyVersionSummary),
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
  };
}

export async function getVersion(policyVersionId: number): Promise<SlaPolicyVersionDTO> {
  const snapshot = await repository.getVersionSnapshot(policyVersionId);

  if (!snapshot) {
    throw createVersionNotFoundError();
  }

  return toSlaPolicyVersion(snapshot);
}

/**
 * Ativa explicitamente a versão, registra auditoria e invalida o cache após o
 * commit. Aceita rascunho (primeira ativação) e substituída (reativação): o
 * conteúdo da versão nunca muda — só o ponteiro de vigência retorna a ela,
 * com nova vigência e data de corte registradas.
 */
export async function activateVersion(
  policyVersionId: number,
  actorId: number,
  activation?: ActivateSlaPolicyVersionInput,
): Promise<SlaPolicyActiveResponseDTO> {
  try {
    return await runSlaWriteWithCacheInvalidation(async (trx) => {
      await repository.lockVersionWrites(trx);

      const version = await repository.findVersionRow(trx, policyVersionId);
      if (!version) {
        throw createVersionNotFoundError();
      }
      if (version.state === "active") {
        throw new AppError(
          "Versão da Política de SLA já está vigente.",
          409,
          "sla_policy_version_already_active",
        );
      }
      const previousSnapshot = await repository.loadActiveVersionSnapshot(trx);
      const versionSnapshot = requireVersionSnapshot(
        await repository.loadVersionSnapshot(trx, policyVersionId),
      );
      const clock = await repository.getActivationClock(trx, versionSnapshot.calendar.timezone);
      await repository.activateVersionRow(trx, policyVersionId, actorId, clock);

      const snapshot = requireVersionSnapshot(
        await repository.loadVersionSnapshot(trx, policyVersionId),
      );
      const response = toSlaPolicyActiveResponse(snapshot);
      await recordAudit(trx, {
        entityType: "sla_policy",
        entityId: String(policyVersionId),
        actionType: "sla_policy.activate",
        userId: actorId,
        previousValue: previousSnapshot
          ? canonicalJson(toSlaPolicyVersion(previousSnapshot))
          : null,
        newValue: canonicalJson(response),
        // Sem justificativa própria, vale a da criação da versão (issue #294);
        // na reativação, a informada registra o motivo daquele ato.
        note: activation?.justification ?? version.justification,
        changeOrigin: "user",
      });
      // Evento coletivo: alcança solicitações vinculadas à versão ativada e
      // as ainda sem resultado, sem invalidar indiscriminadamente todo o universo.
      await demandCurrentUpdate(trx, { now: Date.now(), policyVersionIds: [policyVersionId] });

      return response;
    });
  } catch (error) {
    if (
      isUniqueViolation(error) &&
      getViolationConstraint(error) === "uk_sla_policy_versions_active"
    ) {
      throw new AppError(
        "Já existe uma versão vigente da Política de SLA.",
        409,
        "sla_policy_version_already_active",
      );
    }
    throw checkViolationError(error) ?? error;
  }
}
