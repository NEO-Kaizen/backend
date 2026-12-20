import { registerEmailOperationSink } from "../../src/shared/notifications/emailOperationPort.ts";

/**
 * Harnesses que exercitam services fora do app precisam registrar a porta.
 * O sink de teste é explícito e não toca o banco — testes que precisam da
 * persistência real (project `db` do Conector) chamam `bootstrapConnectors()`.
 */
registerEmailOperationSink({
  name: "email-test-noop",
  async resolveRecipientEmails() {
    return new Map();
  },
  async enqueueBatch() {
    return [];
  },
});
