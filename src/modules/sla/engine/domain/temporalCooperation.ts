import { janela, type Janela, type Operacao, type Referencia } from "../contracts/foundation.ts";
import type { ContextoTemporalStatus } from "../contracts/statusMetadata.ts";
import type { EntradaMedida, Fonte, Vinculo } from "../contracts/temporalMeasure.ts";
import type { TrechoQualificado } from "../contracts/temporalEffects.ts";
import type {
  EntradaCooperacao,
  ProvenienciaDaCooperacao,
  ResultadoCooperacao,
} from "../contracts/temporalCooperation.ts";
import { intersectar } from "./intervals.ts";
import { medir } from "./measure.ts";
import { produzirEfeitos } from "./temporalEffects.ts";
import { calcularJornadaUtil } from "./usefulTime.ts";
import { derivarIdentidadeDeExecucao } from "./deriveExecutionIdentity.ts";

function recortar(js: readonly Janela[], alvo: Janela): Operacao<readonly Janela[]> {
  return intersectar(js, [alvo]);
}

/** Motivos de parcialidade cuja pertinência à janela é sustentada ou indeterminada. */
function motivosPertinentes(
  naoQualificado: readonly string[],
  alvo: Janela,
  suspensoes: readonly { identidade: string; intervalo: Janela }[],
): readonly string[] {
  return naoQualificado.filter((m) => {
    if (m.startsWith("futura:")) return false;
    const id = m.includes(":") ? m.slice(m.indexOf(":") + 1) : "";
    const s = suspensoes.find((x) => x.identidade === id);
    if (s) return s.intervalo.inicio < alvo.fim && alvo.inicio < s.intervalo.fim;
    // Motivo global ou sem região representada: relevância indeterminada, preservar.
    return true;
  });
}

function mapearTrechos(
  trajeto: EntradaCooperacao["trajeto"],
  interpretacoes: EntradaCooperacao["interpretacoes"],
): Readonly<{
  trechos: TrechoQualificado[];
  perdas: string[];
  trechosProveniencia: ProvenienciaDaCooperacao["trechos"][number][];
}> {
  const porEvidencia = new Map<string, ContextoTemporalStatus>();
  for (const i of interpretacoes) porEvidencia.set(i.evidencia, i.contexto);
  const trechos: TrechoQualificado[] = [];
  const perdas = [
    "entradaPor-nao-transportado",
    "mudancas-nao-transportadas",
    "sustentacao-nao-transportada",
    "corte-por-trecho-nao-representado",
    "estabilidade-oficial-externa",
  ];
  const trechosProveniencia: ProvenienciaDaCooperacao["trechos"][number][] = [];
  for (const t of trajeto.trechos) {
    const interpretacao = t.provas.map((p) => porEvidencia.get(p)).find((x) => x !== undefined);
    const identidade = "trecho:" + t.intervalo.inicio + "-" + t.intervalo.fim + ":" + t.status;
    if (!interpretacao) {
      perdas.push("modo-nao-qualificado:" + identidade);
      continue;
    }
    trechos.push({
      identidade,
      intervalo: t.intervalo,
      status: t.status,
      classificacao: t.classificacao,
      modo: interpretacao.modo,
      provas: t.provas,
    });
    trechosProveniencia.push({
      identidade,
      origem: t.intervalo,
      modo: interpretacao.modo,
      provas: t.provas,
    });
  }
  return { trechos, perdas, trechosProveniencia };
}

