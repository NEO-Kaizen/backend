import { auditCatalog } from "../../shared/audit/auditCatalog.ts";
import { exportFieldsParam, exportPresetIdParam, protocolParam } from "../components/parameters.ts";
import { error, json } from "../components/responses.ts";

const auditEntityTypes = Object.keys(auditCatalog);

// Filtros aceitos na listagem e na exportação (mesma semântica nas duas rotas).
interface QueryParam {
  name: string;
  in: string;
  required: boolean;
  description: string;
  schema: Record<string, unknown>;
}

const auditExtraFilterParams: QueryParam[] = [
  {
    name: "from",
    in: "query",
    required: false,
    description: "Data inicial inclusiva (`AAAA-MM-DD`) no fuso `America/Sao_Paulo`.",
    schema: { type: "string", format: "date", example: "2026-12-01" },
  },
  {
    name: "to",
    in: "query",
    required: false,
    description:
      "Data final inclusiva (`AAAA-MM-DD`) no fuso `America/Sao_Paulo`. Não pode ser anterior a `from`.",
    schema: { type: "string", format: "date", example: "2026-12-18" },
  },
  {
    name: "user",
    in: "query",
    required: false,
    description: "Busca parcial, sem diferenciar maiúsculas, pelo nome do ator.",
    schema: { type: "string", maxLength: 200, example: "Ana" },
  },
  {
    name: "actionType",
    in: "query",
    required: false,
    description: "Ação composta exata — ex.: `request.status_change`.",
    schema: { type: "string", maxLength: 200, example: "request.status_change" },
  },
  {
    name: "search",
    in: "query",
    required: false,
    description:
      "Busca textual (ILIKE, curingas escapados) em nome do ator, ação, entidade, id da entidade, protocolo e nota.",
    schema: { type: "string", maxLength: 200, example: "MAAT-8K3P" },
  },
  {
    name: "order",
    in: "query",
    required: false,
    description: "Ordenação por data do evento (padrão: `desc`).",
    schema: { type: "string", enum: ["asc", "desc"], default: "desc" },
  },
];

