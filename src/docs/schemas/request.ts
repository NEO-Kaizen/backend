const dateTime = { type: "string", format: "date-time" } as const;
const nullableDateTime = { type: "string", format: "date-time", nullable: true } as const;
const nullableString = { type: "string", nullable: true } as const;

/** Vocabulário de exibição dos status do ciclo de vida. */
export const RequestStatus = {
  type: "string",
  description:
    "Nome do Status do ciclo de vida (`statuses.name`). O catálogo é administrável em `PATCH /portal-config/statuses`; os 18 valores semeados (ids 1–17 e 19; o id 18 não existe) são a referência base.",
  example: "Em triagem",
};

export const RequestPriority = {
  type: "string",
  enum: ["Baixa", "Média", "Alta", "Crítica"],
  example: "Alta",
};

export const RequestCategory = {
  type: "string",
  description:
    "Nome da categoria da solicitação (`categories.name`). O cadastro é administrável em `PATCH /portal-config/categories`; os 10 nomes base são: Automação, Melhoria de processo, Indicador, Dashboard ou relatório, Análise de dados, Padronização, Revisão de processo, Apoio técnico, Estudo de viabilidade, Outros.",
  maxLength: 40,
  example: "Automação",
};

/**
 * `YesNoDetail` — `false` para "Não"; string (inclusive vazia) para "Sim" +
 * detalhamento. Chave ausente quando o campo opcional não foi respondido.
 */
export const YesNoDetail = {
  oneOf: [{ type: "boolean", enum: [false] }, { type: "string" }],
  description: '`false` = "Não"; string = "Sim" + detalhamento.',
  example: "Planilha compartilhada no SharePoint",
};

export const RequesterBlock = {
  type: "object",
  required: ["fullName", "corporateEmail", "area", "manager"],
  properties: {
    fullName: { type: "string", maxLength: 150, example: "Maria Silva" },
    corporateEmail: {
      type: "string",
      format: "email",
      maxLength: 254,
      example: "maria.silva@empresa.com",
    },
    area: { type: "string", maxLength: 100, example: "TI" },
    department: { type: "string", maxLength: 100, example: "Desenvolvimento" },
    manager: { type: "string", maxLength: 150, example: "José Silva" },
    additionalContact: {
      type: "string",
      maxLength: 100,
      description: "Telefone, ramal ou e-mail secundário.",
      example: "+55 11 99999-0000",
    },
  },
};

export const DemandBlock = {
  type: "object",
  required: [
    "title",
    "requestType",
    "category",
    "processName",
    "description",
    "problem",
    "expectedResult",
    "justification",
  ],
  properties: {
    title: { type: "string", maxLength: 150, example: "Automatizar conciliação bancária" },
    requestType: { type: "string", maxLength: 80, example: "Automação" },
    category: { $ref: "#/components/schemas/RequestCategory" },
    processName: { type: "string", maxLength: 150, example: "Conciliação bancária mensal" },
    description: { type: "string", maxLength: 4000, example: "Descrição da necessidade." },
    problem: { type: "string", maxLength: 4000, example: "Problema ou oportunidade identificada." },
    expectedResult: { type: "string", maxLength: 4000, example: "Resultado esperado." },
    justification: { type: "string", maxLength: 4000, example: "Justificativa da solicitação." },
  },
};

export const OperationalBlock = {
  type: "object",
  required: [
    "processDescription",
    "processSteps",
    "systemsUsed",
    "executionFrequency",
    "volumetry",
    "peopleInvolved",
    "averageExecutionTime",
    "monthlyEffortHours",
    "hasManualControls",
    "mainRisks",
    "clientImpact",
    "operationalImpact",
    "desiredDeadline",
    "perceivedCriticality",
  ],
  properties: {
    processDescription: { type: "string", maxLength: 4000, example: "Descrição resumida." },
    processSteps: { type: "string", maxLength: 4000, example: "1. Receber; 2. Conferir." },
    systemsUsed: { type: "string", maxLength: 255, example: "Excel, SAP" },
    executionFrequency: { type: "string", maxLength: 50, example: "Mensal" },
    volumetry: { type: "string", maxLength: 100, example: "500 transações/mês" },
    peopleInvolved: { type: "integer", minimum: 1, example: 2 },
    averageExecutionTime: { type: "string", maxLength: 60, example: "15 minutos" },
    monthlyEffortHours: { type: "number", minimum: 0, example: 16.5 },
    hasManualControls: { $ref: "#/components/schemas/YesNoDetail" },
    mainRisks: { type: "string", maxLength: 2000, example: "Risco de divergência." },
    clientImpact: { type: "string", maxLength: 2000, example: "Impacto no cliente interno." },
    operationalImpact: {
      type: "string",
      enum: ["Baixo", "Médio", "Alto", "Crítico"],
      example: "Médio",
    },
    desiredDeadline: { type: "string", format: "date", example: "2026-12-31" },
    perceivedCriticality: { $ref: "#/components/schemas/RequestPriority" },
  },
};

