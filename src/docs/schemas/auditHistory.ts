import { auditActionTypes } from "./audit.ts";

/**
 * Histórico de auditoria — detalhe administrativo dos mesmos eventos da
 * timeline. O ator carrega snapshot de Perfil quando o evento o registrou.
 */
export const AuditActor = {
  type: "object",
  required: ["kind", "userId", "displayName", "profile"],
  properties: {
    kind: {
      type: "string",
      enum: ["system", "user", "requester"],
      description:
        "`requester` identifica a ação anônima (sem conta) do Solicitante; " +
        "`system` identifica ações sem ator humano.",
      example: "user",
    },
    userId: { type: "integer", nullable: true, example: 101 },
    displayName: { type: "string", nullable: true, example: "Maria Silva" },
    profile: {
      type: "object",
      nullable: true,
      allOf: [{ $ref: "#/components/schemas/ProfileReference" }],
      description: "Snapshot do Perfil do ator; `null` em ações de sistema e eventos antigos.",
    },
  },
};

export const AuditHistorySummary = {
  type: "object",
  required: ["audit_id", "entity_type", "entity_type_label", "action_type", "actor", "occurred_at"],
  properties: {
    audit_id: { type: "integer", example: 1 },
    entity_type: {
      type: "string",
      description:
        "Valor persistido em `audit_history.entity_type`. O catálogo atual é `user`, `prioritization`, `request`, `mapping`, `settings`, `pending_item`, `queue`, `reports`, `report`, `profile`, `conversation`, `conversation_message`, `sla_policy`, `sla_calendar`, `sla_holiday`, `sla_alert_rule`, `sla_pause` e `connector`; valores anteriores fora do catálogo continuam legíveis.",
      example: "request",
    },
    entity_type_label: { type: "string", example: "Usuários" },
    action_type: {
      type: "string",
      enum: auditActionTypes,
      example: "request.status_change",
    },
    actor: { $ref: "#/components/schemas/AuditActor" },
    occurred_at: { type: "string", format: "date-time", example: "2026-11-23T12:00:00.000Z" },
  },
};

export const AuditHistoryDetail = {
  type: "object",
  required: [
    "audit_id",
    "entity_type",
    "entity_id",
    "action_type",
    "actor",
    "previous_value",
    "new_value",
    "note",
    "last_technical_message",
    "ip_address",
    "change_origin",
    "denied_permission_keys",
    "occurred_at",
  ],
  properties: {
    audit_id: { type: "integer" },
    entity_type: { type: "string" },
    entity_id: { type: "string" },
    action_type: {
      type: "string",
      enum: auditActionTypes,
      example: "request.status_change",
    },
    actor: { $ref: "#/components/schemas/AuditActor" },
    previous_value: { type: "string", nullable: true },
    new_value: { type: "string", nullable: true },
    note: { type: "string", nullable: true, example: "Permissão ausente: request:read" },
    last_technical_message: { type: "string", nullable: true },
    ip_address: { type: "string", nullable: true, example: "203.0.113.10" },
    change_origin: { type: "string", nullable: true, example: "system" },
    denied_permission_keys: {
      type: "array",
      items: { type: "string" },
      example: ["request:read"],
      description:
        "Chaves de Permissão avaliadas na recusa (`*.access_denied`): ausentes no gate ou presentes sem o vínculo suficiente (Custódia ou Posse) na linha. Vazio nas demais ações — a chave que autorizou não é registrada.",
    },
    previous_meeting: {
      type: "object",
      description:
        "Reunião legada arquivada no evento request.reopen, quando não havia mapeamento correspondente.",
      required: ["scheduledFor", "link"],
      properties: {
        scheduledFor: { type: "string", format: "date-time", nullable: true },
        link: { type: "string", nullable: true },
      },
    },
    occurred_at: { type: "string", format: "date-time", example: "2026-11-23T12:00:00.000Z" },
  },
};

export const AuditHistoryListResponse = {
  type: "object",
  required: ["items", "total", "page", "limit", "actors"],
  properties: {
    items: { type: "array", items: { $ref: "#/components/schemas/AuditHistorySummary" } },
    total: { type: "integer", example: 120 },
    page: { type: "integer", example: 1 },
    limit: { type: "integer", example: 20 },
    actors: {
      type: "array",
      description:
        "Atores distintos presentes na trilha visível para o filtro atual (respeitam entityType/protocol e custódia).",
      items: {
        type: "object",
        required: ["userId", "displayName"],
        properties: {
          userId: { type: "integer", example: 101 },
          displayName: { type: "string", nullable: true, example: "Maria Silva" },
        },
      },
    },
  },
};
