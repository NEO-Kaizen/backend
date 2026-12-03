import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors/AppError.ts";
import {
  buildEffectivePermissions,
  type EffectivePermission,
  type PermissionKey,
} from "../catalog/permissionCatalog.ts";
import { getCachedProfilePermissions } from "../../modules/auth/auth.cache.ts";
import { listUserPermissions } from "../../modules/auth/auth.repository.ts";
import { recordAccessDeniedAttempt } from "../audit/accessDenied.ts";

/**
 * Exceção consciente ao grafo `shared → modules` (CODING_STANDARDS §2): o gate
 * é compartilhado, mas a composição e o fallback de Permissões pertencem ao
 * domínio de autenticação. O caminho normal usa o `profile_id` publicado pelo
 * `authMiddleware` e o cache por Perfil; o fallback por usuário cobre apenas
 * requests sem `profileId`. Mantê-lo aqui é menos custoso do que duplicar a
 * leitura de `profile_permissions` em `shared/`.
 */
async function resolvePermissions(
  user: NonNullable<Request["user"]>,
): Promise<EffectivePermission[]> {
  const profileId = Number(user.profileId);

  if (Number.isSafeInteger(profileId) && profileId > 0) {
    return getCachedProfilePermissions(profileId);
  }

  return buildEffectivePermissions(await listUserPermissions(Number(user.id)));
}

async function recordDeniedPermissionAttempt(
  req: Request,
  actorId: number,
  keys: readonly PermissionKey[],
): Promise<void> {
  const protocol = req.params.protocol;
  const note = `Permissão ausente: ${keys.join(", ")}`;
  if (typeof protocol === "string" && protocol.trim() !== "") {
    await recordAccessDeniedAttempt({
      entityType: "request",
      entityId: protocol.trim(),
      userId: actorId,
      note,
      ipAddress: req.ip,
      deniedPermissionKeys: keys,
    });
    return;
  }

  const resource = req.baseUrl.split("/").filter(Boolean).at(-1);
  if (resource !== "queue" && resource !== "reports" && resource !== "prioritization") return;

  const routePath =
    typeof req.route?.path === "string" ? `${req.baseUrl}${req.route.path}` : req.baseUrl;
  await recordAccessDeniedAttempt({
    entityType: resource,
    entityId: routePath || keys.join(", "),
    userId: actorId,
    note,
    ipAddress: req.ip,
    deniedPermissionKeys: keys,
  });
}

function permissionDeniedMessage(keys: readonly PermissionKey[]): string {
  return keys.length === 1
    ? `Acesso restrito à permissão ${keys[0]}`
    : `Acesso restrito às permissões ${keys.join(" ou ")}`;
}

/**
 * Gate grosso de rota (contrato RBAC § 5): sessão válida e ao menos uma das
 * chaves. Não resolve a linha — a Custódia é aplicada pelo serviço de cada
 * domínio, que lê o vínculo da chave em `req.permissions`. Deve ser usado após
 * o `authMiddleware`.
 *
 * As concessões vêm do cache por Perfil (`rbac:profile:<id>`), invalidado pelas
 * escritas de `profiles.service`. A linha continua sendo resolvida a cada
 * operação; só a composição estática de chaves é cacheada.
 */
export function requireAnyPermission(keys: readonly PermissionKey[]) {
  const requiredKeys = [...new Set(keys)];

  if (requiredKeys.length === 0) {
    throw new Error("requireAnyPermission exige ao menos uma chave");
  }

  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (req.authScope !== "session") {
      next(new AppError("Troca de senha obrigatória antes de continuar", 403));
      return;
    }

    if (!req.user) {
      next(new AppError("Token inválido ou expirado", 401));
      return;
    }

    const permissions = req.permissions ?? (await resolvePermissions(req.user));
    req.permissions = permissions;

    if (!permissions.some((permission) => requiredKeys.includes(permission.key))) {
      await recordDeniedPermissionAttempt(req, Number(req.user.id), requiredKeys);
      next(
        new AppError(permissionDeniedMessage(requiredKeys), 403, "INSUFFICIENT_ROLE_PERMISSIONS"),
      );
      return;
    }

    next();
  };
}

export function requirePermission(key: PermissionKey) {
  return requireAnyPermission([key]);
}
/**
 * Gate de chave para rotas que também aceitam a porta pública. Sem sessão não
 * há ator nem chave: a validação fica com o fluxo público do serviço. Com
 * sessão, exige ao menos uma das chaves informadas.
 */
export function requirePermissionIfSession(keys: PermissionKey | readonly PermissionKey[]) {
  const gate = requireAnyPermission(typeof keys === "string" ? [keys] : keys);

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      next();
      return;
    }

    await gate(req, res, next);
  };
}
