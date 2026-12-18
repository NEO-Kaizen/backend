import type { Request } from "express";
import type { Knex } from "knex";
import db from "../../database/conection.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { custodyFor } from "../../shared/access/custody.ts";
import { queueSignal } from "../../shared/requestMonitoring.ts";
import {
  buildLastActivityAtSql,
  buildLastActivityLeftJoinSql,
  fetchInactivityThresholdMs,
} from "../../shared/requestMonitoring.repository.ts";
import type {
  QueueItem,
  QueueQuery,
  SlaClassification,
  SlaReason,
} from "../../shared/types/queue.types.ts";
import { composeSlaReasons } from "./queueSlaReasons.ts";
import type { FindQueueParams } from "../DTOs/queue/queue.dto.ts";
import { abrirPublicacao, visaoRf01 } from "../sla/slaPublication.ts";
import type { Item } from "./queueSla.repository.ts";
import { applyQueueFilters } from "./queue.filters.ts";
import { fetchQueueMetrics, findQueueRequests, queueBase } from "./queue.repository.ts";

/** Usuário ativo com alguma custódia de `queue:read`; o escopo exato é revalidado no snapshot. */
function activeQueueUser(connection: Knex, userId: number) {
  return connection("users as u")
    .join("profiles as p", "p.profile_id", "u.profile_id")
    .join("profile_permissions as g", "g.profile_id", "p.profile_id")
    .where({
      "u.user_id": userId,
      "u.is_active": true,
      "p.is_active": true,
      "g.permission_key": "queue:read",
    });
}
type Port = Parameters<typeof abrirPublicacao>[2];
// O provedor atesta a execução corrente e as condições de reuso no mesmo
// snapshot de PER. Duas identidades candidatas não provam uma execução única.
export function openQueuePublication(
  userId: number,
  port: Port,
  source: (
    trx: Knex.Transaction,
    allowed: ReadonlyMap<number, string>,
    now: number,
  ) => Promise<readonly Item[]>,
) {
  const publication = abrirPublicacao(db, visaoRf01(userId), {
    ...port,
    comunicar: async (notice) => {
      if (await activeQueueUser(db, userId).first("u.user_id")) await port.comunicar(notice);
    },
  });
  async function read(capture?: (trx: Knex.Transaction, now: number) => Promise<void>) {
    const now = port.agora();
    const result = await publication.publicar(
      {
        agora: now,
        corte: now,
        inicio: 0,
        tamanho: Number.MAX_SAFE_INTEGER,
      },
      async (trx, allowed) => {
        if (capture) await capture(trx, now);
        else if (!(await activeQueueUser(trx, userId).first("u.user_id")))
          throw new AppError("Sem monitoramento da fila.", 403);
        const items = await source(trx, allowed, now);
        const unique = new Map<number, Item | null>();
        for (const item of items) {
          if (allowed.get(item.requestId) !== item.solicitacao) continue;
          unique.set(item.requestId, unique.has(item.requestId) ? null : item);
        }
        return [...unique.values()].filter((i) => i !== null);
      },
    );
    return new Map(
      result.linhas.map((l) => [
        l.solicitacao,
        { overdue: l.classificacao === "violado", classification: l.classificacao },
      ]),
    );
  }
  return {
    userId,
    confirm: publication.confirmar,
    resume: publication.retomar,
    close: publication.fechar,
    read,
    refresh: async () => {
      await read();
    },
  };
}

type Publication = ReturnType<typeof openQueuePublication>;
export type MonitoringContext = {
  custodia: "all" | "assigned";
  publication?: Publication;
};
export function monitoringContext(req: Request): MonitoringContext | undefined {
  if (!req.user) return;
  const custodia = custodyFor(req.permissions ?? [], "queue:read");
  if (custodia !== "all" && custodia !== "assigned") return;
  const lookup: ((id: number) => Publication | undefined) | undefined =
    req.app.locals.queuePublication;
  return { custodia, publication: lookup?.(Number(req.user.id)) };
}

type Fact = {
  protocol: string;
  createdAt: Date;
  lastActivityAt: Date;
  terminal: boolean;
  entryOrder: string;
};
type Signal = NonNullable<QueueItem["monitoring"]>;
async function snapshot<T>(
  id: number,
  scopedUserId: number | undefined,
  context: MonitoringContext,
  read: (trx: Knex.Transaction) => Promise<T>,
  pageProtocols?: (value: T) => string[],
  reasonProtocols?: (value: T) => string[],
) {
  type Delay = Readonly<{ overdue: boolean; classification: SlaClassification }>;
  const capture = async (trx: Knex.Transaction, now: number) => {
    const grant = await trx("users as u")
      .join("profiles as p", "p.profile_id", "u.profile_id")
      .join("profile_permissions as g", "g.profile_id", "p.profile_id")
      .where({
        "u.user_id": id,
        "u.is_active": true,
        "p.is_active": true,
        "g.permission_key": "queue:read",
        "g.custody": scopedUserId === undefined ? "all" : "assigned",
      })
      .first("u.user_id");
    if (!grant) throw new AppError("Acesso à fila alterado.", 403);
    const data = await read(trx);
    const threshold = await fetchInactivityThresholdMs(trx);
    const base = queueBase(trx);
    applyQueueFilters(base, { scopedUserId });
    const rank = base
      .select(
        "requests.protocol",
        "requests.created_at",
        "status.is_terminal as terminal",
        "requests.request_id",
        trx.raw(
          'row_number() over (order by requests.created_at, requests.request_id) as "entryOrder"',
        ),
      )
      .as("r");
    const query = trx
      .from(rank)
      .joinRaw(buildLastActivityLeftJoinSql("r", "?"), [new Date(now)])
      .select(
        "r.protocol",
        "r.terminal",
        "r.entryOrder",
        "r.created_at as createdAt",
        trx.raw(buildLastActivityAtSql("r") + ' as "lastActivityAt"'),
      );
    if (pageProtocols) query.whereIn("r.protocol", pageProtocols(data));
    const facts: Fact[] = await query;
    const protocols = reasonProtocols ? [...new Set(reasonProtocols(data))] : [];
    const reasons =
      protocols.length > 0 ? await readSlaReasons(trx, protocols) : new Map<string, SlaReason[]>();
    return { data, threshold, now, facts, reasons };
  };
  let captured: Awaited<ReturnType<typeof capture>> | undefined;
  let delays = new Map<string, Delay>();
  if (context.publication) {
    if (context.publication.userId !== id) throw new AppError("Publicação de outro usuário.", 403);
    delays = await context.publication.read(async (trx, now) => {
      captured = await capture(trx, now);
    });
  } else {
    captured = await db.transaction((trx) => capture(trx, Date.now()), {
      isolationLevel: "repeatable read",
      readOnly: true,
    });
  }
  if (!captured) throw new Error("Snapshot ausente.");
  const { data, facts, threshold, now, reasons } = captured;
  const signals = new Map<string, Signal>();
  for (const f of facts) {
    if (f.terminal) continue;
    const delay = delays.get(f.protocol);
    signals.set(
      f.protocol,
      queueSignal(
        { ...f, isOpen: true, now: new Date(now), inactivityThresholdMs: threshold },
        Number(f.entryOrder),
        delay?.overdue,
        delay?.classification,
        !!context.publication,
      ),
    );
  }
  return { data, signals, reasons };
}

