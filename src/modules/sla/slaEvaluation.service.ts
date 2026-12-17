import type { Knex } from "knex";
import type { Operacao } from "./engine/contracts/foundation.ts";
import {
  consolidar,
  listar,
  registrar,
  type EntradaDeAvaliacao,
  type LinhaDeAvaliacao,
  type ResultadoRegistro,
  type OpcoesDeConsulta,
} from "./slaEvaluation.repository.ts";

/** Fronteira de serviço: registrar, recuperar e consolidar sem recalcular o SLA. */
export const registrarAvaliacao = (
  db: Knex,
  entrada: EntradaDeAvaliacao,
): Promise<Operacao<ResultadoRegistro>> => registrar(db, entrada);

export const recuperarAvaliacoes = (
  db: Knex,
  requestId: number,
  opcoes: OpcoesDeConsulta = {},
): Promise<Operacao<readonly LinhaDeAvaliacao[]>> => listar(db, requestId, opcoes);

export const consolidarAvaliacao = (
  db: Knex,
  evaluationId: string,
  instante: number,
): Promise<Operacao<boolean>> => consolidar(db, evaluationId, instante);
