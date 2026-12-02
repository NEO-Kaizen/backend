import type { Knex } from "knex";
import { BASE_PROFILES, type BaseProfile } from "../shared/catalog/baseProfiles.ts";
import {
  buildEffectivePermissions,
  type PermissionGrantSource,
} from "../shared/catalog/permissionCatalog.ts";

interface ProfileIdRow {
  profile_id: number;
}

function profileKey(profile: BaseProfile): string {
  return profile.profileName.toLowerCase();
}

function readProfileId(row: ProfileIdRow | undefined, profileName: string): number {
  const profileId = row?.profile_id;

  if (typeof profileId !== "number" || !Number.isSafeInteger(profileId) || profileId <= 0) {
    throw new Error(
      `Não foi possível resolver o Perfil '${profileName}' após a aplicação da matriz.`,
    );
  }

  return profileId;
}

/**
 * Perfis base são dados de referência: a unicidade de nome vale entre perfis
 * ativos. Se um customizado ativo já usa o rótulo, a aplicação falha alto em vez
 * de violar o índice parcial e esconder o conflito.
 */
async function assertActiveNameAvailable(knex: Knex, profileName: string): Promise<void> {
  const existing = (await knex("profiles")
    .whereRaw("lower(name) = lower(?)", [profileName])
    .where({ is_active: true })
    .first("profile_id")) as ProfileIdRow | undefined;

  if (existing) {
    throw new Error(
      `Não é possível criar o Perfil base '${profileName}': já existe um perfil ativo com esse nome. Renomeie ou desative o perfil conflitante antes de aplicar as migrations.`,
    );
  }
}

async function ensureRootProfile(knex: Knex, baseProfile: BaseProfile): Promise<number> {
  const rootProfile = (await knex("profiles").where({ is_root: true }).first("profile_id")) as
    ProfileIdRow | undefined;

  if (rootProfile) {
    await knex("profiles").where({ profile_id: rootProfile.profile_id }).update({
      is_assignable_triage: baseProfile.isAssignableTriage,
      is_assignable_mapping: baseProfile.isAssignableMapping,
      updated_at: knex.fn.now(),
    });

    return rootProfile.profile_id;
  }

  await assertActiveNameAvailable(knex, baseProfile.profileName);

  const inserted = (await knex("profiles")
    .insert({
      name: baseProfile.profileName,
      is_root: true,
      is_assignable_triage: baseProfile.isAssignableTriage,
      is_assignable_mapping: baseProfile.isAssignableMapping,
    })
    .returning("profile_id")) as ProfileIdRow[];

  return readProfileId(inserted[0], baseProfile.profileName);
}

async function ensureNonRootProfile(knex: Knex, baseProfile: BaseProfile): Promise<number> {
  // O lookup por nome ignora a linha `is_root` para nunca capturar um Perfil
  // Admin Root renomeado.
  const existing = (await knex("profiles")
    .whereRaw("lower(name) = lower(?)", [baseProfile.profileName])
    .where("is_root", false)
    .orderBy("profile_id", "asc")
    .first("profile_id")) as ProfileIdRow | undefined;

  if (existing) {
    await knex("profiles").where({ profile_id: existing.profile_id }).update({
      is_assignable_triage: baseProfile.isAssignableTriage,
      is_assignable_mapping: baseProfile.isAssignableMapping,
      updated_at: knex.fn.now(),
    });

    return existing.profile_id;
  }

  await assertActiveNameAvailable(knex, baseProfile.profileName);

  const inserted = (await knex("profiles")
    .insert({
      name: baseProfile.profileName,
      is_root: false,
      is_assignable_triage: baseProfile.isAssignableTriage,
      is_assignable_mapping: baseProfile.isAssignableMapping,
    })
    .returning("profile_id")) as ProfileIdRow[];

  return readProfileId(inserted[0], baseProfile.profileName);
}

async function upsertPermissions(
  knex: Knex,
  profileId: number,
  baseProfile: BaseProfile,
): Promise<void> {
  if (baseProfile.permissions.length === 0) return;

  await knex("profile_permissions")
    .insert(
      baseProfile.permissions.map((permission) => ({
        profile_id: profileId,
        permission_key: permission.key,
        custody: permission.custody,
      })),
    )
    .onConflict(["profile_id", "permission_key"])
    .merge(["custody", "updated_at"]);
}

async function verifyPermissions(
  knex: Knex,
  profileId: number,
  baseProfile: BaseProfile,
): Promise<void> {
  const grants = (await knex("profile_permissions")
    .where({ profile_id: profileId })
    .select("permission_key", "custody")) as PermissionGrantSource[];

  // Falha alto para chave fora do catálogo, vínculo inválido ou dependência
  // ausente — a mesma validação usada pela sessão.
  buildEffectivePermissions(grants);

  const persisted = new Map(grants.map((grant) => [grant.permission_key, grant.custody]));

  for (const permission of baseProfile.permissions) {
    if (persisted.get(permission.key) !== permission.custody) {
      throw new Error(
        `A concessão '${permission.key}' do Perfil '${baseProfile.profileName}' não foi aplicada com o vínculo '${permission.custody}'.`,
      );
    }
  }
}

/**
 * Aplica a matriz de referência dos cinco perfis base (§ 4.1 do contrato):
 * linhas de perfil, marca de Admin Root, flags de Atribuibilidade e concessões.
 *
 * Idempotente: insere o que falta e regrava marca/flags/concessões ao estado de
 * referência. `is_active` e nome de linha existente nunca são alterados, e
 * concessões fora da matriz não são removidas (não se apaga dado fora do escopo).
 *
 * É consumida pela migration de dados `20261201120000_apply_base_profiles.js` e
 * pelo reset do banco de testes. O catálogo em `baseProfiles.ts` é a única
 * fonte da matriz; não há cópia das chaves ou dos vínculos aqui.
 *
 * @param knex Conexão ou transação do Knex.
 */
export async function applyBaseProfiles(knex: Knex): Promise<void> {
  // Ids resolvidos nesta execução (exists → update, senão insert). Um mapa
  // construído a partir de todos os perfis poderia colidir entre um perfil base
  // desativado e um customizado homônimo ativo e gravar no perfil errado.
  const profileIdByName = new Map<string, number>();

  for (const baseProfile of BASE_PROFILES) {
    const profileId = baseProfile.isRoot
      ? await ensureRootProfile(knex, baseProfile)
      : await ensureNonRootProfile(knex, baseProfile);

    profileIdByName.set(profileKey(baseProfile), profileId);
  }

  for (const baseProfile of BASE_PROFILES) {
    const profileId = profileIdByName.get(profileKey(baseProfile));

    if (!profileId) {
      throw new Error(
        `Perfil '${baseProfile.profileName}' não encontrado após a aplicação da matriz.`,
      );
    }

    await upsertPermissions(knex, profileId, baseProfile);
    await verifyPermissions(knex, profileId, baseProfile);
  }
}
