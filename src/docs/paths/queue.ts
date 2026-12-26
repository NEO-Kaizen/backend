import {
  appointmentIdParam,
  createdFromParam,
  createdToParam,
  departmentParam,
  protocolParam,
  searchParam,
  sortByParam,
  sortOrderParam,
} from "../components/parameters.ts";
import { error, json } from "../components/responses.ts";

export default {
  "/queue/metrics": {
    get: {
      tags: ["Fila de atendimento"],
      summary: "Métricas da fila",
      description:
        "Métricas consolidadas da fila. `queue:read` em `assigned` considera apenas as solicitações em que o ator é Responsável (triagem ou mapeamento); `all` vê o total.",
      operationId: "getQueueMetrics",
      security: [{ cookieAuth: [] }],
      responses: {
        "200": { description: "Métricas da fila.", ...json("QueueMetrics") },
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `queue:read`."),
      },
    },
  },

  "/queue": {
    get: {
      tags: ["Fila de atendimento"],
      summary: "Listar fila de atendimento",
      description:
        "Listagem paginada da fila com busca por conteúdo, filtros por data/departamento e ordenação. " +
        "As datas comparam `created_at` em UTC e são inclusivas nas duas pontas. " +
        "Os filtros são combináveis entre si e com `search`. `queue:read` em `assigned` vê apenas as solicitações sob sua responsabilidade; `all` vê todas. A busca por notas internas usa a custódia de `internal_note:read`.",
      operationId: "getQueue",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          in: "query",
          name: "monitoring",
          description:
            "Requer `queue:read`. Filtra abertas antes de paginar. `overdue` e `indeterminate` exigem a publicação do motor disponível; `stopped` independe dela.",
          schema: { type: "string", enum: ["stopped", "overdue", "indeterminate"] },
        },
        {
          name: "page",
          in: "query",
          required: true,
          schema: { type: "integer", minimum: 1, example: 1 },
        },
        {
          name: "pageSize",
          in: "query",
          required: true,
          schema: { type: "integer", minimum: 1, maximum: 100, example: 10 },
        },
        searchParam,
        {
          name: "status",
          in: "query",
          required: false,
          description: "Nome exato de um status; valor inexistente não é validado contra o banco.",
          schema: { type: "string", maxLength: 100, example: "Em triagem" },
        },
        {
          name: "priority",
          in: "query",
          required: false,
          schema: {
            type: "string",
            enum: ["Baixa", "Média", "Alta", "Crítica", "nenhum"],
          },
        },
        {
          name: "assigneeId",
          in: "query",
          required: false,
          description:
            "`details_professional.professional_id` (UUID), `users.user_id` numérico ou `unassigned`.",
          schema: { type: "string" },
        },
        {
          name: "unassigned",
          in: "query",
          required: false,
          description:
            "`true`/`1` lista apenas sem responsável. Não pode ser combinado com `assigneeId` diferente de `unassigned`.",
          schema: { type: "string", enum: ["true", "1", "false", "0"] },
        },
        createdFromParam,
        createdToParam,
        departmentParam,
        sortByParam,
        sortOrderParam,
      ],
      responses: {
        "200": { description: "Página da fila.", ...json("QueueResponse") },
        "400": error("Parâmetros ausentes ou inválidos."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `queue:read`."),
        "503": error("Filtro de SLA sem publicação do motor disponível."),
      },
    },
  },

  "/queue/requests/{protocol}/mapping": {
    get: {
      tags: ["Fila de atendimento"],
      summary: "Consultar mapeamento da solicitação",
      description: "Retorna o mapeamento mais recente ou o estado vazio (`id: null`).",
      operationId: "getMapping",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      responses: {
        "200": { description: "Mapeamento atual.", ...json("MappingResponse") },
        "401": error("Sem sessão ou token inválido."),
        "403": error(
          "Sem `mapping:read` ou Custódia do Responsável da triagem ou do mapeamento corrente.",
        ),
        "404": error("Protocolo inexistente."),
      },
    },
    put: {
      tags: ["Fila de atendimento"],
      summary: "Criar ou atualizar mapeamento",
      description:
        "Campo ausente mantém o valor atual; `null` limpa; `participants` substitui a lista por completo. " +
        "`completeMapping: true` exige `targetStatus`; quando o destino é `Mapeamento agendado` (id 6), exige reunião válida (modalidade, data, duração e link/local); " +
        "para os demais destinos exige `justification` e, se o destino for público, `lastTechnicalMessage`. " +
        "Conteúdo exige `mapping:write` + Custódia do mapeamento corrente; designação (`mappingAssigneeId`) exige `request:assign` + Custódia do Responsável da triagem ou do mapeamento corrente.",
      operationId: "putMapping",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/MappingPayload" },
            examples: {
              conclusao: {
                summary: "Concluir mapeamento com designação",
                value: {
                  mappingAssigneeId: "550e8400-e29b-41d4-a716-446655440000",
                  participants: [
                    { id: "123", name: "João Silva", email: "joao@empresa.com" },
                    { name: "Externo", email: "externo@email.com" },
                  ],
                  notes: "Ajuste de horário acordado",
                  completeMapping: true,
                  targetStatus: 6,
                  justification: "Conclusão do mapeamento por acordo entre as partes",
                  lastTechnicalMessage: "Seu mapeamento foi concluído.",
                },
              },
              semConclusao: {
                summary: "Atualizar dados sem concluir",
                value: {
                  scheduledFor: "2026-11-20T10:30:00-03:00",
                  durationMinutes: 60,
                  modality: "REMOTE",
                  meetingLink: "https://meet.exemplo.com/sala",
                  location: null,
                  participants: [{ id: "123", name: "João Silva", email: "joao@empresa.com" }],
                  notes: "Reunião remota confirmada",
                  mappingAssigneeId: null,
                  completeMapping: false,
                },
              },
            },
          },
        },
      },
      responses: {
        "200": { description: "Mapeamento atualizado.", ...json("MappingResponse") },
        "400": error("Payload malformado ou vazio."),
        "401": error("Sem sessão ou token inválido."),
        "403": error(
          "Sem `mapping:write` (conteúdo) ou `request:assign` (designação), ou sem Custódia compatível.",
        ),
        "404": error("Protocolo ou mapeamento inexistente."),
        "409": error("Conflito de concorrência na transição."),
        "422": error("Erro de validação de campos ou estado."),
      },
    },
  },

  "/queue/requests/{protocol}/mapping/appointments": {
    get: {
      tags: ["Fila de atendimento"],
      summary: "Listar agendamentos de reunião do mapeamento",
      description:
        "Retorna os agendamentos do ciclo atual (mais recente primeiro) e o histórico de ações em ordem cronológica. " +
        "A reabertura da solicitação arquiva o ciclo anterior: apenas agendamentos criados após `last_reopened_at` aparecem.",
      operationId: "listMappingAppointments",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      responses: {
        "200": { description: "Agendamentos e histórico.", ...json("MappingAppointmentsResponse") },
        "401": error("Sem sessão ou token inválido."),
        "403": error(
          "Sem `mapping:read` ou Custódia do Responsável da triagem ou do mapeamento corrente.",
        ),
        "404": error("Protocolo inexistente."),
      },
    },
    post: {
      tags: ["Fila de atendimento"],
      summary: "Criar agendamento de reunião",
      description:
        "Conclui o mapeamento para `Mapeamento agendado` (id 6) e registra o agendamento. " +
        "Exige reunião completa: `REMOTE` com `meetingLink` ou `IN_PERSON` com `location`. " +
        "Recusa (`409`) quando já existe agendamento vigente (`SCHEDULED`/`CONFIRMED`): nesse caso use o reagendamento. " +
        "Requer `mapping:write` + Custódia do mapeamento corrente; designação exige também `request:assign`.",
      operationId: "createMappingAppointment",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/CreateMappingAppointmentPayload" },
            examples: {
              remoto: {
                summary: "Reunião remota",
                value: {
                  scheduledFor: "2026-11-20T10:30:00-03:00",
                  durationMinutes: 60,
                  modality: "REMOTE",
                  meetingLink: "https://meet.exemplo.com/sala",
                  notes: "Reunião remota confirmada",
                  mappingAssigneeId: "550e8400-e29b-41d4-a716-446655440000",
                },
              },
              presencial: {
                summary: "Reunião presencial",
                value: {
                  scheduledFor: "2026-11-20T14:00:00-03:00",
                  durationMinutes: 90,
                  modality: "IN_PERSON",
                  location: "Sala 3 — sede",
                },
              },
            },
          },
        },
      },
      responses: {
        "201": { description: "Agendamento criado.", ...json("MappingResponse") },
        "400": error("Payload malformado ou corpo vazio."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `mapping:write`/`request:assign` ou sem Custódia compatível."),
        "404": error("Protocolo inexistente."),
        "409": error("Já existe agendamento vigente para a solicitação."),
        "422": error("Reunião incompleta ou estado inválido."),
      },
    },
  },

  "/queue/requests/{protocol}/mapping/appointments/{appointmentId}/confirm": {
    post: {
      tags: ["Fila de atendimento"],
      summary: "Confirmar agendamento de reunião",
      description:
        "Confirma um agendamento `SCHEDULED`. Confirmação repetida é idempotente: devolve o estado atual sem duplicar histórico. " +
        "Requer `mapping:write` + Custódia do mapeamento corrente.",
      operationId: "confirmMappingAppointment",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam, appointmentIdParam],
      responses: {
        "200": { description: "Agendamento confirmado.", ...json("MappingResponse") },
        "400": error("Identificador do agendamento inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `mapping:write` ou sem Custódia compatível."),
        "404": error("Protocolo ou agendamento inexistente."),
        "409": error("Agendamento não está `SCHEDULED`."),
        "422": error("Solicitação encerrada ou restrita."),
      },
    },
  },

  "/queue/requests/{protocol}/mapping/appointments/{appointmentId}/cancel": {
    post: {
      tags: ["Fila de atendimento"],
      summary: "Cancelar agendamento de reunião",
      description:
        "Cancela um agendamento vigente (`SCHEDULED`/`CONFIRMED`) com motivo obrigatório. " +
        "Limpa `requests.meeting_scheduled_for`/`meeting_link` sem alterar o Status da solicitação. " +
        "Requer `mapping:write` + Custódia do mapeamento corrente.",
      operationId: "cancelMappingAppointment",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam, appointmentIdParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/CancelMappingAppointmentPayload" },
            examples: {
              motivo: {
                summary: "Motivo informado",
                value: { reason: "Reunião remarcada a pedido do solicitante." },
              },
            },
          },
        },
      },
      responses: {
        "200": { description: "Agendamento cancelado.", ...json("MappingResponse") },
        "400": error("Identificador do agendamento ou payload inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `mapping:write` ou sem Custódia compatível."),
        "404": error("Protocolo ou agendamento inexistente."),
        "409": error("Agendamento não está vigente (`SCHEDULED`/`CONFIRMED`)."),
        "422": error("Solicitação encerrada ou restrita."),
      },
    },
  },

  "/queue/requests/{protocol}/mapping/appointments/{appointmentId}/reschedule": {
    post: {
      tags: ["Fila de atendimento"],
      summary: "Reagendar reunião de mapeamento",
      description:
        "Marca o agendamento vigente como `RESCHEDULED` e cria um novo agendamento `SCHEDULED` vinculado por `rescheduledFromId`. " +
        "Campos ausentes herdam o agendamento anterior; `scheduledFor` é obrigatório e a reunião resultante precisa continuar completa. " +
        "Requer `mapping:write` + Custódia do mapeamento corrente; designação exige também `request:assign`.",
      operationId: "rescheduleMappingAppointment",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam, appointmentIdParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/RescheduleMappingAppointmentPayload" },
            examples: {
              novaData: {
                summary: "Nova data com motivo",
                value: {
                  scheduledFor: "2026-11-25T09:00:00-03:00",
                  reason: "Indisponibilidade do solicitante na data anterior.",
                },
              },
            },
          },
        },
      },
      responses: {
        "200": { description: "Novo agendamento criado.", ...json("MappingResponse") },
        "400": error("Identificador do agendamento ou payload inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `mapping:write`/`request:assign` ou sem Custódia compatível."),
        "404": error("Protocolo ou agendamento inexistente."),
        "409": error("Agendamento não está vigente (`SCHEDULED`/`CONFIRMED`)."),
        "422": error("Reunião resultante incompleta, solicitação encerrada ou restrita."),
      },
    },
  },
};
