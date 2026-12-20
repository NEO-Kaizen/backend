import type { Knex } from "knex";
import type {
  EmailOperationInput,
  EmailOperationSink,
} from "../../shared/notifications/emailOperationPort.ts";
import {
  findRecipientEmails,
  getConnectorConfig,
  insertOperations,
} from "./connectors.repository.ts";
import { isConfiguredConnector } from "./connectors.service.ts";
import { sealedCredentialOf } from "./credential.ts";

/**
 * Implementação da porta de e-mail pelo módulo de Conectores.
 *
 * O registro é explícito, feito pela composição (`bootstrapConnectors`), sem
 * dependência de import por efeito colateral. As queries ficam no repository;
 * a gravação da Operação durável acontece na transação do ato de domínio e
 * nenhum SMTP é chamado aqui.
 */
export const emailOperationSink: EmailOperationSink = {
  name: "email",

  resolveRecipientEmails(trx: Knex.Transaction, userIds: readonly number[]) {
    return findRecipientEmails(userIds, trx);
  },

  async enqueueBatch(
    trx: Knex.Transaction,
    inputs: readonly EmailOperationInput[],
  ): Promise<string[]> {
    const config = await getConnectorConfig(trx);

    // Inativo, não configurado ou incompleto não cria operação: evita rajada de
    // e-mails velhos no dia da ativação e operações que nunca poderiam ser enviadas.
    if (!config?.is_active || !isConfiguredConnector(config) || !sealedCredentialOf(config)) {
      return [];
    }

    return insertOperations(
      trx,
      inputs.map((input) => ({
        eventType: input.eventType,
        eventKey: input.eventKey,
        dedupKey: `email:${input.dedupKey}`,
        recipientEmail: input.recipientEmail,
        recipientUserId: input.recipientUserId,
        requestId: input.requestId,
        protocol: "protocol" in input.payload ? input.payload.protocol : null,
        payload: input.payload,
      })),
    );
  },
};
