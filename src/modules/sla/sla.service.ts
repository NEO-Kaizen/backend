import type { Knex } from "knex";
import db from "../../database/conection.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import {
  getUniqueViolationConstraint,
  isUniqueViolation,
} from "../../shared/errors/databaseErrors.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { PaginatedResponse } from "../../shared/types/pagination.ts";
import { SLA_POLICY_STATES } from "../../shared/types/sla.ts";
import { canonicalJson } from "../../shared/utils/json.ts";
import type {
  SlaPolicyActiveResponseDTO,
  SlaPolicyVersionDTO,
  SlaPolicyVersionSummaryDTO,
} from "../DTOs/sla/SlaPolicy.dto.ts";
import { getCachedActivePolicy, invalidateActivePolicyCache } from "./sla.cache.ts";
import {
  toSlaPolicyActiveResponse,
  toSlaPolicyVersion,
  toSlaPolicyVersionSummary,
} from "./sla.mappers.ts";
import * as repository from "./sla.repository.ts";
import type { CreateSlaPolicyVersionInput, ListSlaPolicyVersionsQuery } from "./sla.schema.ts";
import { toSlaPolicyVersionWrite } from "./sla.validation.ts";

/** A invalidação só roda depois do commit: rollback não pode descartar cache válido. */
async function runSlaWrite<T>(operation: (trx: Knex.Transaction) => Promise<T>): Promise<T> {
  const result = await db.transaction(operation);
  invalidateActivePolicyCache();
  return result;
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

/** Cria uma versão em rascunho com o payload atômico completo. */
export async function createVersion(
  input: CreateSlaPolicyVersionInput,
  actorId: number,
): Promise<SlaPolicyVersionDTO> {
  const write = toSlaPolicyVersionWrite(input);

  try {
    return await runSlaWrite(async (trx) => {
      await repository.lockVersionWrites(trx);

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

      const snapshot = await repository.loadVersionSnapshot(trx, versionRow.policy_version_id);
      if (!snapshot) {
        throw new AppError("Versão da Política de SLA incompleta.", 500);
      }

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
    throw error;
  }
}

export async function listVersions(
  query: ListSlaPolicyVersionsQuery,
): Promise<PaginatedResponse<SlaPolicyVersionSummaryDTO>> {
  if (query.state !== undefined && !SLA_POLICY_STATES.some((state) => state === query.state)) {
    throw new AppError("Estado de versão inválido.", 400, "validation_error");
  }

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
    throw new AppError(
      "Versão da Política de SLA não encontrada.",
      404,
      "sla_policy_version_not_found",
    );
  }

  return toSlaPolicyVersion(snapshot);
}

/** Ativa explicitamente a versão, registra auditoria e invalida o cache após o commit. */
export async function activateVersion(
  policyVersionId: number,
  actorId: number,
): Promise<SlaPolicyActiveResponseDTO> {
  try {
    return await runSlaWrite(async (trx) => {
      await repository.lockVersionWrites(trx);

      const version = await repository.findVersionRow(trx, policyVersionId);
      if (!version) {
        throw new AppError(
          "Versão da Política de SLA não encontrada.",
          404,
          "sla_policy_version_not_found",
        );
      }
      if (version.state === "active") {
        throw new AppError(
          "Versão da Política de SLA já está vigente.",
          409,
          "sla_policy_version_already_active",
        );
      }
      if (version.state === "superseded") {
        throw new AppError(
          "Versão substituída da Política de SLA é imutável.",
          409,
          "sla_policy_version_immutable",
        );
      }

      const previous = await repository.findActiveVersion(trx);
      const clock = await repository.getActivationClock(trx);
      await repository.activateVersionRow(trx, policyVersionId, actorId, clock);

      const snapshot = await repository.loadVersionSnapshot(trx, policyVersionId);
      if (!snapshot) {
        throw new AppError("Versão da Política de SLA incompleta.", 500);
      }

      const response = toSlaPolicyActiveResponse(snapshot);
      await recordAudit(trx, {
        entityType: "sla_policy",
        entityId: String(policyVersionId),
        actionType: "sla_policy.activate",
        userId: actorId,
        previousValue: previous ? canonicalJson(toSlaPolicyVersionSummary(previous)) : null,
        newValue: canonicalJson(response),
        note: version.justification,
        changeOrigin: "user",
      });

      return response;
    });
  } catch (error) {
    if (
      isUniqueViolation(error) &&
      getUniqueViolationConstraint(error) === "uk_sla_policy_versions_active"
    ) {
      throw new AppError(
        "Já existe uma versão vigente da Política de SLA.",
        409,
        "sla_policy_version_already_active",
      );
    }
    throw error;
  }
}
