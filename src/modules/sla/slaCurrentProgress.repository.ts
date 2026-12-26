import type { Knex } from "knex";

export type DueRequest = Readonly<{
  requestId: number;
  protocol: string;
  dueAt: number | null;
  validUntil: number | null;
  nextAttemptAt: number | null;
  requestedAt: number | null;
  demandGeneration: string;
}>;

export type CurrentUniverse = Readonly<{
  open: number;
  eligible: number;
  selected: readonly DueRequest[];
}>;

export type CurrentOutcome = "reused" | "produced" | "indeterminate" | "failed" | "rejected";

const tabela = "sla_current_producer_progress";
// Cardinalidade: no máximo um resultado corrente por solicitação.
const correnteMaisRecente = `(
  SELECT request_id, valid_until, evaluated_at
  FROM sla_current_results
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
      p.requested_at,
      p.demand_generation,
      LEAST(
        CASE
          WHEN cr.request_id IS NULL
            THEN COALESCE(p.next_attempt_at, '-infinity'::timestamptz)
          ELSE LEAST(cr.valid_until, COALESCE(p.next_attempt_at, cr.evaluated_at))
        END,
        COALESCE(p.requested_at, 'infinity'::timestamptz)
      ) AS due_at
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
       base.requested_at,
       base.demand_generation,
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
    requested_at: Date | string | null;
    demand_generation: string | number;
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
      requestedAt: ms(l.requested_at),
      demandGeneration: String(l.demand_generation),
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
 * Antecipa a elegibilidade de solicitações afetadas por um evento de negócio
 * já confirmado. `requested_at` é um único campo por solicitação: eventos
 * sucessivos consolidam-se na mesma demanda.
 *
 * - `requestIds`: impacto individual (Status, prioridade, pausa, retomada…).
 * - `policyVersionIds`: impacto coletivo da ativação/reativação; alcança
 *   solicitações sem resultado e as vinculadas às versões afetadas, não todo
 *   o universo indiscriminadamente.
 * - `allOpen`: dependências compartilhadas sem vínculo determinado (uso
 *   conservador, documentado).
 */
export async function demandCurrentUpdate(
  db: Knex,
  input: Readonly<{
    now: number;
    requestIds?: readonly (number | string)[];
    policyVersionIds?: readonly number[];
    allOpen?: boolean;
  }>,
): Promise<number> {
  if (!Number.isSafeInteger(input.now) || input.now <= 0)
    throw new Error("Instante de demanda inválido");
  const agora = new Date(input.now);
  const gravar = async (selecao: string, bindings: readonly Knex.RawBinding[]): Promise<number> => {
    const r = await db.raw(
      `INSERT INTO ${tabela} (request_id, requested_at, demand_generation, updated_at)
       SELECT afetada.request_id, ?, 1, now() FROM (${selecao}) afetada
       ON CONFLICT (request_id) DO UPDATE
         SET requested_at = EXCLUDED.requested_at,
             demand_generation = ${tabela}.demand_generation + 1,
             updated_at = now()`,
      [agora, ...bindings],
    );
    return Number(r.rowCount ?? 0);
  };

  const pedidos = [...new Set((input.requestIds ?? []).map((id) => Number(id)))];
  if (pedidos.some((id) => !Number.isSafeInteger(id) || id <= 0))
    throw new Error("Solicitação inválida para demanda");
  if (pedidos.length)
    return gravar("SELECT r.request_id FROM requests r WHERE r.request_id = ANY(?::bigint[])", [
      pedidos,
    ]);
  if (input.policyVersionIds?.length)
    return gravar(
      `SELECT r.request_id
       FROM requests r
       JOIN statuses s ON s.status_id = r.status_id
       LEFT JOIN LATERAL (
         SELECT cr.policy_version_id
         FROM sla_current_results cr
         WHERE cr.request_id = r.request_id
         ORDER BY cr.corte DESC
         LIMIT 1
       ) atual ON true
       WHERE s.is_terminal = false
         AND (atual.policy_version_id IS NULL
              OR atual.policy_version_id = ANY(?::int[]))`,
      [[...new Set(input.policyVersionIds)]],
    );
  if (input.allOpen)
    return gravar(
      `SELECT r.request_id FROM requests r
       JOIN statuses s ON s.status_id = r.status_id
       WHERE s.is_terminal = false`,
      [],
    );
  return 0;
}

/**
 * Registra o desfecho sem depender de estado volátil. Sucesso agenda a próxima
 * verificação; falha/rejeição usa espera exponencial limitada. A demanda
 * capturada no início do processamento só é limpa se não foi renovada por um
 * evento ocorrido durante o próprio processamento.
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
    /** Identidade da demanda capturada na seleção deste ciclo. */
    demandGeneration?: string;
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
    if (atual) {
      const demandaCapturada =
        input.demandGeneration === undefined
          ? {}
          : {
              requested_at: trx.raw(
                "CASE WHEN demand_generation = ? THEN NULL ELSE requested_at END",
                [input.demandGeneration],
              ),
            };
      await trx(tabela)
        .where({ request_id: input.requestId })
        .update({ ...dados, ...demandaCapturada });
    } else {
      await trx(tabela).insert({ request_id: input.requestId, ...dados });
    }
  });
}
