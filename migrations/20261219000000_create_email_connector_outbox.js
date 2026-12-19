/**
 * RF31 (issue #357) — fundação do Conector de e-mail.
 *
 * `connector_configs`: instância global única por finalidade (`kind = email`).
 * A credencial é guardada cifrada (AES-256-GCM, ADR 0020); a chave-mestra só
 * existe no ambiente. Nenhuma coluna guarda o valor em claro.
 *
 * `external_operations`: Operação durável. A operação nasce na MESMA transação
 * do ato de domínio (seam `emitNotification`); a chamada ao provedor acontece
 * depois do commit, no executor em processo (ADR 0019).
 *
 * `delivery_attempts`: registro operacional sanitizado de tentativas/resultados,
 * separado da Auditoria e da trilha da Solicitação.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */

const OPERATION_STATUSES = [
  "pending",
  "in_flight",
  "sent",
  "failed_transient",
  "failed_permanent",
  "exhausted",
];

export async function up(knex) {
  await knex.schema.createTable("connector_configs", (table) => {
    table.uuid("connector_id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    table.string("kind", 20).notNullable();
    table.string("provider", 40).notNullable().defaultTo("smtp");
    table.string("host", 255);
    table.integer("port");
    table.string("sender_email", 320);
    table.string("sender_name", 120);
    table.text("credential_ciphertext");
    table.text("credential_iv");
    table.text("credential_tag");
    table.boolean("is_active").notNullable().defaultTo(false);
    table.timestamp("last_sync_at", { useTz: true });
    table.text("last_error");
    table.integer("updated_by").references("user_id").inTable("users").onDelete("SET NULL");
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp("updated_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.unique(["kind"], { indexName: "uk_connector_configs_kind" });
    table.check("\"kind\" = 'email'", [], "ck_connector_configs_kind");
    table.check('"port" is null or ("port" between 1 and 65535)', [], "ck_connector_configs_port");
  });

  await knex.schema.createTable("external_operations", (table) => {
    table.uuid("operation_id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    table.string("connector_kind", 20).notNullable().defaultTo("email");
    table.string("event_type", 60).notNullable();
    table.string("event_key", 120).notNullable();
    table.string("dedup_key", 500).notNullable();
    table.string("recipient_email", 320).notNullable();
    table.integer("recipient_user_id").references("user_id").inTable("users").onDelete("SET NULL");
    table.string("request_id", 32);
    table.string("protocol", 25);
    table.jsonb("payload").notNullable().defaultTo("{}");
    table.string("status", 24).notNullable().defaultTo("pending");
    table.integer("attempts").notNullable().defaultTo(0);
    table.timestamp("next_attempt_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.text("last_error");
    table.string("provider_message_id", 255);
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp("updated_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp("completed_at", { useTz: true });

    table.unique(["dedup_key"], { indexName: "uk_external_operations_dedup_key" });
    table.index(["status", "next_attempt_at"], "idx_external_operations_due");
    table.index(["connector_kind", "created_at"], "idx_external_operations_connector_created");
    table.check(
      `"status" in (${OPERATION_STATUSES.map((status) => `'${status}'`).join(", ")})`,
      [],
      "ck_external_operations_status",
    );
  });

  await knex.schema.createTable("delivery_attempts", (table) => {
    table.uuid("attempt_id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    table
      .uuid("operation_id")
      .notNullable()
      .references("operation_id")
      .inTable("external_operations")
      .onDelete("CASCADE");
    table.integer("attempt_number").notNullable();
    table.string("status", 24).notNullable();
    table.text("error_sanitized");
    table.string("provider_message_id", 255);
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.unique(["operation_id", "attempt_number"], {
      indexName: "uk_delivery_attempts_operation_number",
    });
    table.check(
      `"status" in ('sent', 'transient_failure', 'permanent_failure')`,
      [],
      "ck_delivery_attempts_status",
    );
  });
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists("delivery_attempts");
  await knex.schema.dropTableIfExists("external_operations");
  await knex.schema.dropTableIfExists("connector_configs");
}
