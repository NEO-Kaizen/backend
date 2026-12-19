import type { Knex } from "knex";
import {
  registerEmailOperationSink,
  type EmailOperationSink,
  type EmailOperationInput,
} from "../../shared/notifications/emailOperationPort.ts";
import {
  CONNECTOR_KIND_EMAIL,
  getConnectorConfig,
  insertOperation,
} from "./connectors.repository.ts";

/**
 * Implementação da porta de e-mail pelo módulo de Conectores. Registrada na
 * importação: o bootstrap importa o executor, que importa este módulo. A gravação
 * da Operação durável acontece na transação do ato de domínio; nenhum envio SMTP
 * acontece aqui.
 */
export const emailOperationSink: EmailOperationSink = {
  name: "email",

  async resolveRecipientEmail(trx: Knex.Transaction, userId: number): Promise<string | null> {
    const row = await trx("users")
      .where({ user_id: userId })
      .first<{ email: string | null }>("email");
    return row?.email ?? null;
  },

  async enqueue(trx: Knex.Transaction, input: EmailOperationInput): Promise<string | null> {
    const config = await getConnectorConfig(trx);

    // Conector inativo/não configurado não cria operação: evita rajada de e-mails
    // antigos no dia da ativação (épico RF31).
    if (!config?.is_active) return null;

    return insertOperation(trx, {
      eventType: input.eventType,
      eventKey: input.eventKey,
      dedupKey: `email:${input.dedupKey}`,
      recipientEmail: input.recipientEmail,
      recipientUserId: input.recipientUserId,
      requestId: input.requestId,
      protocol: "protocol" in input.payload ? input.payload.protocol : null,
      payload: input.payload,
    });
  },
};

registerEmailOperationSink(emailOperationSink);

export { CONNECTOR_KIND_EMAIL };
