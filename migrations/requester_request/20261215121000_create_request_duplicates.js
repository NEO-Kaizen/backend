/**
 * RF25 (issue #304) — vínculo persistido entre Solicitação duplicada e
 * Solicitação principal.
 *
 * Vínculo um-para-muitos, de um nível só: a PK em `duplicate_request_id`
 * garante no máximo uma principal por duplicada; a principal pode ter várias
 * duplicadas. Triggers impedem cadeia e mutação (não há desmarcação nesta
 * fatia). Regras em `docs/rules/duplicate-marking.md`.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function up(knex) {
  await knex.schema.createTable("request_duplicates", (table) => {
    table
      .bigInteger("duplicate_request_id")
      .primary()
      .references("request_id")
      .inTable("requests")
      .onDelete("RESTRICT");
    table
      .bigInteger("primary_request_id")
      .notNullable()
      .references("request_id")
      .inTable("requests")
      .onDelete("RESTRICT");
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table
      .integer("created_by")
      .nullable()
      .references("user_id")
      .inTable("users")
      .onDelete("SET NULL");

    table.index("primary_request_id", "idx_request_duplicates_primary");
    table.check(
      "duplicate_request_id <> primary_request_id",
      [],
      "chk_request_duplicates_not_self",
    );
  });

  await knex.raw(`
    CREATE OR REPLACE FUNCTION prevent_request_duplicate_chain()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF NEW.duplicate_request_id = NEW.primary_request_id THEN
        RAISE EXCEPTION 'request_duplicates cannot link a request to itself';
      END IF;

      IF EXISTS (
        SELECT 1
          FROM request_duplicates AS link
         WHERE link.duplicate_request_id = NEW.primary_request_id
           AND link.duplicate_request_id <> NEW.duplicate_request_id
      ) THEN
        RAISE EXCEPTION 'request_duplicates primary request is already a duplicate';
      END IF;

      IF EXISTS (
        SELECT 1
          FROM request_duplicates AS link
         WHERE link.primary_request_id = NEW.duplicate_request_id
           AND link.primary_request_id <> NEW.primary_request_id
      ) THEN
        RAISE EXCEPTION 'request_duplicates duplicate request already has duplicates';
      END IF;

      RETURN NEW;
    END;
    $$;
  `);

  await knex.raw(`
    CREATE TRIGGER trg_request_duplicates_prevent_chain
    BEFORE INSERT OR UPDATE ON request_duplicates
    FOR EACH ROW
    EXECUTE FUNCTION prevent_request_duplicate_chain();
  `);

  await knex.raw(`
    CREATE OR REPLACE FUNCTION prevent_request_duplicates_mutation()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      RAISE EXCEPTION 'request_duplicates is append-only: % is not allowed', TG_OP;
    END;
    $$;
  `);

  await knex.raw(`
    CREATE TRIGGER trg_request_duplicates_immutable
    BEFORE UPDATE OR DELETE ON request_duplicates
    FOR EACH ROW
    EXECUTE FUNCTION prevent_request_duplicates_mutation();
  `);
}

/**
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function down(knex) {
  await knex.raw(`
    DROP TRIGGER IF EXISTS trg_request_duplicates_immutable ON request_duplicates;
    DROP TRIGGER IF EXISTS trg_request_duplicates_prevent_chain ON request_duplicates;
    DROP FUNCTION IF EXISTS prevent_request_duplicates_mutation();
    DROP FUNCTION IF EXISTS prevent_request_duplicate_chain();
  `);

  await knex.schema.dropTableIfExists("request_duplicates");
}
