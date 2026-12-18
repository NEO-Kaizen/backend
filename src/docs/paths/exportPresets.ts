import { error } from "../components/responses.ts";

const presetSchema = {
  type: "object",
  required: ["id", "resource", "name", "config"],
  properties: {
    id: { type: "integer", example: 1 },
    resource: { type: "string", enum: ["queue", "audit_logs"] },
    name: { type: "string", example: "Fila crítica" },
    config: {
      type: "object",
      properties: {
        filters: { type: "object", additionalProperties: true },
        fields: { type: "array", items: { type: "string" } },
      },
    },
  },
} as const;

export default {
  "/export-presets": {
    get: {
      tags: ["Relatórios"],
      summary: "Listar presets de exportação do usuário",
      description:
        "Presets (filtros + colunas) salvos pelo próprio usuário para um recurso exportável. Exige `queue:export`.",
      operationId: "listExportPresets",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          name: "resource",
          in: "query",
          required: true,
          schema: { type: "string", enum: ["queue", "audit_logs"] },
        },
      ],
      responses: {
        "200": {
          description: "Presets do usuário.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["items"],
                properties: { items: { type: "array", items: presetSchema } },
              },
            },
          },
        },
        "400": error("Query inválida."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `queue:export`."),
      },
    },
    post: {
      tags: ["Relatórios"],
      summary: "Criar preset de exportação",
      description:
        "Salva filtros e colunas para reuso em `presetId`. As colunas são validadas contra a lista do recurso. Exige `queue:export`.",
      operationId: "createExportPreset",
      security: [{ cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["resource", "name", "config"],
              additionalProperties: false,
              properties: {
                resource: { type: "string", enum: ["queue", "audit_logs"] },
                name: { type: "string", minLength: 1, maxLength: 80 },
                config: {
                  type: "object",
                  additionalProperties: false,
                  properties: {
                    filters: { type: "object", additionalProperties: true },
                    fields: { type: "array", maxItems: 60, items: { type: "string" } },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Preset criado.",
          content: { "application/json": { schema: presetSchema } },
        },
        "400": error("Corpo inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `queue:export`."),
      },
    },
  },

  "/export-presets/{id}": {
    delete: {
      tags: ["Relatórios"],
      summary: "Remover preset de exportação",
      description: "Remove um preset do próprio usuário. Exige `queue:export`.",
      operationId: "deleteExportPreset",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "integer", minimum: 1, example: 1 },
        },
      ],
      responses: {
        "204": { description: "Preset removido." },
        "400": error("ID inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `queue:export`."),
        "404": error("Preset não encontrado."),
      },
    },
  },
} as const;
