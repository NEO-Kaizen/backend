import { instante, type Operacao } from "../contracts/foundation.ts";
import type {
  ConsultaDeDisponibilizacao,
  ResultadoDaDisponibilizacao,
  ResultadoDisponibilizado,
} from "../contracts/evaluationPublication.ts";
import type { LinhaDeAvaliacao } from "../../slaEvaluation.repository.ts";

const ms = (v: Date | string | null): number | null => {
  if (v === null) return null;
  const t = new Date(v).getTime();
  return Number.isSafeInteger(t) ? t : null;
};

/** Projeta uma linha persistida de PER-001 no contrato de disponibilização. */
export function deLinhaPersistida(l: LinhaDeAvaliacao): ResultadoDisponibilizado | undefined {
  const instanteAvaliacao = ms(l.instante_avaliacao);
  const corte = ms(l.corte);
  if (instanteAvaliacao === null || corte === null) return undefined;
  return {
    evaluationId: l.evaluation_id,
    solicitacao: String(l.request_id),
    cicloRef: l.ciclo_ref,
    execucaoRef: l.execucao_ref,
    policyVersionId: l.policy_version_id,
    knowledgeState: l.knowledge_state,
    publicavel: l.publicavel,
    instanteAvaliacao,
    corte,
    supersededBy: l.superseded_by,
    consolidadoEm: ms(l.consolidado_em),
    proveniencia: ["PER-001:" + l.evaluation_id],
  };
}

/**
 * Qualifica a disponibilização de resultados persistidos: estado, validade,
 * autorização e preservação histórica. Somente lê; não adquire nem recalcula.
 */
export function qualificarDisponibilizacao(
  consulta: ConsultaDeDisponibilizacao,
  avaliacoes: readonly ResultadoDisponibilizado[],
  reuso?: Readonly<{ evaluationId: string; validoAte: number }>,
): Operacao<ResultadoDaDisponibilizacao> {
  if (
    typeof consulta !== "object" ||
    consulta === null ||
    typeof consulta.solicitacao !== "string" ||
    !consulta.solicitacao.trim() ||
    (consulta.execucaoRef !== undefined && typeof consulta.execucaoRef !== "string") ||
    !instante(consulta.instanteDaConsulta) ||
    !instante(consulta.corteDaConsulta) ||
    typeof consulta.autorizado !== "boolean" ||
    (consulta.custodia !== null && typeof consulta.custodia !== "string") ||
    !Array.isArray(avaliacoes)
  ) {
    return { ok: false, motivo: "consulta de disponibilização inválida" };
  }
  if (!consulta.autorizado) {
    return {
      ok: true,
      valor: {
        estado: "nao-autorizado",
        historico: [],
        conhecimento: "ausente",
        limitacoes: ["autorizacao-nao-concedida"],
        proveniencia: [],
      },
    };
  }
  const doEscopo = avaliacoes
    .filter(
      (a) =>
        a.solicitacao === consulta.solicitacao &&
        (consulta.execucaoRef === undefined || a.execucaoRef === consulta.execucaoRef),
    )
    .sort(
      (x, y) =>
        y.instanteAvaliacao - x.instanteAvaliacao || (x.evaluationId < y.evaluationId ? -1 : 1),
    );
  if (doEscopo.length === 0) {
    return {
      ok: true,
      valor: {
        estado: "inexistente",
        historico: [],
        conhecimento: "ausente",
        limitacoes: ["nenhuma-avaliacao-persistida"],
        proveniencia: [],
      },
    };
  }
  const correntes = doEscopo.filter((a) => a.supersededBy === null);
  if (correntes.length !== 1) {
    return {
      ok: true,
      valor: {
        estado: "divergente",
        historico: doEscopo,
        conhecimento: "divergente",
        limitacoes:
          correntes.length === 0 ? ["sem-avaliacao-corrente"] : ["multiplas-avaliacoes-correntes"],
        proveniencia: doEscopo.flatMap((a) => a.proveniencia),
      },
    };
  }
  const atual = correntes[0]!;
  const base = { avaliacao: atual, historico: doEscopo, proveniencia: atual.proveniencia };
  if (atual.knowledgeState === "divergente") {
    return {
      ok: true,
      valor: {
        ...base,
        estado: "divergente",
        conhecimento: "divergente",
        limitacoes: ["resultado-divergente"],
      },
    };
  }
  if (atual.knowledgeState !== "determinado" || !atual.publicavel) {
    return {
      ok: true,
      valor: {
        ...base,
        estado: "insuficiente",
        conhecimento: atual.knowledgeState === "parcial" ? "insuficiente" : atual.knowledgeState,
        limitacoes: ["resultado-nao-publicavel"],
      },
    };
  }
  const reutilizavel =
    reuso !== undefined &&
    reuso.evaluationId === atual.evaluationId &&
    instante(reuso.validoAte) &&
    reuso.validoAte >= consulta.instanteDaConsulta &&
    reuso.validoAte >= consulta.corteDaConsulta;
  if (atual.corte < consulta.corteDaConsulta && !reutilizavel) {
    return {
      ok: true,
      valor: {
        ...base,
        estado: "desatualizado",
        conhecimento: "parcial",
        limitacoes: ["resultado-anterior-ao-corte-da-consulta"],
      },
    };
  }
  return {
    ok: true,
    valor: { ...base, estado: "valido-atual", conhecimento: "determinado", limitacoes: [] },
  };
}
