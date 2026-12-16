// Validação dos payloads do subfluxo de Mapeamento (issue #86 e RF06/#263).
//
// Escopo do Zod aqui: forma, limites e duplicidade aparente (fail fast). A
// completude de campos (ex.: `meetingLink` obrigatório em `REMOTE`) depende
// do estado mesclado (merge com os valores persistidos) e é validada no
// service — o zod não enxerga o valor atual do mapeamento.
import { z } from "zod";
import {
  emailSchema,
  optionalString,
  requiredString,
} from "../../shared/validation/fieldSchemas.ts";
import type {
  CancelMappingAppointmentPayload,
  CreateMappingAppointmentPayload,
  MappingParticipantInput,
  MappingPayloadDTO,
  RescheduleMappingAppointmentPayload,
} from "../DTOs/queue/mapping.dto.ts";

/**
 * `id` do participante referencia `users.user_id` (int). Aceita número ou
 * string numérica e normaliza para string (mesmo padrão do `MeResponseDTO.id`).
 * `null` também é aceito e normalizado para ausente: a RESPOSTA devolve
 * `id: null` para participante externo — ecoá-la de volta ao `PUT` deve
 * produzir um externo novamente, sem quebrar o roundtrip.
 * O refine pré-transform unifica o critério das entradas (rejeita `0`/`"0"`)
 * sem avaliar `null`.
 */
const participantIdSchema = z
  .union([
    z
      .number()
      .int("Identificador de participante inválido.")
      .positive("Identificador de participante inválido."),
    z.string().trim().regex(/^\d+$/, "Identificador de participante inválido."),
    z.null(),
  ])
  .refine(
    (value) => value === null || Number(value) >= 1,
    "Identificador de participante inválido.",
  )
  .transform((value) => (value === null ? undefined : String(value)));

const mappingParticipantSchema = z.object({
  id: participantIdSchema.optional(),
  name: requiredString(255),
  email: emailSchema,
}) satisfies z.ZodType<MappingParticipantInput>;

const noDuplicateParticipants = (participants: { id?: string; email: string }[]): boolean => {
  const seen = new Set<string>();

  for (const participant of participants) {
    // Com `id`, a unicidade é pela identidade cadastrada; sem `id`, pelo
    // e-mail (case-insensitive). O mesmo usuário informado por `id` e por
    // e-mail é rejeitado na resolução (service/repositório), após o merge.
    const key =
      participant.id !== undefined
        ? `id:${participant.id}`
        : `email:${participant.email.trim().toLowerCase()}`;

    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
  }

  return true;
};

const mappingAssigneeIdSchema = z
  .string()
  .trim()
  .uuid("Identificador do designado inválido.")
  .nullable();

const scheduledForSchema = z.iso.datetime({
  offset: true,
  error: "Data/hora inválida — envie ISO-8601 com offset (ex.: 2026-10-15T10:30:00-03:00).",
});

const durationMinutesSchema = z
  .number()
  .int("Deve ser um número inteiro.")
  .min(15, "Mínimo de 15 minutos.")
  .max(480, "Máximo de 480 minutos.");

const modalitySchema = z.enum(["REMOTE", "IN_PERSON"], {
  error: "Modalidade inválida — opções: REMOTE ou IN_PERSON.",
});

const meetingLinkSchema = z.string().trim().max(500, "Máximo de 500 caracteres.");
const locationSchema = z.string().trim().max(500, "Máximo de 500 caracteres.");
const notesSchema = z.string().trim().max(2000, "Máximo de 2.000 caracteres.");

const participantsSchema = z
  .array(mappingParticipantSchema, { error: "Informe uma lista de participantes." })
  .max(20, "Máximo de 20 participantes.")
  .refine(noDuplicateParticipants, {
    message: "Participantes duplicados não são permitidos.",
    path: ["participants"],
  });

export const mappingPayloadSchema = z.object(
  {
    id: z.string().trim().uuid("Identificador do mapeamento inválido.").optional(),
    mappingAssigneeId: mappingAssigneeIdSchema.optional(),
    scheduledFor: scheduledForSchema.nullable().optional(),
    durationMinutes: durationMinutesSchema.nullable().optional(),
    modality: modalitySchema.nullable().optional(),
    meetingLink: meetingLinkSchema.nullable().optional(),
    location: locationSchema.nullable().optional(),
    notes: notesSchema.nullable().optional(),
    participants: participantsSchema.optional(),
    completeMapping: z.boolean("Informe completeMapping (true ou false)."),
    // PortalStatus.id do destino ao concluir (ver `docs/rules/requests-lifecycle.md`,
    // seção Mapeamento). A obrigatoriedade
    // quando `completeMapping:true` e a elegibilidade (mappingMode
    // free/conclusion_only + isRestricted===false) são resolvidas no service.
    targetStatus: z
      .number()
      .int("Status de destino inválido.")
      .positive("Status de destino inválido.")
      .optional(),
    // Justificativa da mudança de status (ver `docs/rules/requests-lifecycle.md`,
    // seção Troca direta de status: 1..4000, obrigatória
    // ao concluir). Obrigatoriedade condicional no `superRefine` abaixo.
    justification: requiredString(4000).optional(),
    lastTechnicalMessage: requiredString(4000).nullable().optional(),
  },
  {
    error: "O payload deve ser um objeto JSON com a chave completeMapping.",
  },
) satisfies z.ZodType<MappingPayloadDTO>;

export type MappingPayload = z.infer<typeof mappingPayloadSchema>;

export const createMappingAppointmentPayloadSchema = z.object({
  scheduledFor: scheduledForSchema,
  durationMinutes: durationMinutesSchema,
  modality: modalitySchema,
  meetingLink: meetingLinkSchema.nullable().optional(),
  location: locationSchema.nullable().optional(),
  participants: participantsSchema.optional(),
  notes: notesSchema.nullable().optional(),
  mappingAssigneeId: mappingAssigneeIdSchema.optional(),
}) satisfies z.ZodType<CreateMappingAppointmentPayload>;

export const cancelMappingAppointmentPayloadSchema = z.object({
  reason: requiredString(2000),
}) satisfies z.ZodType<CancelMappingAppointmentPayload>;

export const rescheduleMappingAppointmentPayloadSchema = z.object({
  scheduledFor: scheduledForSchema,
  durationMinutes: durationMinutesSchema.optional(),
  modality: modalitySchema.optional(),
  meetingLink: meetingLinkSchema.nullable().optional(),
  location: locationSchema.nullable().optional(),
  participants: participantsSchema.optional(),
  notes: notesSchema.nullable().optional(),
  mappingAssigneeId: mappingAssigneeIdSchema.optional(),
  // Opcional: o reagendamento pode ocorrer sem justificativa. String vazia é
  // tratada como ausência (formulário "sem motivo").
  reason: optionalString(2000),
}) satisfies z.ZodType<RescheduleMappingAppointmentPayload>;

export type CreateMappingAppointmentPayloadInput = z.infer<
  typeof createMappingAppointmentPayloadSchema
>;
export type CancelMappingAppointmentPayloadInput = z.infer<
  typeof cancelMappingAppointmentPayloadSchema
>;
export type RescheduleMappingAppointmentPayloadInput = z.infer<
  typeof rescheduleMappingAppointmentPayloadSchema
>;
