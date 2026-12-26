export const QueueMetrics = {
  type: "object",
  required: ["totalRequests", "unassignedRequests", "inProgressRequests", "overdueRequests"],
  properties: {
    totalRequests: { type: "integer", example: 128 },
    unassignedRequests: { type: "integer", example: 31 },
    inProgressRequests: { type: "integer", example: 54 },
    overdueRequests: {
      type: "integer",
      nullable: true,
      example: 9,
      description:
        "Indicador oficial de atrasadas: resultado válido e aplicável do motor de SLA. `null` quando o motor não está disponível; nunca usa `desired_deadline` como substituto.",
    },
    stoppedRequests: {
      type: "integer",
      description: "Abertas paradas por inatividade; independe da disponibilidade do motor.",
    },
    slaOverdueRequests: {
      type: "integer",
      nullable: true,
      description: "Alias de compatibilidade com a mesma autoridade de `overdueRequests`.",
    },
    slaIndeterminateRequests: {
      type: "integer",
      description: "Abertas sem resultado válido atual, com o motor disponível.",
    },
    slaUnavailableRequests: {
      type: "integer",
      description: "Abertas quando a publicação do motor não está disponível.",
    },
  },
};

export const QueueAssignee = {
  type: "object",
  required: ["id", "name"],
  properties: {
    id: { type: "string", description: "`users.user_id` como string." },
    name: { type: "string" },
  },
};

export const QueueItem = {
  type: "object",
  required: [
    "protocol",
    "createdAt",
    "processName",
    "priority",
    "status",
    "assignee",
    "assigneeId",
    "mappingAssignee",
    "requesterName",
    "requesterAvatarUrl",
    "requesterEmail",
  ],
  properties: {
    monitoring: {
      type: "object",
      nullable: true,
      description:
        "Presente para quem possui `queue:read`. Nulo apenas quando o item não participa do conjunto autorizado; encerradas não recebem sinais.",
      required: [
        "isStopped",
        "isSlaOverdue",
        "requiresAttention",
        "entryOrder",
        "lastActivityAt",
        "ageMilliseconds",
        "idleMilliseconds",
      ],
      properties: {
        isStopped: { type: "boolean" },
        isSlaOverdue: {
          type: "boolean",
          nullable: true,
          description:
            "Nulo quando indeterminado ou indisponível; `slaState` distingue os dois. A classificação é sempre a publicada.",
        },
        slaState: {
          type: "string",
          enum: ["valid", "indeterminate", "unavailable"],
          description:
            "`valid`: resultado atual do motor; `indeterminate`: motor disponível sem resultado válido; `unavailable`: publicação do motor indisponível.",
        },
        slaClassification: {
          type: "string",
          nullable: true,
          enum: ["em-curso", "no-limite", "violado", "cumprido", null],
          description: "Classificação publicada pelo Motor de SLA. Nula quando não há publicação.",
        },
        slaReasons: {
          type: "array",
          nullable: true,
          description:
            "Motivos curados da indeterminação (apenas quando isSlaOverdue é nulo). Não expõe payload interno.",
          items: {
            type: "object",
            required: ["code", "label"],
            properties: {
              code: {
                type: "string",
                enum: [
                  "sem-avaliacao",
                  "sem-prioridade",
                  "aguardando-publicacao",
                  "politica-inaplicavel",
                  "configuracao-incompleta",
                  "historico-insuficiente",
                  "informacao-insuficiente",
                  "nao-classificado",
                ],
              },
              label: { type: "string" },
              stage: { type: "string" },
              policyVersion: { type: "string" },
            },
          },
        },
        requiresAttention: {
          type: "boolean",
          description:
            "Sinal individual: parada ou com atraso oficial. Não há indicador agregado de atenção.",
        },
        entryOrder: {
          type: "integer",
          description:
            "Posição por abertura e ID no conjunto autorizado antes dos filtros, iniciando em 1.",
        },
        lastActivityAt: { type: "string", format: "date-time" },
        ageMilliseconds: { type: "integer", format: "int64" },
        idleMilliseconds: { type: "integer", format: "int64" },
      },
    },
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    createdAt: { type: "string", format: "date-time" },
    processName: { type: "string", example: "Conciliação bancária mensal" },
    priority: {
      type: "string",
      enum: ["Baixa", "Média", "Alta", "Crítica"],
      nullable: true,
      example: "Alta",
    },
    status: { type: "string", example: "Em triagem" },
    assignee: { type: "string", nullable: true, example: "Analista Teste" },
    assigneeId: {
      type: "string",
      nullable: true,
      description: "`users.user_id` do responsável de triagem, como string.",
      example: "20",
    },
    mappingAssignee: {
      type: "string",
      nullable: true,
      description:
        "Nome do Designado do mapeamento (`requests.mapping_professional_id`). `null` sem designação.",
      example: "Analista Mapeamento",
    },
    requesterName: { type: "string", example: "Fabio Solicitante" },
    requesterAvatarUrl: {
      type: "string",
      nullable: true,
      description:
        "Foto de perfil da conta vinculada ao solicitante. `null` sem conta vinculada ou sem foto.",
      example: "/uploads/avatars/101-foto.jpg",
    },
    requesterEmail: { type: "string", format: "email", example: "fabio.solicitante@email.com" },
  },
};

