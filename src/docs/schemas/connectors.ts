/**
 * Schemas do contrato HTTP dos Conectores (RF31). A credencial nunca aparece
 * em resposta: no máximo a máscara `••••••••`.
 */

export const EmailConnectorState = {
  type: "string",
  enum: ["inactive", "active", "error", "invalid"],
  example: "active",
  description: "Estado derivado: inativo, operacional, erro transitório ou credencial inválida.",
};

export const EmailConnectorConfig = {
  type: "object",
  additionalProperties: false,
  required: [
    "connectorId",
    "kind",
    "provider",
    "host",
    "port",
    "senderEmail",
    "senderName",
    "hasCredential",
    "credentialMask",
    "isActive",
    "state",
    "lastSyncAt",
    "lastError",
    "hasTested",
    "lastTestAt",
    "lastTestResult",
  ],
  properties: {
    connectorId: {
      type: "string",
      format: "uuid",
      nullable: true,
      description: "Nulo enquanto o Conector nunca foi configurado.",
      example: "f0000000-0000-4000-8000-000000000001",
    },
    kind: { type: "string", enum: ["email"], example: "email" },
    provider: { type: "string", enum: ["smtp"], example: "smtp" },
    host: { type: "string", nullable: true, example: "smtp.gmail.com" },
    port: { type: "integer", nullable: true, example: 587 },
    senderEmail: {
      type: "string",
      nullable: true,
      maxLength: 254,
      example: "maat@example.com",
    },
    senderName: { type: "string", nullable: true, example: "MAAT" },
    hasCredential: { type: "boolean", example: true },
    credentialMask: {
      type: "string",
      nullable: true,
      description: "Máscara da credencial; nunca o valor em claro.",
      example: "••••••••",
    },
    isActive: { type: "boolean", example: true },
    state: { $ref: "#/components/schemas/EmailConnectorState" },
    lastSyncAt: { type: "string", format: "date-time", nullable: true, example: null },
    lastError: {
      type: "string",
      nullable: true,
      description: "Último erro sanitizado; nunca contém segredo.",
      example: null,
    },
    hasTested: {
      type: "boolean",
      description: "Se já houve ao menos um envio de teste real.",
      example: false,
    },
    lastTestAt: { type: "string", format: "date-time", nullable: true, example: null },
    lastTestResult: {
      type: "string",
      enum: ["success", "failure"],
      nullable: true,
      description: "Resultado do último teste real; a falha também registra o erro sanitizado.",
      example: null,
    },
  },
};

export const UpdateEmailConfigBody = {
  type: "object",
  additionalProperties: false,
  description:
    "Configuração global do Conector. Campos ausentes mantêm o valor atual. " +
    "Enviar `credential` vazia/ausente mantém a credencial; um valor novo substitui a atual (write-only).",
  properties: {
    provider: { type: "string", enum: ["smtp"], example: "smtp" },
    host: {
      type: "string",
      minLength: 1,
      maxLength: 255,
      nullable: true,
      example: "smtp.gmail.com",
    },
    port: { type: "integer", minimum: 1, maximum: 65535, nullable: true, example: 587 },
    senderEmail: {
      type: "string",
      format: "email",
      nullable: true,
      maxLength: 254,
      example: "maat@example.com",
    },
    senderName: { type: "string", minLength: 1, maxLength: 120, nullable: true, example: "MAAT" },
    isActive: { type: "boolean", example: true },
    credential: {
      type: "string",
      maxLength: 1024,
      nullable: true,
      description: "Senha/app password do SMTP. Nunca é devolvida na leitura.",
      example: "senha-de-app",
    },
  },
};

export const TestEmailBody = {
  type: "object",
  additionalProperties: false,
  required: ["to"],
  properties: {
    to: { type: "string", format: "email", maxLength: 254, example: "admin@example.com" },
  },
};

export const TestEmailResponse = {
  type: "object",
  additionalProperties: false,
  required: ["sent", "provider"],
  properties: {
    sent: { type: "boolean", example: true },
    provider: { type: "string", example: "smtp" },
  },
};

export const PendingEmailOperation = {
  type: "object",
  additionalProperties: false,
  required: [
    "operationId",
    "eventType",
    "protocol",
    "recipientEmail",
    "status",
    "attempts",
    "nextAttemptAt",
    "lastError",
    "createdAt",
  ],
  properties: {
    operationId: {
      type: "string",
      format: "uuid",
      example: "f0000000-0000-4000-8000-000000000001",
    },
    eventType: { type: "string", example: "status_changed" },
    protocol: { type: "string", nullable: true, example: "MAAT-8K3P-9X2M" },
    recipientEmail: { type: "string", example: "solicitante@example.com" },
    status: {
      type: "string",
      enum: ["pending", "in_flight", "failed_transient", "failed_permanent", "exhausted"],
      example: "exhausted",
    },
    attempts: { type: "integer", example: 4 },
    nextAttemptAt: { type: "string", format: "date-time", nullable: true, example: null },
    lastError: {
      type: "string",
      nullable: true,
      description: "Erro sanitizado, sem segredo nem dado pessoal além do destinatário.",
      example: "Provedor recusou o comando (535).",
    },
    createdAt: { type: "string", format: "date-time", example: "2026-12-18T12:15:00.000Z" },
  },
};

export const PendingEmailOperationsResponse = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      items: { $ref: "#/components/schemas/PendingEmailOperation" },
    },
  },
};

export const ReprocessEmailBody = {
  type: "object",
  additionalProperties: false,
  description:
    "Sem `operationId`, reprocessa todas as operações reprocessáveis (`failed_transient`, `exhausted`, `failed_permanent`).",
  properties: {
    operationId: {
      type: "string",
      format: "uuid",
      example: "f0000000-0000-4000-8000-000000000001",
    },
  },
};

export const ReprocessEmailResponse = {
  type: "object",
  additionalProperties: false,
  required: ["reprocessed"],
  properties: {
    reprocessed: { type: "integer", example: 3 },
  },
};