export const ComplementaryBlock = {
  type: "object",
  properties: {
    hasProcessDocumentation: { $ref: "#/components/schemas/YesNoDetail" },
    hasSimilarSolution: { $ref: "#/components/schemas/YesNoDetail" },
    dependsOnOtherAreas: { $ref: "#/components/schemas/YesNoDetail" },
    handlesRestrictedInfo: { $ref: "#/components/schemas/YesNoDetail" },
    additionalNotes: { type: "string", maxLength: 2000 },
  },
};

const draftString = (maxLength: number) => ({ type: "string", maxLength });

const draftYesNo = { type: "string", enum: ["Sim", "Não", ""] } as const;
const draftOperationalImpact = {
  type: "string",
  enum: ["Baixo", "Médio", "Alto", "Crítico", ""],
} as const;
const draftCriticality = {
  type: "string",
  enum: ["Baixa", "Média", "Alta", "Crítica", ""],
} as const;
const draftStepNumber = { type: "integer", minimum: 1, maximum: 4 } as const;

export const RequestDraftFile = {
  type: "object",
  additionalProperties: false,
  required: ["id", "fileName", "mimeType", "sizeBytes"],
  properties: {
    id: { type: "string", minLength: 1, maxLength: 200 },
    fileName: { type: "string", minLength: 1, maxLength: 255 },
    mimeType: { type: "string", maxLength: 255 },
    sizeBytes: { type: "integer", minimum: 0 },
  },
};

export const RequestDraftIdentification = {
  type: "object",
  additionalProperties: false,
  required: ["fullName", "corporateEmail", "area", "department", "manager", "additionalContact"],
  properties: {
    fullName: draftString(150),
    corporateEmail: draftString(254),
    area: draftString(100),
    department: draftString(100),
    manager: draftString(150),
    additionalContact: draftString(100),
  },
};

export const RequestDraftDemand = {
  type: "object",
  additionalProperties: false,
  required: [
    "title",
    "category",
    "processName",
    "requestType",
    "description",
    "problem",
    "justification",
    "expectedResult",
  ],
  properties: {
    title: draftString(150),
    category: draftString(80),
    processName: draftString(150),
    requestType: draftString(80),
    description: draftString(4000),
    problem: draftString(4000),
    justification: draftString(4000),
    expectedResult: draftString(4000),
  },
};

export const RequestDraftOperational = {
  type: "object",
  additionalProperties: false,
  required: [
    "processDescription",
    "processSteps",
    "systemsUsed",
    "executionFrequency",
    "volumetry",
    "peopleInvolved",
    "averageExecutionTime",
    "monthlyEffortHours",
    "hasManualControls",
    "hasManualControlsDetail",
    "mainRisks",
    "clientImpact",
    "operationalImpact",
    "desiredDeadline",
    "perceivedCriticality",
  ],
  properties: {
    processDescription: draftString(4000),
    processSteps: draftString(4000),
    systemsUsed: draftString(255),
    executionFrequency: draftString(50),
    volumetry: draftString(100),
    peopleInvolved: draftString(500),
    averageExecutionTime: draftString(60),
    monthlyEffortHours: draftString(100),
    hasManualControls: draftYesNo,
    hasManualControlsDetail: draftString(1000),
    mainRisks: draftString(2000),
    clientImpact: draftString(2000),
    operationalImpact: draftOperationalImpact,
    desiredDeadline: draftString(50),
    perceivedCriticality: draftCriticality,
  },
};