type LatestEvaluation = Readonly<{
  protocol: string;
  priority_id: number | null;
  knowledge_state: string | null;
  publicavel: boolean | null;
  payload: unknown;
  stage_key: string | null;
  policy_version_id: number | string | null;
}>;

/** Uma consulta em lote para a página; nunca uma por linha. */
async function readSlaReasons(
  trx: Knex.Transaction,
  protocols: readonly string[],
): Promise<Map<string, SlaReason[]>> {
  const rows = (await trx("requests as r")
    .joinRaw(
      `LEFT JOIN LATERAL (
        SELECT e.knowledge_state, e.publicavel, e.stage_key, e.policy_version_id,
          jsonb_build_object(
            'conhecimento', COALESCE(e.reasons->0, '{}'::jsonb),
            'limitacoes', '[]'::jsonb
          ) AS payload
        FROM sla_current_results e
        WHERE e.request_id = r.request_id
        ORDER BY e.corte DESC, e.evaluated_at DESC
        LIMIT 1
      ) e ON TRUE`,
    )
    .select(
      "r.protocol",
      "r.priority_id",
      "e.knowledge_state",
      "e.publicavel",
      "e.payload",
      "e.stage_key",
      "e.policy_version_id",
    )
    .whereIn("r.protocol", [...protocols])) as LatestEvaluation[];
  return new Map(
    rows.map((r) => [
      r.protocol,
      composeSlaReasons({
        priorityId: r.priority_id,
        ...(r.knowledge_state === null
          ? {}
          : {
              evaluation: {
                knowledgeState: r.knowledge_state,
                publicavel: r.publicavel === true,
                payload: r.payload,
                stage: r.stage_key,
                policyVersionId: r.policy_version_id,
              },
            }),
      }),
    ]),
  );
}

export async function monitoredPage(
  id: number,
  params: FindQueueParams,
  context: MonitoringContext,
  filter: QueueQuery["monitoring"],
) {
  const { data, signals, reasons } = await snapshot(
    id,
    params.scopedUserId,
    context,
    (trx) => findQueueRequests(params, trx, !!filter),
    filter ? undefined : (value) => value.items.map((i) => i.protocol),
    (value) =>
      (filter ? value.items.slice(params.offset, params.offset + params.limit) : value.items).map(
        (i) => i.protocol,
      ),
  );
  const explicar = <T extends { protocol: string; monitoring?: QueueItem["monitoring"] }>(
    item: T,
  ): T => {
    const m = item.monitoring;
    if (!m || m.isSlaOverdue !== null) return item;
    return { ...item, monitoring: { ...m, slaReasons: reasons.get(item.protocol) ?? null } };
  };
  const items = data.items.map((i) =>
    explicar({ ...i, monitoring: signals.get(i.protocol) ?? null }),
  );
  if (!filter) return { items, total: data.total };
  const matches = items.filter(
    ({ monitoring: m }) =>
      m &&
      {
        overdue: m.isSlaOverdue === true,
        indeterminate: m.slaState === "indeterminate",
        stopped: m.isStopped,
      }[filter],
  );
  return {
    items: matches.slice(params.offset, params.offset + params.limit).map(explicar),
    total: matches.length,
  };
}

export async function monitoredMetrics(
  id: number,
  scope: number | undefined,
  context: MonitoringContext,
) {
  const { data, signals } = await snapshot(id, scope, context, (trx) =>
    fetchQueueMetrics(scope, trx),
  );
  const rows = [...signals.values()];
  const disponivel = !!context.publication;
  // Uma única autoridade de atraso: o resultado válido e aplicável do motor.
  const atrasadas = disponivel
    ? rows.filter((r) => r.slaState === "valid" && r.isSlaOverdue === true).length
    : null;
  return {
    ...data,
    overdueRequests: atrasadas,
    slaOverdueRequests: atrasadas,
    slaIndeterminateRequests: rows.filter((r) => r.slaState === "indeterminate").length,
    slaUnavailableRequests: rows.filter((r) => r.slaState === "unavailable").length,
    stoppedRequests: rows.filter((r) => r.isStopped).length,
  };
}
