import {
  referencia, type Conhecimento, type Operacao,
} from "../contracts/foundation.ts";
import type {
  AlvoDeterminado, CompatibilidadeConsumoAlvo, EntradaAlvo, MetaCandidata,
  ResultadoAlvo, SaldoCondicionado, SubstitutoDeMeta,
} from "../contracts/targetResolution.ts";
import type { ResultadoCooperacao } from "../contracts/temporalCooperation.ts";

const MS_POR_MINUTO = 60_000;

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function texto(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}
function inteiro(x: unknown): x is number {
  return typeof x === "number" && Number.isSafeInteger(x);
}

function metaValida(x: unknown): x is MetaCandidata {
  return objeto(x) && texto(x.identidade) && texto(x.versaoDaPolitica) && texto(x.etapa)
    && (x.contexto === undefined || texto(x.contexto))
    && inteiro(x.prioridade) && inteiro(x.minutos) && x.minutos > 0
    && referencia(x.referencia)
    && ["aplicavel", "exterior", "desconhecida"].includes(x.aplicabilidade as string);
}

function substitutoValido(x: unknown): x is SubstitutoDeMeta {
  return objeto(x) && (x.tipo === "prazo-manual" || x.tipo === "override")
    && inteiro(x.minutos) && x.minutos >= 0
    && ["aplicavel", "ausente-comprovado", "desconhecido"].includes(x.estado as string)
    && referencia(x.referencia);
}

function saida(
  conhecimento: Conhecimento<AlvoDeterminado>,
  entrada: EntradaAlvo,
  candidatas: readonly string[],
  limitacoes: readonly string[],
): Operacao<ResultadoAlvo> {
  return { ok: true, valor: { conhecimento, entrada, candidatas, limitacoes } };
}

function insuficiente(lacunas: readonly string[]): Conhecimento<AlvoDeterminado> {
  return { estado: "insuficiente", lacunas: [lacunas[0] ?? "insuficiente", ...lacunas.slice(1)] };
}

/**
 * Resolve o alvo ordinário por correspondência exata de versão, etapa, contexto
 * e prioridade qualificada. Não recalcula prioridade, não escolhe por valor ou
 * ordem e não decide prevalência de prazo manual ou override.
 */
export function resolverAlvo(entrada: EntradaAlvo): Operacao<ResultadoAlvo> {
  if (!objeto(entrada) || !texto(entrada.solicitacao) || !referencia(entrada.corte)
    || (entrada.ciclo !== undefined && !texto(entrada.ciclo))
    || !objeto(entrada.vinculo) || !texto(entrada.vinculo.versaoDaPolitica)
    || !texto(entrada.vinculo.etapa) || !referencia(entrada.vinculo.referencia)
    || (entrada.vinculo.contexto !== undefined && !texto(entrada.vinculo.contexto))
    || (entrada.vinculo.prioridade !== undefined && !inteiro(entrada.vinculo.prioridade))
    || !Array.isArray(entrada.metas)
    || !["comprovada", "nao-demonstrada"].includes(entrada.completudeDasMetas)) {
    return { ok: false, motivo: "entrada de alvo inválida" };
  }
  for (const m of entrada.metas) if (!metaValida(m)) return { ok: false, motivo: "meta inválida" };
  for (const s of entrada.substitutos ?? []) if (!substitutoValido(s)) return { ok: false, motivo: "substituto inválido" };

  const limitacoes: string[] = [];
  for (const s of entrada.substitutos ?? []) {
    if (s.estado === "aplicavel") limitacoes.push("substituto-aplicavel-sem-prevalencia:" + s.tipo);
    if (s.estado === "desconhecido") limitacoes.push("substituto-desconhecido:" + s.tipo);
  }
  if (entrada.vinculo.prioridade === undefined) {
    return saida(insuficiente(["prioridade aplicável não qualificada"]), entrada, [], limitacoes);
  }
  if (entrada.vinculo.prioridadeQualificada !== true) {
    return saida(insuficiente(["aplicabilidade da prioridade não qualificada"]), entrada, [], limitacoes);
  }
  if (entrada.coberturaDeSubstitutos === "nao-demonstrada") {
    limitacoes.push("cobertura-de-substitutos-nao-demonstrada");
  }
  if (limitacoes.length) {
    return saida(insuficiente(limitacoes), entrada, [], limitacoes);
  }

  const correspondentes = entrada.metas.filter((m) =>
    m.versaoDaPolitica === entrada.vinculo.versaoDaPolitica
    && m.etapa === entrada.vinculo.etapa
    && (m.contexto ?? null) === (entrada.vinculo.contexto ?? null)
    && m.prioridade === entrada.vinculo.prioridade);
  const candidatas = [...new Set(correspondentes.map((m) => m.identidade))].sort();

  const porIdentidade = new Map<string, MetaCandidata>();
  for (const m of correspondentes) {
    const anterior = porIdentidade.get(m.identidade);
    if (anterior && (anterior.minutos !== m.minutos || anterior.aplicabilidade !== m.aplicabilidade)) {
      return saida({ estado: "divergente", evidencias: [anterior.identidade, m.identidade] }, entrada, candidatas, limitacoes);
    }
    porIdentidade.set(m.identidade, m);
  }
  const unicas = [...porIdentidade.values()];
  const aplicaveis = unicas.filter((m) => m.aplicabilidade === "aplicavel");
  const desconhecidas = unicas.filter((m) => m.aplicabilidade === "desconhecida");

  if (aplicaveis.length > 1) {
    return saida({ estado: "divergente",
      evidencias: [aplicaveis[0]!.identidade, aplicaveis[1]!.identidade] }, entrada, candidatas, limitacoes);
  }
  if (aplicaveis.length === 1 && desconhecidas.length > 0) {
    return saida(insuficiente(["aplicabilidade desconhecida de candidata pertinente"]), entrada, candidatas, limitacoes);
  }
  if (aplicaveis.length === 1) {
    const m = aplicaveis[0]!;
    const alvoEmMs = m.minutos * MS_POR_MINUTO;
    if (!Number.isSafeInteger(alvoEmMs)) {
      return saida(insuficiente(["alvo não representável em milissegundos"]), entrada, candidatas, limitacoes);
    }
    return saida({ estado: "determinado", valor: {
      solicitacao: entrada.solicitacao, versaoDaPolitica: entrada.vinculo.versaoDaPolitica,
      etapa: entrada.vinculo.etapa, contexto: entrada.vinculo.contexto ?? null,
      prioridade: entrada.vinculo.prioridade, meta: {
        identidade: m.identidade, minutos: m.minutos, referencia: m.referencia,
      }, alvoEmMs,
    } }, entrada, candidatas, limitacoes);
  }
  if (desconhecidas.length) {
    return saida(insuficiente(["aplicabilidade da meta desconhecida"]), entrada, candidatas, limitacoes);
  }
  if (unicas.length) {
    return saida({ estado: "ausente", fonte: "metas" }, entrada, candidatas, limitacoes);
  }
  if (entrada.completudeDasMetas === "comprovada") {
    return saida({ estado: "ausente", fonte: "metas" }, entrada, candidatas, limitacoes);
  }
  return saida(insuficiente(["nenhuma meta correspondente; completude não demonstrada"]), entrada, candidatas, limitacoes);
}