export const RequestDraftComplementary = {
  type: "object",
  additionalProperties: false,
  required: [
    "hasProcessDocumentation",
    "hasProcessDocumentationDetail",
    "hasSimilarSolution",
    "hasSimilarSolutionDetail",
    "dependsOnOtherAreas",
    "dependsOnOtherAreasDetail",
    "handlesRestrictedInfo",
    "handlesRestrictedInfoDetail",
    "additionalNotes",
    "files",
    "preferredSchedule",
  ],
  properties: {
    hasProcessDocumentation: draftYesNo,
    hasProcessDocumentationDetail: draftString(1000),
    hasSimilarSolution: draftYesNo,
    hasSimilarSolutionDetail: draftString(1000),
    dependsOnOtherAreas: draftYesNo,
    dependsOnOtherAreasDetail: draftString(1000),
    handlesRestrictedInfo: draftYesNo,
    handlesRestrictedInfoDetail: draftString(1000),
    additionalNotes: draftString(2000),
    files: {
      type: "array",
      maxItems: 20,
      items: { $ref: "#/components/schemas/RequestDraftFile" },
    },
    preferredSchedule: {
      type: "array",
      maxItems: 3,
      items: draftString(50),
    },
  },
};

export const RequestDraftPayload = {
  type: "object",
  additionalProperties: false,
  required: [
    "version",
    "identification",
    "demand",
    "operational",
    "complementary",
    "currentStep",
    "completedSteps",
    "visitedSteps",
  ],
  properties: {
    version: { type: "integer", enum: [1] },
    identification: { $ref: "#/components/schemas/RequestDraftIdentification" },
    demand: { $ref: "#/components/schemas/RequestDraftDemand" },
    operational: { $ref: "#/components/schemas/RequestDraftOperational" },
    complementary: { $ref: "#/components/schemas/RequestDraftComplementary" },
    currentStep: draftStepNumber,
    completedSteps: {
      type: "array",
      maxItems: 4,
      items: draftStepNumber,
    },
    visitedSteps: {
      type: "array",
      maxItems: 4,
      items: draftStepNumber,
    },
  },
};

export const SaveRequestDraftPayload = {
  type: "object",
  additionalProperties: false,
  required: ["draft"],
  properties: {
    draft: { $ref: "#/components/schemas/RequestDraftPayload" },
  },
};

export const RequestDraftResponse = {
  type: "object",
  additionalProperties: false,
  required: ["draft", "updatedAt"],
  properties: {
    draft: {
      type: "object",
      nullable: true,
      allOf: [{ $ref: "#/components/schemas/RequestDraftPayload" }],
    },
    updatedAt: { type: "string", format: "date-time", nullable: true },
  },
};

export const CreateRequestPayload = {
  type: "object",
  required: ["requester", "demand", "operational"],
  properties: {
    requester: { $ref: "#/components/schemas/RequesterBlock" },
    demand: { $ref: "#/components/schemas/DemandBlock" },
    operational: { $ref: "#/components/schemas/OperationalBlock" },
    complementary: { $ref: "#/components/schemas/ComplementaryBlock" },
    schedulePreferences: {
      type: "array",
      maxItems: 3,
      items: { type: "string", example: "2026-09-15T13:30" },
      description: "Até 3 preferências de horário no formato `yyyy-mm-ddThh:mm`.",
    },
  },
};

export const CreateRequestResponse = {
  type: "object",
  required: ["protocol", "status", "createdAt"],
  properties: {
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    status: { $ref: "#/components/schemas/RequestStatus" },
    createdAt: dateTime,
  },
};

export const RequestSummary = {
  type: "object",
  required: [
    "protocol",
    "createdAt",
    "processName",
    "priority",
    "status",
    "assignee",
    "mappingAssignee",
    "requesterName",
    "requesterAvatarUrl",
  ],
  properties: {
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    createdAt: dateTime,
    processName: { type: "string", example: "Conciliação bancária mensal" },
    priority: {
      type: "string",
      allOf: [{ $ref: "#/components/schemas/RequestPriority" }],
      nullable: true,
      description: "`null` enquanto a solicitação não foi priorizada.",
    },
    status: { $ref: "#/components/schemas/RequestStatus" },
    assignee: { ...nullableString, example: "Analista Teste" },
    mappingAssignee: {
      ...nullableString,
      description:
        "Nome do Designado do mapeamento (`requests.mapping_professional_id`). `null` sem designação.",
      example: "Analista Mapeamento",
    },
    requesterName: { type: "string", example: "Maria Silva" },
    requesterAvatarUrl: {
      ...nullableString,
      description:
        "Foto de perfil da conta vinculada ao solicitante. Sempre `null` na consulta anônima por e-mail.",
      example: "/uploads/avatars/101-foto.jpg",
    },
  },
};

