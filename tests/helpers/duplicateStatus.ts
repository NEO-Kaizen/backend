import type { Knex } from "knex";
import { DUPLICATE_STATUS_ID } from "../../src/shared/types/status.ts";
import { testDb } from "./testDb.ts";

export const DUPLICATE_STATUS_NAME = "Duplicada";
export const DUPLICATE_STATUS_DESCRIPTION = "Solicitação duplicada de outra demanda";

export const DUPLICATE_STATUS_BASELINE = {
  name: DUPLICATE_STATUS_NAME,
  description: DUPLICATE_STATUS_DESCRIPTION,
  tone: "neutral",
  is_active: true,
  is_core: false,
  is_restricted: false,
  is_terminal: true,
  is_public: false,
  is_paused: false,
  triage_mode: "conclusion_only",
  mapping_mode: "none",
  is_duplicate_corpus_eligible: false,
} as const;

/**
 * Restaura o baseline canônico do Status 19 (issue #351) apenas no teste que
 * o utiliza. O `resetTestDb` compartilhado não deve mascarar se a migration
 * real foi aplicada nem reescrever a ordem de outros Status.
 */
export async function restoreDuplicateStatusBaseline(knex: Knex = testDb): Promise<void> {
  await knex.transaction(async (trx) => {
    await trx.raw('SET CONSTRAINTS "uk_statuses_order" DEFERRED');

    const existing = await trx("statuses")
      .where({ status_id: DUPLICATE_STATUS_ID })
      .first("status_id");
    const conflictingOrder = await trx("statuses")
      .where({ order_number: DUPLICATE_STATUS_ID })
      .whereNot({ status_id: DUPLICATE_STATUS_ID })
      .first("status_id");

    if (conflictingOrder) {
      const maxOrder = await trx("statuses").max({ orderNumber: "order_number" }).first();
      await trx("statuses")
        .where({ status_id: conflictingOrder.status_id })
        .update({ order_number: Number(maxOrder?.orderNumber ?? 0) + 1 });
    }

    if (existing) {
      await trx("statuses")
        .where({ status_id: DUPLICATE_STATUS_ID })
        .update({
          ...DUPLICATE_STATUS_BASELINE,
          order_number: DUPLICATE_STATUS_ID,
        });
      return;
    }

    await trx("statuses").insert({
      status_id: DUPLICATE_STATUS_ID,
      order_number: DUPLICATE_STATUS_ID,
      ...DUPLICATE_STATUS_BASELINE,
      stage_id: null,
      next_stage_id: null,
      sla_mode: "none",
    });
  });
}
