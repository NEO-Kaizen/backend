export const ExportResource = {
  type: "string",
  enum: ["queue", "audit_logs"],
  description:
    "Recurso dono do preset: Fila Centralizada (`queue`) ou Histórico de Logs (`audit_logs`).",
  example: "queue",
};

export const ExportPresetConfig = {
  type: "object",
  properties: {
    filters: {
      type: "object",
      additionalProperties: true,
      description: "Filtros do recurso no mesmo formato da query de exportação.",
    },
    fields: {
      type: "array",
      items: { type: "string" },
      description: "Campos da whitelist do recurso; validados na criação.",
      example: ["protocol", "status", "assignee"],
    },
  },
};

export const ExportPreset = {
  type: "object",
  required: ["id", "resource", "name", "config", "createdAt", "updatedAt"],
  properties: {
    id: { type: "integer", example: 12 },
    resource: { $ref: "#/components/schemas/ExportResource" },
    name: { type: "string", maxLength: 80, example: "Fila - triagem alta" },
    config: { $ref: "#/components/schemas/ExportPresetConfig" },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
  },
};

export const ExportPresetListResponse = {
  type: "object",
  required: ["items"],
  properties: {
    items: { type: "array", items: { $ref: "#/components/schemas/ExportPreset" } },
  },
};

export const CreateExportPresetRequest = {
  type: "object",
  required: ["resource", "name", "config"],
  properties: {
    resource: { $ref: "#/components/schemas/ExportResource" },
    name: { type: "string", minLength: 1, maxLength: 80, example: "Fila - triagem alta" },
    config: { $ref: "#/components/schemas/ExportPresetConfig" },
  },
};