export const PaginatedRequestSummary = {
  type: "object",
  required: ["data", "page", "pageSize", "total", "totalPages"],
  properties: {
    data: { type: "array", items: { $ref: "#/components/schemas/RequestSummary" } },
    page: { type: "integer", example: 1 },
    pageSize: { type: "integer", example: 10 },
    total: { type: "integer", example: 3 },
    totalPages: { type: "integer", example: 1 },
  },
};

export const PublicMeeting = {
  type: "object",
  required: ["scheduledFor", "link"],
  properties: {
    scheduledFor: dateTime,
    link: { ...nullableString, example: "https://meet.exemplo.com/sala" },
  },
};

export const PublicRequestDetail = {
  type: "object",
  required: [
    "protocol",
    "demandTitle",
    "processName",
    "status",
    "assigneeName",
    "openedAt",
    "estimatedCompletion",
    "mappingDate",
    "meeting",
    "pendingIssues",
    "nextStep",
    "lastTechnicalMessage",
    "lastUpdate",
    "conclusion",
  ],
  properties: {
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    demandTitle: { type: "string", example: "Automatizar conciliação bancária" },
    processName: { type: "string", example: "Conciliação bancária mensal" },
    status: { $ref: "#/components/schemas/RequestStatus" },
    assigneeName: { ...nullableString, example: "Analista Teste" },
    openedAt: dateTime,
    estimatedCompletion: nullableDateTime,
    mappingDate: nullableDateTime,
    meeting: {
      type: "object",
      allOf: [{ $ref: "#/components/schemas/PublicMeeting" }],
      nullable: true,
    },
    pendingIssues: { type: "array", items: { type: "string" } },
    nextStep: { type: "string", example: "Aguardando mapeamento" },
    lastTechnicalMessage: {
      ...nullableString,
      example: "Sua solicitação avançou para mapeamento.",
    },
    lastUpdate: dateTime,
    conclusion: {
      type: "object",
      nullable: true,
      required: ["result", "justification"],
      properties: {
        result: { type: "string", example: "Elegível para avaliação" },
        justification: { type: "string" },
      },
    },
  },
};

export const Assignee = {
  type: "object",
  required: ["id", "name"],
  properties: {
    id: {
      ...nullableString,
      description: "`users.user_id` como string.",
      example: "20",
    },
    name: { ...nullableString, example: "Analista Teste" },
    email: { ...nullableString, example: "analista@empresa.com" },
  },
};

export const PrioritizationBlock = {
  type: "object",
  required: ["score", "maxScore", "label"],
  properties: {
    score: {
      type: "number",
      multipleOf: 0.1,
      nullable: true,
      minimum: 10,
      maximum: 50,
      description: "`null` até a prioritização ser avaliada.",
      example: 34.5,
    },
    maxScore: { type: "integer", enum: [50], example: 50 },
    label: { ...nullableString, example: "Alta" },
  },
};

export const PendingSummary = {
  type: "object",
  required: ["total", "requested", "responded", "validated"],
  properties: {
    total: { type: "integer", example: 3 },
    requested: { type: "integer", example: 1 },
    responded: { type: "integer", example: 1 },
    validated: { type: "integer", example: 1 },
  },
};

export const UnreadState = {
  type: "object",
  required: ["count", "hasUnread", "lastUnreadAt"],
  properties: {
    count: { type: "integer", example: 2 },
    hasUnread: { type: "boolean", example: true },
    lastUnreadAt: nullableDateTime,
  },
};

export const CorrectionAlert = {
  type: "object",
  required: ["count", "batchId"],
  properties: {
    count: { type: "integer", example: 2 },
    batchId: { type: "string", format: "uuid" },
  },
};

export const InternalAttachment = {
  type: "object",
  required: ["id", "fileName", "mimeType", "sizeBytes", "origin", "downloadUrl", "canDownload"],
  properties: {
    id: { type: "string", format: "uuid" },
    fileName: { type: "string", example: "comprovante.pdf" },
    mimeType: { type: "string", example: "application/pdf" },
    sizeBytes: { type: "integer", example: 1024 },
    origin: {
      type: "string",
      enum: ["request", "pending_item"],
      description: "Origem do anexo na solicitação.",
    },
    downloadUrl: {
      ...nullableString,
      example: "/requests/MAAT-8K3P-9X2M/attachments/9b2c1d8e-7f6a-4c5b-8a90-123456789abc",
    },
    canDownload: { type: "boolean", example: true },
  },
};

