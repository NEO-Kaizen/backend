import Config from "../../configs.ts";
import { appCache } from "../../shared/cache/appCache.ts";
import {
  buildEffectivePermissions,
  type EffectivePermission,
} from "../../shared/catalog/permissionCatalog.ts";
import { getAuthState, listProfilePermissions, type AuthState } from "./auth.repository.ts";

const AUTH_STATE_PREFIX = "auth:user:";
const PROFILE_PERMISSIONS_PREFIX = "rbac:profile:";

function authStateKey(userId: number): string {
  return `${AUTH_STATE_PREFIX}${userId}`;
}

function profilePermissionsKey(profileId: number): string {
  return `${PROFILE_PERMISSIONS_PREFIX}${profileId}`;
}

/**
 * Estado de autenticação do usuário. TTL curto porque `is_active`,
 * `must_change_password` e `password_changed_at` são controles de revogação;
 * toda escrita de conta invalida a chave explicitamente.
 *
 * Conta inexistente não entra no cache: um token antigo com id removido (ou
 * uma conta criada logo depois do 401) não fica preso ao miss durante o TTL.
 */
export async function getCachedAuthState(userId: number): Promise<AuthState | undefined> {
  return appCache.getOrLoad(
    authStateKey(userId),
    Config.CACHE_TTL_AUTH_MS,
    () => getAuthState(userId),
    { shouldCache: (state) => state !== undefined },
  );
}

/**
 * Permissões efetivas do Perfil. A composição é do Perfil (não da conta), então
 * um único `profile_id` cobre todos os usuários dele; editar o Perfil invalida
 * uma chave só.
 */
export async function getCachedProfilePermissions(
  profileId: number,
): Promise<EffectivePermission[]> {
  return appCache.getOrLoad(profilePermissionsKey(profileId), Config.CACHE_TTL_RBAC_MS, async () =>
    buildEffectivePermissions(await listProfilePermissions(profileId)),
  );
}

/** Invalida o estado de autenticação de um usuário (status, Perfil, senha ou nome). */
export function invalidateAuthState(userId: number): void {
  appCache.invalidate(authStateKey(userId));
}

/**
 * Invalida o estado de autenticação de todos os usuários. Usado quando o Perfil
 * muda nome ou status e a próxima request precisa reler a linha — evento raro.
 */
export function invalidateAllAuthStates(): void {
  appCache.invalidatePrefix(AUTH_STATE_PREFIX);
}

/** Invalida as permissões de um Perfil após edição da composição. */
export function invalidateProfilePermissions(profileId: number): void {
  appCache.invalidate(profilePermissionsKey(profileId));
}
