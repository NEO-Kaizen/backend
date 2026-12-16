import Config from "../../configs.ts";
import { appCache } from "../../shared/cache/appCache.ts";
import type { PortalSolicitationMode } from "../../shared/types/systemSettings.ts";
import type { PortalConfigResponse } from "../DTOs/portalConfig/PortalConfigResponse.dto.ts";
import { getSolicitationMode } from "./portalConfig.repository.ts";

const PORTAL_MODE_KEY = "portal:mode";
const PORTAL_CONFIG_KEY = "portal:config";

/**
 * Modo de abertura do portal. Guard de acesso, lido em toda rota de
 * solicitação; invalidado em `PATCH /portal-config/access`.
 */
export async function getCachedSolicitationMode(): Promise<PortalSolicitationMode> {
  return appCache.getOrLoad(PORTAL_MODE_KEY, Config.CACHE_TTL_PORTAL_MS, getSolicitationMode);
}

/**
 * Projeção pública consolidada (`GET /portal-config`). O loader mantém a
 * composição no service; o cache só evita as cinco queries por chamada.
 */
export async function getCachedPortalConfig(
  loader: () => Promise<PortalConfigResponse>,
): Promise<PortalConfigResponse> {
  return appCache.getOrLoad(PORTAL_CONFIG_KEY, Config.CACHE_TTL_PORTAL_MS, loader);
}

/** Invalida só a projeção — chamado depois do commit dos PATCH que não mudam o modo. */
export function invalidatePortalConfigCache(): void {
  appCache.invalidate(PORTAL_CONFIG_KEY);
}

/**
 * Invalida o modo e a projeção — só `PATCH /portal-config/access` muda a
 * porta de entrada; as demais seções aparecem apenas na projeção.
 */
export function invalidatePortalAccessCache(): void {
  invalidatePortalConfigCache();
  appCache.invalidate(PORTAL_MODE_KEY);
}