function qualificarExecucao(
  entrada: EntradaCooperacao,
  w: Janela,
): ProvenienciaDaCooperacao["execucao"] {
  if (entrada.identidade === undefined) {
    return {
      identidade: null,
      pertencimento: "insuficiente",
      evidencias: ["identidade-nao-fornecida"],
    };
  }
  const r = derivarIdentidadeDeExecucao(entrada.identidade);
  if (!r.ok)
    return {
      identidade: null,
      pertencimento: "contraditorio",
      evidencias: ["identidade-invalida"],
    };
  if (r.valor.conhecimento === "divergente") {
    return {
      identidade: null,
      pertencimento: "contraditorio",
      evidencias: ["derivacao-divergente"],
    };
  }
  if (r.valor.conhecimento !== "determinado") {
    return {
      identidade: null,
      pertencimento: "insuficiente",
      evidencias: ["derivacao-" + r.valor.conhecimento],
    };
  }
  const aplicaveis = r.valor.execucoes.filter(
    (e) =>
      e.solicitacao === entrada.trajeto.solicitacao &&
      e.inicio < w.fim &&
      w.inicio < (e.fim ?? entrada.trajeto.corte.asOf),
  );
  if (aplicaveis.length === 0) {
    return {
      identidade: null,
      pertencimento: "insuficiente",
      evidencias: ["nenhuma-execucao-no-intervalo"],
    };
  }
  if (aplicaveis.length > 1) {
    return {
      identidade: null,
      pertencimento: "contraditorio",
      evidencias: aplicaveis.map((e) => e.execucao),
    };
  }
  const e = aplicaveis[0]!;
  return { identidade: e.execucao, pertencimento: "demonstrado", evidencias: e.proveniencia };
}

/**
 * Coopera 06 → 14 → 13 → 02 usando resultados reais. Aplica N6-D04 recortando
 * pela janela de medida, sem deslocar fronteiras. Compatibilidade entre
 * produtores é premissa externa declarada.
 */
