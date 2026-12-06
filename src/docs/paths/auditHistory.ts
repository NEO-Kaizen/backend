import { protocolParam } from "../components/parameters.ts";
import { error, json } from "../components/responses.ts";

const xlsxType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export default {
  "/audit-history": {
    get: {
      tags: ["Auditoria"],
      summary: "Listar trilha de auditoria",
      description:
        "Lista eventos de auditoria em ordem de data e ID. O total é calculado antes da paginação. Com format=xlsx, retorna todos os eventos correspondentes, na mesma ordem, sem aplicar page ou limit. Perfis: Administrador ou Gestor. Respostas com Cache-Control: private, no-store.",
      operationId: "listAuditHistory",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          name: "page",
          in: "query",
          required: false,
          schema: { type: "integer", minimum: 1, default: 1 },
        },
        {
          name: "limit",
          in: "query",
          required: false,
          schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
        },
        {
          name: "entityType",
          in: "query",
          required: false,
          description: "Filtra por entidade do catálogo de auditoria.",
          schema: {
            type: "string",
            enum: ["user", "prioritization", "request", "mapping", "settings", "pending_item"],
          },
        },
        {
          name: "from",
          in: "query",
          description: "Data inicial inclusiva em Brasília.",
          schema: { type: "string", format: "date" },
        },
        {
          name: "to",
          in: "query",
          description: "Data final inclusiva em Brasília.",
          schema: { type: "string", format: "date" },
        },
        {
          name: "user",
          in: "query",
          description: "Trecho literal do nome do usuário ou Sistema.",
          schema: { type: "string", minLength: 1, maxLength: 200 },
        },
        {
          name: "actionType",
          in: "query",
          description: "Código da ação, por exemplo request.assign.",
          schema: { type: "string", minLength: 1, maxLength: 100 },
        },
        {
          name: "search",
          in: "query",
          description:
            "Busca literal por usuário, códigos ou rótulos de ação e entidade, identificadores ou descrição.",
          schema: { type: "string", minLength: 1, maxLength: 200 },
        },
        {
          name: "order",
          in: "query",
          schema: { type: "string", enum: ["asc", "desc"], default: "desc" },
        },
        { name: "format", in: "query", schema: { type: "string", enum: ["xlsx"] } },
      ],
      responses: {
        "200": {
          description: "Página de eventos ou planilha Excel com todos os resultados.",
          content: {
            ...json("AuditHistoryListResponse").content,
            [xlsxType]: { schema: { type: "string", format: "binary" } },
          },
        },
        "400": error("Query inválida."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem acesso (Administrador ou Gestor)."),
      },
    },
  },

  "/audit-history/{id}": {
    get: {
      tags: ["Auditoria"],
      summary: "Consultar detalhe de auditoria",
      description: "Retorna o evento completo, incluindo valores anterior/novo e metadados.",
      operationId: "getAuditHistoryDetail",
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
        "200": { description: "Detalhe do evento.", ...json("AuditHistoryDetail") },
        "400": error("ID inválido (inteiro >= 1)."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem acesso (Administrador ou Gestor)."),
        "404": error("Registro não encontrado."),
      },
    },
  },

  "/audit-logs/{protocol}": {
    get: {
      tags: ["Auditoria"],
      summary: "Linha do tempo de auditoria por protocolo",
      description:
        "Lista os eventos de auditoria de uma solicitação, com `Cache-Control: private, no-store`. Perfis internos; Analista precisa ser responsável (triagem ou mapeamento).",
      operationId: "getAuditLogsByProtocol",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      responses: {
        "200": {
          description: "Eventos de auditoria da solicitação.",
          content: {
            "application/json": {
              schema: {
                type: "array",
                items: { $ref: "#/components/schemas/AuditHistoryDetail" },
              },
            },
          },
        },
        "400": error("Protocolo vazio."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil ou custódia insuficiente."),
        "404": error("Protocolo inexistente."),
      },
    },
  },
};
