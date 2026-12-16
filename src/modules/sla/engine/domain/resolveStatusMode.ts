import { instante, janela, referencia, type Operacao } from "../contracts/foundation.ts";
import type {
  EntradaModo,
  LinhaDeGradeQualificada,
  ResultadoModo,
} from "../contracts/statusModeConsumption.ts";
import type { ModoDeSla } from "../contracts/temporalEffects.ts";

const MODOS: readonly ModoDeSla[] = [
  "consume",
  "pause",
  "wait",
  "close_cycle_wait",
  "close_cycle",
  "close_terminal",
  "none",
];

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function texto(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}
function linhaValida(x: unknown): x is LinhaDeGradeQualificada {
  if (
    !objeto(x) ||
    !texto(x.status) ||
    !MODOS.includes(x.modo as ModoDeSla) ||
    !janela(x.vigencia).ok ||
    !referencia(x.referencia) ||
    !texto(x.revisao) ||
    !["terminal", "nao-terminal", "desconhecida"].includes(x.terminalidade as string) ||
    typeof x.pausaOperacional !== "boolean"
  )
    return false;
  return true;
}

const chaveLinha = (l: LinhaDeGradeQualificada) =>
  l.status + "@" + l.vigencia.inicio + "-" + l.vigencia.fim + ":" + l.revisao;

/**
 * Interpreta o modo temporal de um Status a partir de grade qualificada,
 * restrita à revisão e à vigência aplicáveis. Não usa nome, id, core, ordem ou
 * etapa; não executa transições nem cria identidade de execução.
 */
export function resolverModoDeStatus(entrada: EntradaModo): Operacao<ResultadoModo> {
  if (
    !objeto(entrada) ||
    !texto(entrada.status) ||
    !instante(entrada.instante) ||
    !referencia(entrada.corte) ||
    !texto(entrada.referenciaDaGrade) ||
    !["comprovada", "nao-demonstrada"].includes(entrada.completudeDaGrade) ||
    !Array.isArray(entrada.grade)
  ) {
    return { ok: false, motivo: "entrada de modo inválida" };
  }
  for (const l of entrada.grade)
    if (!linhaValida(l)) return { ok: false, motivo: "linha de grade inválida" };

  const daIdentidade = entrada.grade.filter((l) => l.status === entrada.status);
  const daReferencia = daIdentidade.filter((l) => l.revisao === entrada.referenciaDaGrade);
  const disponiveis = daReferencia.filter((l) => l.referencia.asOf <= entrada.corte.asOf);
  const aplicaveis = disponiveis.filter(
    (l) => l.vigencia.inicio <= entrada.instante && entrada.instante < l.vigencia.fim,
  );
  const candidatas = [...new Set(daReferencia.map(chaveLinha))].sort();
  const limitacoes: string[] = [];
  if (
    entrada.grade.some((l) => l.pausaOperacional !== undefined) &&
    entrada.grade.some((l) => l.status === entrada.status)
  ) {
    limitacoes.push("pausa-operacional-e-modo-independentes");
  }

  const saida = (conhecimento: ResultadoModo["conhecimento"]): Operacao<ResultadoModo> => ({
    ok: true,
    valor: { conhecimento, entrada, candidatas, limitacoes },
  });

  if (aplicaveis.length) {
    const assinaturas = new Set(
      aplicaveis.map((l) => JSON.stringify([l.modo, l.terminalidade, l.pausaOperacional])),
    );
    if (assinaturas.size > 1) {
      return saida({
        estado: "divergente",
        evidencias: [chaveLinha(aplicaveis[0]!), chaveLinha(aplicaveis[1]!)],
      });
    }
    const primeira = aplicaveis[0]!;
    if (primeira.terminalidade === "desconhecida") limitacoes.push("terminalidade-nao-demonstrada");
    return saida({
      estado: "determinado",
      valor: {
        status: primeira.status,
        modo: primeira.modo,
        vigencia: primeira.vigencia,
        referencia: primeira.referencia,
        revisao: primeira.revisao,
        terminalidade: primeira.terminalidade,
        pausaOperacional: primeira.pausaOperacional,
        proveniencia: aplicaveis.map(chaveLinha),
      },
    });
  }
  if (daReferencia.length && !disponiveis.length) {
    limitacoes.push("referencia-indisponivel-no-corte");
    return saida({
      estado: "insuficiente",
      lacunas: ["referência da grade indisponível no corte"],
    });
  }
  if (entrada.completudeDaGrade === "comprovada") {
    return saida({ estado: "ausente", fonte: "grade" });
  }
  limitacoes.push("completude-da-grade-nao-demonstrada");
  return saida({ estado: "insuficiente", lacunas: ["sem classificação aplicável no instante"] });
}
