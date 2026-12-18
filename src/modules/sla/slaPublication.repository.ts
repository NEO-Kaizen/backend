import type { Knex } from "knex";
import { buildEffectivePermissions } from "../../shared/catalog/permissionCatalog.ts";
import { resolveResponsibleScope, type ResponsibleScope } from "../../shared/access/custody.ts";
import type { LinhaDeAvaliacao } from "./slaEvaluation.repository.ts";
import type { EventoOperacional } from "./engine/contracts/evaluationTriggers.ts";
import type { AlteracaoDisponibilizada } from "./engine/contracts/evaluationChangeCommunication.ts";
import {
  evaluateCurrentCondition,
  type CurrentCondition,
  type CurrentResult,
} from "./slaCurrentResult.ts";
import { captureValidityWitnesses, mapCurrentResultRow } from "./slaCurrentResult.repository.ts";
import type { Item } from "./slaEvaluationStrategies.ts";

export type Posicao = {
  instante: number;
  marcas: Record<string, { versao: string; ordem: number }>;
  alteracoes: (AlteracaoDisponibilizada & { inicio: number; recibo?: string })[];
};
export type Chave = { user_id: number; view_hash: string };
const tabela = "sla_publication_state";

/**
 * Escopo de linha vigente de `queue:read` para o usuário. Lê a concessão do
 * Perfil no banco a cada uso; `undefined` significa acesso revogado ou vínculo
 * inválido e deve ser tratado como recusa, nunca como lista vazia.
 */
export async function escopoDaFila(
  trx: Knex.Transaction,
  usuario: number,
): Promise<ResponsibleScope | undefined> {
  const grants = await trx("users as u")
    .join("profiles as p", "p.profile_id", "u.profile_id")
    .join("profile_permissions as g", "p.profile_id", "g.profile_id")
    .where({
      "u.user_id": usuario,
      "u.is_active": true,
      "p.is_active": true,
      "g.permission_key": "queue:read",
    })
    .select("g.permission_key", "g.custody");

  return resolveResponsibleScope(buildEffectivePermissions(grants), "queue:read", usuario);
}

export async function autorizadas(trx: Knex.Transaction, usuario: number) {
  const escopo = await escopoDaFila(trx, usuario);
  if (!escopo) throw new Error("Acesso à fila não autorizado");
  const q = trx("requests as r").select("r.request_id", "r.protocol");
  if (escopo.kind === "assigned")
    q.join("details_professional as d", "d.professional_id", "r.professional_id").where(
      "d.user_id",
      escopo.userId,
    );
  const linhas: { request_id: number | string; protocol: string }[] = await q;
  return {
    custodia: escopo.kind,
    protocolos: new Map(linhas.map((r) => [Number(r.request_id), r.protocol])),
  };
}

/**
 * Revalida a custódia de um conjunto já publicado, sem varrer a fila inteira.
 * Devolve `null` quando o acesso foi revogado e apenas as solicitações ainda
 * autorizadas no escopo atual.
 */
export async function protocolosAutorizados(
  trx: Knex.Transaction,
  usuario: number,
  requestIds: readonly number[],
): Promise<Map<number, string> | null> {
  const escopo = await escopoDaFila(trx, usuario);
  if (!escopo) return null;
  if (requestIds.length === 0) return new Map();

  const query = trx("requests as r")
    .whereIn("r.request_id", requestIds)
    .select("r.request_id", "r.protocol");

  if (escopo.kind === "assigned")
    query
      .join("details_professional as d", "d.professional_id", "r.professional_id")
      .where("d.user_id", escopo.userId);

  const linhas: { request_id: number | string; protocol: string }[] = await query;
  return new Map(linhas.map((l) => [Number(l.request_id), l.protocol]));
}