export const InternalRequestDetail = {
  type: "object",
  required: [
    "protocol",
    "status",
    "duplicateOfProtocol",
    "duplicateProtocols",
    "priority",
    "prioritization",
    "assignee",
    "correctionAlert",
    "pendingSummary",
    "unread",
    "requester",
    "demand",
    "operational",
    "schedulePreferences",
    "mappingDate",
    "meeting",
    "attachments",
    "openedAt",
    "lastUpdate",
    "internalObservations",
  ],
  properties: {
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    status: { $ref: "#/components/schemas/RequestStatus" },
    duplicateOfProtocol: {
      ...nullableString,
      description:
        "Protocolo da Solicitação principal quando esta é a duplicada; `null` caso contrário.",
      example: "MAAT-8K3P-9X2M",
    },
    duplicateProtocols: {
      type: "array",
      items: { type: "string" },
      description:
        "Protocolos das Solicitações duplicadas quando esta é a principal, em ordem determinística (`created_at`, id). Lista reversa exposta apenas na visão interna.",
      example: ["MAAT-BBBB-2222"],
    },
    priority: {
      type: "string",
      allOf: [{ $ref: "#/components/schemas/RequestPriority" }],
      nullable: true,
    },
    prioritization: { $ref: "#/components/schemas/PrioritizationBlock" },
    assignee: {
      type: "object",
      allOf: [{ $ref: "#/components/schemas/Assignee" }],
      nullable: true,
    },
    mappingAssignee: {
      type: "object",
      allOf: [{ $ref: "#/components/schemas/Assignee" }],
      nullable: true,
    },
    correctionAlert: {
      type: "object",
      allOf: [{ $ref: "#/components/schemas/CorrectionAlert" }],
      nullable: true,
    },
    pendingSummary: { $ref: "#/components/schemas/PendingSummary" },
    unread: { $ref: "#/components/schemas/UnreadState" },
    requester: { $ref: "#/components/schemas/RequesterBlock" },
    demand: { $ref: "#/components/schemas/DemandBlock" },
    operational: { $ref: "#/components/schemas/OperationalBlock" },
    complementary: { $ref: "#/components/schemas/ComplementaryBlock" },
    schedulePreferences: {
      type: "array",
      nullable: true,
      items: { type: "string" },
    },
    mappingDate: nullableDateTime,
    meeting: {
      type: "object",
      allOf: [{ $ref: "#/components/schemas/PublicMeeting" }],
      nullable: true,
    },
    attachments: {
      type: "array",
      items: { $ref: "#/components/schemas/InternalAttachment" },
    },
    openedAt: dateTime,
    lastUpdate: dateTime,
    internalObservations: { ...nullableString, description: "Campo legado de texto livre." },
  },
};

export const UpdateRequesterBlock = {
  type: "object",
  required: ["area", "manager"],
  properties: {
    area: { type: "string", maxLength: 100 },
    department: { type: "string", maxLength: 100 },
    manager: { type: "string", maxLength: 150 },
    additionalContact: { type: "string", maxLength: 100 },
  },
};

export const UpdateInternalRequestPayload = {
  type: "object",
  required: ["requester", "demand", "operational"],
  description:
    "Substituição completa dos blocos editáveis: chave ausente = campo limpo (NULL). `fullName`/`corporateEmail` são imutáveis e ignorados.",
  properties: {
    requester: { $ref: "#/components/schemas/UpdateRequesterBlock" },
    demand: { $ref: "#/components/schemas/DemandBlock" },
    operational: { $ref: "#/components/schemas/OperationalBlock" },
    complementary: { $ref: "#/components/schemas/ComplementaryBlock" },
  },
};

export const RequesterUpdatePayload = {
  type: "object",
  required: ["requester", "demand", "operational"],
  description:
    "Edição do titular. `schedulePreferences` ausente preserva os horários; quando presente substitui todos. Anexos podem ser adicionados e os da própria solicitação removidos logicamente por `removeAttachmentIds`.",
  properties: {
    requester: { $ref: "#/components/schemas/UpdateRequesterBlock" },
    demand: { $ref: "#/components/schemas/DemandBlock" },
    operational: { $ref: "#/components/schemas/OperationalBlock" },
    complementary: { $ref: "#/components/schemas/ComplementaryBlock" },
    schedulePreferences: {
      type: "array",
      minItems: 1,
      maxItems: 3,
      uniqueItems: true,
      items: {
        type: "string",
        pattern: "^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])T([01]\\d|2[0-3]):[0-5]\\d$",
        example: "2026-09-15T13:30",
      },
      description:
        "Se presente, substitui as preferências atuais. De 1 a 3 datas/horas distintas, reais e no formato `AAAA-MM-DDTHH:MM`.",
    },
    removeAttachmentIds: {
      type: "array",
      items: { type: "string", format: "uuid" },
      description:
        "IDs de anexos ativos originados na própria solicitação a remover ao salvar. Anexos de Pendência, Conversa, outra solicitação ou já removidos não são aceitos.",
    },
  },
};

