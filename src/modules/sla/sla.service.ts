import { AppError } from "../../shared/errors/AppError.ts";
import type { SlaPolicyActiveResponseDTO } from "../DTOs/sla/SlaPolicy.dto.ts";
import { getCachedActivePolicy } from "./sla.cache.ts";
import { toSlaPolicyActiveResponse } from "./sla.mappers.ts";
import * as repository from "./sla.repository.ts";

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
