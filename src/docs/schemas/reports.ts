export const DashboardSituation = {
  type: "string",
  enum: ["open", "closed", "overdue", "unassigned"],
};

export const SlaReportMode = {
  type: "string",
  enum: ["pause", "wait", "close_cycle", "close_cycle_wait"],
};

export const SlaReportTimeStats = {
  type: "object",
  required: ["completedCount", "averageMs", "p90Ms"],
  properties: {
    completedCount: { type: "integer", minimum: 0 },
    averageMs: { type: "integer", minimum: 0, nullable: true },
    p90Ms: { type: "integer", minimum: 0, nullable: true },
  },
};

export const SlaReportOldestItem = {
  type: "object",
  required: ["protocol", "statusId", "statusName", "enteredAt", "ageMs"],
  properties: {
    protocol: { type: "string" },
    statusId: { type: "integer" },
    statusName: { type: "string" },
    enteredAt: { type: "string", format: "date-time" },
    ageMs: { type: "integer", minimum: 0 },
  },
};

export const SlaReportCurrent = {
  type: "object",
  required: ["count", "averageAgeMs", "oldest"],
  properties: {
    count: { type: "integer", minimum: 0 },
    averageAgeMs: { type: "integer", minimum: 0, nullable: true },
    oldest: {
      type: "array",
      maxItems: 5,
      items: { $ref: "#/components/schemas/SlaReportOldestItem" },
    },
  },
};

export const SlaReportStage = {
  type: "object",
  required: ["stageId", "stageKey", "nextStageId", "timeStats", "current", "sla"],
  properties: {
    stageId: { type: "integer", enum: [1, 2, 3, 4, 5] },
    stageKey: {
      type: "string",
      enum: ["assignment", "triage", "mapping", "development", "homologation"],
    },
    nextStageId: { type: "integer", enum: [2, 3], nullable: true },
    timeStats: { $ref: "#/components/schemas/SlaReportTimeStats" },
    current: { $ref: "#/components/schemas/SlaReportCurrent" },
    sla: { type: "object", nullable: true },
  },
};

export const SlaReportStatus = {
  type: "object",
  required: ["statusId", "statusName", "slaMode", "timeStats", "current"],
  properties: {
    statusId: { type: "integer" },
    statusName: { type: "string" },
    slaMode: { $ref: "#/components/schemas/SlaReportMode" },
    timeStats: { $ref: "#/components/schemas/SlaReportTimeStats" },
    current: { $ref: "#/components/schemas/SlaReportCurrent" },
  },
};

export const SlaReportResponse = {
  type: "object",
  required: [
    "calculatedAt",
    "timeBasis",
    "filters",
    "filterOptions",
    "population",
    "stages",
    "nonStageStatuses",
    "sla",
  ],
  properties: {
    calculatedAt: { type: "string", format: "date-time" },
    timeBasis: { type: "string", enum: ["calendar", "business"] },
    filters: {
      type: "object",
      required: ["from", "to", "categoryId", "priorityId"],
      properties: {
        from: { type: "string", format: "date", nullable: true },
        to: { type: "string", format: "date", nullable: true },
        categoryId: { type: "integer", nullable: true },
        priorityId: {
          oneOf: [{ type: "integer" }, { type: "string", enum: ["unassigned"] }, { type: "null" }],
        },
      },
    },
    filterOptions: {
      type: "object",
      required: ["categories", "priorities"],
      properties: {
        categories: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "name"],
            properties: {
              id: { type: "integer" },
              name: { type: "string" },
            },
          },
        },
        priorities: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "label"],
            properties: {
              id: { type: "integer" },
              label: { type: "string", enum: ["Baixa", "Média", "Alta", "Crítica"] },
            },
          },
        },
      },
    },
    population: {
      type: "object",
      required: ["requestCount", "unreconstructableCount"],
      properties: {
        requestCount: { type: "integer", minimum: 0 },
        unreconstructableCount: { type: "integer", minimum: 0 },
      },
    },
    stages: { type: "array", items: { $ref: "#/components/schemas/SlaReportStage" } },
    nonStageStatuses: {
      type: "array",
      items: { $ref: "#/components/schemas/SlaReportStatus" },
    },
    sla: { type: "object", nullable: true },
  },
};

export const DashboardSummary = {
  type: "object",
  required: ["total", "open", "closed", "overdue", "unassigned"],
  properties: {
    total: { type: "integer", example: 20 },
    open: { type: "integer", description: "Status com `is_terminal = false`.", example: 18 },
    closed: { type: "integer", description: "Status com `is_terminal = true`.", example: 2 },
    overdue: {
      type: "integer",
      nullable: true,
      description: "Sem suporte de SLA, o valor é null.",
    },
    unassigned: {
      type: "integer",
      description: "Abertas sem `professional_id`.",
      example: 5,
    },
  },
};

export const DashboardStatusMetric = {
  type: "object",
  required: ["id", "name", "count", "tone", "closesRequest"],
  properties: {
    id: { type: "integer" },
    name: { type: "string" },
    count: { type: "integer" },
    tone: { type: "string", enum: ["error", "success", "info", "warning", "neutral"] },
    closesRequest: {
      type: "boolean",
      description: "Nome legado de `statuses.is_terminal`; o valor é espelho de `isTerminal`.",
    },
  },
};

export const DashboardPriorityMetric = {
  type: "object",
  required: ["id", "label", "count"],
  properties: {
    id: { type: "integer", nullable: true },
    label: {
      type: "string",
      enum: ["Baixa", "Média", "Alta", "Crítica", "Não priorizada"],
    },
    count: { type: "integer" },
  },
};

