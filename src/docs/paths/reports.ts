export default {
  "/reports/dashboard": {
    get: {
      tags: ["Relatórios"],
      summary: "Relatório do dashboard",
      description:
        "Retorna dados consolidados para o dashboard gerencial. Não existe visão pública. Exige autenticação e perfil Gestor ou Administrador; a resposta usa Cache-Control: private, no-store.",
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
          schema: { type: "string", enum: ["open", "closed", "overdue", "unassigned"] },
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
            "400": {
              description: "Filtro inválido, data inicial futura ou intervalo invertido.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
          },
          content: {
            "application/json": {
              schema: { type: "object" },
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
          description: "Perfil sem acesso (apenas Gestor ou Administrador).",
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
        "Exporta as solicitações da fila em formato CSV. Exige autenticação e perfil Gestor ou Administrador.",
      operationId: "exportRequestsCsv",
      security: [{ cookieAuth: [] }],
      responses: {
        "200": {
          description: "Arquivo CSV com os dados das solicitações.",
          content: {
            "text/csv": {
              schema: { type: "string", format: "binary" },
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
          description: "Perfil sem acesso (apenas Gestor ou Administrador).",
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
