import Config from "../configs.ts";
import db from "../database/conection.ts";
import { isUniqueViolation } from "../shared/errors/databaseErrors.ts";
import { hashPassword } from "../shared/utils/passwordHandler.ts";

const LOG_PREFIX = "[bootstrap]";
const DEFAULT_ROOT_NAME = "Admin Root";

interface ProfileIdRow {
  profile_id: number;
}

interface UserIdRow {
  user_id: number;
}

/** Credenciais do bootstrap; o default vem da configuração de ambiente. */
export interface AdminRootBootstrapInput {
  readonly email?: string;
  readonly password?: string;
  readonly name?: string;
}

function configuredAdminRoot(): AdminRootBootstrapInput {
  return {
    email: Config.ADMIN_ROOT_EMAIL,
    password: Config.ADMIN_ROOT_PASSWORD,
    name: Config.ADMIN_ROOT_NAME,
  };
}

async function findRootProfile(): Promise<ProfileIdRow | undefined> {
  return (await db("profiles").where({ is_root: true }).first("profile_id")) as
    ProfileIdRow | undefined;
}

async function findRootAccount(): Promise<UserIdRow | undefined> {
  return (await db("users as u")
    .join("profiles as p", "p.profile_id", "u.profile_id")
    .where("p.is_root", true)
    .first("u.user_id")) as UserIdRow | undefined;
}

async function findUserByEmail(email: string): Promise<UserIdRow | undefined> {
  return (await db("users").where({ email }).first("user_id")) as UserIdRow | undefined;
}

/**
 * Garante a conta Admin Root única a partir das variáveis de ambiente
 * (contrato RBAC § 4.2). Nunca sobrescreve a conta existente, nunca promove
 * outra conta e, sem as credenciais, apenas avisa e segue.
 *
 * O Perfil Admin Root é criado pela migration de dados dos perfis base; sem ele
 * a aplicação falha alto porque a conta não teria onde se vincular.
 *
 * @param input Credenciais explícitas (testes) ou a configuração de ambiente.
 */
export async function ensureAdminRootAccount(
  input: AdminRootBootstrapInput = configuredAdminRoot(),
): Promise<void> {
  const email = input.email?.trim().toLowerCase();
  const password = input.password;

  if (!email || !password) {
    console.warn(
      `${LOG_PREFIX} ADMIN_ROOT_EMAIL/ADMIN_ROOT_PASSWORD ausentes ou incompletos — conta Admin Root não criada.`,
    );
    return;
  }

  const rootProfile = await findRootProfile();

  if (!rootProfile) {
    throw new Error(
      "Perfil Admin Root não encontrado. Aplique as migrations antes de iniciar a aplicação.",
    );
  }

  if (await findRootAccount()) {
    return;
  }

  if (await findUserByEmail(email)) {
    console.warn(
      `${LOG_PREFIX} O e-mail configurado para o Admin Root já pertence a outra conta — conta não criada.`,
    );
    return;
  }

  const passwordHash = await hashPassword(password);

  try {
    await db("users").insert({
      full_name: input.name?.trim() || DEFAULT_ROOT_NAME,
      email,
      password_hash: passwordHash,
      profile_id: rootProfile.profile_id,
      must_change_password: true,
    });

    console.log(`${LOG_PREFIX} Conta Admin Root criada com troca de senha obrigatória.`);
  } catch (error) {
    // Duas instâncias podem bootar juntas; o trigger de Root único serializa a
    // disputa e a instância perdedora encontra a conta criada pela vencedora.
    if (isUniqueViolation(error) && (await findRootAccount())) {
      return;
    }

    throw error;
  }
}