export const QueueResponse = {
  type: "object",
  required: ["data", "page", "pageSize", "total", "totalPages", "assignees", "departments"],
  properties: {
    data: { type: "array", items: { $ref: "#/components/schemas/QueueItem" } },
    page: { type: "integer", example: 1 },
    pageSize: { type: "integer", example: 10 },
    total: { type: "integer", example: 42 },
    totalPages: { type: "integer", example: 5 },
    assignees: {
      type: "array",
      description: "Responsáveis atribuíveis para o filtro da fila.",
      items: { $ref: "#/components/schemas/QueueAssignee" },
    },
    departments: {
      type: "array",
      description:
        "Departamentos distintos e globais do solicitante, ordenados; não dependem dos filtros nem da paginação.",
      items: { type: "string" },
      example: ["Desenvolvimento", "Financeiro"],
    },
  },
};

export const MappingParticipant = {
  type: "object",
  required: ["id", "name", "email"],
  properties: {
    id: {
      type: "string",
      nullable: true,
      description: "`users.user_id` como string; `null` para participante externo.",
    },
    name: { type: "string" },
    email: { type: "string", format: "email" },
  },
};

export const MappingParticipantInput = {
  type: "object",
  required: ["name", "email"],
  properties: {
    id: {
      type: "string",
      description:
        "`users.user_id` (string numérica). Ausente = participante externo; o nome/e-mail do payload é usado.",
    },
    name: { type: "string" },
    email: { type: "string", format: "email" },
  },
};

export const MappingAssignee = {
  type: "object",
  required: ["id", "userId", "name", "email", "jobTitle"],
  properties: {
    id: {
      type: "string",
      format: "uuid",
      description: "`details_professional.professional_id`.",
    },
    userId: { type: "string", description: "`users.user_id` como string." },
    name: { type: "string" },
    email: { type: "string", format: "email" },
    jobTitle: { type: "string", nullable: true },
  },
};

export const MappingResponse = {
  type: "object",
  required: [
    "protocol",
    "id",
    "targetStatus",
    "scheduledFor",
    "durationMinutes",
    "modality",
    "meetingLink",
    "location",
    "participants",
    "notes",
    "mappingAssignee",
    "appointmentStatus",
    "confirmedAt",
    "cancelledAt",
    "cancellationReason",
    "rescheduledFromId",
    "rescheduledAt",
    "rescheduleReason",
  ],
  properties: {
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    id: {
      type: "string",
      format: "uuid",
      nullable: true,
      description: "`mapping_id` (uuid); `null` no estado vazio.",
    },
    targetStatus: {
      type: "integer",
      nullable: true,
      description: "`PortalStatus.id` de destino registrado no mapeamento.",
    },
    scheduledFor: { type: "string", format: "date-time", nullable: true },
    durationMinutes: { type: "integer", minimum: 15, maximum: 480, nullable: true },
    modality: { type: "string", enum: ["REMOTE", "IN_PERSON", null], nullable: true },
    meetingLink: { type: "string", nullable: true },
    location: { type: "string", nullable: true },
    participants: {
      type: "array",
      items: { $ref: "#/components/schemas/MappingParticipant" },
    },
    notes: { type: "string", nullable: true },
    mappingAssignee: {
      type: "object",
      allOf: [{ $ref: "#/components/schemas/MappingAssignee" }],
      nullable: true,
    },
    appointmentStatus: {
      type: "string",
      enum: ["SCHEDULED", "CONFIRMED", "CANCELLED", "RESCHEDULED"],
      nullable: true,
      description:
        "Ciclo do agendamento. `null` para rascunho e conclusões em Status diferente de `Mapeamento agendado` (id 6).",
    },
    confirmedAt: { type: "string", format: "date-time", nullable: true },
    cancelledAt: { type: "string", format: "date-time", nullable: true },
    cancellationReason: { type: "string", nullable: true },
    rescheduledFromId: {
      type: "string",
      format: "uuid",
      nullable: true,
      description: "`mapping_id` do agendamento substituído pelo reagendamento.",
    },
    rescheduledAt: { type: "string", format: "date-time", nullable: true },
    rescheduleReason: { type: "string", nullable: true },
  },
};

