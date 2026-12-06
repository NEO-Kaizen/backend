import { error } from "../components/responses.ts";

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
} as const;
