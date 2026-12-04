/**
 * Backfill de permissões da Conversa (RF21, issue #246).
 *
 * Insere os grants `conversation:read` e `conversation:write` nos perfis base
 * já semeados, seguindo a matriz de `src/shared/catalog/baseProfiles.ts`:
 *
 * - Analista: conversation:read (assigned) + conversation:write (assigned)
 * - Visualizador: conversation:read (all)
 * - Administrador: conversation:read (all) + conversation:write (all)
 * - Admin Root: conversation:read (all) + conversation:write (all)
 *
 * Idempotente: upsert por (profile_id, permission_key); não altera `is_active`
 * nem remove concessões fora desta matriz.
 *
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  // Admin Root é identificado pela marca is_root, nunca pelo nome (o nome é
  // editável — docs/rbac.md §4.2 e seed 014).
  const rootProfile = await knex("profiles")
    .select("profile_id")
    .where("is_root", true)
    .first();

  // Demais perfis base por nome (mesmo critério da seed 014).
  const baseProfiles = await knex("profiles")
    .select("profile_id", "name")
    .whereIn("name", ["Analista", "Visualizador", "Administrador"]);

  const profileIdByName = new Map(baseProfiles.map((p) => [p.name, p.profile_id]));

  const grants = [];

  const analistaId = profileIdByName.get("Analista");
  if (analistaId) {
    grants.push(
      { profile_id: analistaId, permission_key: "conversation:read", custody: "assigned" },
      { profile_id: analistaId, permission_key: "conversation:write", custody: "assigned" },
    );
  }

  const visualizadorId = profileIdByName.get("Visualizador");
  if (visualizadorId) {
    grants.push({
      profile_id: visualizadorId,
      permission_key: "conversation:read",
      custody: "all",
    });
  }

  const adminId = profileIdByName.get("Administrador");
  if (adminId) {
    grants.push(
      { profile_id: adminId, permission_key: "conversation:read", custody: "all" },
      { profile_id: adminId, permission_key: "conversation:write", custody: "all" },
    );
  }

  if (rootProfile) {
    grants.push(
      { profile_id: rootProfile.profile_id, permission_key: "conversation:read", custody: "all" },
      { profile_id: rootProfile.profile_id, permission_key: "conversation:write", custody: "all" },
    );
  }

  if (grants.length > 0) {
    await knex("profile_permissions")
      .insert(grants.map((g) => ({ ...g, created_at: knex.fn.now(), updated_at: knex.fn.now() })))
      .onConflict(["profile_id", "permission_key"])
      .merge(["custody", "updated_at"]);
  }
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex("profile_permissions")
    .whereIn("permission_key", ["conversation:read", "conversation:write"])
    .del();
}
