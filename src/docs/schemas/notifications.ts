import { NOTIFICATION_EVENT_TYPES } from "../../shared/notifications/notificationEvents.ts";

export const NotificationStatusChangedPayload = {
  type: "object",
  additionalProperties: false,
  description:
    "Payload reduzido à Allowlist do Evento de mudança de Status. Nunca contém mensagem técnica, scores, notas internas ou campos de triagem.",
  required: ["type", "protocol", "title", "newStatus"],
  properties: {
    type: { type: "string", enum: ["status_changed"], example: "status_changed" },
    protocol: { type: "string", maxLength: 25, example: "MAAT-8K3P-9X2M" },
    title: { type: "string", maxLength: 150, example: "Automatizar conciliação bancária" },
    newStatus: { type: "string", maxLength: 100, example: "Aguardando mapeamento" },
  },
};

export const NotificationPendingItemRespondedPayload = {
  type: "object",
  additionalProperties: false,
  description:
    "Payload do Evento de Pendência respondida com Responsável designado. Aponta para a solicitação sem expor dados internos.",
  required: ["type", "protocol", "title"],
  properties: {
    type: {
      type: "string",
      enum: ["pending_item_responded"],
      example: "pending_item_responded",
    },
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    title: { type: "string", example: "Automatizar conciliação bancária" },
  },
};

export const NotificationPendingItemRespondedUnassignedPayload = {
  type: "object",
  additionalProperties: false,
  description:
    "Payload do Evento de Pendência respondida sem Responsável designado; inclui o aviso explícito para os Administradores ativos.",
  required: ["type", "protocol", "title", "notice"],
  properties: {
    type: {
      type: "string",
      enum: ["pending_item_responded_unassigned"],
      example: "pending_item_responded_unassigned",
    },
    protocol: { type: "string", example: "MAAT-2R7Q-4M1C" },
    title: { type: "string", example: "Analisar inadimplência por região" },
    notice: {
      type: "string",
      enum: ["Sem responsável designado"],
      example: "Sem responsável designado",
    },
  },
};

export const NotificationResponsibleAssignedPayload = {
  type: "object",
  additionalProperties: false,
  description:
    "Payload do Evento de Designação de Responsável: categoria e Status atual da solicitação no momento da designação. Aponta para a solicitação sem expor dados internos.",
  required: ["type", "protocol", "title", "category", "status"],
  properties: {
    type: {
      type: "string",
      enum: ["responsible_assigned"],
      example: "responsible_assigned",
    },
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    title: { type: "string", example: "Automatizar conciliação bancária" },
    category: { type: "string", example: "Automação" },
    status: { type: "string", example: "Aguardando mapeamento" },
  },
};

export const NotificationMappingScheduledPayload = {
  type: "object",
  additionalProperties: false,
  description: "Payload do Evento de Agendamento do Mapeamento: data/hora do Agendamento.",
  required: ["type", "protocol", "title", "scheduledAt"],
  properties: {
    type: { type: "string", enum: ["mapping_scheduled"], example: "mapping_scheduled" },
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    title: { type: "string", example: "Automatizar conciliação bancária" },
    scheduledAt: {
      type: "string",
      format: "date-time",
      description: "Data/hora do Agendamento (ISO-8601 UTC).",
      example: "2026-08-15T14:00:00Z",
    },
  },
};

export const NotificationPendingItemLifecyclePayload = {
  type: "object",
  additionalProperties: false,
  description:
    "Payload dos Eventos de criação, reabertura e validação de Pendência: tipo, protocolo e título.",
  required: ["type", "protocol", "title"],
  properties: {
    type: {
      type: "string",
      enum: ["pending_item_created", "pending_item_reopened", "pending_item_validated"],
      example: "pending_item_created",
    },
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    title: { type: "string", example: "Automatizar conciliação bancária" },
  },
};

