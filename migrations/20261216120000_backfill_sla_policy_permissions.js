/**
 * Backfill das permissões da Política de SLA nos perfis base já semeados
 * (RF10, issue #284). A seed 014 deriva de `BASE_PROFILES`, mas o deploy não
 * roda seeds; esta migration garante as concessões em bancos existentes sem
 * alterar `is_active` nem remover concessões fora desta matriz.
 *
 * Matriz de `src/shared/catalog/baseProfiles.ts`:
 * - Administrador e Admin Root: `sla_policy:read` + `sla_policy:manage` (global)
 * - Visualizador: `sla_policy:read` (global)
 * - Analista, Solicitante e perfis customizados: nenhuma
 *
 * Idempotente: upsert por (profile_id, permission_key).
 *
 * @param { import("knex").Knex } knex
 */
export async function up(knex) {
  // Admin Root é identificado pela marca is_root, nunca pelo nome (docs/rbac.md
  // §4.2 e seed 014).
  const rootProfile = await knex("profiles").where("is_root", true).first("profile_id");

  const namedProfiles = await knex("profiles")
    .where("is_root", false)
    .whereIn(knex.raw("lower(name)"), ["administrador", "visualizador"])
    .select("profile_id", "name");

  const grants = [];

  for (const profile of namedProfiles) {
    const name = String(profile.name).toLowerCase();

    if (name === "administrador") {
      grants.push(
        { profile_id: profile.profile_id, permission_key: "sla_policy:read", custody: "global" },
        {
          profile_id: profile.profile_id,
          permission_key: "sla_policy:manage",
          custody: "global",
        },
      );
    }

    if (name === "visualizador") {
      grants.push({
        profile_id: profile.profile_id,
        permission_key: "sla_policy:read",
        custody: "global",
      });
    }
  }

  if (rootProfile) {
    grants.push(
      {
        profile_id: rootProfile.profile_id,
        permission_key: "sla_policy:read",
        custody: "global",
      },
      {
        profile_id: rootProfile.profile_id,
        permission_key: "sla_policy:manage",
        custody: "global",
      },
    );
  }

  if (grants.length > 0) {
    await knex("profile_permissions")
      .insert(
        grants.map((grant) => ({
          ...grant,
          created_at: knex.fn.now(),
          updated_at: knex.fn.now(),
        })),
      )
      .onConflict(["profile_id", "permission_key"])
      .merge(["custody", "updated_at"]);
  }
}

/**
 * @param { import("knex").Knex } knex
 */
export async function down(knex) {
  await knex("profile_permissions")
    .whereIn("permission_key", ["sla_policy:read", "sla_policy:manage"])
    .del();
}
