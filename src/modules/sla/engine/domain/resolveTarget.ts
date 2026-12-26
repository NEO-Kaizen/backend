import { referencia, type Conhecimento, type Operacao } from "../contracts/foundation.ts";
import type {
  AlvoDeterminado,
  CompatibilidadeConsumoAlvo,
  EntradaAlvo,
  MetaCandidata,
  ResultadoAlvo,
  SaldoCondicionado,
  SubstitutoDeMeta,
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
  return (
    objeto(x) &&
    texto(x.identidade) &&
    texto(x.versaoDaPolitica) &&
    texto(x.etapa) &&
    (x.contexto === undefined || texto(x.contexto)) &&
    inteiro(x.prioridade) &&
    inteiro(x.minutos) &&
    x.minutos > 0 &&
    referencia(x.referencia) &&
    ["aplicavel", "exterior", "desconhecida"].includes(x.aplicabilidade as string)
  );
}

function substitutoValido(x: unknown): x is SubstitutoDeMeta {
  return (
    objeto(x) &&
    (x.tipo === "prazo-manual" || x.tipo === "override") &&
    inteiro(x.minutos) &&
    x.minutos >= 0 &&
    ["aplicavel", "ausente-comprovado", "desconhecido"].includes(x.estado as string) &&
    referencia(x.referencia)
  );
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
  if (
    !objeto(entrada) ||
    !texto(entrada.solicitacao) ||
    !referencia(entrada.corte) ||
    (entrada.ciclo !== undefined && !texto(entrada.ciclo)) ||
    !objeto(entrada.vinculo) ||
    !texto(entrada.vinculo.versaoDaPolitica) ||
    !texto(entrada.vinculo.etapa) ||
    !referencia(entrada.vinculo.referencia) ||
    (entrada.vinculo.contexto !== undefined && !texto(entrada.vinculo.contexto)) ||
    (entrada.vinculo.prioridade !== undefined && !inteiro(entrada.vinculo.prioridade)) ||
    !Array.isArray(entrada.metas) ||
    !["comprovada", "nao-demonstrada"].includes(entrada.completudeDasMetas)
  ) {
    return { ok: false, motivo: "entrada de alvo inválida" };
  }
  for (const m of entrada.metas) if (!metaValida(m)) return { ok: false, motivo: "meta inválida" };
  for (const s of entrada.substitutos ?? [])
    if (!substitutoValido(s)) return { ok: false, motivo: "substituto inválido" };

  const limitacoes: string[] = [];
  for (const s of entrada.substitutos ?? []) {
    if (s.estado === "aplicavel") limitacoes.push("substituto-aplicavel-sem-prevalencia:" + s.tipo);
    if (s.estado === "desconhecido") limitacoes.push("substituto-desconhecido:" + s.tipo);
  }
  if (entrada.vinculo.prioridade === undefined) {
    return saida(insuficiente(["prioridade aplicável não qualificada"]), entrada, [], limitacoes);
  }
  if (entrada.vinculo.prioridadeQualificada !== true) {
    return saida(
      insuficiente(["aplicabilidade da prioridade não qualificada"]),
      entrada,
      [],
      limitacoes,
    );
  }
  if (entrada.coberturaDeSubstitutos === "nao-demonstrada") {
    limitacoes.push("cobertura-de-substitutos-nao-demonstrada");
  }
  if (limitacoes.length) {
    return saida(insuficiente(limitacoes), entrada, [], limitacoes);
  }

  const correspondentes = entrada.metas.filter(
    (m) =>
      m.versaoDaPolitica === entrada.vinculo.versaoDaPolitica &&
      m.etapa === entrada.vinculo.etapa &&
      (m.contexto ?? null) === (entrada.vinculo.contexto ?? null) &&
      m.prioridade === entrada.vinculo.prioridade,
  );
  const candidatas = [...new Set(correspondentes.map((m) => m.identidade))].sort();

  const porIdentidade = new Map<string, MetaCandidata>();
  for (const m of correspondentes) {
    const anterior = porIdentidade.get(m.identidade);
    if (
      anterior &&
      (anterior.minutos !== m.minutos || anterior.aplicabilidade !== m.aplicabilidade)
    ) {
      return saida(
        { estado: "divergente", evidencias: [anterior.identidade, m.identidade] },
        entrada,
        candidatas,
        limitacoes,
      );
    }
    porIdentidade.set(m.identidade, m);
  }
  const unicas = [...porIdentidade.values()];
  const aplicaveis = unicas.filter((m) => m.aplicabilidade === "aplicavel");
  const desconhecidas = unicas.filter((m) => m.aplicabilidade === "desconhecida");

  if (aplicaveis.length > 1) {
    return saida(
      { estado: "divergente", evidencias: [aplicaveis[0]!.identidade, aplicaveis[1]!.identidade] },
      entrada,
      candidatas,
      limitacoes,
    );
  }
  if (aplicaveis.length === 1 && desconhecidas.length > 0) {
    return saida(
      insuficiente(["aplicabilidade desconhecida de candidata pertinente"]),
      entrada,
      candidatas,
      limitacoes,
    );
  }
  if (aplicaveis.length === 1) {
    const m = aplicaveis[0]!;
    const alvoEmMs = m.minutos * MS_POR_MINUTO;
    if (!Number.isSafeInteger(alvoEmMs)) {
      return saida(
        insuficiente(["alvo não representável em milissegundos"]),
        entrada,
        candidatas,
        limitacoes,
      );
    }
    return saida(
      {
        estado: "determinado",
        valor: {
          solicitacao: entrada.solicitacao,
          versaoDaPolitica: entrada.vinculo.versaoDaPolitica,
          etapa: entrada.vinculo.etapa,
          contexto: entrada.vinculo.contexto ?? null,
          prioridade: entrada.vinculo.prioridade,
          meta: {
            identidade: m.identidade,
            minutos: m.minutos,
            referencia: m.referencia,
          },
          alvoEmMs,
        },
      },
      entrada,
      candidatas,
      limitacoes,
    );
  }
  if (desconhecidas.length) {
    return saida(
      insuficiente(["aplicabilidade da meta desconhecida"]),
      entrada,
      candidatas,
      limitacoes,
    );
  }
  if (unicas.length) {
    return saida({ estado: "ausente", fonte: "metas" }, entrada, candidatas, limitacoes);
  }
  if (entrada.completudeDasMetas === "comprovada") {
    return saida({ estado: "ausente", fonte: "metas" }, entrada, candidatas, limitacoes);
  }
  return saida(
    insuficiente(["nenhuma meta correspondente; completude não demonstrada"]),
    entrada,
    candidatas,
    limitacoes,
  );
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
  const alvo = resolverMetaEfetiva({
    alvo: entradaAlvo,
    ...(entradaAlvo.execucao === undefined ? {} : { execucao: entradaAlvo.execucao }),
    ...(entradaAlvo.camadas === undefined ? {} : { camadas: entradaAlvo.camadas }),
    ...(entradaAlvo.limitesDaManual === undefined
      ? {}
      : { limitesDaManual: entradaAlvo.limitesDaManual }),
  });
  if (!alvo.ok) return alvo;
  const alvoDeterminado =
    alvo.valor.conhecimento.estado === "determinado" ? alvo.valor.conhecimento.valor : undefined;
  const proveniencia = {
    alvo: alvoDeterminado?.proveniencia.join(",") ?? "nao-determinado",
    ...(alvoDeterminado === undefined
      ? {}
      : {
          versao: alvoDeterminado.versaoDaPolitica,
          ...(alvoDeterminado.prioridade === undefined
            ? {}
            : { prioridade: alvoDeterminado.prioridade }),
          ...(alvoDeterminado.meta === undefined ? {} : { meta: alvoDeterminado.meta.identidade }),
        }),
    consumo: consumo.proveniencia.trajeto.solicitacao,
    compatibilidade: compatibilidade.autoridade,
  };
  const limitacoes: string[] = [...alvo.valor.limitacoes];
  if (alvo.valor.conhecimento.estado !== "determinado") {
    limitacoes.push("alvo-nao-determinado:" + alvo.valor.conhecimento.estado);
    return {
      ok: true,
      valor: { conhecimento: alvo.valor.conhecimento.estado, limitacoes, proveniencia },
    };
  }
  const alvoValor = alvo.valor.conhecimento.valor;

  if (
    consumo.medida === undefined ||
    consumo.estadoMedida !== "determinado" ||
    consumo.conhecimento !== "determinado"
  ) {
    const estado = consumo.conhecimento === "parcial" ? "parcial" : "insuficiente";
    limitacoes.push("consumo-nao-integralmente-sustentado:" + estado);
    return { ok: true, valor: { conhecimento: estado, limitacoes, proveniencia } };
  }
  if (consumo.proveniencia.trajeto.solicitacao !== entradaAlvo.solicitacao) {
    limitacoes.push("incompatibilidade-estrutural:solicitacao");
    return { ok: true, valor: { conhecimento: "divergente", limitacoes, proveniencia } };
  }
  const declaradas = [
    compatibilidade.ciclo,
    compatibilidade.politica,
    compatibilidade.versao,
    compatibilidade.prioridade,
    compatibilidade.unidade,
    compatibilidade.calendario,
    compatibilidade.duracao,
    compatibilidade.corte,
    compatibilidade.proveniencia,
  ];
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
  return {
    ok: true,
    valor: {
      conhecimento: "determinado",
      alvoEmMs: alvoValor.alvoEmMs,
      consumoEmMs,
      saldoEmMs,
      comparacao: saldoEmMs < 0 ? "superior" : saldoEmMs > 0 ? "inferior" : "igual",
      limitacoes,
      proveniencia,
    },
  };
}

