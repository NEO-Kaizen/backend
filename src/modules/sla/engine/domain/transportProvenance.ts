import type { Operacao } from "../contracts/foundation.ts";
import type {
  Normalizacao, ObservacaoOperacional, Precedencia,
} from "../contracts/operationalFacts.ts";
import type { ContextoTemporalStatus, ClassificacaoConsume } from "../contracts/statusMetadata.ts";
import type { Trajeto } from "../contracts/statusTrajectory.ts";
import type {
  ProvenienciaDaNormalizacao, ProvenienciaDeInterpretacao, ProvenienciaDeMudanca,
  ProvenienciaDePrecedencia, ProvenienciaDoTrajeto,
} from "../contracts/provenance.ts";

/** Par versão → acontecimento declarado externamente. Não consolida identidade. */
export type MapaDeEventos = readonly (readonly [string, string])[];

export function provenienciaDeMudanca(
  o: ObservacaoOperacional,
  acontecimento: string,
): Operacao<ProvenienciaDeMudanca> {
  const c = o.fato.conteudo;
  if (c.tipo !== "transicao" || c.efetivo === undefined) {
    return { ok: false, motivo: "observação sem transição efetiva" };
  }
  return { ok: true, valor: {
    acontecimento, identidade: o.fato.identidade, referencia: o.fato.referencia,
    escritor: c.escritor, contexto: c.contexto,
  } };
}

export function provenienciaDePrecedencia(p: Precedencia): ProvenienciaDePrecedencia {
  return { antes: p.antes, depois: p.depois, rotulo: p.evidencia, referencia: p.referencia };
}

function classificacao(r: ContextoTemporalStatus): ClassificacaoConsume {
  if (r.etapa === "assignment") {
    if (r.contexto !== "triage" && r.contexto !== "mapping") {
      throw new Error("contexto de assignment inesperado");
    }
    return { etapa: r.etapa, contexto: r.contexto };
  }
  return { etapa: r.etapa, contexto: null };
}

export function provenienciaDeInterpretacao(
  r: ContextoTemporalStatus,
  evidencia: string,
): ProvenienciaDeInterpretacao {
  return {
    evidencia,
    status: r.observacao.conteudo.status,
    identidade: r.observacao.identidade,
    referencia: r.corte,
    provas: r.provas.map((l) => l.identidade),
    classificacao: classificacao(r),
  };
}

/**
 * Extrai proveniência das observações efetivamente aceitas por 03. O mapa de
 * acontecimentos é qualificação externa: uma versão mapeada a dois eventos é
 * ambígua e interrompe o transporte, sem arbitragem.
 */
export function provenienciaDaNormalizacao(
  n: Normalizacao,
  eventos: MapaDeEventos,
): Operacao<ProvenienciaDaNormalizacao> {
  const mapa = new Map<string, string>();
  for (const [versao, evento] of eventos) {
    const anterior = mapa.get(versao);
    if (anterior !== undefined && anterior !== evento) {
      return { ok: false, motivo: "identidade histórica ambígua: " + versao };
    }
    mapa.set(versao, evento);
  }
  const mudancas: ProvenienciaDeMudanca[] = [];
  const naoTransportadas: string[] = [];
  for (const o of n.aceitas) {
    const c = o.fato.conteudo;
    if (c.tipo !== "transicao" || c.efetivo === undefined) continue;
    const evento = mapa.get(o.fato.identidade);
    if (evento === undefined) {
      naoTransportadas.push("mudanca:" + o.fato.identidade);
      continue;
    }
    const r = provenienciaDeMudanca(o, evento);
    if (!r.ok) {
      naoTransportadas.push("mudanca:" + o.fato.identidade);
      continue;
    }
    mudancas.push(r.valor);
  }
  for (const p of n.pendentes) naoTransportadas.push("pendente:" + p.antes + "->" + p.depois);
  return { ok: true, valor: {
    estado: n.conhecimento.estado, mudancas, naoTransportadas,
  } };
}

/**
 * Relaciona a conclusão de 06 com a proveniência disponível. Não produz
 * acontecimentos, provas ou interpretações: apenas verifica a correspondência e
 * registra o que não pôde ser associado.
 */
export function transportarProveniencia(
  trajeto: Trajeto,
  fontes: Readonly<{
    mudancas: readonly ProvenienciaDeMudanca[];
    precedencias: readonly ProvenienciaDePrecedencia[];
    interpretacoes: readonly ProvenienciaDeInterpretacao[];
  }>,
): ProvenienciaDoTrajeto {
  const naoTransportadas: string[] = [];
  const eventos = new Set(fontes.mudancas.map((m) => m.acontecimento));
  for (const acontecimento of trajeto.mudancas) {
    if (!eventos.has(acontecimento)) naoTransportadas.push("acontecimento:" + acontecimento);
  }
  const provas = new Set(fontes.interpretacoes.map((i) => i.evidencia));
  for (const trecho of trajeto.trechos) {
    for (const prova of trecho.provas) {
      if (!provas.has(prova)) naoTransportadas.push("prova:" + prova);
    }
  }
  return {
    solicitacao: trajeto.solicitacao,
    janela: trajeto.janela,
    corte: trajeto.corte,
    mudancas: fontes.mudancas,
    precedencias: fontes.precedencias,
    interpretacoes: fontes.interpretacoes,
    naoTransportadas,
  };
}
