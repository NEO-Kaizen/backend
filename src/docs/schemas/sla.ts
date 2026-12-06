/** Contrato da pausa/retomada de SLA (issue #264, RF14). */

export const SlaPauseActor = {
  type: "object",
  required: ["userId", "displayName"],
  properties: {
    userId: { type: "integer", example: 101 },
    displayName: { type: "string", example: "Maria Silva" },
  },
};

export const SlaPauseStatusSnapshot = {
  type: "object",
  required: ["statusId", "name"],
  properties: {
    statusId: {
      type: "integer",
      nullable: true,
      description: "`null` quando o Status original foi excluído; o nome permanece histórico.",
      example: 7,
    },
    name: { type: "string", example: "Em mapeamento" },
  },
};

export const SlaCurrentPause = {
  type: "object",
  required: [
    "pauseId",
    "reason",
    "justification",
    "dependencyDescription",
    "supplierName",
    "externalProtocol",
    "statusAtPause",
    "startedAt",
    "createdBy",
  ],
  properties: {
    pauseId: { type: "string", format: "uuid" },
    reason: {
      type: "string",
      enum: ["requester", "third_party"],
      description:
        "`requester` = aguardando o Solicitante; `third_party` = aguardando terceiro/fornecedor.",
    },
    justification: { type: "string", maxLength: 1000 },
    dependencyDescription: { type: "string", maxLength: 1000 },
    supplierName: { type: "string", nullable: true, maxLength: 150 },
    externalProtocol: { type: "string", nullable: true, maxLength: 100 },
    statusAtPause: {
      type: "object",
      nullable: true,
      allOf: [{ $ref: "#/components/schemas/SlaPauseStatusSnapshot" }],
      description: "Snapshot do Status vigente na abertura; imune a renomeações posteriores.",
    },
    startedAt: { type: "string", format: "date-time" },
    createdBy: {
      type: "object",
      nullable: true,
      allOf: [{ $ref: "#/components/schemas/SlaPauseActor" }],
    },
  },
};

export const SlaPauseHistoryEntry = {
  allOf: [
    { $ref: "#/components/schemas/SlaCurrentPause" },
    {
      type: "object",
      required: ["endedAt", "durationMinutes", "endedBy", "resumeNote"],
      properties: {
        endedAt: { type: "string", format: "date-time" },
        durationMinutes: {
          type: "integer",
          minimum: 0,
          description: "Minutos corridos entre abertura e retomada, truncados.",
        },
        endedBy: {
          type: "object",
          nullable: true,
          allOf: [{ $ref: "#/components/schemas/SlaPauseActor" }],
        },
        resumeNote: { type: "string", nullable: true, maxLength: 1000 },
      },
    },
  ],
};

export const SlaPauseStateResponse = {
  type: "object",
  required: [
    "protocol",
    "isPaused",
    "currentPause",
    "history",
    "totalPausedMinutes",
    "calculatedAt",
  ],
  properties: {
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    isPaused: { type: "boolean", example: true },
    currentPause: {
      type: "object",
      nullable: true,
      allOf: [{ $ref: "#/components/schemas/SlaCurrentPause" }],
    },
    history: {
      type: "array",
      items: { $ref: "#/components/schemas/SlaPauseHistoryEntry" },
    },
    totalPausedMinutes: {
      type: "integer",
      minimum: 0,
      description:
        "Tempo corrido de pausa, não consumo oficial de SLA. O motor de horas úteis aplica calendário e calcula o consumo.",
    },
    calculatedAt: { type: "string", format: "date-time" },
  },
};

export const PauseSlaPayload = {
  type: "object",
  additionalProperties: false,
  required: ["reason", "justification", "dependencyDescription"],
  properties: {
    reason: { type: "string", enum: ["requester", "third_party"] },
    justification: { type: "string", minLength: 3, maxLength: 1000 },
    dependencyDescription: { type: "string", minLength: 3, maxLength: 1000 },
    supplierName: {
      type: "string",
      minLength: 1,
      maxLength: 150,
      description: "Obrigatório quando `reason = third_party`.",
    },
    externalProtocol: { type: "string", minLength: 1, maxLength: 100 },
  },
};

export const ResumeSlaPayload = {
  type: "object",
  additionalProperties: false,
  properties: {
    resumeNote: {
      type: "string",
      minLength: 1,
      maxLength: 1000,
      description: "Como a dependência foi recebida e registrada no MAAT.",
    },
  },
};
