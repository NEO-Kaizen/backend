import type { Knex } from "knex";

export type DueRequest = Readonly<{
  requestId: number;
  protocol: string;
  dueAt: number | null;
  validUntil: number | null;
  nextAttemptAt: number | null;
}>;

export type CurrentUniverse = Readonly<{
  open: number;
  eligible: number;
  selected: readonly DueRequest[];
}>;

export type CurrentOutcome = "reused" | "produced" | "indeterminate" | "failed" | "rejected";

const tabela = "sla_current_producer_progress";
const correnteMaisRecente = `(
  SELECT DISTINCT ON (request_id) request_id, valid_until, evaluated_at
  FROM sla_current_results
  ORDER BY request_id, corte DESC
)`;
const ms = (v: Date | string | null): number | null => {
  if (v === null) return null;
  const n = new Date(v).getTime();
  return Number.isSafeInteger(n) ? n : null;
};

/**
 * Universo aberto e fila proporcional de trabalho devido.
 *
 * `due_at` é a primeira entre:
 * - a próxima verificação do resultado válido (`next_attempt_at`);
 * - a expiração do resultado (`valid_until`);
 * - a próxima tentativa após falha (`next_attempt_at`);
 * - `-infinity` para solicitação nunca tentada.
 *
 * Ordenar por `due_at` e `request_id` garante progressão: um resultado recém
 * produzido sai da frente, uma falha entra em espera e uma solicitação nunca
 * tentada é atendida antes das repetições.
 */
export async function selectDueRequests(
  db: Knex,
  input: Readonly<{ now: number; limit: number }>,
): Promise<CurrentUniverse> {
  const agora = new Date(input.now);
  const base = `
    SELECT
      r.request_id,
      r.protocol,
      cr.valid_until,
      p.next_attempt_at,
      CASE
        WHEN cr.request_id IS NULL
          THEN COALESCE(p.next_attempt_at, '-infinity'::timestamptz)
        ELSE LEAST(cr.valid_until, COALESCE(p.next_attempt_at, cr.evaluated_at))
      END AS due_at
    FROM requests r
    JOIN statuses s ON s.status_id = r.status_id
    LEFT JOIN ${correnteMaisRecente} cr ON cr.request_id = r.request_id
    LEFT JOIN sla_current_producer_progress p ON p.request_id = r.request_id
    WHERE s.is_terminal = false`;
  const contagens = await db.raw(
    `WITH base AS (${base})
     SELECT
       (SELECT count(*) FROM base) AS open_universe,
       (SELECT count(*) FROM base WHERE due_at <= ?) AS eligible_universe`,
    [agora],
  );
  const r = await db.raw(
    `WITH base AS (${base})
     SELECT
       base.request_id,
       base.protocol,
       base.valid_until,
       base.next_attempt_at,
       CASE
         WHEN base.due_at = '-infinity'::timestamptz THEN NULL
         ELSE (extract(epoch FROM base.due_at) * 1000)::bigint
       END AS due_ms
     FROM base
     WHERE due_at <= ?
     ORDER BY due_at, request_id
     LIMIT ?`,
    [agora, input.limit],
  );
  const linhas = r.rows as Array<{
    request_id: number | string;
    protocol: string;
    valid_until: Date | string | null;
    next_attempt_at: Date | string | null;
    due_ms: string | number | null;
  }>;
  return {
    open: Number(contagens.rows[0]?.open_universe ?? 0),
    eligible: Number(contagens.rows[0]?.eligible_universe ?? 0),
    selected: linhas.map((l) => ({
      requestId: Number(l.request_id),
      protocol: l.protocol,
      dueAt: l.due_ms === null ? null : Number(l.due_ms),
      validUntil: ms(l.valid_until),
      nextAttemptAt: ms(l.next_attempt_at),
    })),
  };
}

/** Solicitações abertas sem resultado corrente válido no instante. */
export async function countOpenWithoutCurrentResult(db: Knex, now: number): Promise<number> {
  const r = await db.raw(
    `SELECT count(*) AS n
     FROM requests r
     JOIN statuses s ON s.status_id = r.status_id
     LEFT JOIN ${correnteMaisRecente} cr ON cr.request_id = r.request_id
     WHERE s.is_terminal = false
       AND (cr.request_id IS NULL OR cr.valid_until <= ?)`,
    [new Date(now)],
  );
  return Number(r.rows[0]?.n ?? 0);
}

/**
 * Registra o desfecho sem depender de estado volátil. Sucesso agenda a próxima
 * verificação; falha/rejeição usa espera exponencial limitada.
 */
export async function recordCurrentOutcome(
  db: Knex,
  input: Readonly<{
    requestId: number;
    now: number;
    outcome: CurrentOutcome;
    verificationIntervalMs: number;
    failureBaseMs: number;
    failureMaxMs: number;
    error?: string;
  }>,
): Promise<void> {
  const falhou = input.outcome === "failed" || input.outcome === "rejected";
  await db.transaction(async (trx) => {
    const atual = await trx(tabela)
      .where({ request_id: input.requestId })
      .forUpdate()
      .first("attempts", "consecutive_failures");
    const falhas = falhou ? Number(atual?.consecutive_failures ?? 0) + 1 : 0;
    const espera = falhou
      ? Math.min(input.failureBaseMs * 2 ** Math.min(falhas - 1, 20), input.failureMaxMs)
      : input.verificationIntervalMs;
    const dados = {
      attempts: Number(atual?.attempts ?? 0) + 1,
      consecutive_failures: falhas,
      last_outcome: input.outcome,
      last_error: input.error ?? null,
      last_attempt_at: new Date(input.now),
      next_attempt_at: new Date(input.now + espera),
      updated_at: trx.fn.now(),
    };
    if (atual) await trx(tabela).where({ request_id: input.requestId }).update(dados);
    else await trx(tabela).insert({ request_id: input.requestId, ...dados });
  });
}
