import { z } from "zod";
import { ValidationError } from "../../shared/errors/ValidationError.ts";
import { optionalString, requiredString } from "../../shared/validation/fieldSchemas.ts";
import { buildZodFieldErrors } from "../../shared/validation/zodErrors.ts";
import { BUSINESS_TIME_ZONE } from "../../shared/datetime/businessDay.ts";
import { toSaoPauloDateOnly } from "../../shared/utils/date.ts";
import { OPERATIONAL_IMPACTS, REQUEST_PRIORITIES } from "../../shared/types/requests.ts";
import type {
  ComplementaryBlock,
  DemandBlock,
  OperationalBlock,
  RequesterBlock,
} from "../../shared/types/requests.ts";
import { REQUEST_DRAFT_YES_NO_VALUES } from "../DTOs/requests/RequestRequests.dto.ts";
import type {
  CreateRequestPayload,
  RequestDraftPayload,
  SaveRequestDraftPayload,
  UpdateInternalRequestPayload,
  UpdateRequesterRequestPayload,
} from "../DTOs/requests/RequestRequests.dto.ts";

export const reopenJustificationSchema = requiredString(4000);

export const reopenRequestSchema = z.strictObject({
  justification: reopenJustificationSchema,
  closureRef: z.uuid("Referência de encerramento inválida."),
});

const yesNoDetailSchema = z.union(
  [
    z.literal(false),
    z.string().trim().min(1, "Campo obrigatório.").max(1000, "Máximo de 1.000 caracteres."),
  ],
  {
    error: "Responda com 'false' (Não) ou informe o detalhamento em texto (máx. 1.000 caracteres).",
  },
);

const requesterSchema = z.object({
  fullName: requiredString(150),
  corporateEmail: z.email("Informe um e-mail válido.").max(254, "Máximo de 254 caracteres."),
  area: requiredString(100),
  department: optionalString(100),
  manager: requiredString(150),
  additionalContact: optionalString(100),
}) satisfies z.ZodType<RequesterBlock>;

export const demandSchema = z.object({
  title: requiredString(150),
  requestType: requiredString(80),
  category: requiredString(80),
  processName: requiredString(150),
  description: requiredString(4000),
  problem: requiredString(4000),
  expectedResult: requiredString(4000),
  justification: requiredString(4000),
}) satisfies z.ZodType<DemandBlock>;

const operationalSchema = z.object({
  processDescription: requiredString(4000),
  processSteps: requiredString(4000),
  systemsUsed: requiredString(255),
  executionFrequency: requiredString(50),
  volumetry: requiredString(100),
  peopleInvolved: z
    .number()
    .int("Deve ser um número inteiro.")
    .positive("Deve ser maior que zero."),
  averageExecutionTime: requiredString(60),
  monthlyEffortHours: z
    .number()
    .min(0, "Não pode ser negativo.")
    .max(99999999.99, "Máximo de 99.999.999,99."),
  hasManualControls: yesNoDetailSchema,
  mainRisks: requiredString(2000),
  clientImpact: requiredString(2000),
  operationalImpact: z.enum(["Baixo", "Médio", "Alto", "Crítico"], {
    error: "Impacto operacional inválido — opções: Baixo, Médio, Alto ou Crítico.",
  }),
  desiredDeadline: z.iso.date("Data inválida — use o formato AAAA-MM-DD."),
  perceivedCriticality: z.enum(["Baixa", "Média", "Alta", "Crítica"], {
    error: "Criticidade inválida — opções: Baixa, Média, Alta ou Crítica.",
  }),
}) satisfies z.ZodType<OperationalBlock>;

const complementarySchema = z.object({
  hasProcessDocumentation: yesNoDetailSchema.optional(),
  hasSimilarSolution: yesNoDetailSchema.optional(),
  dependsOnOtherAreas: yesNoDetailSchema.optional(),
  handlesRestrictedInfo: yesNoDetailSchema.optional(),
  additionalNotes: optionalString(2000),
}) satisfies z.ZodType<ComplementaryBlock>;

const isRealCalendarDateTime = (value: string): boolean => {
  const [datePart, timePart] = value.split("T");
  const [year, month, day] = (datePart ?? "").split("-").map(Number);
  const [hour = 0, minute = 0] = (timePart ?? "00:00").split(":").map(Number);
  if (!year || !month || !day) return false;
  if (hour > 23 || minute > 59) return false;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day >= 1 && day <= lastDay;
};

