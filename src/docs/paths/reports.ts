import {
  createdFromParam,
  createdToParam,
  departmentParam,
  searchParam,
  sortByParam,
  sortOrderParam,
} from "../components/parameters.ts";
import { error } from "../components/responses.ts";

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
        "400": error("Filtros inválidos."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `queue:export` ou Custódia da linha."),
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
      ],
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
};
