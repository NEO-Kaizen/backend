export const SlaStagePolicy = {
  type: "object",
  required: ["stageKey", "slaEnabled"],
  properties: {
    stageKey: {
      type: "string",
      enum: ["assignment", "triage", "mapping", "development", "homologation"],
      description: "Etapa de SLA do catálogo fixo.",
      example: "assignment",
    },
    slaEnabled: {
      type: "boolean",
      description:
        "Habilita a medição de SLA na etapa; não confunde com a disponibilidade do Status.",
      example: true,
    },
  },
};

export const SlaTarget = {
  type: "object",
  required: ["stageKey", "context", "priorityId", "targetMinutes"],
  properties: {
    stageKey: {
      type: "string",
      enum: ["assignment", "triage", "mapping", "homologation"],
      description: "Desenvolvimento não tem linha de meta: o prazo é manual por solicitação.",
      example: "triage",
    },
    context: {
      type: "string",
      nullable: true,
      enum: ["assignment_triage", "assignment_mapping"],
      description:
        "Preenchido somente em `assignment`, distinguindo o destino da distribuição; `null` nas demais etapas.",
      example: null,
    },
    priorityId: {
      type: "integer",
      description: "Identificador da prioridade existente (1 Baixa, 2 Média, 3 Alta, 4 Crítica).",
      example: 4,
    },
    targetMinutes: {
      type: "integer",
      minimum: 1,
      description: "Meta em minutos.",
      example: 480,
    },
  },
};

export const SlaDevelopmentParams = {
  type: "object",
  required: ["defaultHours", "minHours", "maxHours"],
  properties: {
    defaultHours: { type: "integer", minimum: 1, maximum: 160, example: 40 },
    minHours: { type: "integer", minimum: 1, maximum: 160, example: 4 },
    maxHours: { type: "integer", minimum: 1, maximum: 160, example: 160 },
  },
};

export const SlaCalendarInterval = {
  type: "object",
  required: ["weekday", "startTime", "endTime"],
  properties: {
    weekday: { type: "integer", minimum: 1, maximum: 7, example: 1 },
    startTime: {
      type: "string",
      pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$",
      example: "09:00",
    },
    endTime: {
      type: "string",
      pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$",
      example: "12:00",
    },
  },
};

export const SlaHoliday = {
  type: "object",
  required: ["date", "scope", "scopeValue", "description"],
  properties: {
    date: { type: "string", format: "date", example: "2026-12-25" },
    scope: {
      type: "string",
      enum: ["national", "state", "municipal"],
      example: "national",
    },
    scopeValue: {
      type: "string",
      nullable: true,
      description: "Estado ou município quando aplicável; `null` para feriado nacional.",
      example: null,
    },
    description: { type: "string", example: "Natal" },
  },
};

export const SlaCalendar = {
  type: "object",
  required: ["timezone", "intervals", "holidays"],
  properties: {
    timezone: { type: "string", example: "America/Sao_Paulo" },
    intervals: { type: "array", items: { $ref: "#/components/schemas/SlaCalendarInterval" } },
    holidays: { type: "array", items: { $ref: "#/components/schemas/SlaHoliday" } },
  },
};

export const SlaAlertRule = {
  type: "object",
  required: ["stageKey", "thresholdPercent"],
  properties: {
    stageKey: {
      type: "string",
      enum: ["assignment", "triage", "mapping", "development", "homologation"],
      example: "triage",
    },
    thresholdPercent: {
      type: "integer",
      minimum: 1,
      maximum: 100,
      example: 70,
    },
  },
};

export const SlaPolicyActiveResponse = {
  type: "object",
  required: [
    "versionId",
    "versionNumber",
    "state",
    "justification",
    "createdBy",
    "createdAt",
    "activatedBy",
    "activatedAt",
    "effectiveFrom",
    "cutoverAt",
    "stages",
    "targets",
    "development",
    "calendar",
    "alertRules",
  ],
  properties: {
    versionId: { type: "integer", example: 1 },
    versionNumber: { type: "integer", example: 1 },
    state: { type: "string", enum: ["active"], example: "active" },
    justification: { type: "string", example: "Versão de fábrica da Política de SLA." },
    createdBy: { type: "string", example: "seed" },
    createdAt: { type: "string", format: "date-time", example: "2026-12-05T12:00:00.000Z" },
    activatedBy: { type: "string", example: "seed" },
    activatedAt: { type: "string", format: "date-time", example: "2026-12-05T12:00:00.000Z" },
    effectiveFrom: { type: "string", format: "date", example: "2026-12-05" },
    cutoverAt: { type: "string", format: "date-time", example: "2026-12-05T12:00:00.000Z" },
    stages: { type: "array", items: { $ref: "#/components/schemas/SlaStagePolicy" } },
    targets: { type: "array", items: { $ref: "#/components/schemas/SlaTarget" } },
    development: { $ref: "#/components/schemas/SlaDevelopmentParams" },
    calendar: { $ref: "#/components/schemas/SlaCalendar" },
    alertRules: { type: "array", items: { $ref: "#/components/schemas/SlaAlertRule" } },
  },
};