const schedulePreferenceDateTimePattern =
  /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d$/;

function dateTimeMinutesInTimeZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const getPart = (type: string): string => {
    const value = parts.find((part) => part.type === type)?.value;
    if (!value) {
      throw new Error(`Missing ${type} while formatting date and time.`);
    }
    return value;
  };

  return `${getPart("year")}-${getPart("month")}-${getPart("day")}T${getPart("hour")}:${getPart("minute")}`;
}

const schedulePreferencesSchema = z
  .array(
    z
      .string()
      .regex(
        schedulePreferenceDateTimePattern,
        "Data e hora inválidas. Use o formato DD/MM/AAAA HH:MM",
      )
      .refine(isRealCalendarDateTime, "Horário inexistente no calendário."),
  )
  .min(1, "Selecione pelo menos 1 opção de horário.")
  .max(3, "Máximo de 3 opções de horário.")
  .refine(
    (preferences) => new Set(preferences).size === preferences.length,
    "Horários duplicados não são permitidos.",
  )
  .superRefine((preferences, context) => {
    const nowInBusinessTimeZone = dateTimeMinutesInTimeZone(new Date(), BUSINESS_TIME_ZONE);

    preferences.forEach((preference, index) => {
      if (
        schedulePreferenceDateTimePattern.test(preference) &&
        isRealCalendarDateTime(preference) &&
        preference <= nowInBusinessTimeZone
      ) {
        context.addIssue({
          code: "custom",
          message: "O horário de preferência deve ser posterior ao atual.",
          path: [index],
        });
      }
    });
  })
  .optional();

export const createRequestPayloadSchema = z.object(
  {
    requester: requesterSchema,
    demand: demandSchema,
    operational: operationalSchema,
    complementary: complementarySchema.optional(),
    schedulePreferences: schedulePreferencesSchema,
  },
  {
    error: "O payload deve ser um objeto JSON com os blocos requester, demand e operational.",
  },
) satisfies z.ZodType<CreateRequestPayload>;

// --- PATCH /requests/:protocol/internal (issue #88) -------------------------
// Atualização dos blocos editáveis — reutiliza os schemas de bloco do POST
// (demand/operational/complementary), restringindo `requester` aos campos
// editáveis (fullName/corporateEmail são descartados pelo `strip` do Zod —
// decisão de contrato) e endurecendo `desiredDeadline` (hoje ou futura)
// somente para o update, sem alterar o comportamento do POST.

const todaySaoPauloYmd = (): string => toSaoPauloDateOnly(new Date()) ?? "";

const desiredDeadlineUpdateSchema = z.iso
  .date("Data inválida — use o formato AAAA-MM-DD.")
  .refine(
    (value) => value >= todaySaoPauloYmd(),
    "O prazo desejado deve ser hoje ou uma data futura.",
  );

const operationalUpdateSchema = operationalSchema.extend({
  desiredDeadline: desiredDeadlineUpdateSchema,
});

// `z.object` faz `strip` por padrão: fullName/corporateEmail enviadas com o
// valor original são descartadas silenciosamente (imutáveis por contrato).
const updateRequesterSchema = requesterSchema.omit({ fullName: true, corporateEmail: true });

export const updateRequestPayloadSchema = z.object({
  requester: updateRequesterSchema,
  demand: demandSchema,
  operational: operationalUpdateSchema,
  complementary: complementarySchema.optional(),
}) satisfies z.ZodType<UpdateInternalRequestPayload>;

// RF27 (PATCH /requests/:protocol): o prazo é conferido no service contra o
// valor já salvo, depois do lock. Aqui só se valida o formato da data.
export const requesterUpdatePayloadSchema = z.object({
  requester: updateRequesterSchema,
  demand: demandSchema,
  operational: operationalSchema,
  complementary: complementarySchema.optional(),
  schedulePreferences: schedulePreferencesSchema,
  removeAttachmentIds: z.array(z.uuid()).optional(),
}) satisfies z.ZodType<UpdateRequesterRequestPayload>;

export type UpdateRequestPayload = z.infer<typeof updateRequestPayloadSchema>;
export type RequesterUpdatePayload = z.infer<typeof requesterUpdatePayloadSchema>;