export const PublicOperationalImpacts = {
  type: "object",
  required: [
    "mainRisks",
    "clientImpact",
    "operationalImpact",
    "perceivedCriticality",
    "desiredDeadline",
  ],
  properties: {
    mainRisks: { type: "string", maxLength: 2000 },
    clientImpact: { type: "string", maxLength: 2000 },
    operationalImpact: {
      type: "string",
      enum: ["Baixo", "Médio", "Alto", "Crítico"],
    },
    perceivedCriticality: { $ref: "#/components/schemas/RequestPriority" },
    desiredDeadline: { type: "string", format: "date" },
  },
};

export const RequesterOperational = {
  allOf: [
    { $ref: "#/components/schemas/PublicOperationalImpacts" },
    {
      type: "object",
      required: [
        "processDescription",
        "processSteps",
        "systemsUsed",
        "executionFrequency",
        "volumetry",
        "peopleInvolved",
        "averageExecutionTime",
        "monthlyEffortHours",
        "hasManualControls",
      ],
      properties: {
        processDescription: { type: "string" },
        processSteps: { type: "string" },
        systemsUsed: { type: "string" },
        executionFrequency: { type: "string" },
        volumetry: { type: "string" },
        peopleInvolved: { type: "integer" },
        averageExecutionTime: { type: "string" },
        monthlyEffortHours: { type: "number" },
        hasManualControls: {
          oneOf: [{ type: "boolean", enum: [false] }, { type: "string" }],
        },
      },
    },
  ],
};

export const RequesterAttachment = {
  type: "object",
  required: ["id", "fileName", "mimeType", "sizeBytes", "origin", "downloadUrl", "canDownload"],
  properties: {
    id: { type: "string", format: "uuid" },
    fileName: { type: "string" },
    mimeType: { type: "string" },
    sizeBytes: { type: "integer" },
    origin: {
      type: "string",
      enum: ["request", "pending_item"],
      description: "Origem do anexo no acompanhamento.",
    },
    downloadUrl: {
      type: "string",
      example: "/requests/MAAT-8K3P-9X2M/attachments/9b2c1d8e-7f6a-4c5b-8a90-123456789abc",
    },
    canDownload: { type: "boolean" },
  },
};

export const PublicRequestDetails = {
  type: "object",
  required: [
    "protocol",
    "status",
    "duplicateOfProtocol",
    "openedAt",
    "lastUpdate",
    "lastTechnicalMessage",
    "meeting",
    "requester",
    "demand",
    "impacts",
    "attachments",
  ],
  properties: {
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    status: { $ref: "#/components/schemas/RequestStatus" },
    duplicateOfProtocol: {
      ...nullableString,
      description:
        "Protocolo da Solicitação principal quando esta é a duplicada; `null` caso contrário. A lista reversa não é exposta no Acompanhamento.",
      example: "MAAT-8K3P-9X2M",
    },
    openedAt: dateTime,
    lastUpdate: dateTime,
    lastTechnicalMessage: nullableString,
    meeting: {
      type: "object",
      allOf: [{ $ref: "#/components/schemas/PublicMeeting" }],
      nullable: true,
    },
    requester: { $ref: "#/components/schemas/RequesterBlock" },
    demand: { $ref: "#/components/schemas/DemandBlock" },
    impacts: { $ref: "#/components/schemas/PublicOperationalImpacts" },
    attachments: {
      type: "array",
      description: "Anexos originais da solicitação e das Pendências.",
      items: { $ref: "#/components/schemas/RequesterAttachment" },
    },
  },
};

export const ReopenRequestPayload = {
  type: "object",
  additionalProperties: false,
  required: ["justification", "closureRef"],
  properties: {
    justification: {
      type: "string",
      minLength: 1,
      maxLength: 4000,
      description:
        "Justificativa obrigatória. Os limites se aplicam após remover espaços das extremidades.",
    },
    closureRef: {
      type: "string",
      format: "uuid",
      description: "Referência do encerramento atual.",
    },
  },
};

