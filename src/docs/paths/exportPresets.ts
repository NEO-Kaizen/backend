import { error, json } from "../components/responses.ts";

export default {
  "/export-presets": {
    get: {
      tags: ["Relatórios"],
      summary: "Listar presets de exportação",
      description:
        "Lista os presets salvos pelo usuário autenticado para o recurso informado, em ordem de nome. " +
        "Presets são isolados por usuário e recurso. Exige a chave do recurso (`queue:export` para `queue`, `audit:read` para `audit_logs`).",
      operationId: "listExportPresets",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          name: "resource",
          in: "query",
          required: true,
          schema: { $ref: "#/components/schemas/ExportResource" },
        },
      ],
      responses: {
        "200": {
          description: "Presets do usuário para o recurso.",
          ...json("ExportPresetListResponse"),
        },
        "400": error("Recurso inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem a permissão do recurso ou Custódia inválida."),
      },
    },
    post: {
      tags: ["Relatórios"],
      summary: "Criar preset de exportação",
      description:
        "Cria um preset para o usuário autenticado e o recurso informado. O nome é obrigatório (1 a 80 caracteres) e único " +
        "para o mesmo usuário/recurso (duplicidade responde `409`). `config.fields` só aceita campos da whitelist do recurso e " +
        "`config.filters` é validado pelo schema de filtros do recurso; ambos respondem `400` quando inválidos. " +
        "Exige a chave do recurso (`queue:export` ou `audit:read`).",
      operationId: "createExportPreset",
      security: [{ cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/CreateExportPresetRequest" },
          },
        },
      },
      responses: {
        "201": {
          description: "Preset criado.",
          ...json("ExportPreset"),
        },
        "400": error(
          "Payload inválido, nome fora do limite, filtros inválidos para o recurso ou campos fora da whitelist.",
        ),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem a permissão do recurso."),
        "409": error("Já existe preset com o mesmo nome para o usuário/recurso."),
      },
    },
  },
  "/export-presets/{id}": {
    delete: {
      tags: ["Relatórios"],
      summary: "Excluir preset de exportação",
      description:
        "Exclui um preset do próprio usuário autenticado. Preset de outro usuário ou inexistente responde `404`. " +
        "Exige a chave do recurso do preset (`queue:export` ou `audit:read`).",
      operationId: "deleteExportPreset",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "integer", minimum: 1, example: 12 },
        },
      ],
      responses: {
        "204": { description: "Preset excluído." },
        "400": error("ID inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem a permissão do recurso."),
        "404": error("Preset não encontrado para o usuário."),
      },
    },
  },
} as const;