/** Prazo passado só é aceito quando é exatamente o valor já persistido. */
export function assertRequesterUpdateDeadline(
  payload: RequesterUpdatePayload,
  savedDeadline: string,
): void {
  if (payload.operational.desiredDeadline === savedDeadline) return;

  const parsed = z
    .object({ operational: z.object({ desiredDeadline: desiredDeadlineUpdateSchema }) })
    .safeParse(payload);
  if (!parsed.success) {
    const { fields, message } = buildZodFieldErrors(parsed.error);
    throw new ValidationError(fields, message);
  }
}

export const listRequestsQuerySchema = z.object({
  email: z.email("Informe um e-mail válido.").max(254, "Máximo de 254 caracteres."),
  status: optionalString(100),
  page: z.coerce
    .number()
    .int("Deve ser um número inteiro.")
    .positive("Deve ser maior que zero.")
    .default(1),
  pageSize: z.coerce
    .number()
    .int("Deve ser um número inteiro.")
    .positive("Deve ser maior que zero.")
    .max(10, "Máximo de 10 itens por página.")
    .default(10),
});

/**
 * `GET /requests` no modo `AUTHENTICATED`: o e-mail é resolvido pela sessão, então
 * a query não aceita `email`. Qualquer `?email=` é recusado no controller com
 * `400` — evitamos divergência silenciosa entre o filtro pedido e o aplicado.
 */
export const listAuthenticatedRequestsQuerySchema = listRequestsQuerySchema.omit({ email: true });

export const assignRequestSchema = z
  .object({
    professionalId: z.string().uuid("professionalId deve ser um UUID.").nullable().optional(),
  })
  .passthrough();

export type AssignRequestPayload = z.infer<typeof assignRequestSchema>;

// Wire format em `src/docs/paths/requests.ts` (`patchInternalAssignee`): PATCH
// /requests/{protocol}/internal/assignee. Regras em `docs/rules/assignment.md`.
// Frontend envia user_id string (ex.: "20"), nunca professional_id. XOR: exatamente um campo presente.
const analystIdSchema = z.string().trim().min(1, "analystId não pode ser vazio.");

export const assignAnalystSchema = z
  .object({
    assigneeId: z.union([analystIdSchema, z.null()]).optional(),
    mappingAssigneeId: z.union([analystIdSchema, z.null()]).optional(),
  })
  .superRefine((data, ctx) => {
    const hasAssignee = Object.prototype.hasOwnProperty.call(data, "assigneeId");
    const hasMapping = Object.prototype.hasOwnProperty.call(data, "mappingAssigneeId");
    if (hasAssignee === hasMapping) {
      ctx.addIssue({
        code: "custom",
        message: "Informe exatamente um de assigneeId ou mappingAssigneeId.",
        path: [],
      });
    }
  });

export type AssignAnalystPayload = z.infer<typeof assignAnalystSchema>;

// --- PATCH /requests/:protocol/status (issue #124 — Motor de Status v4) -----
// Único endpoint de troca de status: responsável com custódia só para status
// de etapa `free` e `isRestricted=false`; Administrador faz bypass (qualquer
// `isActive`). Status terminais não bloqueiam a saída hoje — reabrir uma
// solicitação encerrada por esta rota é decisão pendente (issue #148). Toda
// mudança exige justificativa (ver `docs/rules/requests-lifecycle.md`).

export const cancelRequestSchema = z
  .object({
    justification: requiredString(4000),
    cancelCycleRef: z.string().min(1).max(64).optional(),
  })
  .strict();

export type CancelRequestPayload = z.infer<typeof cancelRequestSchema>;

export const updateStatusSchema = z
  .object({
    targetStatus: z
      .number()
      .int("Id do status deve ser inteiro.")
      .positive("Id do status deve ser positivo."),
    justification: requiredString(4000),
    lastTechnicalMessage: requiredString(4000).nullable().optional(),
  })
  .strict();

export type UpdateStatusPayload = z.infer<typeof updateStatusSchema>;

// --- POST /requests/:protocol/mark-duplicate (RF25 — issue #304) -------------
// O protocolo da principal é a única entrada; qualquer chave extra é recusada
// pelo schema estrito e responde 400 no controller.

export const markDuplicateSchema = z
  .object({
    primaryProtocol: z.string().trim().min(1, "Informe o protocolo da solicitação principal."),
  })
  .strict();

export type MarkDuplicatePayload = z.infer<typeof markDuplicateSchema>;

