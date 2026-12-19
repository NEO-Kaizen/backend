import type { Knex } from "knex";
import type {
  EmailOperationInput,
  EmailOperationSink,
} from "../../shared/notifications/emailOperationPort.ts";
import { getConnectorConfig, insertOperation } from "./connectors.repository.ts";
import { isConfiguredConnector } from "./connectors.service.ts";
import { sealedCredentialOf } from "./credential.ts";

/**
 * Implementação da porta de e-mail pelo módulo de Conectores.
 *
 * O registro é explícito, feito pela composição (`bootstrapConnectors`), sem
 * dependência de import por efeito colateral. A gravação da Operação durável
 * acontece na transação do ato de domínio; nenhum SMTP é chamado aqui.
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

    // Inativo, não configurado ou incompleto não cria operação: evita rajada de
    // e-mails velhos no dia da ativação e operações que nunca poderiam ser enviadas.
    if (!config?.is_active || !isConfiguredConnector(config) || !sealedCredentialOf(config)) {
      return null;
    }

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
