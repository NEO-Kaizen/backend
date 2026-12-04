/**
 * Conversa da solicitação (RF21, issue #246).
 *
 * Uma Conversa por solicitação, nascida bloqueada e vazia. O histórico guarda
 * as Mensagens; a liberação/bloqueio da resposta fica no cabeçalho da Conversa.
 * A Conversa é criada pelo banco para toda solicitação — inclusive as que já
 * existiam antes desta migration — para manter a relação 1:1.
 *
 * O catálogo de auditoria do #262 entra junto: `conversation` e
 * `conversation_message` precisam existir no CHECK de `audit_history` para que
 * a criação da Mensagem seja registrada na mesma transação.
 *
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  await knex.schema.createTable(
    "request_conversations",
    { ifNotExists: true },
    (table) => {
      table.bigIncrements("conversation_id");
      table
        .bigInteger("request_id")
        .notNullable()
        .references("request_id")
        .inTable("requests")
        .onDelete("CASCADE");
      table.boolean("response_locked").notNullable().defaultTo(true);
      table.timestamp("response_unlocked_at", { useTz: true });
      table
        .integer("response_unlocked_by_user_id")
        .references("user_id")
        .inTable("users")
        .onDelete("SET NULL");
      table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
      table.timestamp("updated_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());

      table.unique(["request_id"], { indexName: "uk_request_conversations_request" });
    }
  );

  await knex.schema.createTable(
    "conversation_messages",
    { ifNotExists: true },
    (table) => {
      table.bigIncrements("message_id");
      table
        .bigInteger("conversation_id")
        .notNullable()
        .references("conversation_id")
        .inTable("request_conversations")
        .onDelete("CASCADE");
      table
        .integer("author_user_id")
        .notNullable()
        .references("user_id")
        .inTable("users")
        .onDelete("RESTRICT");
      table.text("content").notNullable();
      table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());

      table.index(["conversation_id", "message_id"], "idx_conversation_messages_history");
    }
  );

  // Cria o enum de forma idempotente: o Knex não suporta CREATE TYPE IF NOT EXISTS,
  // então usamos um bloco DO para evitar falha quando a migration é reexecutada.
  await knex.raw(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'conversation_message_author_kind') THEN
        CREATE TYPE "conversation_message_author_kind" AS ENUM ('responsible', 'requester');
      END IF;
    END $$;
  `);

  // Adiciona a coluna author_kind de forma idempotente (a tabela pode já existir
  // de uma execução anterior que falhou antes desta coluna).
  await knex.raw(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'conversation_messages' AND column_name = 'author_kind'
      ) THEN
        ALTER TABLE conversation_messages
          ADD COLUMN author_kind "conversation_message_author_kind" NOT NULL;
      END IF;
    END $$;
  `);

  // Adiciona a constraint de conteúdo de forma idempotente.
  await knex.raw(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'ck_conversation_messages_content'
      ) THEN
        ALTER TABLE conversation_messages
          ADD CONSTRAINT ck_conversation_messages_content
          CHECK (char_length(btrim(content)) BETWEEN 1 AND 2000);
      END IF;
    END $$;
  `);

  // Conversas das solicitações anteriores a esta migration.
  await knex.raw(`
    INSERT INTO request_conversations (request_id)
    SELECT request_id FROM requests
    ON CONFLICT (request_id) DO NOTHING
  `);

  // Toda solicitação nova nasce com a Conversa bloqueada.
  await knex.raw(`
    CREATE OR REPLACE FUNCTION create_request_conversation()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      INSERT INTO request_conversations (request_id)
      VALUES (NEW.request_id)
      ON CONFLICT (request_id) DO NOTHING;
      RETURN NEW;
    END;
    $$
  `);
  await knex.raw(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgname = 'trg_requests_create_conversation'
      ) THEN
        CREATE TRIGGER trg_requests_create_conversation
        AFTER INSERT ON requests
        FOR EACH ROW
        EXECUTE FUNCTION create_request_conversation();
      END IF;
    END $$;
  `);

  await knex.raw('ALTER TABLE "audit_history" DROP CONSTRAINT "chk_audit_history_entity_type"');
  await knex.raw(`
    ALTER TABLE "audit_history"
      ADD CONSTRAINT "chk_audit_history_entity_type"
      CHECK ("entity_type" IN (
        'user', 'prioritization', 'settings', 'request', 'mapping',
        'pending_item', 'queue', 'reports', 'profile',
        'conversation', 'conversation_message'
      ))
  `);
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  const rows = await knex("audit_history")
    .whereIn("entity_type", ["conversation", "conversation_message"])
    .count("* as total");
  const total = Number(rows[0]?.total ?? 0);

  if (total > 0) {
    throw new Error(
      "Não é possível remover as entidades de auditoria da Conversa que já possuem eventos. " +
        "Reverta ou remova esses eventos antes de desfazer esta migration.",
    );
  }

  // Remove os grants de conversation:read/write gravados pela seed 014, de modo
  // que o rollback do código não quebre buildEffectivePermissions ao encontrar
  // chaves fora do catálogo antigo. Idempotente: ignora linhas ausentes.
  await knex("profile_permissions")
    .whereIn("permission_key", ["conversation:read", "conversation:write"])
    .del();

  await knex.raw("DROP TRIGGER IF EXISTS trg_requests_create_conversation ON requests");
  await knex.raw("DROP FUNCTION IF EXISTS create_request_conversation()");
  await knex.schema.dropTable("conversation_messages");
  await knex.schema.dropTable("request_conversations");

  // Remove o tipo enum de conversação (órfão após dropar as tabelas).
  await knex.raw(`
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'conversation_message_author_kind') THEN
        DROP TYPE "conversation_message_author_kind";
      END IF;
    END $$;
  `);

  await knex.raw('ALTER TABLE "audit_history" DROP CONSTRAINT "chk_audit_history_entity_type"');
  await knex.raw(`
    ALTER TABLE "audit_history"
      ADD CONSTRAINT "chk_audit_history_entity_type"
      CHECK ("entity_type" IN (
        'user', 'prioritization', 'settings', 'request', 'mapping',
        'pending_item', 'queue', 'reports', 'profile'
      ))
  `);
}
