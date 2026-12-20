/**
 * Backfill da permissão `connector:manage` (RF31) nos perfis base já semeados.
 * O deploy não roda seeds; este migration garante a concessão em bancos
 * existentes sem alterar `is_active` nem tocar perfis fora da matriz.
 *
 * Matriz: somente Administrador e Admin Root — o root é identificado por
 * `is_root`, nunca pelo nome (docs/rbac.md §4.2).
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */

const PERMISSION_KEY = "connector:manage";

export async function up(knex) {
  // Espelha a seed 014: root por `is_root`; Administrador base por nome, com
  // `is_root = false` e perfil ativo. Perfis customizados homônimos não entram.
  const profiles = await knex("profiles")
    .select("profile_id", "name", "is_root")
    .where((builder) =>
      builder
        .where("is_root", true)
        .orWhere((base) =>
          base
            .where("is_root", false)
            .whereRaw("lower(name) = 'administrador'")
            .where("is_active", true),
        ),
    );

  if (profiles.length === 0) return;

  await knex("profile_permissions")
    .insert(
      profiles.map((profile) => ({
        profile_id: profile.profile_id,
        permission_key: PERMISSION_KEY,
        custody: "global",
        created_at: knex.fn.now(),
        updated_at: knex.fn.now(),
      })),
    )
    .onConflict(["profile_id", "permission_key"])
    .merge(["custody", "updated_at"]);
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  // Reverte apenas as concessões dos perfis alvo do `up`: perfis customizados
  // criados depois não são apagados por um rollback deste backfill.
  const targetIds = await knex("profiles")
    .where((builder) =>
      builder
        .where("is_root", true)
        .orWhere((base) =>
          base
            .where("is_root", false)
            .whereRaw("lower(name) = 'administrador'")
            .where("is_active", true),
        ),
    )
    .pluck("profile_id");

  if (targetIds.length === 0) return;

  await knex("profile_permissions")
    .where("permission_key", PERMISSION_KEY)
    .whereIn("profile_id", targetIds)
    .del();
}