export default {
  "/audit-history": {
    get: {
      tags: ["Auditoria"],
      summary: "Listar trilha de auditoria",
      description:
        "Lista paginada dos eventos de auditoria, ordenada por `occurred_at` (padrão `DESC`; use `order=asc` para inverter). Query é estrita (parâmetro desconhecido → `400`). `total` é a contagem antes da paginação; `page`/`limit` ecoam os valores aplicados. Exige `audit:read`. Respostas com `Cache-Control: private, no-store`.",
      operationId: "listAuditHistory",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          name: "page",
          in: "query",
          required: false,
          description: "Página solicitada (padrão: 1).",
          schema: { type: "integer", minimum: 1, default: 1, example: 1 },
        },
        {
          name: "limit",
          in: "query",
          required: false,
          description: "Itens por página (padrão: 20; máximo: 100).",
          schema: { type: "integer", minimum: 1, maximum: 100, default: 20, example: 20 },
        },
        {
          name: "entityType",
          in: "query",
          required: false,
          description: "Filtra pelo tipo de entidade auditada.",
          schema: { type: "string", enum: auditEntityTypes, example: "conversation_message" },
        },
        {
          name: "protocol",
          in: "query",
          required: false,
          description:
            "Filtra os eventos vinculados a uma solicitação. Inclui os eventos da " +
            "Conversa (`conversation`, `conversation_message`) pelo protocolo gravado " +
            "no evento, além das entidades históricas ligadas à mesma solicitação.",
          schema: { type: "string", example: "MAAT-8K3P-9X2M" },
        },
        {
          name: "actorId",
          in: "query",
          required: false,
          description: "Filtra pelos eventos em que o usuário informado foi o ator.",
          schema: { type: "integer", minimum: 1, example: 102 },
        },
        ...auditExtraFilterParams,
      ],
      responses: {
        "200": { description: "Página de eventos.", ...json("AuditHistoryListResponse") },
        "400": error("Query inválida."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem acesso (Administrador ou Visualizador)."),
      },
    },
  },

  "/audit-history/export.xlsx": {
    get: {
      tags: ["Auditoria"],
      summary: "Exportar histórico de logs em XLSX",
      description:
        "Exporta os eventos de auditoria correspondentes aos filtros, sem paginação. Exige `audit:read` + Custódia " +
        "(`all` exporta todos; `assigned` recorta pelos mesmos vínculos da listagem administrativa).\n\n" +
        "**Formato:** `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, arquivo " +
        "`audit-logs-AAAA-MM-DD.xlsx` com `Content-Disposition: attachment`, `Cache-Control: private, no-store` e " +
        "`X-Content-Type-Options: nosniff`. A planilha traz a logo vigente, título, cabeçalho congelado com autofiltro e " +
        "linhas em zebra; colunas sem nenhum valor são removidas e, sem registros, exibe apenas a mensagem de vazio.\n\n" +
        "**Campos:** whitelist `audit_id`, `occurred_at`, `entity_type`, `action_type`, `actor_name`, `entity_id`, " +
        "`previous_value`, `new_value`, `note`, `last_technical_message`, `ip_address`, `change_origin`. " +
        "Os campos `previous_value`, `new_value`, `note`, `last_technical_message` e `ip_address` são sensíveis e " +
        "exportados apenas para perfis com a capacidade administrativa `user:manage` (Administrador/Admin Root na matriz base); " +
        "para os demais são omitidos mesmo se solicitados em `fields` ou no preset. `presetId` usa um preset salvo do próprio usuário.\n\n" +
        "Cada exportação registra `report.export_audit_logs` em `audit_history` com metadados no `new_value`, sem o conteúdo exportado.",
      operationId: "exportAuditLogsXlsx",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          name: "entityType",
          in: "query",
          required: false,
          description: "Filtra pelo tipo de entidade auditada.",
          schema: { type: "string", enum: auditEntityTypes, example: "report" },
        },
        {
          name: "actorId",
          in: "query",
          required: false,
          description: "Filtra pelos eventos em que o usuário informado foi o ator.",
          schema: { type: "integer", minimum: 1, example: 102 },
        },
        ...auditExtraFilterParams,
        exportFieldsParam,
        exportPresetIdParam,
      ],
      responses: {
        "200": {
          description: "Arquivo XLSX do Histórico de Logs.",
          headers: {
            "Content-Disposition": {
              schema: { type: "string" },
              description: '`attachment; filename="audit-logs-AAAA-MM-DD.xlsx"`.',
            },
            "Cache-Control": {
              schema: { type: "string", enum: ["private, no-store"] },
            },
            "X-Content-Type-Options": {
              schema: { type: "string", enum: ["nosniff"] },
            },
          },
          content: {
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": {
              schema: { type: "string", format: "binary" },
            },
          },
        },
        "400": error("Query, campos ou preset inválidos para o recurso."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `audit:read` ou Custódia inválida."),
        "404": error("Preset não encontrado para o usuário/recurso."),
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
        "403": error("Perfil sem acesso (Administrador ou Visualizador)."),
        "404": error("Registro não encontrado."),
      },
    },
  },

  "/audit-history/{id}/attachments/{attachmentId}": {
    get: {
      tags: ["Auditoria"],
      summary: "Baixar anexo original pela Auditoria",
      description:
        "Serve o binário de um anexo que aparece no snapshot de um evento da Conversa, " +
        "inclusive quando o anexo já foi removido da Conversa e do limite global. Exige " +
        "`audit:read` + Custódia da solicitação do evento. O evento valida o vínculo: só o " +
        "UUID presente em `previous_value` ou `new_value` é servido; evento de outra entidade, " +
        "UUID fora do snapshot, anexo de outra Mensagem ou arquivo ausente respondem 404. " +
        "O Solicitante não lê a Auditoria. Respostas com `Cache-Control: private, no-store`.",
      operationId: "downloadAuditAttachment",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          description: "Identificador do evento de auditoria.",
          schema: { type: "integer", minimum: 1, example: 120 },
        },
        {
          name: "attachmentId",
          in: "path",
          required: true,
          description: "Identificador do anexo presente no snapshot do evento.",
          schema: {
            type: "string",
            format: "uuid",
            example: "9b2c1d8e-7f6a-4c5b-8a90-123456789abc",
          },
        },
      ],
      responses: {
        "200": {
          description:
            "Conteúdo binário do anexo. O `Content-Type` é o MIME persistido e " +
            "`Content-Disposition` usa o nome original.",
          headers: {
            "Content-Disposition": {
              description: 'Sempre `attachment; filename="..."`.',
              schema: { type: "string" },
            },
            "Cache-Control": { schema: { type: "string", example: "private, no-store" } },
            "X-Content-Type-Options": { schema: { type: "string", example: "nosniff" } },
          },
          content: {
            "application/octet-stream": { schema: { type: "string", format: "binary" } },
          },
        },
        "400": error("Identificador de evento ou anexo inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `audit:read` ou fora da Custódia da solicitação."),
        "404": error("Evento, vínculo do anexo ou arquivo não encontrado."),
      },
    },
  },

  "/audit-logs/{protocol}": {
    get: {
      tags: ["Auditoria"],
      summary: "Linha do tempo de auditoria por protocolo",
      description:
        "Lista os eventos de auditoria de uma solicitação, incluindo os eventos da " +
        "Conversa (`conversation.unlock`/`lock` e `conversation_message.*`), com " +
        "`Cache-Control: private, no-store`. Administrador e Visualizador podem consultar " +
        "qualquer solicitação; Analista precisa ser responsável pela triagem ou designado " +
        "do mapeamento. Solicitante não tem acesso.",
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
        "403": error("Sem `request:read` ou Custódia da linha."),
        "404": error("Protocolo inexistente."),
      },
    },
  },
  "/audit-logs/{protocol}/status-times": {
    get: {
      tags: ["Auditoria"],
      summary: "Consultar tempo por Status",
      description:
        "Retorna intervalos e totais de tempo por Status. Administrador e Visualizador podem consultar qualquer solicitação; Analista precisa ser responsável pela triagem ou designado do mapeamento. Solicitante não tem acesso.",
      operationId: "getStatusTimesByProtocol",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          name: "protocol",
          in: "path",
          required: true,
          schema: { type: "string", example: "MAAT-8K3P-9X2M" },
        },
      ],
      responses: {
        "200": {
          description: "Tempo ativo e pausado por Status.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/StatusTimeResponse" },
              example: {
                protocol: "MAAT-8K3P-9X2M",
                calculatedAt: "2026-11-20T14:00:00.000Z",
                intervals: [
                  {
                    status: "Em triagem",
                    enteredAt: "2026-11-20T10:00:00.000Z",
                    exitedAt: "2026-11-20T11:00:00.000Z",
                    activeMilliseconds: 3600000,
                    pausedMilliseconds: 0,
                    isPaused: false,
                  },
                  {
                    status: "Pendente de informações",
                    enteredAt: "2026-11-20T11:00:00.000Z",
                    exitedAt: null,
                    activeMilliseconds: 0,
                    pausedMilliseconds: 10800000,
                    isPaused: true,
                  },
                ],
                totalsByStatus: [
                  {
                    status: "Em triagem",
                    activeMilliseconds: 3600000,
                    pausedMilliseconds: 0,
                    isPaused: false,
                  },
                  {
                    status: "Pendente de informações",
                    activeMilliseconds: 0,
                    pausedMilliseconds: 10800000,
                    isPaused: true,
                  },
                ],
                totalActiveMilliseconds: 3600000,
                totalPausedMilliseconds: 10800000,
              },
            },
          },
        },
        "401": {
          description: "Sem sessão ou token inválido.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
            },
          },
        },
        "403": {
          description:
            "Perfil sem acesso ou Analista sem custódia (responsável pela triagem ou designado do mapeamento). Solicitante não tem acesso.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
            },
          },
        },
        "404": {
          description: "Protocolo inexistente para perfil Administrador ou Visualizador.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
            },
          },
        },
        "409": {
          description: "Histórico de Status divergente da solicitação.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
              example: {
                status: "error",
                statusCode: 409,
                message: "A trilha de auditoria diverge do Status atual da solicitação.",
                code: "STATUS_HISTORY_DIVERGENCE",
              },
            },
          },
        },
      },
    },
  },
};
