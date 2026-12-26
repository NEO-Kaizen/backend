import type { Knex } from "knex";
import type { ParametrosDeAcionamento } from "../sla/engine/contracts/evaluationTriggers.ts";

/** Candidato mínimo da publicação: identidade corrente, sem fatos do avaliador. */
export type Item = Readonly<{
  requestId: number;
  solicitacao: string;
  ciclo: string;
  execucao: string;
  acionamento: ParametrosDeAcionamento;
}>;

export type SelectionSettings = Pick<
  ParametrosDeAcionamento,
  "janelaDeConsolidacaoEmMs" | "limiteDeEsperaEmMs"
>;

/**
 * Lê somente a identidade da execução corrente para a publicação. Não compõe a
 * solicitação, não adquire política/calendário/pausas e não executa o avaliador.
 * O resultado corrente é a fonte; sua validade é decidida na publicação.
 */
export async function readCurrentCandidates(
  trx: Knex.Transaction,
  allowed: ReadonlyMap<number, string>,
  now: number,
  settings: SelectionSettings,
): Promise<Item[]> {
  const ids = [...allowed.keys()];
  if (!ids.length) return [];
  const rows = (await trx("requests as r")
    .join("statuses as s", "s.status_id", "r.status_id")
    .join("sla_current_results as cr", "cr.request_id", "r.request_id")
    .where("s.is_terminal", false)
    .whereIn("r.request_id", ids)
    .select(
      "r.request_id",
      "r.protocol",
      "cr.cycle_ref as ciclo_ref",
      "cr.execution_ref as execucao_ref",
    )) as Array<{
    request_id: number | string;
    protocol: string;
    ciclo_ref: string | null;
    execucao_ref: string;
  }>;
  const acionamento: ParametrosDeAcionamento = {
    agora: now,
    corte: now,
    janelaDeConsolidacaoEmMs: settings.janelaDeConsolidacaoEmMs,
    limiteDeEsperaEmMs: settings.limiteDeEsperaEmMs,
  };
  return rows
    .filter((r) => allowed.get(Number(r.request_id)) === r.protocol)
    .map((r) => ({
      requestId: Number(r.request_id),
      solicitacao: r.protocol,
      ciclo: r.ciclo_ref ?? "sem-ciclo",
      execucao: r.execucao_ref,
      acionamento,
    }));
}
