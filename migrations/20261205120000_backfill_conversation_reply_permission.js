/**
 * Backfill de `conversation:reply` (RF21, issue #247).
 *
 * Todo perfil base recebe a chave de posse fixa em `own`, como no catálogo
 * (`src/shared/catalog/baseProfiles.ts`): qualquer usuário autenticado é também
 * um Solicitante e responde na própria Conversa quando a resposta está liberada.
 *
 * Idempotente: upsert por (profile_id, permission_key); não altera `is_active`
 * nem remove concessões fora desta matriz.
 *
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  // Admin Root é identificado pela marca is_root, nunca pelo nome (docs/rbac.md
  // §4.2 e seed 014).
  const rootProfile = await knex("profiles").select("profile_id").where("is_root", true).first();

  const baseProfiles = await knex("profiles")
    .select("profile_id", "name")
    .whereIn("name", ["Solicitante", "Analista", "Visualizador", "Administrador"]);

  const grants = baseProfiles.map((profile) => ({
    profile_id: profile.profile_id,
    permission_key: "conversation:reply",
    custody: "own",
  }));

  if (rootProfile) {
    grants.push({
      profile_id: rootProfile.profile_id,
      permission_key: "conversation:reply",
      custody: "own",
    });
  }

  if (grants.length > 0) {
    await knex("profile_permissions")
      .insert(
        grants.map((grant) => ({ ...grant, created_at: knex.fn.now(), updated_at: knex.fn.now() })),
      )
      .onConflict(["profile_id", "permission_key"])
      .merge(["custody", "updated_at"]);
  }
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex("profile_permissions").whereIn("permission_key", ["conversation:reply"]).del();
}
