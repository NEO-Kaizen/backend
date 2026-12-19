import { z } from "zod";
import { demandSchema } from "../requests/requests.schema.ts";

/**
 * Corpo estrito de `POST /requests/duplicates/check` (issue #209).
 *
 * Reutiliza o bloco de Demanda da abertura e rejeita qualquer chave
 * desconhecida no root ou dentro de `demand` (`422`).
 */
export const duplicateCheckPayloadSchema = z
  .object({
    demand: demandSchema.strict(),
  })
  .strict();

/**
 * Corpo de rejeição individual de candidata e descarte de Sinalização
 * (RF33.2 — issue #361). A justificativa é obrigatória e não há chaves
 * desconhecidas.
 */
const duplicateSignalingActionBody = z
  .object({
    justification: z
      .string()
      .min(1, "Justificativa é obrigatória.")
      .refine((value) => value.trim().length > 0, {
        message: "Justificativa é obrigatória.",
      }),
  })
  .strict();

export const rejectDuplicateSignalingCandidateSchema = duplicateSignalingActionBody;
export const discardDuplicateSignalingSchema = duplicateSignalingActionBody;
