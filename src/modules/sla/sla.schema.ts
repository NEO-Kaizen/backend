import { z } from "zod";
import { SLA_POLICY_STATES } from "../../shared/types/sla.ts";

const hourMinuteSchema = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, "Horário inválido.");

const isoDateSchema = z.iso.date("Data inválida.");

const requiredText = z.string().trim().min(1, "Campo obrigatório.").max(500);

/**
 * Payload atômico de uma Versão da política. O domínio das etapas, contextos e
 * escopos é validado depois do shape, para devolver códigos de erro estáveis
 * em vez de mensagens genéricas do Zod (`sla.validation.ts`).
 */
export const createSlaPolicyVersionSchema = z
  .object({
    justification: z.string().trim().min(1, "Informe a justificativa.").max(1000),
    stages: z
      .array(
        z.object({
          stageKey: requiredText,
          slaEnabled: z.boolean(),
        }),
      )
      .min(1, "Informe as etapas da política."),
    targets: z.array(
      z.object({
        stageKey: requiredText,
        context: requiredText.nullable(),
        priorityId: z.number().int().positive("Id de prioridade inválido."),
        targetMinutes: z.number().int().positive("A meta deve ser positiva."),
      }),
    ),
    development: z.object({
      defaultHours: z.number().int().positive("Horas padrão devem ser positivas."),
      minHours: z.number().int().positive("Mínimo deve ser positivo."),
      maxHours: z.number().int().positive("Máximo deve ser positivo."),
    }),
    calendar: z.object({
      timezone: requiredText,
      intervals: z
        .array(
          z.object({
            weekday: z.number().int().min(1, "Dia inválido.").max(7, "Dia inválido."),
            startTime: hourMinuteSchema,
            endTime: hourMinuteSchema,
          }),
        )
        .min(1, "Informe ao menos um intervalo de expediente."),
      holidays: z.array(
        z.object({
          date: isoDateSchema,
          name: requiredText,
          scope: requiredText,
          scopeValue: requiredText.nullable(),
          description: requiredText.nullable().optional(),
        }),
      ),
    }),
    consumptionTriggers: z.array(
      z.object({
        stageKey: requiredText,
        // A faixa 1–100 é regra de domínio (`sla_threshold_invalid`), não shape.
        thresholdPercent: z.number().int("Limiar inválido."),
      }),
    ),
  })
  .strict();

export const listSlaPolicyVersionsQuerySchema = z
  .object({
    page: z.coerce
      .number()
      .int("Deve ser um número inteiro.")
      .positive("Deve ser maior que zero.")
      .default(1),
    pageSize: z.coerce
      .number()
      .int("Deve ser um número inteiro.")
      .positive("Deve ser maior que zero.")
      .max(100, "Máximo de 100 itens por página.")
      .default(20),
    state: z.enum(SLA_POLICY_STATES).optional(),
  })
  .strict();

export const slaVersionIdParamSchema = z.string().regex(/^[1-9]\d*$/, "Id de versão inválido.");

/**
 * Corpo opcional da ativação: sem corpo, a auditoria usa a justificativa da
 * criação da versão; com `justification`, registra o motivo daquele ato —
 * em especial a reativação de uma versão substituída.
 */
export const activateSlaPolicyVersionSchema = z
  .object({
    justification: z.string().trim().min(1, "Informe a justificativa.").max(1000).optional(),
  })
  .strict()
  .optional();

export type CreateSlaPolicyVersionInput = z.infer<typeof createSlaPolicyVersionSchema>;
export type ListSlaPolicyVersionsQuery = z.infer<typeof listSlaPolicyVersionsQuerySchema>;
export type ActivateSlaPolicyVersionInput = z.infer<typeof activateSlaPolicyVersionSchema>;
