/**
 * Anexos da Mensagem da Conversa (RF21, issue #249).
 *
 * `attachments` passa a ter três origens mutuamente exclusivas: solicitação
 * (`request_id` apenas), Pendência (`pending_item_id`) e Mensagem da Conversa
 * (`conversation_message_id`). O vínculo com a solicitação continua em
 * `request_id`, inclusive para os anexos da Conversa, para a contagem global e
 * para a autorização por protocolo.
 *
 * `removed_at` marca o anexo substituído/removido: a linha e os bytes
 * permanecem no armazenamento privado para a Auditoria (#262), mas o anexo
 * deixa de ser listado, baixado pela Conversa e contado no limite global.
 *
 * O CHECK de `content_type` cobre a allowlist da Conversa; solicitação e
 * Pendência continuam limitadas a 10MB pela aplicação, enquanto o CHECK do
 * banco passa a aceitar até 30MB para imagem da Conversa.
 *
 * O CHECK de conteúdo da Mensagem passa a aceitar texto vazio: uma Mensagem
 * pode ser só anexo. A aplicação garante que texto vazio exige anexo.
 *
 * Rollback fail-closed: as linhas da feature não são apagadas automaticamente.
 * Sem dados da Conversa, o `down` restaura as constraints antigas; com anexos
 * de Mensagem ou Mensagens só-anexo, ele recusa e orienta exportar/remover os
 * dados antes. Os bytes em `ATTACHMENT_DIR` e a Auditoria nunca são tocados
 * (ADR 0008).
 *
 * @param {import("knex").Knex} knex
 */
const MEGABYTE = 1024 * 1024;
const MAX_CONVERSATION_IMAGE_BYTES = 30 * MEGABYTE;
const LEGACY_ATTACHMENT_BYTES = 10 * MEGABYTE;

export async function up(knex) {
  await knex.schema.alterTable("attachments", (table) => {
    table
      .bigInteger("conversation_message_id")
      .nullable()
      .references("message_id")
      .inTable("conversation_messages")
      .onDelete("CASCADE");
    table.timestamp("removed_at", { useTz: true });
  });

  await knex.raw(
    'CREATE INDEX "idx_attachments_conversation_message" ON "attachments" ("conversation_message_id")',
  );

  await knex.raw(
    'ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "ck_attachments_single_origin"',
  );
  await knex.raw(`
    ALTER TABLE "attachments"
      ADD CONSTRAINT "ck_attachments_single_origin"
      CHECK (NOT ("pending_item_id" IS NOT NULL AND "conversation_message_id" IS NOT NULL))
  `);

  await knex.raw(
    'ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "ck_attachments_content_type"',
  );
  await knex.raw(`
    ALTER TABLE "attachments"
      ADD CONSTRAINT "ck_attachments_content_type"
      CHECK ("content_type" IN (
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.oasis.opendocument.text',
        'application/rtf',
        'text/rtf',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/csv',
        'application/csv',
        'application/vnd.oasis.opendocument.spreadsheet',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'image/png',
        'image/jpeg',
        'image/webp',
        'image/gif'
      ))
  `);

  await knex.raw('ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "ck_attachments_size_bytes"');
  await knex.raw(`
    ALTER TABLE "attachments"
      ADD CONSTRAINT "ck_attachments_size_bytes"
      CHECK ("size_bytes" > 0 AND "size_bytes" <= ${MAX_CONVERSATION_IMAGE_BYTES})
  `);

  await knex.raw(
    'ALTER TABLE "conversation_messages" DROP CONSTRAINT IF EXISTS "ck_conversation_messages_content"',
  );
  await knex.raw(`
    ALTER TABLE "conversation_messages"
      ADD CONSTRAINT "ck_conversation_messages_content"
      CHECK (char_length(btrim("content")) <= 2000)
  `);
}

/**
 * Rollback fail-closed, alinhado ao ADR 0008: as linhas da feature não são
 * apagadas automaticamente. Se existir anexo de Mensagem ou Mensagem só-anexo,
 * o `down` recusa e orienta exportar/remover os dados antes; os bytes em
 * `ATTACHMENT_DIR` e a Auditoria nunca são tocados.
 *
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  const attachmentRows = await knex("attachments")
    .whereNotNull("conversation_message_id")
    .count("* as total");
  const emptyMessageRows = await knex("conversation_messages")
    .whereRaw("btrim(content) = ''")
    .count("* as total");
  const attachmentTotal = Number(attachmentRows[0]?.total ?? 0);
  const emptyMessageTotal = Number(emptyMessageRows[0]?.total ?? 0);

  if (attachmentTotal > 0 || emptyMessageTotal > 0) {
    throw new Error(
      "Não é possível reverter a migration de anexos da Conversa com dados da feature: " +
        `${attachmentTotal} anexo(s) de Mensagem e ${emptyMessageTotal} Mensagem(ns) só-anexo. ` +
        "Exporte/remova esses dados antes do rollback; os bytes e a Auditoria não são apagados (ADR 0008).",
    );
  }

  await knex.raw(
    'ALTER TABLE "conversation_messages" DROP CONSTRAINT IF EXISTS "ck_conversation_messages_content"',
  );
  await knex.raw(`
    ALTER TABLE "conversation_messages"
      ADD CONSTRAINT "ck_conversation_messages_content"
      CHECK (char_length(btrim("content")) BETWEEN 1 AND 2000)
  `);

  await knex.raw(
    'ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "ck_attachments_single_origin"',
  );
  await knex.raw(
    'ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "ck_attachments_content_type"',
  );
  await knex.raw('ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "ck_attachments_size_bytes"');

  await knex.raw(`
    ALTER TABLE "attachments"
      ADD CONSTRAINT "ck_attachments_content_type"
      CHECK ("content_type" IN (
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'image/png',
        'image/jpeg'
      ))
  `);
  await knex.raw(`
    ALTER TABLE "attachments"
      ADD CONSTRAINT "ck_attachments_size_bytes"
      CHECK ("size_bytes" > 0 AND "size_bytes" <= ${LEGACY_ATTACHMENT_BYTES})
  `);

  await knex.raw('DROP INDEX IF EXISTS "idx_attachments_conversation_message"');
  await knex.raw(
    'ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "attachments_conversation_message_id_foreign"',
  );
  await knex.schema.alterTable("attachments", (table) => {
    table.dropColumn("conversation_message_id");
    table.dropColumn("removed_at");
  });
}