export const MappingHistoryResponse = {
  allOf: [
    { $ref: "#/components/schemas/MappingResponse" },
    {
      type: "object",
      properties: {
        justification: {
          type: "string",
          nullable: true,
          description: "Justificativa interna da conclusão (somente registro).",
        },
        lastTechnicalMessage: {
          type: "string",
          nullable: true,
          description: "Snapshot do retorno público da conclusão (somente registro).",
        },
      },
    },
  ],
};

export const MappingPayload = {
  type: "object",
  required: ["completeMapping"],
  description:
    "Campo ausente mantém o valor atual; `null` limpa (exceto `targetStatus`/`justification`/`lastTechnicalMessage`, usados somente na conclusão). `participants` presente substitui a lista por completo. Modalidade REMOTE exige `meetingLink` e IN_PERSON exige `location`, inclusive em rascunho.",
  properties: {
    id: { type: "string", format: "uuid", description: "`mapping_id` quando já existe." },
    mappingAssigneeId: {
      type: "string",
      format: "uuid",
      nullable: true,
      description:
        "`details_professional.professional_id` do executor do mapeamento (`mappings.professional_id`). Não altera a custódia em `requests.mapping_professional_id`. Exige `request:assign` + Custódia do Responsável da triagem ou do mapeamento corrente (na matriz base, Administrador/Admin Root).",
    },
    scheduledFor: { type: "string", format: "date-time", nullable: true },
    durationMinutes: { type: "integer", minimum: 15, maximum: 480, nullable: true },
    modality: { type: "string", enum: ["REMOTE", "IN_PERSON", null], nullable: true },
    meetingLink: { type: "string", nullable: true },
    location: { type: "string", nullable: true },
    participants: {
      type: "array",
      items: { $ref: "#/components/schemas/MappingParticipantInput" },
    },
    notes: { type: "string", nullable: true },
    completeMapping: {
      type: "boolean",
      description: "Exclusivo do PUT (não aparece na resposta).",
    },
    targetStatus: {
      type: "integer",
      minimum: 1,
      maximum: 50,
      description:
        "Obrigatório quando `completeMapping: true`; precisa ter `mappingMode = conclusion_only` e não ser restrito.",
    },
    justification: {
      type: "string",
      minLength: 1,
      maxLength: 4000,
      description:
        "Obrigatória ao concluir para destino diferente de `Mapeamento agendado` (id 6).",
    },
    lastTechnicalMessage: {
      type: "string",
      minLength: 1,
      maxLength: 4000,
      nullable: true,
      description:
        "Obrigatório quando o Status de destino é público (`isPublic = true`). Ignorado quando o destino é `Mapeamento agendado` (id 6).",
    },
  },
};

export const MappingAppointment = {
  type: "object",
  required: [
    "id",
    "status",
    "scheduledFor",
    "durationMinutes",
    "modality",
    "meetingLink",
    "location",
    "participants",
    "notes",
    "mappingAssignee",
    "confirmedAt",
    "cancelledAt",
    "cancellationReason",
    "rescheduledFromId",
    "rescheduledAt",
    "rescheduleReason",
    "createdAt",
    "updatedAt",
  ],
  properties: {
    id: { type: "string", format: "uuid", description: "`mapping_id` da reunião." },
    status: {
      type: "string",
      enum: ["SCHEDULED", "CONFIRMED", "CANCELLED", "RESCHEDULED"],
    },
    scheduledFor: { type: "string", format: "date-time" },
    durationMinutes: { type: "integer", minimum: 15, maximum: 480 },
    modality: { type: "string", enum: ["REMOTE", "IN_PERSON"] },
    meetingLink: { type: "string", nullable: true },
    location: { type: "string", nullable: true },
    participants: {
      type: "array",
      items: { $ref: "#/components/schemas/MappingParticipant" },
    },
    notes: { type: "string", nullable: true },
    mappingAssignee: {
      type: "object",
      allOf: [{ $ref: "#/components/schemas/MappingAssignee" }],
      nullable: true,
    },
    confirmedAt: { type: "string", format: "date-time", nullable: true },
    cancelledAt: { type: "string", format: "date-time", nullable: true },
    cancellationReason: { type: "string", nullable: true },
    rescheduledFromId: { type: "string", format: "uuid", nullable: true },
    rescheduledAt: { type: "string", format: "date-time", nullable: true },
    rescheduleReason: { type: "string", nullable: true },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time", nullable: true },
  },
};