export function cooperar(entrada: EntradaCooperacao): Operacao<ResultadoCooperacao> {
  const w = janela(entrada.janelaDeMedida);
  if (!w.ok) return w;
  const mapeado = mapearTrechos(entrada.trajeto, entrada.interpretacoes);
  const efeitos = produzirEfeitos({
    janela: entrada.trajeto.janela,
    corte: entrada.trajeto.corte,
    trechos: mapeado.trechos,
    suspensoes: entrada.suspensoes,
    ...(entrada.ciclo === undefined ? {} : { ciclo: entrada.ciclo }),
    coberturaDeSuspensoes: entrada.coberturaDeSuspensoes,
  });
  if (!efeitos.ok) return efeitos;
  const jornada = calcularJornadaUtil({ janela: w.valor, calendario: entrada.calendario });
  if (!jornada.ok) return jornada;

  const limitacoes: string[] = [];
  const A = recortar(efeitos.valor.atividade, w.valor);
  if (!A.ok) return A;
  const U = recortar(jornada.valor.intervalos, w.valor);
  if (!U.ok) return U;
  const S = recortar(efeitos.valor.suspensao, w.valor);
  if (!S.ok) return S;
  const cobA = recortar(efeitos.valor.cobertura, w.valor);
  if (!cobA.ok) return cobA;
  const cobU = recortar(jornada.valor.cobertura, w.valor);
  if (!cobU.ok) return cobU;
  const cobS = recortar(entrada.coberturaDeSuspensoes, w.valor);
  if (!cobS.ok) return cobS;

  const proveniencia: ProvenienciaDaCooperacao = {
    trajeto: {
      solicitacao: entrada.trajeto.solicitacao,
      janela: entrada.trajeto.janela,
      corte: entrada.trajeto.corte,
    },
    trechos: mapeado.trechosProveniencia,
    perdas: mapeado.perdas,
    execucao: qualificarExecucao(entrada, w.valor),
    qualificacoes: [
      "compatibilidade-declarada:" + entrada.compatibilidade.id,
      "modo-de-05",
      "jornada-de-13",
      "suspensoes-qualificadas",
      "suporte-nao-e-vigencia-oficial",
    ],
  };

  let conhecimento: ResultadoCooperacao["conhecimento"] = "determinado";
  if (efeitos.valor.estado === "divergente") {
    conhecimento = "divergente";
    limitacoes.push("ocupacao-divergente: medida não executada");
  }
  if (jornada.valor.estado === "ausente" || jornada.valor.estado === "insuficiente") {
    conhecimento = "insuficiente";
    limitacoes.push("jornada-nao-demonstrada: " + jornada.valor.estado);
  }
  if (jornada.valor.estado === "parcial") limitacoes.push("jornada-parcial");
  if (efeitos.valor.estado === "parcial") limitacoes.push("efeitos-parciais");

  if (conhecimento === "divergente" || conhecimento === "insuficiente") {
    return {
      ok: true,
      valor: {
        janelaDeMedida: w.valor,
        efeitos: efeitos.valor,
        jornada: jornada.valor,
        atividade: A.valor,
        util: U.valor,
        suspensao: S.valor,
        conhecimento,
        proveniencia,
        limitacoes,
      },
    };
  }

  const aDentro = intersectar(A.valor, cobA.valor);
  if (!aDentro.ok) return aDentro;
  const uDentro = intersectar(U.valor, cobU.valor);
  if (!uDentro.ok) return uDentro;
  const sDentro = intersectar(S.valor, cobS.valor);
  if (!sDentro.ok) return sDentro;

  const asOf = w.valor.fim;
  const referencia = (): Referencia => ({
    origem: "cooperacao",
    revisao: "1",
    asOf,
    precisao: "ms",
    fusoDeclarado: "UTC",
  });
  const ciclo = entrada.ciclo?.identidade ?? "sem-ciclo";
  const serie = (id: string, janelas: readonly Janela[], cobertura: readonly Janela[]): Fonte => ({
    estado: "determinado",
    valor: {
      identidade: id,
      referencia: referencia(),
      conteudo: { solicitacao: entrada.trajeto.solicitacao, ciclo, cobertura, janelas },
    },
  });
  const vinculo: Vinculo = {
    id: entrada.compatibilidade.id,
    grupo: entrada.compatibilidade.grupo,
    procedencia: entrada.compatibilidade.procedencia,
    solicitacao: entrada.trajeto.solicitacao,
    ciclo,
    corte: "recorte",
    asOf,
    finalidade: "medida-temporal",
    fontes: { ativos: "A", uteis: "U", suspensos: "S" },
    abrangencia: [w.valor],
    conclusao: "compativel",
    evidencias: entrada.compatibilidade.evidencias,
  };
  const entradaDaMedida: EntradaMedida = {
    solicitacao: entrada.trajeto.solicitacao,
    ciclo,
    inicioDaAnalise: w.valor.inicio,
    asOf,
    referenciaDoCorte: { id: "recorte", referencia: referencia() },
    vinculosDeCompatibilidade: [vinculo],
    ativos: serie("A", aDentro.valor, cobA.valor),
    uteis: serie("U", uDentro.valor, cobU.valor),
    suspensos: serie("S", sDentro.valor, cobS.valor),
  };
  const medida = medir(entradaDaMedida);
  if (!medida.ok) return medida;
  const c = medida.valor;
  const estadoMedida = c.estado;
  const valor =
    c.estado === "determinado" ? c.valor : c.estado === "parcial" ? c.parcela : undefined;
  if (estadoMedida === "parcial") {
    conhecimento = "parcial";
    limitacoes.push("medida-parcial");
  } else if (estadoMedida !== "determinado") {
    conhecimento = estadoMedida === "divergente" ? "divergente" : "insuficiente";
    limitacoes.push("medida-" + estadoMedida);
  } else {
    // Determinação da medida não determina o agregado se uma fonte pertinente é parcial.
    const efeitosParciais =
      efeitos.valor.estado === "parcial" &&
      motivosPertinentes(efeitos.valor.naoQualificado, w.valor, entrada.suspensoes ?? []).length >
        0;
    if (jornada.valor.estado === "parcial" || efeitosParciais) {
      conhecimento = "parcial";
      if (jornada.valor.estado === "parcial") limitacoes.push("agregado-parcial:jornada");
      if (efeitosParciais) limitacoes.push("agregado-parcial:efeitos");
    }
  }
  return {
    ok: true,
    valor: {
      janelaDeMedida: w.valor,
      efeitos: efeitos.valor,
      jornada: jornada.valor,
      atividade: A.valor,
      util: U.valor,
      suspensao: S.valor,
      ...(valor === undefined ? {} : { medida: valor }),
      estadoMedida,
      conhecimento,
      proveniencia,
      limitacoes,
    },
  };
}