export const NotificationConversationPayload = {
  type: "object",
  additionalProperties: false,
  description:
    "Payload ponteiro dos Eventos da Conversa: protocolo, título, tipo e autor. " +
    "Nunca contém o texto da Mensagem, anexos ou Referências.",
  required: ["type", "protocol", "title", "actor"],
  properties: {
    type: {
      type: "string",
      enum: [
        "conversation_unlocked",
        "conversation_locked",
        "conversation_message_from_responsible",
        "conversation_message_from_requester",
      ],
      example: "conversation_message_from_responsible",
    },
    protocol: { type: "string", maxLength: 25, example: "MAAT-8K3P-9X2M" },
    title: { type: "string", maxLength: 150, example: "Automatizar conciliação bancária" },
    actor: {
      type: "object",
      additionalProperties: false,
      required: ["id", "name", "kind"],
      description: "Identidade mínima de quem agiu na Conversa, sem e-mail ou Perfil.",
      properties: {
        id: { type: "string", example: "2" },
        name: { type: "string", example: "Ana Analista" },
        kind: {
          type: "string",
          enum: ["requester", "responsible"],
          example: "responsible",
        },
      },
    },
  },
};

/** Alerta operacional do Conector: sem e-mail, segredo ou dado da Solicitação. */
export const NotificationConnectorFailedPayload = {
  type: "object",
  additionalProperties: false,
  description:
    "Alerta in-app de esgotamento de retentativas ou credencial inválida do Conector, destinado aos detentores da permissão de conectores.",
  required: ["type", "connector", "reason", "operationId"],
  properties: {
    type: { type: "string", enum: ["connector_failed"], example: "connector_failed" },
    connector: { type: "string", enum: ["email"], example: "email" },
    reason: {
      type: "string",
      maxLength: 150,
      example: "Tentativas de envio esgotadas",
    },
    operationId: {
      type: "string",
      format: "uuid",
      example: "f0000000-0000-4000-8000-000000000001",
    },
  },
};

export const NotificationPayload = {
  oneOf: [
    { $ref: "#/components/schemas/NotificationConnectorFailedPayload" },
    { $ref: "#/components/schemas/NotificationStatusChangedPayload" },
    { $ref: "#/components/schemas/NotificationMappingScheduledPayload" },
    { $ref: "#/components/schemas/NotificationPendingItemLifecyclePayload" },
    { $ref: "#/components/schemas/NotificationPendingItemRespondedPayload" },
    { $ref: "#/components/schemas/NotificationPendingItemRespondedUnassignedPayload" },
    { $ref: "#/components/schemas/NotificationResponsibleAssignedPayload" },
    { $ref: "#/components/schemas/NotificationConversationPayload" },
  ],
  discriminator: { propertyName: "type" },
  description:
    "Payload reduzido à Allowlist do Evento. Nunca contém mensagem técnica, scores, notas internas ou campos de triagem.",
};

export const NotificationItem = {
  type: "object",
  required: ["id", "type", "payload", "readAt", "createdAt"],
  properties: {
    id: { type: "string", example: "f0000000-0000-4000-8000-000000000001" },
    type: {
      type: "string",
      enum: [...NOTIFICATION_EVENT_TYPES],
      example: "status_changed",
    },
    payload: { $ref: "#/components/schemas/NotificationPayload" },
    readAt: {
      type: "string",
      format: "date-time",
      nullable: true,
      example: null,
    },
    createdAt: {
      type: "string",
      format: "date-time",
      example: "2026-11-18T12:15:00.000Z",
    },
  },
};

export const NotificationListResponse = {
  type: "object",
  required: ["items", "nextCursor"],
  properties: {
    items: {
      type: "array",
      items: { $ref: "#/components/schemas/NotificationItem" },
    },
    nextCursor: {
      type: "string",
      nullable: true,
      description: "Cursor opaco para a próxima página; null na última.",
      example: null,
    },
  },
};

export const NotificationUnreadCountResponse = {
  type: "object",
  required: ["unreadCount"],
  properties: {
    unreadCount: { type: "integer", example: 2 },
  },
};

export const NotificationMarkReadResponse = {
  type: "object",
  required: ["id", "readAt"],
  properties: {
    id: { type: "string", example: "f0000000-0000-4000-8000-000000000001" },
    readAt: {
      type: "string",
      format: "date-time",
      example: "2026-11-18T12:30:00.000Z",
    },
  },
};

export const NotificationMarkAllReadResponse = {
  type: "object",
  required: ["markedRead"],
  properties: {
    markedRead: { type: "integer", example: 2 },
  },
};
