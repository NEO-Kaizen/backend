import {
  instante,
  janela,
  referencia,
  type Janela,
  type Operacao,
} from "../contracts/foundation.ts";
import type {
  EntradaAssociacao,
  ResultadoAssociacao,
  SuspensaoAssociavel,
  SuspensaoDaExecucao,
} from "../contracts/executionSuspension.ts";
import { intersectar, normalizar, subtrair } from "./intervals.ts";

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function texto(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}
function associavelValida(x: unknown): x is SuspensaoAssociavel {
  if (!objeto(x) || !objeto(x.suspensao)) return false;
  const s = x.suspensao;
  if (
    !texto(s.identidade) ||
    !janela(s.intervalo).ok ||
    !texto(s.motivo) ||
    !referencia(s.referencia) ||
    !["ledger-manual", "status", "outra"].includes(s.origem as string) ||
    (s.ciclo !== undefined && !texto(s.ciclo)) ||
    (s.autoridade !== undefined && !texto(s.autoridade)) ||
    (s.aberta !== undefined && typeof s.aberta !== "boolean") ||
    (s.conhecidaAte !== undefined && !instante(s.conhecidaAte))
  )
    return false;
  if (x.pertenca === undefined) return true;
  const p = x.pertenca;
  return (
    objeto(p) &&
    texto(p.solicitacao) &&
    texto(p.ciclo) &&
    texto(p.execucao) &&
    Array.isArray(p.evidencia) &&
    p.evidencia.length > 0 &&
    p.evidencia.every(texto)
  );
}

function uniao(js: readonly Janela[]): Operacao<readonly Janela[]> {
  return normalizar(js);
}

/**
 * Associa suspensões qualificadas à execução de SLA. Só associa quando o
 * pertencimento é sustentado por referência qualificada; coincidência temporal
 * ou a mesma solicitação não bastam. A composição é a união, delegada à álgebra
 * existente; não recalcula consumo, ciclo ou pausa operacional.
 */
