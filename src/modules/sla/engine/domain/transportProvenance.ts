import type { Janela, Operacao } from "../contracts/foundation.ts";
import type {
  Normalizacao,
  ObservacaoOperacional,
  Precedencia,
} from "../contracts/operationalFacts.ts";
import type { ContextoTemporalStatus, ClassificacaoConsume } from "../contracts/statusMetadata.ts";
import type { Trajeto } from "../contracts/statusTrajectory.ts";
import type {
  ProvenienciaDaNormalizacao,
  ProvenienciaDeInterpretacao,
  ProvenienciaDeMudanca,
  ProvenienciaDePrecedencia,
  ProvenienciaDeSustentacao,
  ProvenienciaDoTrajeto,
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
  return {
    ok: true,
    valor: {
      acontecimento,
      identidade: o.fato.identidade,
      referencia: o.fato.referencia,
      escritor: c.escritor,
      contexto: c.contexto,
    },
  };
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

function assinaturaClassificacao(c: ClassificacaoConsume): string {
  return JSON.stringify([c.etapa, c.contexto]);
}

function sobrepoe(a: Janela, b: Janela): boolean {
  return a.inicio < b.fim && b.inicio < a.fim;
}

function cobre(segmentos: readonly Readonly<{ intervalo: Janela }>[], alvo: Janela): boolean {
  const ordenados = [...segmentos]
    .map((s) => s.intervalo)
    .sort((a, b) => a.inicio - b.inicio || a.fim - b.fim);
  let cursor = alvo.inicio;
  for (const j of ordenados) {
    if (j.fim <= cursor) continue;
    if (j.inicio > cursor) break;
    cursor = j.fim;
    if (cursor >= alvo.fim) return true;
  }
  return cursor >= alvo.fim;
}

/**
 * Projeta a sustentação por segmento de 05 para o contrato de proveniência.
 * Não decide vigência nem estabilidade oficiais: copia a partição demonstrada.
 */
export function provenienciaDeSustentacao(
  r: ContextoTemporalStatus,
  evidencia: string,
): ProvenienciaDeSustentacao {
  return {
    evidencia,
    status: r.observacao.conteudo.status,
    segmentos: r.sustentacao.segmentos.map((s) => ({
      intervalo: s.intervalo,
      classificacao: s.classificacao,
      provas: [...s.provas],
    })),
    excluidos: r.sustentacao.excluidos.map((e) => ({ intervalo: e.intervalo, motivo: e.motivo })),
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
  return {
    ok: true,
    valor: {
      estado: n.conhecimento.estado,
      mudancas,
      naoTransportadas,
    },
  };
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
    sustentacoes?: readonly ProvenienciaDeSustentacao[];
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
  const sustentacoes = fontes.sustentacoes ?? [];
  for (const trecho of trajeto.trechos) {
    const s = sustentacoes.find((x) => trecho.provas.includes(x.evidencia));
    if (!s) {
      if (sustentacoes.length) {
        naoTransportadas.push(
          "sustentacao:" + trecho.intervalo.inicio + "-" + trecho.intervalo.fim,
        );
      }
      continue;
    }
    if (s.segmentos.some((x) => x.provas.length === 0)) {
      naoTransportadas.push("provas-vazias:" + s.evidencia);
    }
    if (!cobre(s.segmentos, trecho.intervalo)) {
      naoTransportadas.push("sustentacao-incompleta:" + s.evidencia);
    }
    if (
      s.segmentos.some(
        (x) =>
          sobrepoe(x.intervalo, trecho.intervalo) &&
          assinaturaClassificacao(x.classificacao) !==
            assinaturaClassificacao(trecho.classificacao),
      )
    ) {
      naoTransportadas.push("classificacao-incompativel:" + s.evidencia);
    }
  }
  return {
    solicitacao: trajeto.solicitacao,
    janela: trajeto.janela,
    corte: trajeto.corte,
    mudancas: fontes.mudancas,
    precedencias: fontes.precedencias,
    interpretacoes: fontes.interpretacoes,
    sustentacoes,
    naoTransportadas,
  };
}
