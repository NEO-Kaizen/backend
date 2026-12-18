import { AppError } from "../../shared/errors/AppError.ts";
import type { Knex } from "knex";
import type { AuthUserRow } from "../../shared/types/user.ts";
import db from "../../database/conection.ts";

function authUserQuery() {
  return db("users as u").join("profiles as p", "p.profile_id", "u.profile_id");
}

export async function findUserByEmail(email: string): Promise<AuthUserRow | undefined> {
  return authUserQuery()
    .where("u.email", email)
    .first(
      "u.user_id",
      "u.full_name",
      "u.email",
      "u.avatar_url",
      "u.password_hash",
      "u.profile_id",
      "u.is_active",
      "u.must_change_password",
      "u.password_changed_at",
      "u.created_at",
      "u.updated_at",
      "p.name as profile_name",
      "p.is_active as profile_is_active",
      "p.is_root as profile_is_root",
    );
}

export async function findUserById(id: number): Promise<AuthUserRow | undefined> {
  return authUserQuery()
    .where("u.user_id", id)
    .first(
      "u.user_id",
      "u.full_name",
      "u.email",
      "u.avatar_url",
      "u.password_hash",
      "u.profile_id",
      "u.is_active",
      "u.must_change_password",
      "u.password_changed_at",
      "u.created_at",
      "u.updated_at",
      "p.name as profile_name",
      "p.is_active as profile_is_active",
      "p.is_root as profile_is_root",
    );
}

export interface AuthState {
  is_active: boolean;
  full_name: string;
  email: string;
  avatar_url: string | null;
  profile_id: number;
  profile_is_active: boolean;
  profile_name: string;
  profile_is_root: boolean;
  must_change_password: boolean;
  password_changed_at: Date;
}

/** Estado de autenticação em tempo real — lido pelo middleware e cacheado por usuário. */
export async function getAuthState(id: number): Promise<AuthState | undefined> {
  return authUserQuery()
    .where("u.user_id", id)
    .first(
      "u.is_active",
      "u.full_name",
      "u.email",
      "u.avatar_url",
      "u.must_change_password",
      "u.password_changed_at",
      "u.profile_id",
      "p.is_active as profile_is_active",
      "p.name as profile_name",
      "p.is_root as profile_is_root",
    );
}

/** Concessão persistida do Perfil — a lista efetiva é montada pelo catálogo. */
export interface UserPermissionRow {
  permission_key: string;
  custody: string;
}

/**
 * Concessões de um Perfil. É a leitura cacheada por `profile_id`: a composição
 * é do Perfil, não da conta, então editar um Perfil invalida uma única chave.
 */
export async function listProfilePermissions(profileId: number): Promise<UserPermissionRow[]> {
  return db("profile_permissions")
    .where("profile_id", profileId)
    .select("permission_key", "custody");
}

/**
 * Concessões do Perfil vigente do usuário. Usada como fallback quando a request
 * não traz o `profile_id`; o caminho normal cacheia por Perfil.
 */
export async function listUserPermissions(userId: number): Promise<UserPermissionRow[]> {
  return db("users as u")
    .join("profile_permissions as pp", "pp.profile_id", "u.profile_id")
    .where("u.user_id", userId)
    .select("pp.permission_key", "pp.custody");
}

/** Altera a senha dentro da transação fornecida (atômico com a auditoria). */
export async function changePassword(
  trx: Knex.Transaction,
  id: number,
  newPasswordHash: string,
): Promise<{ password_changed_at: Date }> {
  const updated = await trx("users")
    .where({ user_id: id })
    .update({
      password_hash: newPasswordHash,
      must_change_password: false,
      password_changed_at: trx.fn.now(),
      updated_at: trx.fn.now(),
    })
    .returning("password_changed_at");

  const passwordChangedAt = updated[0]?.password_changed_at;

  if (typeof passwordChangedAt === "undefined") {
    throw new AppError("Usuário não encontrado", 404);
  }

  return { password_changed_at: passwordChangedAt };
}