export const MappingAppointmentHistoryEntry = {
  type: "object",
  required: ["id", "appointmentId", "action", "scheduledFor", "reason", "actor", "occurredAt"],
  properties: {
    id: { type: "string", format: "uuid", description: "`event_id`." },
    appointmentId: { type: "string", format: "uuid" },
    action: {
      type: "string",
      enum: ["CREATED", "CONFIRMED", "CANCELLED", "RESCHEDULED"],
    },
    scheduledFor: { type: "string", format: "date-time", nullable: true },
    reason: { type: "string", nullable: true },
    actor: {
      type: "object",
      nullable: true,
      required: ["id", "name"],
      properties: {
        id: { type: "string", description: "`users.user_id` como string.", nullable: true },
        name: { type: "string", nullable: true },
      },
    },
    occurredAt: { type: "string", format: "date-time" },
  },
};

export const MappingAppointmentsResponse = {
  type: "object",
  required: ["protocol", "appointments", "history"],
  properties: {
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    appointments: {
      type: "array",
      description: "Agendamentos do ciclo atual, do mais recente para o mais antigo.",
      items: { $ref: "#/components/schemas/MappingAppointment" },
    },
    history: {
      type: "array",
      description: "Ações do ciclo atual em ordem cronológica (mais antigo primeiro).",
      items: { $ref: "#/components/schemas/MappingAppointmentHistoryEntry" },
    },
  },
};

export const CreateMappingAppointmentPayload = {
  type: "object",
  required: ["scheduledFor", "durationMinutes", "modality"],
  description:
    "Cria o agendamento concluindo o mapeamento para `Mapeamento agendado` (id 6). Exige reunião completa: modalidade REMOTE com `meetingLink` ou IN_PERSON com `location`.",
  properties: {
    scheduledFor: { type: "string", format: "date-time" },
    durationMinutes: { type: "integer", minimum: 15, maximum: 480 },
    modality: { type: "string", enum: ["REMOTE", "IN_PERSON"] },
    meetingLink: { type: "string", maxLength: 500, nullable: true },
    location: { type: "string", maxLength: 500, nullable: true },
    participants: {
      type: "array",
      maxItems: 20,
      items: { $ref: "#/components/schemas/MappingParticipantInput" },
    },
    notes: { type: "string", maxLength: 2000, nullable: true },
    mappingAssigneeId: {
      type: "string",
      format: "uuid",
      nullable: true,
      description:
        "`details_professional.professional_id` do executor. Exige `request:assign` + Custódia da linha.",
    },
  },
};

export const CancelMappingAppointmentPayload = {
  type: "object",
  required: ["reason"],
  properties: {
    reason: {
      type: "string",
      minLength: 1,
      maxLength: 2000,
      description: "Motivo do cancelamento, persistido no histórico do agendamento.",
    },
  },
};

export const RescheduleMappingAppointmentPayload = {
  type: "object",
  required: ["scheduledFor"],
  description:
    "Campos ausentes herdam o agendamento vigente; a reunião resultante precisa continuar completa.",
  properties: {
    scheduledFor: { type: "string", format: "date-time" },
    durationMinutes: { type: "integer", minimum: 15, maximum: 480 },
    modality: { type: "string", enum: ["REMOTE", "IN_PERSON"] },
    meetingLink: { type: "string", maxLength: 500, nullable: true },
    location: { type: "string", maxLength: 500, nullable: true },
    participants: {
      type: "array",
      maxItems: 20,
      items: { $ref: "#/components/schemas/MappingParticipantInput" },
    },
    notes: { type: "string", maxLength: 2000, nullable: true },
    mappingAssigneeId: {
      type: "string",
      format: "uuid",
      nullable: true,
      description:
        "`details_professional.professional_id` do executor. Exige `request:assign` + Custódia da linha.",
    },
    reason: {
      type: "string",
      minLength: 1,
      maxLength: 2000,
      description: "Motivo do reagendamento, persistido no histórico.",
    },
  },
};
