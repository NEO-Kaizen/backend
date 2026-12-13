import { AppError } from "../../shared/errors/AppError.ts";
import type { Knex } from "knex";
import { publishRequestProjection } from "../duplicates/projection.ts";
import { closeOpenPause } from "../sla/slaPause.repository.ts";
import { buildConcludedAtUpdate } from "./concludedAt.ts";

export interface StatusTransitionTarget {
  status_id: number;
  name: string;
  isPublic: boolean;
  isTerminal: boolean;
}

export interface StatusTransitionInput {
  requestId: string;
  target: StatusTransitionTarget;
  updatedBy: string;
  lastTechnicalMessage?: string | null;
  expectedStatusId?: number | null;
}

export async function applyStatusTransition(
  trx: Knex.Transaction,
  input: StatusTransitionInput,
): Promise<string> {
  const updates: Record<string, unknown> = {
    status_id: input.target.status_id,
    ...buildConcludedAtUpdate(trx, input.target.status_id),
    updated_by: input.updatedBy,
    updated_at: trx.fn.now(),
  };

  if (input.target.isPublic) {
    const lastTechnicalMessage = input.lastTechnicalMessage?.trim();
    if (!lastTechnicalMessage) {
      throw new AppError("Informe o retorno ao solicitante para um status público.", 422);
    }
    updates.last_public_status_id = input.target.status_id;
    updates.last_technical_message = lastTechnicalMessage;
    updates.last_external_update_at = trx.fn.now();
  }

  let query = trx("requests").where({ request_id: input.requestId });
  if (input.expectedStatusId !== undefined) {
    query = query.andWhere("status_id", input.expectedStatusId);
  }
  const rows = await query.update(updates).returning("updated_at");
  const row = rows[0] as { updated_at: Date | string } | undefined;
  if (!row) {
    throw new AppError(
      input.expectedStatusId === undefined
        ? "Solicitação não encontrada"
        : "Solicitação foi atualizada por outra operação",
      input.expectedStatusId === undefined ? 404 : 409,
    );
  }

  // Conclusão/cancelamento encerra a pausa aberta na mesma transação; uma
  // pausa órfã distorceria o histórico e o cálculo do motor de SLA.
  if (input.target.isTerminal) {
    await closeOpenPause(trx, input.requestId, new Date());
  }

  // Mudança de Status (PATCH direto ou conclusão de mapeamento) republica ou
  // suprime a projeção pública do RF16 na mesma transação.
  await publishRequestProjection(trx, input.requestId);

  return new Date(row.updated_at).toISOString();
}
