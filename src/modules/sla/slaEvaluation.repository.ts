import type { Knex } from "knex";
import { instante, type Operacao } from "./engine/contracts/foundation.ts";

export type EstadoDeConhecimento =
  "determinado" | "ausente" | "insuficiente" | "divergente" | "parcial";
const ESTADOS: readonly EstadoDeConhecimento[] = [
  "determinado",
  "ausente",
  "insuficiente",
  "divergente",
  "parcial",
];

export type EntradaDeAvaliacao = Readonly<{
  requestId: number;
  cicloRef?: string;
  execucaoRef: string;
  policyVersionId?: number;
  priorityId?: number;
  stageKey?: string;
  context?: string;
  targetMs?: number;
  consumedMs?: number;
  balanceMs?: number;
  percentual?: number;
  classification?: string;
  knowledgeState: EstadoDeConhecimento;
  publicavel: boolean;
  instanteAvaliacao: number;
  corte: number;
  proveniencia: Readonly<Record<string, unknown>>;
  payload?: Readonly<Record<string, unknown>>;
}>;

export type LinhaDeAvaliacao = Readonly<{
  evaluation_id: string;
  request_id: string | number;
  ciclo_ref: string | null;
  execucao_ref: string;
  policy_version_id: number | null;
  priority_id: number | null;
  stage_key: string | null;
  context: string | null;
  target_ms: string | null;
  consumed_ms: string | null;
  balance_ms: string | null;
  percentual: string | null;
  classification: string | null;
  knowledge_state: EstadoDeConhecimento;
  publicavel: boolean;
  instante_avaliacao: Date;
  corte: Date;
  proveniencia: unknown;
  payload: unknown;
  computed_at: Date;
  superseded_by: string | null;
  consolidado_em: Date | null;
}>;

export type ResultadoRegistro = Readonly<{
  evaluationId: string;
  idempotente: boolean;
  substituida?: string;
}>;

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function texto(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}
function numeroSeguro(x: unknown): x is number {
  return typeof x === "number" && Number.isSafeInteger(x);
}
function dataValida(x: unknown): x is number {
  return instante(x) && Number.isFinite(new Date(x).getTime());
}
function entradaValida(x: unknown): x is EntradaDeAvaliacao {
  if (!objeto(x)) return false;
  return (
    numeroSeguro(x.requestId) &&
    x.requestId > 0 &&
    texto(x.execucaoRef) &&
    (x.cicloRef === undefined || texto(x.cicloRef)) &&
    (x.policyVersionId === undefined || numeroSeguro(x.policyVersionId)) &&
    (x.priorityId === undefined || numeroSeguro(x.priorityId)) &&
    (x.stageKey === undefined || texto(x.stageKey)) &&
    (x.context === undefined || texto(x.context)) &&
    (x.targetMs === undefined || numeroSeguro(x.targetMs)) &&
    (x.consumedMs === undefined || numeroSeguro(x.consumedMs)) &&
    (x.balanceMs === undefined || numeroSeguro(x.balanceMs)) &&
    (x.percentual === undefined ||
      (typeof x.percentual === "number" && Number.isFinite(x.percentual))) &&
    (x.classification === undefined || texto(x.classification)) &&
    ESTADOS.includes(x.knowledgeState as EstadoDeConhecimento) &&
    typeof x.publicavel === "boolean" &&
    dataValida(x.instanteAvaliacao) &&
    dataValida(x.corte) &&
    objeto(x.proveniencia) &&
    (x.payload === undefined || objeto(x.payload))
  );
}

const ms = (v: Date | string): number => new Date(v).getTime();
type Atual = Pick<LinhaDeAvaliacao, "evaluation_id" | "corte" | "instante_avaliacao"> & {
  identica: boolean;
};
const superior = (e: EntradaDeAvaliacao, l: Atual): boolean =>
  e.corte > ms(l.corte) ||
  (e.corte === ms(l.corte) && e.instanteAvaliacao > ms(l.instante_avaliacao));

function mapear(e: EntradaDeAvaliacao) {
  return {
    request_id: e.requestId,
    ciclo_ref: e.cicloRef ?? null,
    execucao_ref: e.execucaoRef,
    policy_version_id: e.policyVersionId ?? null,
    priority_id: e.priorityId ?? null,
    stage_key: e.stageKey ?? null,
    context: e.context ?? null,
    target_ms: e.targetMs ?? null,
    consumed_ms: e.consumedMs ?? null,
    balance_ms: e.balanceMs ?? null,
    percentual: e.percentual ?? null,
    classification: e.classification ?? null,
    knowledge_state: e.knowledgeState,
    publicavel: e.publicavel,
    instante_avaliacao: new Date(e.instanteAvaliacao),
    corte: new Date(e.corte),
    proveniencia: e.proveniencia,
    payload: e.payload ?? null,
  };
}

