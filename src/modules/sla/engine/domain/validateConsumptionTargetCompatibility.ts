import { instante, referencia, type Operacao } from "../contracts/foundation.ts";
import type {
  DimensaoDeCompatibilidade,
  EntradaCompatibilidade,
  EvidenciaDaCompatibilidade,
  ResultadoCompatibilidade,
  ResultadoDaDimensao,
} from "../contracts/consumptionTargetCompatibility.ts";

const DIMENSOES: readonly DimensaoDeCompatibilidade[] = [
  "solicitacao",
  "ciclo",
  "execucao",
  "politica",
  "versao",
  "instante",
  "unidade",
  "precisao",
  "integridade",
  "suficiencia",
  "proveniencia",
];
const ESTADOS = ["determinado", "ausente", "insuficiente", "divergente", "parcial"] as const;

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function texto(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}
function evidenciaValida(x: unknown, origem: "consumo" | "alvo"): x is EvidenciaDaCompatibilidade {
  if (!objeto(x) || x.origem !== origem || !objeto(x.referencia)) return false;
  const r = x.referencia;
  return (
    texto(r.solicitacao) &&
    (r.ciclo === undefined || texto(r.ciclo)) &&
    (r.execucao === undefined || texto(r.execucao)) &&
    texto(r.politica) &&
    texto(r.versao) &&
    instante(r.instanteDeAvaliacao) &&
    referencia(r.corte) &&
    r.unidade === "ms" &&
    r.precisao === "ms" &&
    Array.isArray(x.proveniencia) &&
    x.proveniencia.every(texto) &&
    ESTADOS.includes(x.conhecimento as (typeof ESTADOS)[number])
  );
}

/**
 * Valida a compatibilidade entre consumo (C) e meta (T) pelas referências,
 * integridade e proveniência. Não recebe os valores de C ou T: a relação
 * aritmética entre eles não altera a compatibilidade.
 */
