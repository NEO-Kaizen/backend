import db from "../../../src/database/conection.ts";
import { hashPassword } from "../../../src/shared/utils/passwordHandler.ts";
import type { UserRow } from "../../../src/shared/types/user.ts";

/** Senha padrão dos usuários semeados nos testes de banco. */
export const DEFAULT_PASSWORD = "SenhaTeste@123";

/**
 * Contador em memória para tornar os e-mails únicos dentro de uma execução.
 * O `globalSetup` recria o schema uma vez por `vitest run`; como
 * `audit_history` é append-only e `users` tem FK `RESTRICT`, os dados não são
 * limpos entre os testes — cada teste cria as suas próprias linhas.
 */
let emailSequence = 0;

export function uniqueEmail(prefix = "user"): string {
  emailSequence += 1;
  return `${prefix}.${Date.now()}.${emailSequence}@neo.test`;
}

export async function getProfileId(name: string): Promise<number> {
  const row: { profile_id: number } | undefined = await db("profiles")
    .where({ name })
    .first("profile_id");

  if (!row) {
    throw new Error(`Perfil não encontrado no banco de teste: ${name}`);
  }

  return row.profile_id;
}

export interface InsertUserOptions {
  fullName?: string;
  email?: string;
  password?: string;
  /** `profiles.name` (lowercase) — ex.: "solicitante", "analista", "administrador". */
  profileName?: string;
  isActive?: boolean;
  mustChangePassword?: boolean;
}

/** Insere um usuário real na tabela `users` e devolve a linha persistida. */
export async function insertUser(options: InsertUserOptions = {}): Promise<UserRow> {
  const profileId = await getProfileId(options.profileName ?? "solicitante");
  const passwordHash = await hashPassword(options.password ?? DEFAULT_PASSWORD);

  const inserted = (await db("users")
    .insert({
      full_name: options.fullName ?? "Usuário de Teste",
      email: options.email ?? uniqueEmail(),
      password_hash: passwordHash,
      profile_id: profileId,
      is_active: options.isActive ?? true,
      must_change_password: options.mustChangePassword ?? false,
    })
    .returning("*")) as UserRow[];

  const row = inserted[0];
  if (!row) {
    throw new Error("Falha ao inserir usuário de teste.");
  }

  return row;
}

export interface AuditRow {
  audit_id: string;
  entity_type: string;
  entity_id: string;
  action_type: string;
  user_id: number | null;
  previous_value: string | null;
  new_value: string | null;
  note: string | null;
  change_origin: string | null;
  ip_address: string | null;
}

/** Eventos de auditoria de uma entidade, em ordem cronológica de inserção. */
export async function auditEntriesFor(
  entityType: string,
  entityId: string,
): Promise<AuditRow[]> {
  return db("audit_history")
    .where({ entity_type: entityType, entity_id: entityId })
    .orderBy("audit_id", "asc") as Promise<AuditRow[]>;
}

/** Conta os eventos de auditoria de uma entidade. */
export async function countAuditEntries(entityType: string, entityId: string): Promise<number> {
  const rows = await auditEntriesFor(entityType, entityId);
  return rows.length;
}
