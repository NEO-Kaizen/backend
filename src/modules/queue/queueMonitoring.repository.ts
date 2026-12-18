import type { Request } from "express";
import type { Knex } from "knex";
import db from "../../database/conection.ts";
import { AppError } from "../../shared/errors/AppError.ts";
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
import type { Estrategias, Item } from "../sla/slaEvaluationStrategies.ts";
import { applyQueueFilters } from "./queue.filters.ts";
import { fetchQueueMetrics, findQueueRequests, queueBase } from "./queue.repository.ts";

/** Perfis internos autorizados a observar o monitoramento da RF01. */
export const SLA_MONITORING_PROFILES = ["Analista", "Visualizador"] as const;

export function isSlaMonitoringProfile(name: string | undefined): boolean {
  return name !== undefined && SLA_MONITORING_PROFILES.some((profile) => profile === name);
}

const profiles: string[] = [...SLA_MONITORING_PROFILES];
function role(connection: Knex, userId: number) {
  return connection("users as u")
    .join("profiles as p", "p.profile_id", "u.profile_id")
    .where({ "u.user_id": userId, "u.is_active": true, "p.is_active": true })
    .whereIn("p.name", profiles);
}
type Port = Parameters<typeof abrirPublicacao>[2];
// O provedor atesta a execução corrente e as condições de reuso no mesmo
// snapshot de PER. Duas identidades candidatas não provam uma execução única.
export function openQueuePublication(
  userId: number,
  port: Port,
  strategies: Estrategias,
  source: (
    trx: Knex.Transaction,
    allowed: ReadonlyMap<number, string>,
    now: number,
  ) => Promise<readonly Item[]>,
  publicationSource: "avaliacoes" | "correntes" = "avaliacoes",
) {
  const publication = abrirPublicacao(
    db,
    visaoRf01(userId),
    {
      ...port,
      comunicar: async (notice) => {
        if (await role(db, userId).first("u.user_id")) await port.comunicar(notice);
      },
    },
    publicationSource,
  );
  async function read(capture?: (trx: Knex.Transaction, now: number) => Promise<void>) {
    const now = port.agora();
    const result = await publication.publicar(
      {
        agora: now,
        corte: now,
        inicio: 0,
        tamanho: Number.MAX_SAFE_INTEGER,
        estrategias: strategies,
      },
      async (trx, allowed) => {
        if (capture) await capture(trx, now);
        else if (!(await role(trx, userId).first("u.user_id")))
          throw new AppError("Perfil sem monitoramento.", 403);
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
export type MonitoringContext = { profile: string; publication?: Publication };
export function monitoringContext(req: Request): MonitoringContext | undefined {
  const profile = req.user?.profileName;
  if (!profile || !profiles.includes(profile)) return;
  const lookup: ((id: number) => Publication | undefined) | undefined =
    req.app.locals.queuePublication;
  return { profile, publication: lookup?.(Number(req.user?.id)) };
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
    const grant = await role(trx, id)
      .join("profile_permissions as g", "p.profile_id", "g.profile_id")
      .where({
        "p.name": context.profile,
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
        SELECT e.knowledge_state, e.publicavel, e.payload, e.stage_key, e.policy_version_id
        FROM sla_evaluations e
        WHERE e.request_id = r.request_id
        ORDER BY e.instante_avaliacao DESC, e.evaluation_id DESC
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
        attention: m.requiresAttention,
        overdue: m.isSlaOverdue,
        indeterminate: m.isSlaOverdue === null,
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
  return {
    ...data,
    stoppedRequests: rows.filter((r) => r.isStopped).length,
    slaOverdueRequests: rows.filter((r) => r.isSlaOverdue).length,
    slaIndeterminateRequests: rows.filter((r) => r.isSlaOverdue === null).length,
    attentionRequests: rows.filter((r) => r.requiresAttention).length,
  };
}
