/** Posição de sincronização por usuário e visão. Sem cópia dos resultados PER. */
export async function up(knex) {
  await knex.schema.createTable("sla_publication_state", (t) => {
    t.bigInteger("user_id").notNullable().references("users.user_id").onDelete("CASCADE");
    t.text("view_hash").notNullable();
    t.jsonb("progress").notNullable();
    t.primary(["user_id", "view_hash"]);
  });
}
export async function down(knex) {
  await knex.schema.dropTable("sla_publication_state");
}