function camadaValida(x: unknown): x is import("../contracts/targetResolution.ts").CamadaDeMeta {
  return (
    objeto(x) &&
    (x.tipo === "override" || x.tipo === "prazo-manual") &&
    inteiro(x.minutos) &&
    x.minutos >= 0 &&
    ["aplicavel", "ausente-comprovado", "exterior", "desconhecido"].includes(x.estado as string) &&
    referencia(x.referencia) &&
    (x.contexto === undefined || texto(x.contexto)) &&
    (x.execucao === undefined || texto(x.execucao)) &&
    (x.pertencimento === undefined ||
      ["pertencente", "exterior", "desconhecido"].includes(x.pertencimento as string))
  );
}

/**
 * Resolve a meta efetiva por override > manual > matriz. A matriz só é resolvida
 * quando necessária à camada vencedora. O pertencimento das substituições é
 * qualificado por execução; exterior não aplica e desconhecido não é ausência.
 */
export function resolverMetaEfetiva(
  entrada: import("../contracts/targetResolution.ts").EntradaMetaEfetiva,
): Operacao<import("../contracts/targetResolution.ts").ResultadoMetaEfetiva> {
  if (
    !objeto(entrada) ||
    !objeto(entrada.alvo) ||
    (entrada.camadas !== undefined && !Array.isArray(entrada.camadas)) ||
    (entrada.contexto !== undefined && !texto(entrada.contexto)) ||
    (entrada.execucao !== undefined && !texto(entrada.execucao)) ||
    (entrada.limitesDaManual !== undefined &&
      (!objeto(entrada.limitesDaManual) ||
        !["conhecidos", "nao-aplicaveis", "desconhecidos"].includes(
          entrada.limitesDaManual.estado as string,
        ) ||
        (entrada.limitesDaManual.estado === "conhecidos" &&
          (!inteiro(entrada.limitesDaManual.minutosMin) ||
            !inteiro(entrada.limitesDaManual.minutosMax) ||
            entrada.limitesDaManual.minutosMin > entrada.limitesDaManual.minutosMax))))
  ) {
    return { ok: false, motivo: "entrada de meta efetiva inválida" };
  }
  for (const c of entrada.camadas ?? [])
    if (!camadaValida(c)) return { ok: false, motivo: "camada de meta inválida" };

  const limitacoes: string[] = [];
  const todas: import("../contracts/targetResolution.ts").CamadaDeMeta[] = [
    ...(entrada.alvo.substitutos ?? []).map((s) => ({
      tipo: s.tipo,
      minutos: s.minutos,
      estado: s.estado,
      referencia: s.referencia,
      ...(s.execucao === undefined ? {} : { execucao: s.execucao }),
      ...(s.pertencimento === undefined ? {} : { pertencimento: s.pertencimento }),
    })),
    ...(entrada.camadas ?? []),
  ];
  const camadas: import("../contracts/targetResolution.ts").CamadaDeMeta[] = [];
  for (const c of todas) {
    if (c.estado === "ausente-comprovado" || c.estado === "exterior") {
      camadas.push(c);
      continue;
    }
    if (c.pertencimento === "exterior") {
      limitacoes.push("camada-exterior:" + c.tipo);
      continue;
    }
    if (
      c.pertencimento === undefined ||
      c.pertencimento === "desconhecido" ||
      entrada.execucao === undefined ||
      c.execucao === undefined
    ) {
      limitacoes.push("pertencimento-nao-qualificado:" + c.tipo);
      camadas.push({ ...c, estado: "desconhecido" });
      continue;
    }
    if (c.execucao !== entrada.execucao) {
      limitacoes.push("camada-de-outra-execucao:" + c.tipo);
      continue;
    }
    camadas.push(c);
  }

  const resultado = (
    conhecimento: import("../contracts/targetResolution.ts").ResultadoMetaEfetiva["conhecimento"],
  ) => ({ ok: true as const, valor: { conhecimento, entrada, limitacoes } });
  for (const tipo of ["override", "prazo-manual"] as const) {
    if (camadas.filter((c) => c.tipo === tipo && c.estado === "aplicavel").length > 1) {
      return resultado({
        estado: "divergente",
        evidencias: [tipo + ":multiplas", tipo + ":concorrentes"],
      });
    }
  }
  const distribuicao = entrada.contexto === "distribuicao";
  const override = camadas.find((c) => c.tipo === "override");
  if (override && !distribuicao) {
    if (override.estado === "desconhecido") {
      limitacoes.push("override-desconhecido");
      return resultado({
        estado: "insuficiente",
        lacunas: ["aplicabilidade do override desconhecida"],
      });
    }
    if (override.estado === "aplicavel") {
      limitacoes.push("override-aplicado");
      return resultado({
        estado: "determinado",
        valor: {
          alvoEmMs: override.minutos * MS_POR_MINUTO,
          camada: "override",
          versaoDaPolitica: entrada.alvo.vinculo.versaoDaPolitica,
          ...(entrada.alvo.vinculo.prioridade === undefined
            ? {}
            : { prioridade: entrada.alvo.vinculo.prioridade }),
          overrideEmMs: override.minutos * MS_POR_MINUTO,
          proveniencia: ["override:" + override.referencia.revisao],
          limitacoes,
        },
      });
    }
  }
  if (distribuicao) {
    limitacoes.push("override-excluido-em-distribuicao");
    const manual = camadas.find((c) => c.tipo === "prazo-manual");
    if (override?.estado === "aplicavel" && manual?.estado === "aplicavel") {
      limitacoes.push("prevalencia-manual-em-distribuicao-nao-recuperada");
      return resultado({
        estado: "insuficiente",
        lacunas: ["prevalência em distribuição não recuperada"],
      });
    }
  }
  const manual = camadas.find((c) => c.tipo === "prazo-manual");
  if (manual) {
    if (manual.estado === "desconhecido") {
      limitacoes.push("manual-desconhecida");
      return resultado({
        estado: "insuficiente",
        lacunas: ["aplicabilidade da meta manual desconhecida"],
      });
    }
    if (manual.estado === "aplicavel") {
      const lim = entrada.limitesDaManual;
      if (lim === undefined || lim.estado === "desconhecidos") {
        limitacoes.push("limites-da-manual-nao-qualificados");
        return resultado({
          estado: "insuficiente",
          lacunas: ["limites da meta manual não qualificados"],
        });
      }
      if (lim.estado === "nao-aplicaveis") {
        if (entrada.contexto === "desenvolvimento") {
          limitacoes.push("declaracao-de-limites-incompativel-com-desenvolvimento");
          return resultado({
            estado: "insuficiente",
            lacunas: ["declaração de não aplicabilidade incompatível"],
          });
        }
      } else if (manual.minutos < lim.minutosMin || manual.minutos > lim.minutosMax) {
        limitacoes.push("manual-fora-dos-limites");
        return resultado({
          estado: "divergente",
          evidencias: [
            "manual:" + manual.minutos,
            "limites:" + lim.minutosMin + "-" + lim.minutosMax,
          ],
        });
      }
      limitacoes.push("manual-aplicada");
      return resultado({
        estado: "determinado",
        valor: {
          alvoEmMs: manual.minutos * MS_POR_MINUTO,
          camada: "prazo-manual",
          versaoDaPolitica: entrada.alvo.vinculo.versaoDaPolitica,
          ...(entrada.alvo.vinculo.prioridade === undefined
            ? {}
            : { prioridade: entrada.alvo.vinculo.prioridade }),
          manualEmMs: manual.minutos * MS_POR_MINUTO,
          proveniencia: ["manual:" + manual.referencia.revisao],
          limitacoes,
        },
      });
    }
  }

  const matriz = resolverAlvo({ ...entrada.alvo, substitutos: [] });
  if (!matriz.ok) return matriz;
  if (matriz.valor.conhecimento.estado !== "determinado") {
    const e = matriz.valor.conhecimento;
    const mapeado: import("../contracts/targetResolution.ts").ResultadoMetaEfetiva["conhecimento"] =
      e.estado === "ausente"
        ? { estado: "ausente", fonte: e.fonte }
        : e.estado === "divergente"
          ? { estado: "divergente", evidencias: e.evidencias }
          : {
              estado: "insuficiente",
              lacunas: e.estado === "insuficiente" ? e.lacunas : ["matriz-parcial"],
            };
    limitacoes.push("matriz-nao-determinada");
    return { ok: true, valor: { conhecimento: mapeado, entrada, limitacoes } };
  }
  const v = matriz.valor.conhecimento.valor;
  limitacoes.push("matriz-aplicada");
  return resultado({
    estado: "determinado",
    valor: {
      alvoEmMs: v.alvoEmMs,
      camada: "matriz",
      matrizEmMs: v.alvoEmMs,
      versaoDaPolitica: v.versaoDaPolitica,
      prioridade: v.prioridade,
      meta: v.meta,
      proveniencia: ["matriz:" + matriz.valor.candidatas.join(",")],
      limitacoes,
    },
  });
}