export const ReopenRequestResponse = {
  type: "object",
  required: ["protocol", "statusId", "status"],
  properties: {
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    statusId: { type: "integer", enum: [1] },
    status: { type: "string", enum: ["Solicitação enviada"] },
  },
};

export const CancelRequestPayload = {
  type: "object",
  additionalProperties: false,
  required: ["justification"],
  properties: {
    justification: {
      type: "string",
      minLength: 1,
      pattern: "^\\s*\\S(?:[\\s\\S]{0,3998}\\S)?\\s*$",
      description:
        "Justificativa obrigatória, com limite aplicado após remover espaços nas extremidades.",
    },
    cancelCycleRef: {
      type: "string",
      minLength: 1,
      maxLength: 64,
      description:
        "Referência do ciclo lida no acompanhamento (`initial` ou o UUID da reabertura vigente). A omissão só é aceita no ciclo inicial.",
    },
  },
};

export const CancelRequestResponse = {
  type: "object",
  required: ["status"],
  properties: { status: { type: "string", enum: ["Cancelado"] } },
};

/** Resposta da edição do titular (RF27, issue #261). */
export const RequesterUpdateResponse = {
  type: "object",
  required: ["protocol", "updated"],
  properties: {
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    updated: {
      type: "boolean",
      description:
        "`false` quando o payload não alterou nenhum campo: nesse caso não houve UPDATE nem auditoria.",
    },
  },
};

export const RequesterRequestDetails = {
  type: "object",
  required: [
    "protocol",
    "status",
    "duplicateOfProtocol",
    "openedAt",
    "lastUpdate",
    "lastTechnicalMessage",
    "meeting",
    "requester",
    "demand",
    "operational",
    "canCancel",
    "canEdit",
    "canReopen",
    "schedulePreferences",
    "mappingDate",
    "attachments",
  ],
  properties: {
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    status: { $ref: "#/components/schemas/RequestStatus" },
    duplicateOfProtocol: {
      ...nullableString,
      description:
        "Protocolo da Solicitação principal quando esta é a duplicada; `null` caso contrário. A lista reversa não é exposta no Acompanhamento.",
      example: "MAAT-8K3P-9X2M",
    },
    openedAt: dateTime,
    lastUpdate: dateTime,
    lastTechnicalMessage: nullableString,
    meeting: {
      type: "object",
      allOf: [{ $ref: "#/components/schemas/PublicMeeting" }],
      nullable: true,
    },
    requester: { $ref: "#/components/schemas/RequesterBlock" },
    demand: { $ref: "#/components/schemas/DemandBlock" },
    operational: { $ref: "#/components/schemas/RequesterOperational" },
    canCancel: {
      type: "boolean",
      description: "Indica elegibilidade atual para o titular autenticado.",
    },
    cancelCycleRef: {
      type: "string",
      description:
        "Referência opaca do ciclo atual (`initial` ou o UUID da reabertura). Presente somente quando canCancel é verdadeiro.",
    },
    canEdit: {
      type: "boolean",
      description: "Indica se o titular autenticado pode editar: Solicitação enviada sem triagem.",
    },
    canReopen: {
      type: "boolean",
      description: "Verdadeiro para o titular direto com encerramento vigente em 16 ou 17.",
    },
    closureRef: {
      type: "string",
      format: "uuid",
      description: "Presente somente quando canReopen é verdadeiro.",
    },
    complementary: { $ref: "#/components/schemas/ComplementaryBlock" },
    schedulePreferences: {
      type: "array",
      nullable: true,
      items: { type: "string" },
    },
    mappingDate: nullableDateTime,
    attachments: {
      type: "array",
      items: { $ref: "#/components/schemas/RequesterAttachment" },
    },
  },
  oneOf: [
    { properties: { canReopen: { type: "boolean", enum: [true] } }, required: ["closureRef"] },
    {
      properties: { canReopen: { type: "boolean", enum: [false] } },
      not: { required: ["closureRef"] },
    },
  ],
  allOf: [
    {
      oneOf: [
        {
          properties: { canCancel: { type: "boolean", enum: [true] } },
          required: ["cancelCycleRef"],
        },
        {
          properties: { canCancel: { type: "boolean", enum: [false] } },
          not: { required: ["cancelCycleRef"] },
        },
      ],
    },
  ],
};

export const PublicTrackingResponse = {
  type: "object",
  required: ["mode", "details"],
  properties: {
    mode: { type: "string", enum: ["public"] },
    details: { $ref: "#/components/schemas/PublicRequestDetails" },
  },
};

