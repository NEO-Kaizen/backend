/**
 * Conversa de demonstração (issue #253).
 *
 * Deixa a solicitação 1 com histórico para o acompanhamento público e para o
 * teste manual do anonimo. Idempotente: só cria quando a Conversa está vazia.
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

  const existing = await knex("conversation_messages")
    .where({ conversation_id: request.conversation_id })
    .count("* as total");
  if (Number(existing[0]?.total ?? 0) > 0) return;

  await knex("conversation_messages").insert([
    {
      conversation_id: request.conversation_id,
      author_user_id: request.responsible_user_id,
      author_kind: "responsible",
      content:
        "Olá! Recebemos sua solicitação e vamos acompanhar o andamento por aqui. " +
        "Use este espaço para complementar as informações.",
      created_at: "2026-12-04 10:00:00",
    },
  ]);
}
