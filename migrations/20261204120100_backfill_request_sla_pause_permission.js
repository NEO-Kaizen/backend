/**
 * Backfill da chave `request:sla_pause` nos perfis base já semeados
 * (issue #264, RF14). A seed deriva de `BASE_PROFILES`, mas bancos existentes
 * não rodam seed em deploy — esta migration garante a concessão sem sobrescrever
 * customizações já feitas na composição.
 *
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  const rootProfile = await knex("profiles").where("is_root", true).first("profile_id");

  const namedProfiles = await knex("profiles")
    .where("is_root", false)
    .whereIn(knex.raw("lower(name)"), ["analista", "administrador"])
    .select("profile_id", "name");

  const grants = [];

  for (const profile of namedProfiles) {
    const name = String(profile.name).toLowerCase();
    if (name === "analista") {
      grants.push({
        profile_id: profile.profile_id,
        permission_key: "request:sla_pause",
        custody: "assigned",
      });
    }
    if (name === "administrador") {
      grants.push({
        profile_id: profile.profile_id,
        permission_key: "request:sla_pause",
        custody: "all",
      });
    }
  }

  if (rootProfile) {
    grants.push({
      profile_id: rootProfile.profile_id,
      permission_key: "request:sla_pause",
      custody: "all",
    });
  }

  if (grants.length > 0) {
    await knex("profile_permissions")
      .insert(grants)
      .onConflict(["profile_id", "permission_key"])
      .ignore();
  }
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex("profile_permissions").where("permission_key", "request:sla_pause").del();
}