export async function materiais(trx: Knex.Transaction, ids: number[]) {
  const linhas: LinhaDeAvaliacao[] = await trx("sla_evaluations")
    .whereIn("request_id", ids)
    .whereNull("superseded_by")
    .select(
      "evaluation_id",
      "request_id",
      "ciclo_ref",
      "execucao_ref",
      "policy_version_id",
      "knowledge_state",
      "publicavel",
      "instante_avaliacao",
      "corte",
      "superseded_by",
      "consolidado_em",
      "classification",
      "proveniencia",
    );
  const eventos: {
    request_id: string;
    cycle_ref: string;
    execution_ref: string;
    source: EventoOperacional;
  }[] = await trx("sla_evaluation_work as w")
    .join("sla_evaluation_receipts as r", "r.work_id", "w.work_id")
    .whereIn("w.request_id", ids)
    .where("w.pending", true)
    .whereRaw("r.generation > w.completed_generation")
    .where("r.source_id", "like", "evento:%")
    .select("w.request_id", "w.cycle_ref", "w.execution_ref", "r.source");
  return { linhas, eventos };
}

export type MaterialCorrente = Readonly<{
  currentId: string;
  requestId: number;
  executionRef: string;
  cycleRef: string | null;
  policyVersionId: number | null;
  classification: string | null;
  knowledgeState: CurrentResult["knowledgeState"];
  publicavel: boolean;
  corte: number;
  evaluatedAt: number;
  validUntil: number;
  condition: CurrentCondition;
}>;

/**
 * Materiais da publicação no resultado corrente. A condição é reavaliada no
 * snapshot da publicação: um resultado expirado ou com testemunho divergente
 * nunca é apresentado como atual. Não lê a fila histórica nem recibos.
 */
export async function materiaisCorrentes(
  trx: Knex.Transaction,
  itens: readonly Item[],
  now: number,
): Promise<Map<number, MaterialCorrente>> {
  const ids = [...new Set(itens.map((i) => i.requestId))];
  if (!ids.length) return new Map();
  const linhas: Record<string, unknown>[] = await trx("sla_current_results")
    .whereIn("request_id", ids)
    .orderBy([
      { column: "request_id", order: "asc" },
      { column: "corte", order: "desc" },
    ])
    .select("*");
  const testemunhos = await captureValidityWitnesses(trx, ids);
  const porSolicitacao = new Map<number, MaterialCorrente>();
  for (const linha of linhas) {
    const requestId = Number(linha.request_id);
    // Somente a leitura mais recente representa a execução corrente.
    if (porSolicitacao.has(requestId)) continue;
    const witness = testemunhos.get(requestId);
    if (!witness) continue;
    const result = mapCurrentResultRow(linha);
    porSolicitacao.set(requestId, {
      currentId: result.currentId,
      requestId,
      executionRef: result.executionRef,
      cycleRef: result.cycleRef,
      policyVersionId: result.policyVersionId,
      classification: result.classification,
      knowledgeState: result.knowledgeState,
      publicavel: result.publicavel,
      corte: result.corte,
      evaluatedAt: result.evaluatedAt,
      validUntil: result.validUntil,
      condition: evaluateCurrentCondition({ result, now, witness }),
    });
  }
  return porSolicitacao;
}

// O mesmo snapshot cobre concessão, custódia, condições, recibos e PER.
// Disputa da posição é resolvida antes de invocar a fonte. Somente um
// conflito de serialização nessa etapa admite renovar o snapshot.
export async function comPosicao<T>(
  db: Knex,
  chave: Chave,
  usar: (
    trx: Knex.Transaction,
    estado: Posicao,
    acesso: Awaited<ReturnType<typeof autorizadas>>,
  ) => Promise<T>,
) {
  if (db.isTransaction) throw new Error("Snapshot exige transação própria");
  for (;;) {
    let iniciou = false;
    try {
      return await db.transaction(
        async (trx) => {
          const acesso = await autorizadas(trx, chave.user_id);
          const inicial: Posicao = {
            instante: Number.MIN_SAFE_INTEGER,
            marcas: {},
            alteracoes: [],
          };
          await trx(tabela)
            .insert({ ...chave, progress: inicial })
            .onConflict(["user_id", "view_hash"])
            .ignore();
          const linha = await trx(tabela).where(chave).forUpdate().first("progress");
          const estado: Posicao = linha.progress;
          iniciou = true;
          const retorno = await usar(trx, estado, acesso);
          await trx(tabela).where(chave).update({ progress: estado });
          return retorno;
        },
        { isolationLevel: "repeatable read" },
      );
    } catch (erro) {
      if (
        iniciou ||
        !erro ||
        typeof erro !== "object" ||
        !("code" in erro) ||
        erro.code !== "40001"
      )
        throw erro;
    }
  }
}
