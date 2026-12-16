import type { Conhecimento, Operacao } from "../contracts/foundation.ts";
import type {
  AvaliacaoDeterminada,
  EntradaAvaliacao,
  ResultadoAvaliacao,
} from "../contracts/slaEvaluation.ts";
import { calcularSaldoCondicionado } from "./resolveTarget.ts";
import { validarCompatibilidade } from "./validateConsumptionTargetCompatibility.ts";

/**
 * Avaliação oficial condicionada: reutiliza saldo/alvo de FND-016 e
 * compatibilidade de CT-001. Não recalcula consumo nem meta, não persiste e
 * não publica. Produz classificação apenas com sustentação integral.
 */
export function avaliarSla(entrada: EntradaAvaliacao): Operacao<ResultadoAvaliacao> {
  if (
    typeof entrada !== "object" ||
    entrada === null ||
    typeof entrada.consumo !== "object" ||
    typeof entrada.alvo !== "object" ||
    typeof entrada.compatibilidade !== "object" ||
    typeof entrada.referencias !== "object" ||
    (entrada.encerramento !== undefined && !Number.isSafeInteger(entrada.encerramento.instante))
  ) {
    return { ok: false, motivo: "entrada de avaliação inválida" };
  }
  const saldo = calcularSaldoCondicionado(entrada.alvo, entrada.consumo, entrada.compatibilidade);
  if (!saldo.ok) return saldo;
  const s = saldo.valor;
  if (
    s.conhecimento !== "determinado" ||
    s.alvoEmMs === undefined ||
    s.consumoEmMs === undefined ||
    s.saldoEmMs === undefined
  ) {
    const estado = s.conhecimento === "parcial" ? "insuficiente" : s.conhecimento;
    const mapeado: Conhecimento<AvaliacaoDeterminada> =
      estado === "ausente"
        ? { estado: "ausente", fonte: "alvo" }
        : estado === "divergente"
          ? { estado: "divergente", evidencias: ["consumo", "alvo"] }
          : { estado: "insuficiente", lacunas: ["saldo não integralmente sustentado"] };
    return {
      ok: true,
      valor: {
        conhecimento: mapeado,
        entrada,
        limitacoes: [...s.limitacoes, "avaliacao-impedida:" + s.conhecimento],
      },
    };
  }

  const compat = validarCompatibilidade({
    consumo: {
      origem: "consumo",
      referencia: entrada.referencias.consumo,
      proveniencia: ["FND-015"],
      conhecimento: "determinado",
      execucao: entrada.consumo.proveniencia.execucao.identidade,
    },
    alvo: {
      origem: "alvo",
      referencia: entrada.referencias.alvo,
      proveniencia: ["FND-016"],
      conhecimento: "determinado",
      execucao: entrada.alvo.execucao ?? null,
    },
  });
  if (!compat.ok) return compat;
  if (compat.valor.estado !== "determinado") {
    const estado = compat.valor.estado;
    const mapeado: Conhecimento<AvaliacaoDeterminada> =
      estado === "divergente"
        ? { estado: "divergente", evidencias: ["consumo", "alvo"] }
        : { estado: "insuficiente", lacunas: ["compatibilidade não demonstrada"] };
    return {
      ok: true,
      valor: {
        conhecimento: mapeado,
        entrada,
        limitacoes: [...s.limitacoes, "compatibilidade:" + estado],
      },
    };
  }

  const percentual = (s.consumoEmMs / s.alvoEmMs) * 100;
  const classificacao =
    entrada.encerramento !== undefined
      ? s.saldoEmMs < 0
        ? ("violado" as const)
        : ("cumprido" as const)
      : s.saldoEmMs < 0
        ? ("violado" as const)
        : s.saldoEmMs === 0
          ? ("no-limite" as const)
          : ("em-curso" as const);
  return {
    ok: true,
    valor: {
      conhecimento: {
        estado: "determinado",
        valor: {
          consumoEmMs: s.consumoEmMs,
          alvoEmMs: s.alvoEmMs,
          saldoEmMs: s.saldoEmMs,
          percentual,
          comparacao: s.comparacao ?? "igual",
          classificacao,
          meta: { identidade: "meta", camada: "resolvida" },
          proveniencia: ["FND-015", "FND-016", "CT-001"],
        },
      },
      entrada,
      limitacoes: [...s.limitacoes],
    },
  };
}
