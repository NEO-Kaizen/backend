import type { CalendarioQualificado } from "./engine/contracts/calendar.ts";
import { instante } from "./engine/contracts/foundation.ts";
import { calcularJornadaUtil } from "./engine/domain/usefulTime.ts";

export type MarcoProjetado = Readonly<{
  instante: number;
  validaAte: number;
  prova: string;
  classificacao: "no-limite" | "violado";
}>;

// Projeção condicional para execução aberta em consumo contínuo. As janelas
// úteis vêm de CAL. Não estima pausas, expediente ou mudanças de prioridade.
export function projetarMarco(
  corte: number,
  ate: number,
  saldo: number,
  calendario: CalendarioQualificado,
  prova: string,
): MarcoProjetado | undefined {
  if (
    !instante(corte) ||
    !instante(ate) ||
    !instante(saldo) ||
    saldo < 0 ||
    ate <= corte ||
    !prova.trim()
  )
    return;
  const jornada = calcularJornadaUtil({ janela: { inicio: corte, fim: ate }, calendario });
  if (!jornada.ok || jornada.valor.estado !== "determinado" || jornada.valor.lacunas.length) return;
  // Em precisão de milissegundos o primeiro consumo além da igualdade viola.
  let restante = saldo === 0 ? 1 : saldo;
  const intervalos = jornada.valor.intervalos;
  for (const [indice, j] of intervalos.entries()) {
    const duracao = j.fim - j.inicio;
    if (restante > duracao) {
      restante -= duracao;
      continue;
    }
    const marco = j.inicio + restante;
    if (saldo === 0) return { instante: marco, validaAte: ate, prova, classificacao: "violado" };
    // Na fronteira do expediente, o saldo fica em zero até a retomada.
    const validaAte = marco === j.fim ? (intervalos[indice + 1]?.inicio ?? ate) : marco;
    return { instante: marco, validaAte, prova, classificacao: "no-limite" };
  }
  return undefined;
}