export const AuthenticatedTrackingResponse = {
  type: "object",
  required: ["mode", "details"],
  properties: {
    mode: { type: "string", enum: ["authenticated"] },
    details: { $ref: "#/components/schemas/RequesterRequestDetails" },
  },
};

export const TrackingResponse = {
  oneOf: [
    { $ref: "#/components/schemas/PublicTrackingResponse" },
    { $ref: "#/components/schemas/AuthenticatedTrackingResponse" },
  ],
  discriminator: { propertyName: "mode" },
};

export const AssigneeSummary = {
  type: "object",
  required: ["id", "name", "email", "jobTitle", "capacity"],
  properties: {
    id: { type: "string", format: "uuid", description: "`details_professional.professional_id`." },
    name: { type: "string" },
    email: { type: "string", format: "email" },
    jobTitle: { ...nullableString },
    capacity: { type: "integer", example: 6 },
  },
};

export const AssignRequestPayload = {
  type: "object",
  description:
    "Rota legada. O schema atual aceita payload vazio (`{}`) e trata como remoção do responsável — comportamento conhecido e indesejado; envie `professionalId` explicitamente.",
  properties: {
    professionalId: {
      type: "string",
      format: "uuid",
      nullable: true,
      description: "`details_professional.professional_id` (UUID); `null` remove a atribuição.",
    },
  },
};

export const AssignRequestResponse = {
  type: "object",
  required: ["protocol", "assignee", "status"],
  properties: {
    protocol: { type: "string" },
    assignee: {
      type: "object",
      nullable: true,
      required: ["id", "name", "email"],
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        email: { type: "string", format: "email" },
      },
    },
    status: { $ref: "#/components/schemas/RequestStatus" },
  },
};

export const AssignAnalystPayload = {
  type: "object",
  description:
    'Exatamente um de `assigneeId` ou `mappingAssigneeId` deve estar presente. Ambos são `users.user_id` numérico em string (ex.: `"20"`), não UUID.',
  properties: {
    assigneeId: {
      type: "string",
      pattern: "^[1-9]\\d*$",
      nullable: true,
      description: "`users.user_id` do responsável de triagem; `null` remove.",
      example: "20",
    },
    mappingAssigneeId: {
      type: "string",
      pattern: "^[1-9]\\d*$",
      nullable: true,
      description:
        "`users.user_id` do designado do mapeamento nesta rota; `null` remove. Diferente de `PUT /queue/requests/{protocol}/mapping`, que usa `professional_id` (UUID).",
      example: "22",
    },
  },
};

export const UpdateStatusPayload = {
  type: "object",
  required: ["targetStatus", "justification"],
  additionalProperties: false,
  properties: {
    targetStatus: {
      type: "integer",
      minimum: 1,
      maximum: 50,
      description: "`PortalStatus.id` de destino.",
    },
    justification: {
      type: "string",
      minLength: 1,
      maxLength: 4000,
      description: "Justificativa interna obrigatória em toda troca de status.",
    },
    lastTechnicalMessage: {
      type: "string",
      minLength: 1,
      maxLength: 4000,
      nullable: true,
      description:
        "Retorno ao solicitante. Obrigatório quando o Status de destino é público (`isPublic = true`).",
    },
  },
};

export const UpdateStatusResponse = {
  type: "object",
  required: ["protocol", "status", "previous", "next", "lastUpdate"],
  properties: {
    protocol: { type: "string" },
    status: { type: "string" },
    previous: { type: "string" },
    next: { type: "string" },
    lastUpdate: dateTime,
  },
};

export const MarkDuplicatePayload = {
  type: "object",
  required: ["primaryProtocol"],
  additionalProperties: false,
  properties: {
    primaryProtocol: {
      type: "string",
      minLength: 1,
      description: "Protocolo da Solicitação principal; espaços nas extremidades são removidos.",
      example: "MAAT-8K3P-9X2M",
    },
  },
};

export const MarkDuplicateResponse = {
  type: "object",
  required: ["protocol", "status", "primaryProtocol"],
  properties: {
    protocol: { type: "string", example: "MAAT-AAAA-1111" },
    status: {
      type: "string",
      description: "Nome vigente do Status 19 (`Duplicada`) no catálogo.",
      example: "Duplicada",
    },
    primaryProtocol: { type: "string", example: "MAAT-8K3P-9X2M" },
  },
};