export const DashboardCategoryMetric = {
  type: "object",
  required: ["id", "name", "count"],
  properties: {
    id: { type: "integer" },
    name: { type: "string" },
    count: { type: "integer" },
  },
};

export const DashboardTrendPoint = {
  type: "object",
  required: ["period", "count"],
  properties: {
    period: { type: "string", example: "2026-07" },
    count: { type: "integer" },
  },
};

export const DashboardResponse = {
  type: "object",
  required: [
    "filters",
    "filterOptions",
    "summary",
    "byStatus",
    "byPriority",
    "byCategory",
    "openedOverTime",
    "period",
    "settings",
    "overview",
    "sla",
    "serviceTimes",
    "operational",
    "strategic",
  ],
  properties: {
    filters: {
      type: "object",
      required: ["from", "to", "situation", "statusId", "categoryId", "priorityId"],
      properties: {
        from: { type: "string", format: "date", nullable: true },
        to: { type: "string", format: "date", nullable: true },
        situation: {
          type: "string",
          allOf: [{ $ref: "#/components/schemas/DashboardSituation" }],
          nullable: true,
        },
        statusId: { type: "integer", nullable: true },
        categoryId: { type: "integer", nullable: true },
        priorityId: {
          oneOf: [{ type: "integer" }, { type: "string", enum: ["unassigned"] }, { enum: [null] }],
        },
      },
    },
    filterOptions: {
      type: "object",
      required: ["statuses", "categories", "priorities"],
      properties: {
        statuses: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "name"],
            properties: { id: { type: "integer" }, name: { type: "string" } },
          },
        },
        categories: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "name"],
            properties: { id: { type: "integer" }, name: { type: "string" } },
          },
        },
        priorities: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "label"],
            properties: {
              id: { type: "integer" },
              label: { type: "string", enum: ["Baixa", "Média", "Alta", "Crítica"] },
            },
          },
        },
      },
    },
    summary: { $ref: "#/components/schemas/DashboardSummary" },
    byStatus: {
      type: "array",
      items: { $ref: "#/components/schemas/DashboardStatusMetric" },
    },
    byPriority: {
      type: "array",
      items: { $ref: "#/components/schemas/DashboardPriorityMetric" },
    },
    byCategory: {
      type: "array",
      items: { $ref: "#/components/schemas/DashboardCategoryMetric" },
    },
    openedOverTime: {
      type: "array",
      items: { $ref: "#/components/schemas/DashboardTrendPoint" },
    },
    period: {
      type: "object",
      required: ["startAt", "endAt", "granularity"],
      properties: {
        startAt: { type: "string", format: "date-time" },
        endAt: { type: "string", format: "date-time" },
        granularity: { type: "string", enum: ["day", "week", "month"] },
      },
    },
    settings: {
      type: "object",
      required: ["slaAlertWindowMs", "inactivityThresholdMs"],
      properties: {
        slaAlertWindowMs: { type: "integer", nullable: true },
        inactivityThresholdMs: { type: "integer", minimum: 1 },
      },
    },
    overview: {
      type: "object",
      required: ["created", "completed", "overdue"],
      properties: {
        created: { type: "integer" },
        completed: { type: "integer" },
        overdue: { type: "integer", nullable: true },
      },
    },
    sla: {
      type: "object",
      nullable: true,
      description: "null enquanto os dados de SLA não estiverem disponíveis.",
    },
    serviceTimes: {
      type: "object",
      required: ["averageHandlingMs", "averageFirstResponseMs", "averageResolutionMs"],
      properties: {
        averageHandlingMs: { type: "integer", nullable: true },
        averageFirstResponseMs: { type: "integer", nullable: true },
        averageResolutionMs: { type: "integer", nullable: true },
      },
    },
    operational: {
      type: "object",
      required: [
        "backlog",
        "backlogAtStart",
        "resolutionRate",
        "unassigned",
        "stale",
        "unreconstructableStatusAtStart",
        "unreconstructableStatusAtEnd",
      ],
      properties: {
        backlog: { type: "integer" },
        backlogAtStart: { type: "integer" },
        resolutionRate: { type: "number", nullable: true },
        unassigned: { type: "integer" },
        stale: { type: "integer" },
        unreconstructableStatusAtStart: {
          type: "integer",
          description: "Solicitações anteriores ao período sem status inicial reconstruível.",
        },
        unreconstructableStatusAtEnd: {
          type: "integer",
          description: "Solicitações sem status reconstruível no fim do período.",
        },
      },
    },
    strategic: {
      type: "object",
      required: ["inflowVsCompletion", "statusAtPeriodEnd", "priorityCreated", "categoryPareto"],
      properties: {
        inflowVsCompletion: {
          type: "array",
          items: {
            type: "object",
            required: ["period", "created", "completed"],
            properties: {
              period: { type: "string" },
              created: { type: "integer" },
              completed: { type: "integer" },
            },
          },
        },
        statusAtPeriodEnd: {
          type: "array",
          items: { $ref: "#/components/schemas/DashboardStatusMetric" },
        },
        priorityCreated: {
          type: "array",
          items: { $ref: "#/components/schemas/DashboardPriorityMetric" },
        },
        categoryPareto: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "name", "count", "share", "cumulativeShare"],
            properties: {
              id: { type: "integer" },
              name: { type: "string" },
              count: { type: "integer" },
              share: { type: "number", minimum: 0, maximum: 1 },
              cumulativeShare: { type: "number", minimum: 0, maximum: 1 },
            },
          },
        },
      },
    },
  },
};