// ---- Rascunho retomável (RF19) ---------------------------------------------
// Espelha o estado do formulário do frontend (`RequestDraftPayload`): todos os
// campos são obrigatórios e aceitam string vazia (formulário em preenchimento).
// A validação semântica dos valores fica para o envio real da solicitação.

const REQUEST_DRAFT_STEP_COUNT = 4;
const REQUEST_DRAFT_MAX_FILES = 20;
const REQUEST_DRAFT_MAX_SCHEDULE_OPTIONS = 3;

const draftString = (maxChars: number) =>
  z.string().max(maxChars, `Máximo de ${maxChars.toLocaleString("pt-BR")} caracteres.`);

const draftYesNoSchema = z.enum(REQUEST_DRAFT_YES_NO_VALUES);

const draftOperationalImpactSchema = z.enum([...OPERATIONAL_IMPACTS, ""] as const);

const draftCriticalitySchema = z.enum([...REQUEST_PRIORITIES, ""] as const);

const draftFileSchema = z.strictObject({
  id: z.string().min(1, "Campo obrigatório.").max(200),
  fileName: z.string().min(1, "Campo obrigatório.").max(255),
  mimeType: draftString(255),
  sizeBytes: z.number().int().nonnegative(),
});

const draftIdentificationSchema = z.strictObject({
  fullName: draftString(150),
  corporateEmail: draftString(254),
  area: draftString(100),
  department: draftString(100),
  manager: draftString(150),
  additionalContact: draftString(100),
}) satisfies z.ZodType<RequestDraftPayload["identification"]>;

const draftDemandSchema = z.strictObject({
  title: draftString(150),
  category: draftString(80),
  processName: draftString(150),
  requestType: draftString(80),
  description: draftString(4000),
  problem: draftString(4000),
  justification: draftString(4000),
  expectedResult: draftString(4000),
}) satisfies z.ZodType<RequestDraftPayload["demand"]>;

const draftOperationalSchema = z.strictObject({
  processDescription: draftString(4000),
  processSteps: draftString(4000),
  systemsUsed: draftString(255),
  executionFrequency: draftString(50),
  volumetry: draftString(100),
  peopleInvolved: draftString(500),
  averageExecutionTime: draftString(60),
  monthlyEffortHours: draftString(100),
  hasManualControls: draftYesNoSchema,
  hasManualControlsDetail: draftString(1000),
  mainRisks: draftString(2000),
  clientImpact: draftString(2000),
  operationalImpact: draftOperationalImpactSchema,
  desiredDeadline: draftString(50),
  perceivedCriticality: draftCriticalitySchema,
}) satisfies z.ZodType<RequestDraftPayload["operational"]>;

const draftComplementarySchema = z.strictObject({
  hasProcessDocumentation: draftYesNoSchema,
  hasProcessDocumentationDetail: draftString(1000),
  hasSimilarSolution: draftYesNoSchema,
  hasSimilarSolutionDetail: draftString(1000),
  dependsOnOtherAreas: draftYesNoSchema,
  dependsOnOtherAreasDetail: draftString(1000),
  handlesRestrictedInfo: draftYesNoSchema,
  handlesRestrictedInfoDetail: draftString(1000),
  additionalNotes: draftString(2000),
  files: z.array(draftFileSchema).max(REQUEST_DRAFT_MAX_FILES),
  preferredSchedule: z.array(draftString(50)).max(REQUEST_DRAFT_MAX_SCHEDULE_OPTIONS),
}) satisfies z.ZodType<RequestDraftPayload["complementary"]>;

const draftStepNumberSchema = z.number().int().min(1).max(REQUEST_DRAFT_STEP_COUNT);

const draftStepListSchema = z.array(draftStepNumberSchema).max(REQUEST_DRAFT_STEP_COUNT);

export const requestDraftPayloadSchema = z.strictObject({
  version: z.literal(1),
  identification: draftIdentificationSchema,
  demand: draftDemandSchema,
  operational: draftOperationalSchema,
  complementary: draftComplementarySchema,
  currentStep: draftStepNumberSchema,
  completedSteps: draftStepListSchema,
  visitedSteps: draftStepListSchema,
}) satisfies z.ZodType<RequestDraftPayload>;

export const saveRequestDraftSchema = z.strictObject({
  draft: requestDraftPayloadSchema,
}) satisfies z.ZodType<SaveRequestDraftPayload>;