/**
 * Cooperação quantitativa condicionada. Usa o alvo ordinário e o resultado real
 * de FND-015, mas só produz saldo quando ambos são integralmente sustentados e a
 * compatibilidade estruturalmente verificável é verdadeira. Não define atraso
 * oficial, percentual, prazo absoluto ou publicação operacional.
 */
export function calcularSaldoCondicionado(
  entradaAlvo: EntradaAlvo,
  consumo: ResultadoCooperacao,
  compatibilidade: CompatibilidadeConsumoAlvo,
): Operacao<SaldoCondicionado> {
  if (!objeto(compatibilidade) || !texto(compatibilidade.autoridade)) {
    return { ok: false, motivo: "compatibilidade inválida" };
  }
  const alvo = resolverAlvo(entradaAlvo);
  if (!alvo.ok) return alvo;
  const alvoDeterminado = alvo.valor.conhecimento.estado === "determinado" ? alvo.valor.conhecimento.valor : undefined;
  const proveniencia = {
    alvo: alvo.valor.candidatas.join(",") || "nao-determinado",
    ...(alvoDeterminado === undefined ? {} : {
      versao: alvoDeterminado.versaoDaPolitica,
      prioridade: alvoDeterminado.prioridade,
      meta: alvoDeterminado.meta.identidade,
    }),
    consumo: consumo.proveniencia.trajeto.solicitacao,
    compatibilidade: compatibilidade.autoridade,
  };
  const limitacoes: string[] = [...alvo.valor.limitacoes];
  if (alvo.valor.conhecimento.estado !== "determinado") {
    limitacoes.push("alvo-nao-determinado:" + alvo.valor.conhecimento.estado);
    return { ok: true, valor: { conhecimento: alvo.valor.conhecimento.estado,
      limitacoes, proveniencia } };
  }
  const alvoValor = alvo.valor.conhecimento.valor;

  if (consumo.medida === undefined || consumo.estadoMedida !== "determinado"
    || consumo.conhecimento !== "determinado") {
    const estado = consumo.conhecimento === "parcial" ? "parcial" : "insuficiente";
    limitacoes.push("consumo-nao-integralmente-sustentado:" + estado);
    return { ok: true, valor: { conhecimento: estado, limitacoes, proveniencia } };
  }
  if (consumo.proveniencia.trajeto.solicitacao !== entradaAlvo.solicitacao) {
    limitacoes.push("incompatibilidade-estrutural:solicitacao");
    return { ok: true, valor: { conhecimento: "divergente", limitacoes, proveniencia } };
  }
  const declaradas = [compatibilidade.ciclo, compatibilidade.politica, compatibilidade.versao,
    compatibilidade.prioridade, compatibilidade.unidade, compatibilidade.calendario,
    compatibilidade.duracao, compatibilidade.corte, compatibilidade.proveniencia];
  if (!compatibilidade.solicitacao || declaradas.some((x) => x !== true)) {
    limitacoes.push("compatibilidade-declarada-insuficiente");
    return { ok: true, valor: { conhecimento: "insuficiente", limitacoes, proveniencia } };
  }

  const consumoEmMs = consumo.medida.duracao;
  const saldoEmMs = alvoValor.alvoEmMs - consumoEmMs;
  if (!Number.isSafeInteger(saldoEmMs)) {
    limitacoes.push("saldo-nao-representavel");
    return { ok: true, valor: { conhecimento: "insuficiente", limitacoes, proveniencia } };
  }
  return { ok: true, valor: {
    conhecimento: "determinado",
    alvoEmMs: alvoValor.alvoEmMs, consumoEmMs, saldoEmMs,
    comparacao: saldoEmMs < 0 ? "superior" : saldoEmMs > 0 ? "inferior" : "igual",
    limitacoes, proveniencia,
  } };
}