/** Registra a avaliação corrente; nunca sobrescreve conteúdo histórico. */
export async function registrar(
  db: Knex,
  entrada: EntradaDeAvaliacao,
): Promise<Operacao<ResultadoRegistro>> {
  if (!entradaValida(entrada)) return { ok: false, motivo: "avaliação inválida" };
  if (entrada.publicavel && entrada.knowledgeState !== "determinado") {
    return { ok: false, motivo: "resultado não determinado não é publicável" };
  }
  if (
    entrada.publicavel &&
    (!entrada.classification ||
      entrada.targetMs === undefined ||
      entrada.targetMs <= 0 ||
      entrada.consumedMs === undefined ||
      entrada.consumedMs < 0 ||
      entrada.balanceMs === undefined ||
      entrada.percentual === undefined)
  ) {
    return { ok: false, motivo: "resultado publicável incompleto" };
  }
  const dados = mapear(entrada);
  try {
    return await db.transaction(async (trx) => {
      // A primeira inserção ainda não possui linha para FOR UPDATE. O lock
      // transacional serializa a mesma chave inclusive nesse caso.
      await trx.raw("SELECT pg_advisory_xact_lock(hashtextextended(?, 0))", [
        JSON.stringify(["sla_evaluations", entrada.requestId, entrada.execucaoRef]),
      ]);
      // Comparar na representação persistida inclui ciclo, ordem canônica do
      // JSONB e arredondamento do percentual pelo tipo numeric da própria tabela.
      const campos = Object.keys(dados);
      const tupla = campos.map(() => "??").join(", ");
      const atual = await trx("sla_evaluations as e")
        .select(
          "e.evaluation_id",
          "e.corte",
          "e.instante_avaliacao",
          trx.raw(
            `ROW(${tupla}) IS NOT DISTINCT FROM
          (SELECT ROW(${tupla}) FROM jsonb_populate_record(NULL::sla_evaluations, ?::jsonb) AS d) AS identica`,
            [...campos.map((c) => "e." + c), ...campos.map((c) => "d." + c), JSON.stringify(dados)],
          ),
        )
        .where({ request_id: entrada.requestId, execucao_ref: entrada.execucaoRef })
        .whereNull("superseded_by")
        .forUpdate()
        .first<Atual>();
      if (atual) {
        if (atual.identica) {
          return {
            ok: true as const,
            valor: { evaluationId: atual.evaluation_id, idempotente: true },
          };
        }
        if (!superior(entrada, atual)) {
          return { ok: false as const, motivo: "avaliação antiga ou concorrente" };
        }
      }
      // A FK é imediata. A nova linha nasce fora do índice parcial,
      // referenciando a anterior apenas até a inversão do vínculo neste savepoint.
      const [novo] = (await trx("sla_evaluations").insert(
        { ...dados, superseded_by: atual?.evaluation_id ?? null },
        ["evaluation_id"],
      )) as { evaluation_id: string }[];
      if (!novo) throw new Error("Avaliação não inserida");
      if (atual) {
        const retirada = await trx("sla_evaluations")
          .where({ evaluation_id: atual.evaluation_id })
          .whereNull("superseded_by")
          .update({ superseded_by: novo.evaluation_id });
        if (retirada !== 1) throw new Error("Avaliação corrente não substituída");
        const promovida = await trx("sla_evaluations")
          .where({ evaluation_id: novo.evaluation_id, superseded_by: atual.evaluation_id })
          .update({ superseded_by: null });
        if (promovida !== 1) throw new Error("Avaliação nova não promovida");
      }
      return {
        ok: true as const,
        valor: {
          evaluationId: novo.evaluation_id,
          idempotente: false,
          ...(atual ? { substituida: atual.evaluation_id } : {}),
        },
      };
    });
  } catch (erro) {
    // O Knex já desfez a transação ou o savepoint antes de mapear o conflito.
    if (
      objeto(erro) &&
      (erro.code === "40001" ||
        (erro.code === "23505" && erro.constraint === "uk_sla_evaluations_corrente"))
    )
      return { ok: false, motivo: "avaliação concorrente" };
    throw erro;
  }
}

export type OpcoesDeConsulta = Readonly<{
  execucaoRef?: string;
  somenteCorrente?: boolean;
  inicio?: number;
  fim?: number;
}>;
export async function listar(
  db: Knex,
  requestId: number,
  opcoes: OpcoesDeConsulta = {},
): Promise<Operacao<readonly LinhaDeAvaliacao[]>> {
  if (!numeroSeguro(requestId) || requestId <= 0)
    return { ok: false, motivo: "solicitação inválida" };
  const { inicio, fim } = opcoes;
  if (
    (inicio !== undefined && !dataValida(inicio)) ||
    (fim !== undefined && !dataValida(fim)) ||
    (inicio !== undefined && fim !== undefined && fim < inicio)
  )
    return { ok: false, motivo: "janela inválida" };
  let q = db("sla_evaluations").where({ request_id: requestId });
  if (inicio !== undefined) q = q.where("instante_avaliacao", ">=", new Date(inicio));
  if (fim !== undefined) q = q.where("instante_avaliacao", "<", new Date(fim));
  if (opcoes.execucaoRef !== undefined) q = q.where({ execucao_ref: opcoes.execucaoRef });
  if (opcoes.somenteCorrente) q = q.whereNull("superseded_by");
  const linhas = (await q
    .orderBy("instante_avaliacao", "desc")
    .orderBy("evaluation_id", "asc")) as LinhaDeAvaliacao[];
  return { ok: true, valor: linhas };
}

/** Marca consolidação da linha corrente; não altera o resultado persistido. */
export async function consolidar(
  db: Knex,
  evaluationId: string,
  instanteConsolidacao: number,
): Promise<Operacao<boolean>> {
  if (!texto(evaluationId) || !dataValida(instanteConsolidacao))
    return { ok: false, motivo: "consolidação inválida" };
  const n = await db("sla_evaluations")
    .where({ evaluation_id: evaluationId })
    .whereNull("superseded_by")
    .whereNull("consolidado_em")
    .update({ consolidado_em: new Date(instanteConsolidacao) });
  return { ok: true, valor: n > 0 };
}
