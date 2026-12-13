import {
  SLA_POLICY_STATES,
  SLA_VERSION_CREATE_CONFLICT_CODES,
  SLA_VERSION_WRITE_ERROR_CODES,
} from "../../shared/types/sla.ts";
import { error, json } from "../components/responses.ts";

export default {
  "/sla-policy": {
    get: {
      tags: ["Política de SLA"],
      summary: "Consultar a versão vigente da Política de SLA",
      description:
        "Devolve a versão vigente da Política de SLA com metas, habilitação de etapa, parâmetros de desenvolvimento, calendário e gatilhos. " +
        "Exige a permissão `sla_policy:read`. Quando não há versão ativa, responde `404` com o código `sla_policy_no_active_version`. " +
        "A leitura é resolvida uma única vez e cacheada em processo; escritas invalidam o cache somente após o commit.",
      operationId: "getActiveSlaPolicy",
      security: [{ cookieAuth: [] }],
      responses: {
        "200": {
          description: "Versão vigente da Política de SLA.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SlaPolicyActiveResponse" },
            },
          },
        },
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem a permissão `sla_policy:read`."),
        "404": error("Nenhuma versão ativa (`sla_policy_no_active_version`)."),
      },
    },
  },

  "/sla-policy/timezones": {
    get: {
      tags: ["Política de SLA"],
      summary: "Listar fusos aceitos no calendário",
      description:
        "Devolve as formas canônicas de fuso IANA aceitas em `calendar.timezone`, derivadas do runtime (ICU) no servidor, para a UI montar o seletor sem manter catálogo próprio. Um alias IANA que canonicaliza para uma forma desta lista também é aceito na criação de versão e gravado já na forma canônica. Exige a permissão `sla_policy:read`.",
      operationId: "listSlaTimezones",
      security: [{ cookieAuth: [] }],
      responses: {
        "200": {
          description: "Fusos IANA aceitos.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SlaTimezoneListResponse" },
            },
          },
        },
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem a permissão `sla_policy:read`."),
      },
    },
  },

  "/sla-policy/versions": {
    get: {
      tags: ["Política de SLA"],
      summary: "Listar versões da Política de SLA",
      description:
        "Lista paginada das versões, ordenada por número decrescente. Exige `sla_policy:read`. Query é estrita: parâmetro desconhecido ou estado inválido responde `400` com `validation_error`.",
      operationId: "listSlaPolicyVersions",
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
          name: "pageSize",
          in: "query",
          required: false,
          description: "Itens por página (padrão: 20; máximo: 100).",
          schema: { type: "integer", minimum: 1, maximum: 100, default: 20, example: 20 },
        },
        {
          name: "state",
          in: "query",
          required: false,
          description: "Filtra as versões por estado.",
          schema: { type: "string", enum: SLA_POLICY_STATES, example: "draft" },
        },
      ],
      responses: {
        "200": { description: "Página de versões.", ...json("SlaPolicyVersionListResponse") },
        "400": error("Query inválida (`validation_error`)."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem a permissão `sla_policy:read`."),
      },
    },
    post: {
      tags: ["Política de SLA"],
      summary: "Criar versão da Política de SLA",
      description:
        "Cria uma versão em `draft` com payload atômico. Exige `sla_policy:manage`. A versão é imutável; correções geram outra versão. " +
        "Calendário, feriados e gatilhos são blocos da versão: a grade de calendário é livre, feriados são datas concretas sem recorrência automática e limiares de 70/90/100% seguem a política v2.2. " +
        "Na criação, os blocos que divergem da versão vigente geram auditoria com valores anterior e novo. " +
        `Códigos estáveis: ${SLA_VERSION_WRITE_ERROR_CODES.map((code) => `\`${code}\``).join(", ")}.`,
      operationId: "createSlaPolicyVersion",
      security: [{ cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/CreateSlaPolicyVersionRequest" },
          },
        },
      },
      responses: {
        "201": { description: "Versão criada em rascunho.", ...json("SlaPolicyVersion") },
        "400": error("Payload inválido ou regra de negócio violada."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem a permissão `sla_policy:manage`."),
        "409": error(
          `Conflito de escrita: ${SLA_VERSION_CREATE_CONFLICT_CODES.map(
            (code) => `\`${code}\``,
          ).join(" ou ")}.`,
        ),
      },
    },
  },

  "/sla-policy/versions/{versionId}": {
    get: {
      tags: ["Política de SLA"],
      summary: "Consultar versão da Política de SLA",
      description:
        "Devolve o detalhe completo de uma versão em qualquer estado. Exige `sla_policy:read`.",
      operationId: "getSlaPolicyVersion",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          name: "versionId",
          in: "path",
          required: true,
          schema: { type: "integer", minimum: 1, example: 2 },
        },
      ],
      responses: {
        "200": { description: "Detalhe da versão.", ...json("SlaPolicyVersion") },
        "400": error("Id de versão inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem a permissão `sla_policy:read`."),
        "404": error("Versão inexistente (`sla_policy_version_not_found`)."),
      },
    },
  },

  "/sla-policy/versions/{versionId}/activate": {
    post: {
      tags: ["Política de SLA"],
      summary: "Ativar ou reativar versão da Política de SLA",
      description:
        "Ativa explicitamente a versão — rascunho na primeira ativação ou substituída, em reativação —, marca a anterior como substituída e registra autor, momento, vigência e data de corte na mesma transação. O conteúdo da versão nunca muda; `activatedAt`/`effectiveFrom`/`cutoverAt` passam a refletir esta ativação, e o histórico completo fica na auditoria. O corpo é opcional: sem `justification`, a auditoria usa a justificativa da criação da versão. Exige `sla_policy:manage`. O cache da versão vigente é invalidado após o commit.",
      operationId: "activateSlaPolicyVersion",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          name: "versionId",
          in: "path",
          required: true,
          schema: { type: "integer", minimum: 1, example: 2 },
        },
      ],
      requestBody: {
        required: false,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ActivateSlaPolicyVersionRequest" },
          },
        },
      },
      responses: {
        "200": {
          description: "Versão vigente após a ativação.",
          ...json("SlaPolicyActiveResponse"),
        },
        "400": error("Id de versão ou corpo inválido (`validation_error`)."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem a permissão `sla_policy:manage`."),
        "404": error("Versão inexistente (`sla_policy_version_not_found`)."),
        "409": error("Versão já vigente (`sla_policy_version_already_active`)."),
      },
    },
  },
} as const;
