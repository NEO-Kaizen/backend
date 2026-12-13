import { recordAudit } from "../../src/shared/audit/auditLogger.ts";

/**
 * Conversa de demonstração (issue #253).
 *
 * Deixa a solicitação 1 com histórico para o acompanhamento público e para o
 * teste manual do anônimo. Idempotente: só cria quando a Conversa está vazia.
 */
export async function seed(knex) {
  const request = await knex("requests")
    .join("request_conversations as conversation", "conversation.request_id", "requests.request_id")
    .leftJoin(
      "details_professional as triage_professional",
      "triage_professional.professional_id",
      "requests.professional_id",
    )
    .leftJoin("users as triage_user", "triage_user.user_id", "triage_professional.user_id")
    .where("requests.request_id", 1)
    .first({
      conversation_id: "conversation.conversation_id",
      responsible_user_id: "triage_user.user_id",
      protocol: "requests.protocol",
    });

  if (!request) {
    throw new Error("Solicitação 1 do seed 006 não encontrada.");
  }

  if (request.responsible_user_id === null) {
    throw new Error("Responsável da triagem da solicitação 1 não encontrado.");
  }

  const content =
    "Olá! Recebemos sua solicitação e vamos acompanhar o andamento por aqui. " +
    "Use este espaço para complementar as informações.";

  const seedMessage = await knex("conversation_messages")
    .where({ conversation_id: request.conversation_id, content })
    .first("message_id");

  // Backfill: bancos semeados antes da Auditoria no seed recebem o evento sem
  // duplicar a Mensagem nem o evento em execuções seguintes.
  if (seedMessage) {
    await ensureAudit(knex, request, String(seedMessage.message_id), content);
    return;
  }

  const existing = await knex("conversation_messages")
    .where({ conversation_id: request.conversation_id })
    .count("* as total");
  if (Number(existing[0]?.total ?? 0) > 0) return;

  await knex.transaction(async (trx) => {
    const [message] = await trx("conversation_messages")
      .insert({
        conversation_id: request.conversation_id,
        author_user_id: request.responsible_user_id,
        author_kind: "responsible",
        content,
        created_at: "2026-12-04 10:00:00",
      })
      .returning("message_id");

    await ensureAudit(trx, request, String(message.message_id), content);
  });
}

async function ensureAudit(source, request, messageId, content) {
  const existingAudit = await source("audit_history")
    .where({
      entity_type: "conversation_message",
      entity_id: messageId,
      action_type: "conversation_message.create",
    })
    .first("audit_id");
  if (existingAudit) return;

  await recordAudit(source, {
    entityType: "conversation_message",
    entityId: messageId,
    actionType: "conversation_message.create",
    userId: request.responsible_user_id,
    previousValue: null,
    newValue: JSON.stringify({
      messageId,
      author: { id: String(request.responsible_user_id), kind: "responsible" },
      text: content,
      attachments: [],
      references: [],
    }),
    note: "Mensagem da Conversa criada (seed)",
    changeOrigin: "internal",
  });
}
