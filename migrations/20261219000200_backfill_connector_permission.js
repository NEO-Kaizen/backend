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
  // Espelha a seed 014: Admin Root é identificado por `is_root`; o
  // Administrador base é a linha não-root de menor `profile_id` com nome
  // normalizado, escolhida ANTES de filtrar `is_active` — exatamente como a
  // seed faz (o índice de nome é parcial por `is_active`). Um homônimo
  // customizado ativo não recebe a concessão no lugar do base.
  const rootProfiles = await knex("profiles")
    .select("profile_id", "name", "is_root", "is_active")
    .where("is_root", true);
  const baseAdmin = await knex("profiles")
    .select("profile_id", "name", "is_root", "is_active")
    .where("is_root", false)
    .whereRaw("lower(name) = 'administrador'")
    .orderBy("profile_id", "asc")
    .first();
  const profiles = [...rootProfiles, ...(baseAdmin?.is_active ? [baseAdmin] : [])];

  await knex.schema.createTable("connector_permission_backfill", (table) => {
    table
      .integer("profile_id")
      .primary()
      .references("profile_id")
      .inTable("profiles")
      .onDelete("CASCADE");
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
  if (profiles.length === 0) return;

  const inserted = await knex("profile_permissions")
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
    .ignore()
    .returning("profile_id");

  if (inserted.length > 0) {
    await knex("connector_permission_backfill").insert(
      inserted.map((row) => ({ profile_id: row.profile_id })),
    );
  }
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  // Reverte somente grants inseridos por este backfill; nunca apaga grants
  // preexistentes ou de perfis criados/alterados após o `up`.
  if (!(await knex.schema.hasTable("connector_permission_backfill"))) return;
  const rows = await knex("connector_permission_backfill").select("profile_id");
  const profileIds = rows.map((row) => row.profile_id);
  if (profileIds.length > 0) {
    await knex("profile_permissions")
      .where({ permission_key: PERMISSION_KEY })
      .whereIn("profile_id", profileIds)
      .del();
  }
  await knex.schema.dropTable("connector_permission_backfill");
}
