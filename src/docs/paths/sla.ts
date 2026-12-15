import { protocolParam } from "../components/parameters.ts";
import { error, json } from "../components/responses.ts";

export default {
  "/requests/{protocol}/sla": {
    get: {
      tags: ["SLA"],
      summary: "Consultar o estado da pausa de SLA",
      description:
        "Devolve a pausa em andamento, o histórico de pausas encerradas e o tempo pausado corrido. " +
        "`totalPausedMinutes` não é consumo oficial de SLA: o motor de horas úteis aplica o calendário. " +
        "A pausa é invisível ao Solicitante; a leitura exige a visão interna com custódia.",
      operationId: "getSlaPauseState",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      responses: {
        "200": { description: "Estado da pausa de SLA.", ...json("SlaPauseStateResponse") },
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem a chave `request:read`."),
        "404": error("Solicitação não encontrada ou fora da custódia."),
      },
    },
  },

  "/requests/{protocol}/sla/pause": {
    post: {
      tags: ["SLA"],
      summary: "Pausar o SLA",
      description:
        "Abre uma pausa com motivo, justificativa e descrição da dependência. " +
        "`requester` atende à espera pelo Solicitante; `third_party` exige fornecedor. " +
        "Só existe uma pausa aberta por solicitação e o Status terminal não aceita pausa.",
      operationId: "pauseSla",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/PauseSlaPayload" },
          },
        },
      },
      responses: {
        "200": {
          description: "Pausa aberta; estado atualizado.",
          ...json("SlaPauseStateResponse"),
        },
        "400": error("Payload inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem a chave `request:sla_pause`."),
        "404": error("Solicitação não encontrada ou fora da custódia."),
        "409": error("`sla_already_paused`, `sla_request_closed` ou conflito de concorrência."),
      },
    },
  },

  "/requests/{protocol}/sla/resume": {
    post: {
      tags: ["SLA"],
      summary: "Retomar o SLA",
      description:
        "Encerra a pausa aberta. A dependência deve ter sido recebida e registrada no MAAT; " +
        "a nota de retomada é opcional. Retomar sem pausa aberta responde `409`.",
      operationId: "resumeSla",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      requestBody: {
        required: false,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ResumeSlaPayload" },
          },
        },
      },
      responses: {
        "200": {
          description: "Pausa encerrada; estado atualizado.",
          ...json("SlaPauseStateResponse"),
        },
        "400": error("Payload inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem a chave `request:sla_pause`."),
        "404": error("Solicitação não encontrada ou fora da custódia."),
        "409": error("`sla_not_paused` ou conflito de concorrência."),
      },
    },
  },
};
