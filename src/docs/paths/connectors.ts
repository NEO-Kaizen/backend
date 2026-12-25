import { error, json } from "../components/responses.ts";

/** Contrato HTTP da administração do Conector de e-mail (RF31). */
export default {
  "/connectors/email": {
    get: {
      tags: ["Conectores"],
      summary: "Consultar configuração do Conector de e-mail",
      description:
        "Devolve a configuração global do Conector de e-mail. A credencial é write-only: a leitura devolve apenas máscara. " +
        "Exige a chave `connector:manage`.",
      operationId: "getEmailConnectorConfig",
      security: [{ cookieAuth: [] }],
      responses: {
        "200": { description: "Configuração atual (mascarada).", ...json("EmailConnectorConfig") },
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem a permissão `connector:manage`."),
      },
    },
    patch: {
      tags: ["Conectores"],
      summary: "Alterar configuração do Conector de e-mail",
      description:
        "Atualiza a configuração global. Campos ausentes mantêm o valor atual; `credential` vazia/ausente mantém a credencial atual. " +
        "Ativar sem host, porta, remetente e credencial, host SMTP não público, porta inválida ou alteração sem efeito respondem `422`. " +
        "Configuração, credencial e ativação são auditadas. Exige a chave `connector:manage`.",
      operationId: "updateEmailConnectorConfig",
      security: [{ cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/UpdateEmailConfigBody" } },
        },
      },
      responses: {
        "200": { description: "Configuração atualizada.", ...json("EmailConnectorConfig") },
        "400": error("Body inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem a permissão `connector:manage`."),
        "422": error(
          "Configuração incompleta, host/porta inválidos ou nenhuma alteração informada.",
        ),
      },
    },
  },
  "/connectors/email/test": {
    post: {
      tags: ["Conectores"],
      summary: "Testar envio do Conector de e-mail",
      description:
        "Envia um e-mail de teste real ao destinatário escolhido pelo administrador, usando a credencial cifrada. " +
        "O envio é auditado, não entra no ciclo de retentativas e registra o resultado na saúde do Conector. " +
        "Limitado a 5 testes a cada 10 minutos por conta. Exige a chave `connector:manage`.",
      operationId: "testEmailConnector",
      security: [{ cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/TestEmailBody" } },
        },
      },
      responses: {
        "200": { description: "E-mail de teste enviado.", ...json("TestEmailResponse") },
        "400": error("Body inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem a permissão `connector:manage`."),
        "422": error("Conector incompleto: faltam host, porta, remetente ou credencial."),
        "429": error("Limite de testes de e-mail por conta excedido."),
        "502": error("Falha no provedor SMTP (erro sanitizado)."),
      },
    },
  },
  "/connectors/email/pending": {
    get: {
      tags: ["Conectores"],
      summary: "Listar operações de e-mail pendentes",
      description:
        "Lista as operações duráveis ainda não concluídas, com tentativas e último erro sanitizado. " +
        "Uma operação pendente não bloqueia o fluxo de domínio. Exige a chave `connector:manage`.",
      operationId: "listPendingEmailOperations",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          name: "limit",
          in: "query",
          required: false,
          description: "Limite de operações (1 a 100, padrão 50).",
          schema: { type: "integer", minimum: 1, maximum: 100, default: 50 },
        },
      ],
      responses: {
        "200": {
          description: "Operações pendentes.",
          ...json("PendingEmailOperationsResponse"),
        },
        "400": error("Query inválida."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem a permissão `connector:manage`."),
      },
    },
  },
  "/connectors/email/reprocess": {
    post: {
      tags: ["Conectores"],
      summary: "Reprocessar operações de e-mail reprocessáveis",
      description:
        "Inicia um novo ciclo de retentativas para uma operação informada ou para todas as operações " +
        "em `failed_transient`, `exhausted` ou `failed_permanent`. " +
        "Operações `pending`, `in_flight` e `sent` não são elegíveis e respondem `409`. " +
        "O reprocesso é auditado. Exige a chave `connector:manage`.",
      operationId: "reprocessEmailOperations",
      security: [{ cookieAuth: [] }],
      requestBody: {
        required: false,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/ReprocessEmailBody" } },
        },
      },
      responses: {
        "200": { description: "Operações reprocessadas.", ...json("ReprocessEmailResponse") },
        "400": error("Body inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem a permissão `connector:manage`."),
        "404": error("Operação não encontrada."),
        "409": error(
          "Operação já concluída, ainda não elegível para reprocesso ou nenhuma pendência reprocessável.",
        ),
      },
    },
  },
};
