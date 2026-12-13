import Config from "../../configs.ts";
import { appCache } from "../../shared/cache/appCache.ts";
import type { SlaPolicyActiveResponseDTO } from "../DTOs/sla/SlaPolicy.dto.ts";

const ACTIVE_POLICY_KEY = "sla:active-policy";

/**
 * Versão vigente da Política de SLA. A leitura da política é frequente e o
 * conteúdo só muda por ativação de versão: a escrita (#294) deve invalidar a
 * chave **depois do commit**. Erros 404 não entram no cache, então a primeira
 * ativação aparece na requisição seguinte mesmo sem invalidar.
 */
export async function getCachedActivePolicy(
  loader: () => Promise<SlaPolicyActiveResponseDTO>,
): Promise<SlaPolicyActiveResponseDTO> {
  return appCache.getOrLoad(ACTIVE_POLICY_KEY, Config.CACHE_TTL_SLA_MS, loader);
}

/** Invalida a versão vigente — chamado após o commit de qualquer escrita na política. */
export function invalidateActivePolicyCache(): void {
  appCache.invalidate(ACTIVE_POLICY_KEY);
}
