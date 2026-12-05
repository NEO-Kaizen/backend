import {
  buildEffectivePermissions,
  type EffectivePermission,
} from "../../shared/catalog/permissionCatalog.ts";
import { getCachedProfilePermissions } from "./auth.cache.ts";
import { listUserPermissions } from "./auth.repository.ts";

/** Identidade mínima do ator usada para resolver as Permissões efetivas. */
export interface PermissionSubject {
  readonly id: number;
  readonly profileId?: number;
}

/**
 * Permissões efetivas do Perfil vigente. O caminho normal usa o `profile_id`
 * publicado pela sessão e o cache por Perfil; o fallback por usuário cobre
 * apenas atores sem `profileId`.
 */
export async function resolveSessionPermissions(
  subject: PermissionSubject,
): Promise<EffectivePermission[]> {
  if (
    subject.profileId !== undefined &&
    Number.isSafeInteger(subject.profileId) &&
    subject.profileId > 0
  ) {
    return getCachedProfilePermissions(subject.profileId);
  }

  return buildEffectivePermissions(await listUserPermissions(subject.id));
}