export function associarSuspensoes(entrada: EntradaAssociacao): Operacao<ResultadoAssociacao> {
  if (
    !objeto(entrada) ||
    !objeto(entrada.execucao) ||
    !referencia(entrada.corte) ||
    !Array.isArray(entrada.suspensoes) ||
    (entrada.coberturaDeSuspensoes !== undefined &&
      (!Array.isArray(entrada.coberturaDeSuspensoes) ||
        entrada.coberturaDeSuspensoes.some((j) => !janela(j).ok))) ||
    !texto(entrada.execucao.solicitacao) ||
    !texto(entrada.execucao.ciclo) ||
    !texto(entrada.execucao.execucao) ||
    !instante(entrada.execucao.inicio) ||
    (entrada.execucao.fim !== undefined && !instante(entrada.execucao.fim))
  ) {
    return { ok: false, motivo: "entrada de associação inválida" };
  }
  for (const s of entrada.suspensoes)
    if (!associavelValida(s)) return { ok: false, motivo: "suspensão associável inválida" };

  const exec = entrada.execucao;
  const limitacoes: string[] = [];
  let fimEfetivo = exec.fim ?? entrada.corte.asOf;
  if (fimEfetivo > entrada.corte.asOf) {
    fimEfetivo = entrada.corte.asOf;
    limitacoes.push("execucao-alem-do-corte");
  }
  if (fimEfetivo < exec.inicio) return { ok: false, motivo: "intervalo de execução inválido" };
  const janelaExec: Janela = { inicio: exec.inicio, fim: fimEfetivo };

  const associadas: SuspensaoDaExecucao[] = [];
  const naoPertencentes: string[] = [];
  const exteriores: string[] = [];
  const insuficientes: string[] = [];
  const divergentes: string[] = [];
  const excluidas: string[] = [];
  const intervalos: Janela[] = [];

  for (const item of entrada.suspensoes) {
    const s = item.suspensao;
    if (s.referencia.asOf > entrada.corte.asOf) {
      excluidas.push(s.identidade);
      continue;
    }
    const recorte = intersectar([s.intervalo], [janelaExec]);
    if (!recorte.ok) return recorte;

    let pertence: boolean | undefined;
    if (item.pertenca) {
      const p = item.pertenca;
      if (s.ciclo !== undefined && s.ciclo !== p.ciclo) {
        divergentes.push(s.identidade);
        continue;
      }
      pertence =
        p.solicitacao === exec.solicitacao &&
        p.ciclo === exec.ciclo &&
        p.execucao === exec.execucao;
      if (!pertence) {
        naoPertencentes.push(s.identidade);
        continue;
      }
    }
    if (pertence === undefined) {
      if (!recorte.valor.length) {
        exteriores.push(s.identidade);
        continue;
      }
      insuficientes.push(s.identidade);
      continue;
    }
    if (!recorte.valor.length) {
      exteriores.push(s.identidade);
      continue;
    }

    let fim = Math.min(s.intervalo.fim, entrada.corte.asOf);
    let estado: SuspensaoDaExecucao["estado"] =
      s.intervalo.fim > entrada.corte.asOf ? "vigente" : "encerrada";
    if (s.intervalo.fim > entrada.corte.asOf)
      limitacoes.push("suspensao-alem-do-corte:" + s.identidade);
    if (s.aberta) {
      if (s.conhecidaAte === undefined) {
        insuficientes.push(s.identidade);
        continue;
      }
      fim = Math.min(s.conhecidaAte, entrada.corte.asOf, s.intervalo.fim);
      estado = "vigente";
      if (fim <= s.intervalo.inicio) {
        insuficientes.push(s.identidade);
        continue;
      }
    }
    const efetivo = intersectar([{ inicio: s.intervalo.inicio, fim }], [janelaExec]);
    if (!efetivo.ok) return efetivo;
    if (!efetivo.valor.length) {
      exteriores.push(s.identidade);
      continue;
    }
    intervalos.push(...efetivo.valor);
    for (const j of efetivo.valor)
      associadas.push({
        identidade: s.identidade,
        intervalo: j,
        original: s.intervalo,
        motivo: s.motivo,
        referencia: s.referencia,
        origem: s.origem,
        estado,
      });
  }

  const composicao = uniao(intervalos);
  if (!composicao.ok) return composicao;
  const coberturaBruta =
    entrada.coberturaDeSuspensoes === undefined ? [] : entrada.coberturaDeSuspensoes;
  const cobertura = uniao(coberturaBruta);
  if (!cobertura.ok) return cobertura;
  const falta = subtrair([janelaExec], cobertura.valor);
  if (!falta.ok) return falta;
  const coberturaComprovada = falta.valor.length === 0;
  if (!coberturaComprovada) limitacoes.push("cobertura-de-suspensoes-nao-comprovada");

  const conhecimento = divergentes.length
    ? "divergente"
    : !associadas.length && (insuficientes.length || !coberturaComprovada)
      ? "insuficiente"
      : insuficientes.length || !coberturaComprovada
        ? "parcial"
        : "determinado";

  return {
    ok: true,
    valor: {
      execucao: exec,
      associadas,
      composicao: composicao.valor,
      naoPertencentes: [...naoPertencentes].sort(),
      exteriores: [...exteriores].sort(),
      insuficientes: [...insuficientes].sort(),
      divergentes: [...divergentes].sort(),
      excluidas: [...excluidas].sort(),
      cobertura: cobertura.valor,
      conhecimento,
      limitacoes: [...new Set(limitacoes)].sort(),
      proveniencia: {
        execucao: exec.execucao,
        suspensoes: [...new Set(associadas.map((x) => x.identidade))].sort(),
        composicao: composicao.valor.map((j) => j.inicio + "-" + j.fim),
      },
    },
  };
}
