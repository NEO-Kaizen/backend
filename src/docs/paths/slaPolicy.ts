import { SLA_POLICY_STATES } from "../../shared/types/sla.ts";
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
        "Cria uma versão em `draft` com payload atômico. Exige `sla_policy:manage`. A versão é imutável; correções geram outra versão. Códigos estáveis: `validation_error`, `sla_stage_unknown`, `sla_stage_duplicate`, `sla_stage_incomplete`, `sla_target_stage_invalid`, `sla_target_incomplete`, `sla_target_context_invalid`, `sla_enabled_target_conflict`, `sla_development_bounds_invalid`, `sla_threshold_invalid`, `sla_calendar_interval_duplicate`, `sla_holiday_duplicate`.",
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
        "409": error("Meta em etapa com SLA desabilitado (`sla_enabled_target_conflict`)."),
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
      summary: "Ativar versão da Política de SLA",
      description:
        "Ativa explicitamente a versão, marca a anterior como substituída e registra autor, momento, vigência e data de corte na mesma transação. Exige `sla_policy:manage`. O cache da versão vigente é invalidado após o commit.",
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
      responses: {
        "200": {
          description: "Versão vigente após a ativação.",
          ...json("SlaPolicyActiveResponse"),
        },
        "400": error("Id de versão inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem a permissão `sla_policy:manage`."),
        "404": error("Versão inexistente (`sla_policy_version_not_found`)."),
        "409": error(
          "Versão já vigente (`sla_policy_version_already_active`) ou substituída (`sla_policy_version_immutable`).",
        ),
      },
    },
  },
} as const;
