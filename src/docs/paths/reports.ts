import {
  createdFromParam,
  createdToParam,
  departmentParam,
  exportFieldsParam,
  exportPresetIdParam,
  protocolParam,
  requesterIdentityHeaderParam,
  searchParam,
  sortByParam,
  sortOrderParam,
} from "../components/parameters.ts";
import { error } from "../components/responses.ts";

const slaReportParameters = [
  {
    name: "from",
    in: "query",
    required: false,
    schema: { type: "string", format: "date" },
    description: "Início inclusivo em UTC; não pode estar no futuro.",
  },
  {
    name: "to",
    in: "query",
    required: false,
    schema: { type: "string", format: "date" },
    description: "Fim inclusivo em UTC.",
  },
  {
    name: "categoryId",
    in: "query",
    required: false,
    schema: { type: "integer", minimum: 1 },
  },
  {
    name: "priorityId",
    in: "query",
    required: false,
    schema: {
      oneOf: [
        { type: "integer", minimum: 1 },
        { type: "string", enum: ["unassigned"] },
      ],
    },
    description: "`unassigned` filtra solicitações sem prioridade.",
  },
] as const;

export default {
  "/reports/dashboard": {
    get: {
      tags: ["Relatórios"],
      summary: "Relatório do dashboard",
      description:
        "Indicadores e agregados legados das solicitações para o dashboard gerencial. Exige `reports:read`. " +
        "Datas e agrupamentos usam UTC; `summary` ignora todos os filtros. `overdue` e métricas dependentes de SLA retornam null enquanto não houver suporte de SLA. " +
        "Status históricos sem trilha reconstruível são informados em `operational.unreconstructableStatusAtStart` e `operational.unreconstructableStatusAtEnd`.",
      operationId: "getDashboard",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          name: "from",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Início inclusivo em UTC; não pode estar no futuro.",
        },
        {
          name: "to",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Fim inclusivo em UTC.",
        },
        {
          name: "situation",
          in: "query",
          required: false,
          schema: { $ref: "#/components/schemas/DashboardSituation" },
        },
        {
          name: "statusId",
          in: "query",
          required: false,
          schema: { type: "integer", minimum: 1 },
        },
        {
          name: "categoryId",
          in: "query",
          required: false,
          schema: { type: "integer", minimum: 1 },
        },
        {
          name: "priorityId",
          in: "query",
          required: false,
          schema: {
            oneOf: [
              { type: "integer", minimum: 1 },
              { type: "string", enum: ["unassigned"] },
            ],
          },
        },
      ],
      responses: {
        "200": {
          description: "Dados do dashboard.",
          headers: {
            "Cache-Control": {
              schema: { type: "string", example: "private, no-store" },
            },
          },
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/DashboardResponse" },
            },
          },
        },
        "400": error("Filtro inválido, data inicial futura ou intervalo invertido."),
        "401": {
          description: "Sem sessão ou token inválido.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
            },
          },
        },
        "403": {
          description: "Sessão sem a permissão `reports:read`.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
            },
          },
        },
      },
    },
  },

  "/reports/requests.csv": {
    get: {
      tags: ["Relatórios"],
      summary: "Exportar solicitações em CSV",
      description:
        "Exporta todas as solicitações correspondentes aos filtros (sem paginação). Exige `queue:export` + Custódia.\n\n" +
        "**Formato:** `text/csv; charset=utf-8`, UTF-8 com BOM, separador `;`, CRLF, campos entre aspas quando necessário. " +
        "Valores iniciados por `=`, `+`, `-` ou `@` são prefixados com `'` para neutralizar fórmulas de planilha. " +
        "Arquivo `solicitacoes-AAAA-MM-DD.csv` com `Content-Disposition: attachment`, `Cache-Control: no-store` e `X-Content-Type-Options: nosniff`.\n\n" +
        "**Colunas:** Protocolo; Data de Abertura; Área; Processo; Categoria; Status; Prioridade; Responsável; " +
        "Data de Mapeamento; Data da Última Atualização; Resultado da Triagem; Data de Conclusão. " +
        "Datas nas colunas do CSV no fuso `America/Sao_Paulo`; os filtros `createdFrom`/`createdTo` usam UTC.\n\n" +
        "`status` é o nome exato do Status; `priority=nenhum` filtra prioridade nula; `assigneeId` aceita UUID, `user_id` numérico ou `unassigned`; " +
        "`unassigned=true` não pode ser combinado com `assigneeId` diferente de `unassigned`. " +
        "`createdFrom`/`createdTo` filtram a abertura em UTC (inclusivo nas duas pontas) e `department` filtra o departamento do solicitante; " +
        "todos são combináveis com `search`. A ordenação é aplicada após os filtros, com o mesmo `sortBy`/`sortOrder` da fila.",
      operationId: "exportRequestsCsv",
      security: [{ cookieAuth: [] }],
      parameters: [
        searchParam,
        {
          name: "status",
          in: "query",
          required: false,
          schema: { type: "string", maxLength: 100 },
        },
        {
          name: "priority",
          in: "query",
          required: false,
          schema: { type: "string", enum: ["Baixa", "Média", "Alta", "Crítica", "nenhum"] },
        },
        {
          name: "assigneeId",
          in: "query",
          required: false,
          schema: { type: "string" },
        },
        {
          name: "unassigned",
          in: "query",
          required: false,
          schema: { type: "string", enum: ["true", "1", "false", "0"] },
        },
        createdFromParam,
        createdToParam,
        departmentParam,
        sortByParam,
        sortOrderParam,
      ],
      responses: {
        "200": {
          description: "Arquivo CSV.",
          headers: {
            "Content-Disposition": {
              schema: { type: "string" },
              description: '`attachment; filename="solicitacoes-AAAA-MM-DD.csv"`.',
            },
            "Cache-Control": {
              schema: { type: "string", enum: ["private, no-store"] },
            },
            "X-Content-Type-Options": {
              schema: { type: "string", enum: ["nosniff"] },
            },
          },
          content: {
            "text/csv": {
              schema: { type: "string", format: "binary" },
            },
          },
        },
        "400": error("Filtros inválidos."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `queue:export` ou Custódia da linha."),
      },
    },
  },
  "/reports/requests.xlsx": {
    get: {
      tags: ["Relatórios"],
      summary: "Exportar solicitações em XLSX",
      description:
        "Exporta todas as solicitações correspondentes aos filtros da fila (sem paginação). Exige `queue:export` + Custódia " +
        "(`assigned` exporta apenas as solicitações em que o ator é Responsável da triagem ou do Mapeamento corrente; `all` exporta todas).\n\n" +
        "**Formato:** `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, arquivo " +
        "`solicitacoes-AAAA-MM-DD.xlsx` com `Content-Disposition: attachment`, `Cache-Control: no-store` e `X-Content-Type-Options: nosniff`. " +
        "A planilha traz a logo vigente do portal, título, cabeçalho congelado com autofiltro e linhas em zebra; colunas sem nenhum valor " +
        "são removidas e, sem registros, exibe apenas a mensagem de vazio.\n\n" +
        "**Filtros:** os mesmos de `GET /queue` (`search`, `status`, `priority`, `assigneeId`, `unassigned`, `createdFrom`, `createdTo`, " +
        "`department`, `sortBy`, `sortOrder`) e de `GET /reports/requests.csv`. `fields` restringe as colunas da whitelist " +
        "(`protocol`, `createdAt`, `area`, `processName`, `category`, `status`, `priority`, `assignee`, `mappingScheduledFor`, " +
        "`updatedAt`, `triageResult`, `completedAt`). `presetId` usa um preset salvo do próprio usuário como base.\n\n" +
        "Cada exportação registra `report.export_queue` em `audit_history` com `new_value` contendo apenas metadados " +
        "(`format`, `rowCount`, `fields` efetivos, `filters`, `presetId`), sem conteúdo exportado.",
      operationId: "exportRequestsXlsx",
      security: [{ cookieAuth: [] }],
      parameters: [
        searchParam,
        {
          name: "status",
          in: "query",
          required: false,
          schema: { type: "string", maxLength: 100 },
        },
        {
          name: "priority",
          in: "query",
          required: false,
          schema: { type: "string", enum: ["Baixa", "Média", "Alta", "Crítica", "nenhum"] },
        },
        {
          name: "assigneeId",
          in: "query",
          required: false,
          schema: { type: "string" },
        },
        {
          name: "unassigned",
          in: "query",
          required: false,
          schema: { type: "string", enum: ["true", "1", "false", "0"] },
        },
        createdFromParam,
        createdToParam,
        departmentParam,
        sortByParam,
        sortOrderParam,
        exportFieldsParam,
        exportPresetIdParam,
      ],
      responses: {
        "200": {
          description: "Arquivo XLSX da Fila Centralizada.",
          headers: {
            "Content-Disposition": {
              schema: { type: "string" },
              description: '`attachment; filename="solicitacoes-AAAA-MM-DD.xlsx"`.',
            },
            "Cache-Control": {
              schema: { type: "string", enum: ["no-store"] },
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
        "400": error("Filtros, campos ou preset inválidos para o recurso."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `queue:export` ou Custódia inválida."),
        "404": error("Preset não encontrado para o usuário/recurso."),
      },
    },
  },
  "/reports/sla": {
    get: {
      tags: ["Relatórios"],
      summary: "Relatório de SLA e gargalos",
      description:
        "Relatório de tempo corrido por etapa, esperas e pontos de acúmulo (Fase A, sem cálculo de conformidade SLA). " +
        "Exige `reports:read`. O período filtra solicitações pela data de criação em UTC; os indicadores atuais ignoram o período, mas respeitam categoria e prioridade.",
      operationId: "getSlaReport",
      security: [{ cookieAuth: [] }],
      parameters: slaReportParameters,
      responses: {
        "200": {
          description: "Dados do relatório de SLA e gargalos.",
          headers: {
            "Cache-Control": {
              schema: { type: "string", example: "private, no-store" },
            },
          },
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SlaReportResponse" },
            },
          },
        },
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sessão sem a permissão `reports:read`."),
        "422": error("Query inválida.", "ValidationErrorResponse"),
        "500": error("Falha inesperada ao calcular o relatório."),
      },
    },
  },
  "/reports/sla.csv": {
    get: {
      tags: ["Relatórios"],
      summary: "Exportar relatório de SLA em CSV",
      description:
        "Exporta as mesmas etapas, status e filtros de `GET /reports/sla`, sem a lista `oldest`. Exige `reports:read`. " +
        "Formato UTF-8 com BOM, separador `;`, CRLF e neutralização de fórmulas de planilha. " +
        "Arquivo `relatorio-sla-AAAA-MM-DD.csv` com a data UTC de `calculatedAt`. " +
        "Colunas: Tipo; Etapa / Status; Modo; Concluídas; Tempo médio (h); Tempo p90 (h); " +
        "Em andamento agora; Idade média atual (h); Mais antiga (h). Durações em horas com uma casa decimal.",
      operationId: "exportSlaReportCsv",
      security: [{ cookieAuth: [] }],
      parameters: slaReportParameters,
      responses: {
        "200": {
          description: "Arquivo CSV do relatório de SLA.",
          headers: {
            "Content-Disposition": {
              schema: { type: "string" },
              description: '`attachment; filename="relatorio-sla-AAAA-MM-DD.csv"`.',
            },
            "Cache-Control": {
              schema: { type: "string", enum: ["no-store"] },
            },
            "X-Content-Type-Options": {
              schema: { type: "string", enum: ["nosniff"] },
            },
          },
          content: {
            "text/csv": {
              schema: { type: "string", format: "binary" },
            },
          },
        },
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sessão sem a permissão `reports:read`."),
        "422": error("Query inválida.", "ValidationErrorResponse"),
        "500": error("Falha inesperada ao exportar o relatório."),
      },
    },
  },
  "/reports/request/internal/{protocol}/pdf": {
    get: {
      tags: ["Relatórios"],
      summary: "Exportar solicitação em PDF (interno)",
      description:
        "Exporta os dados completos de uma solicitação em PDF. Exige autenticação, a permissão `queue:export` e a Custódia da Fila (Responsável da solicitação). O PDF inclui identificação, solicitante, demanda, operação, complementar, responsáveis, anexos e observações internas. A triagem não é incluída.",
      operationId: "getReportPdf",
      parameters: [{ name: "protocol", in: "path", required: true, schema: { type: "string" } }],
      security: [{ cookieAuth: [] }],
      responses: {
        "200": {
          description: "PDF gerado com os dados da solicitação.",
          content: {
            "application/pdf": {
              schema: { type: "string", format: "binary" },
            },
          },
        },
        "400": {
          description: "Protocolo inválido.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
            },
          },
        },
        "401": {
          description: "Token não fornecido ou expirado.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
            },
          },
        },
        "403": {
          description: "Sem a permissão `queue:export` ou sem Custódia da Fila.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
            },
          },
        },
        "404": {
          description: "Solicitação não encontrada.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
            },
          },
        },
      },
    },
  },
  "/reports/request/protocol/{protocol}/pdf": {
    get: {
      tags: ["Relatórios"],
      summary: "Exportar solicitação em PDF (solicitante)",
      description:
        "Exporta os dados da solicitação em PDF para o solicitante. Dois fluxos estão disponíveis: (1) com cookie de sessão do solicitante dono, que retorna o PDF no modo `authenticated` com dados completos; (2) com header `X-Requester-Identity`, que retorna o PDF no modo `public` com apenas os dados que o solicitante já vê na tela (identificação, solicitante, demanda e impactos). A triagem nunca é incluída.",
      operationId: "getRequesterRequestPdf",
      security: [{ cookieAuth: [] }, { requesterIdentity: [] }],
      parameters: [protocolParam, requesterIdentityHeaderParam],
      responses: {
        "200": {
          description: "PDF gerado com os dados da solicitação.",
          content: {
            "application/pdf": {
              schema: { type: "string", format: "binary" },
            },
          },
        },
        "400": {
          description: "Protocolo é obrigatório.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
            },
          },
        },
        "401": {
          description: "Valide seus dados para acompanhar esta solicitação.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
            },
          },
        },
        "403": {
          description: "Perfis internos devem acompanhar pela consulta interna.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
            },
          },
        },
        "404": {
          description: "Protocolo não encontrado.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
            },
          },
        },
      },
    },
  },
};