export function validarCompatibilidade(
  entrada: EntradaCompatibilidade,
): Operacao<ResultadoCompatibilidade> {
  if (
    !objeto(entrada) ||
    !evidenciaValida(entrada.consumo, "consumo") ||
    !evidenciaValida(entrada.alvo, "alvo") ||
    (entrada.declaracao !== undefined &&
      (!objeto(entrada.declaracao) ||
        !objeto(entrada.declaracao.dimensoes) ||
        !texto(entrada.declaracao.autoridade)))
  ) {
    return { ok: false, motivo: "entrada de compatibilidade inválida" };
  }
  const c = entrada.consumo;
  const a = entrada.alvo;
  const d = entrada.declaracao;
  const limitacoes: string[] = [];
  const dimensoes: ResultadoDaDimensao[] = [];

  const registrar = (
    dimensao: DimensaoDeCompatibilidade,
    resultado: ResultadoDaDimensao["resultado"],
    fundamento: string,
  ) => {
    dimensoes.push({ dimensao, resultado, fundamento });
  };
  const comparar = (
    dimensao: DimensaoDeCompatibilidade,
    x: string | undefined,
    y: string | undefined,
    incompativelSeDiferente = true,
  ) => {
    if (x !== undefined && y !== undefined) {
      const igual = x === y;
      if (igual) registrar(dimensao, "compativel", "estrutural:igual");
      else if (incompativelSeDiferente) registrar(dimensao, "incompativel", "estrutural:diferente");
      else registrar(dimensao, "insuficiente", "estrutural:diferente-requer-declaracao");
      return;
    }
    registrar(dimensao, "insuficiente", "estrutural:nao-representado");
  };

  comparar("solicitacao", c.referencia.solicitacao, a.referencia.solicitacao);
  comparar("ciclo", c.referencia.ciclo, a.referencia.ciclo);
  const ec = c.execucao;
  const ea = a.execucao;
  if (ec === null || ea === null) {
    registrar("execucao", "insuficiente", "resultado-sem-execucao-qualificada");
  } else if (ec !== undefined && ea !== undefined && ec !== ea) {
    registrar("execucao", "incompativel", "resultados-de-execucoes-distintas");
  } else if (
    ec !== undefined &&
    c.referencia.execucao !== undefined &&
    c.referencia.execucao !== ec
  ) {
    registrar("execucao", "incompativel", "referencia-do-consumo-nao-pertence-ao-resultado");
  } else if (
    ea !== undefined &&
    a.referencia.execucao !== undefined &&
    a.referencia.execucao !== ea
  ) {
    registrar("execucao", "incompativel", "referencia-do-alvo-nao-pertence-ao-resultado");
  } else {
    comparar("execucao", c.referencia.execucao, a.referencia.execucao);
  }
  comparar("politica", c.referencia.politica, a.referencia.politica);
  comparar("versao", c.referencia.versao, a.referencia.versao);
  comparar(
    "instante",
    String(c.referencia.instanteDeAvaliacao),
    String(a.referencia.instanteDeAvaliacao),
    false,
  );
  comparar("unidade", c.referencia.unidade, a.referencia.unidade);
  comparar("precisao", c.referencia.precisao, a.referencia.precisao);

  const integridade = (ev: EvidenciaDaCompatibilidade): ResultadoDaDimensao["resultado"] =>
    ev.conhecimento === "divergente"
      ? "incompativel"
      : ["insuficiente", "ausente", "parcial"].includes(ev.conhecimento)
        ? "insuficiente"
        : "compativel";
  const ic = integridade(c);
  const ia = integridade(a);
  const pior =
    ic === "incompativel" || ia === "incompativel"
      ? "incompativel"
      : ic === "insuficiente" || ia === "insuficiente"
        ? "insuficiente"
        : "compativel";
  registrar(
    "integridade",
    pior,
    "conhecimento:consumo=" + c.conhecimento + ",alvo=" + a.conhecimento,
  );
  registrar("suficiencia", pior, "suficiencia-derivada-da-integridade");
  const provas = c.proveniencia.length > 0 && a.proveniencia.length > 0;
  registrar(
    "proveniencia",
    provas ? "compativel" : "insuficiente",
    provas ? "ambas-com-proveniencia" : "proveniencia-ausente",
  );

  if (d) {
    for (const dimensao of DIMENSOES) {
      const q = d.dimensoes[dimensao];
      if (q === undefined) continue;
      const pos = dimensoes.findIndex((x) => x.dimensao === dimensao);
      const atual = pos >= 0 ? dimensoes[pos]! : undefined;
      if (q === "incompativel") {
        const novo = {
          dimensao,
          resultado: "incompativel" as const,
          fundamento: "declaracao:incompativel",
        };
        if (pos >= 0) dimensoes[pos] = novo;
        else dimensoes.push(novo);
      } else if (q === "desconhecida") {
        const novo = {
          dimensao,
          resultado: "insuficiente" as const,
          fundamento: "declaracao:desconhecida",
        };
        if (pos >= 0 && atual?.resultado === "compativel") dimensoes[pos] = novo;
        else if (pos < 0) dimensoes.push(novo);
      } else if (atual?.resultado === "insuficiente") {
        dimensoes[pos] = { dimensao, resultado: "compativel", fundamento: "declaracao:" + q };
        limitacoes.push("dimensao-resolvida-por-declaracao:" + dimensao);
      }
    }
  }

  const incompat = dimensoes.some((x) => x.resultado === "incompativel");
  const insuf = dimensoes.some((x) => x.resultado === "insuficiente");
  const estado = incompat
    ? "divergente"
    : insuf
      ? dimensoes.some((x) => x.resultado === "compativel")
        ? "parcial"
        : "insuficiente"
      : "determinado";
  return {
    ok: true,
    valor: {
      estado,
      dimensoes,
      limitacoes,
      proveniencia: {
        consumo: c.proveniencia,
        alvo: a.proveniencia,
        declaracao: d?.autoridade ?? null,
      },
    },
  };
}
