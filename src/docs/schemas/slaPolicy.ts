import { SLA_POLICY_STATES, SLA_STAGES, SLA_TARGET_STAGES } from "../../shared/types/sla.ts";

export const SlaStagePolicy = {
  type: "object",
  required: ["stageKey", "slaEnabled"],
  properties: {
    stageKey: {
      type: "string",
      enum: SLA_STAGES,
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
      enum: SLA_TARGET_STAGES,
      description: "Desenvolvimento não tem linha de meta: o prazo é manual por solicitação.",
      example: "triage",
    },
    context: {
      type: "string",
      nullable: true,
      enum: ["assignment_triage", "assignment_mapping", null],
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
    defaultHours: { type: "integer", minimum: 4, maximum: 160, example: 40 },
    minHours: { type: "integer", minimum: 4, maximum: 160, example: 4 },
    maxHours: { type: "integer", minimum: 4, maximum: 160, example: 160 },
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
  required: ["date", "name", "scope", "scopeValue"],
  properties: {
    date: {
      type: "string",
      format: "date",
      example: "2026-12-25",
      description: "Data concreta do feriado; não há recorrência automática.",
    },
    name: {
      type: "string",
      maxLength: 500,
      example: "Natal",
      description: "Nome do feriado.",
    },
    scope: {
      type: "string",
      enum: ["national", "state", "municipal"],
      example: "national",
      description:
        "Classificação da abrangência. Hoje o feriado cadastrado vale para todas as solicitações da versão (calendário global); o escopo não filtra por localidade.",
    },
    scopeValue: {
      type: "string",
      nullable: true,
      description:
        "Parâmetro do escopo: `null` no feriado nacional; UF de duas letras (ex.: `SP`) no estadual; código IBGE de 7 dígitos do município (ex.: `3550308` = São Paulo) no municipal. A tabela de municípios é a do IBGE; a UI monta o seletor a partir dela e envia o código — o backend valida formato e prefixo de UF, e a existência do código é garantida pela origem IBGE do seletor.",
      example: null,
    },
    description: {
      type: "string",
      nullable: true,
      maxLength: 500,
      example: "Feriado nacional",
      description: "Descrição opcional do feriado; `null` quando não informada.",
    },
  },
};

export const SlaTimezoneListResponse = {
  type: "object",
  required: ["data"],
  properties: {
    data: {
      type: "array",
      items: { type: "string" },
      example: ["America/Sao_Paulo", "America/Manaus", "UTC"],
      description:
        "Formas canônicas de fuso IANA aceitas no `calendar.timezone`, derivadas do runtime. Um alias IANA que canonicaliza para uma forma desta lista também é aceito na criação e gravado já na forma canônica.",
    },
  },
};

export const SlaCalendar = {
  type: "object",
  required: ["timezone", "intervals", "holidays"],
  properties: {
    timezone: {
      type: "string",
      example: "America/Sao_Paulo",
      description:
        "Fuso IANA da medição, validado e canonicalizado na criação (um alias é gravado na forma canônica); valor inválido responde `400` com `validation_error`. O valor de fábrica é `America/Sao_Paulo`; a grade é livre e o fuso é um dado explícito da versão. Lista de fusos aceitos em `GET /sla-policy/timezones`.",
    },
    intervals: {
      type: "array",
      items: { $ref: "#/components/schemas/SlaCalendarInterval" },
      description:
        "Intervalos de expediente por dia da semana. A grade de fábrica é segunda a sexta, 09h–12h e 13h–18h, totalizando oito horas úteis por dia; o intervalo das 12h às 13h não conta.",
    },
    holidays: {
      type: "array",
      items: { $ref: "#/components/schemas/SlaHoliday" },
      description:
        "Feriados de datas concretas, válidos para todas as solicitações da versão (calendário global): cadastre apenas feriados que devam suspender o SLA para todos. Ponto facultativo conta como dia útil salvo se cadastrado aqui.",
    },
  },
};

export const SlaConsumptionTrigger = {
  type: "object",
  required: ["stageKey", "thresholdPercent"],
  properties: {
    stageKey: {
      type: "string",
      enum: SLA_STAGES,
      example: "triage",
      description: "Etapa de SLA em que o limiar é avaliado.",
    },
    thresholdPercent: {
      type: "integer",
      minimum: 1,
      maximum: 100,
      example: 70,
      description:
        "Percentual de Consumo. 70% é indicador visual de atenção; 90% notifica o responsável pelo Ciclo de SLA; 100% notifica o responsável e os Administradores e marca o vencimento. Cada limiar dispara no máximo uma vez por Ciclo de SLA, sem escalonamento automático. Valores duplicados na mesma Etapa de SLA são rejeitados.",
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
    "consumptionTriggers",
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
    consumptionTriggers: {
      type: "array",
      items: { $ref: "#/components/schemas/SlaConsumptionTrigger" },
    },
  },
};

const versionMetadata = {
  versionId: { type: "integer", example: 2 },
  versionNumber: { type: "integer", example: 2 },
  state: { type: "string", enum: SLA_POLICY_STATES, example: "draft" },
  justification: { type: "string", example: "Ajuste trimestral das metas" },
  createdBy: { type: "string", example: "12" },
  createdAt: { type: "string", format: "date-time", example: "2026-12-06T12:00:00.000Z" },
  activatedBy: { type: "string", nullable: true, example: null },
  activatedAt: { type: "string", format: "date-time", nullable: true, example: null },
  effectiveFrom: { type: "string", format: "date", nullable: true, example: null },
  cutoverAt: { type: "string", format: "date-time", nullable: true, example: null },
};

const versionBlocks = {
  stages: { type: "array", items: { $ref: "#/components/schemas/SlaStagePolicy" } },
  targets: { type: "array", items: { $ref: "#/components/schemas/SlaTarget" } },
  development: { $ref: "#/components/schemas/SlaDevelopmentParams" },
  calendar: { $ref: "#/components/schemas/SlaCalendar" },
  consumptionTriggers: {
    type: "array",
    items: { $ref: "#/components/schemas/SlaConsumptionTrigger" },
  },
};

export const SlaPolicyVersionSummary = {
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
  ],
  properties: versionMetadata,
};

export const SlaPolicyVersion = {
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
    "consumptionTriggers",
  ],
  properties: { ...versionMetadata, ...versionBlocks },
};

export const CreateSlaPolicyVersionRequest = {
  type: "object",
  required: [
    "justification",
    "stages",
    "targets",
    "development",
    "calendar",
    "consumptionTriggers",
  ],
  properties: {
    justification: { type: "string", minLength: 1, example: "Ajuste trimestral das metas" },
    stages: { type: "array", items: { $ref: "#/components/schemas/SlaStagePolicy" } },
    targets: { type: "array", items: { $ref: "#/components/schemas/SlaTarget" } },
    development: { $ref: "#/components/schemas/SlaDevelopmentParams" },
    calendar: { $ref: "#/components/schemas/SlaCalendar" },
    consumptionTriggers: {
      type: "array",
      items: { $ref: "#/components/schemas/SlaConsumptionTrigger" },
    },
  },
};

export const ActivateSlaPolicyVersionRequest = {
  type: "object",
  properties: {
    justification: {
      type: "string",
      minLength: 1,
      maxLength: 1000,
      example: "Retorno à versão anterior das metas",
      description:
        "Motivo deste ato de ativação, registrado na auditoria. Opcional: sem ele, vale a justificativa da criação da versão. Na reativação de uma versão substituída, registra o motivo do retorno.",
    },
  },
};

export const SlaPolicyVersionListResponse = {
  type: "object",
  required: ["data", "page", "pageSize", "total", "totalPages"],
  properties: {
    data: { type: "array", items: { $ref: "#/components/schemas/SlaPolicyVersionSummary" } },
    page: { type: "integer", minimum: 1, example: 1 },
    pageSize: { type: "integer", minimum: 1, maximum: 100, example: 20 },
    total: { type: "integer", minimum: 0, example: 3 },
    totalPages: { type: "integer", minimum: 0, example: 1 },
  },
};
