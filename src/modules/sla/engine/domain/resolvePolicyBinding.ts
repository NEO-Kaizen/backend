import type { Conhecimento, Operacao } from "../contracts/foundation.ts";
import {
  entradaValida,
  type AtivacaoQualificada,
  type AvaliacaoVinculo,
  type CriacaoOrdinaria,
  type EntradaVinculo,
  type EventoDeOrigem,
  type EvidenciaVersao,
  type VinculoDeCriacao,
} from "../contracts/policyBinding.ts";

function ordinaria(c: EventoDeOrigem): c is CriacaoOrdinaria {
  return c.conteudo.natureza === "ordinaria";
}
function ativada(v: EvidenciaVersao): v is AtivacaoQualificada {
  return v.conteudo.estado === "ativada";
}

// Ordenação somente para apresentação e diagnóstico reproduzíveis.
function comparar(a: { identidade: string }, b: { identidade: string }) {
  return a.identidade < b.identidade ? -1 : a.identidade > b.identidade ? 1 : 0;
}

function situacao(v: AtivacaoQualificada, t: number) {
  const { ativadaEm, vigenciaDesde, corteAplicacao, limite } = v.conteudo;
  if (t < ativadaEm || t < vigenciaDesde || t < corteAplicacao) return "fora";
  if (limite?.tipo === "fim" && t > limite.instante) return "fora";
  if (t === ativadaEm || t === vigenciaDesde || t === corteAplicacao) return "fronteira";
  if (!limite) return "incerta";
  if (limite.tipo === "fim" && t === limite.instante) return "fronteira";
  if (limite.tipo === "confirmadaAte" && t > limite.instante) return "incerta";
  return "aplicavel";
}

function incompativeis(a: AtivacaoQualificada, b: AtivacaoQualificada) {
  const x = a.conteudo;
  const y = b.conteudo;
  const fimA = x.limite?.tipo === "fim" ? x.limite.instante : Number.POSITIVE_INFINITY;
  const fimB = y.limite?.tipo === "fim" ? y.limite.instante : Number.POSITIVE_INFINITY;
  // Ativações históricas da mesma versão em intervalos disjuntos são
  // compatíveis: só uma pode ser aplicável a um instante de criação.
  if (fimA <= y.ativadaEm || fimB <= x.ativadaEm) return false;
  if (
    x.ativadaEm !== y.ativadaEm ||
    x.vigenciaDesde !== y.vigenciaDesde ||
    x.corteAplicacao !== y.corteAplicacao
  )
    return true;
  const p = x.limite;
  const q = y.limite;
  if (!p || !q) return false;
  if (p.tipo === "fim" && q.tipo === "fim") return p.instante !== q.instante;
  return (
    (p.tipo === "fim" && q.instante > p.instante) || (q.tipo === "fim" && p.instante > q.instante)
  );
}

export function resolverVinculo(entrada: EntradaVinculo): Operacao<AvaliacaoVinculo> {
  if (!entradaValida(entrada)) return { ok: false, motivo: "entrada de vínculo inválida" };
  const { corte, criacao, solicitacao, historico: h } = entrada;
  const excluidas: string[] = [];
  const saida = (conhecimento: Conhecimento<VinculoDeCriacao>): Operacao<AvaliacaoVinculo> => ({
    ok: true,
    valor: { entrada, excluidas: excluidas.sort(), conhecimento },
  });
  const insuficiente = (motivo: string) => saida({ estado: "insuficiente", lacunas: [motivo] });
  const conflito = (a: string, b: string) => saida({ estado: "divergente", evidencias: [a, b] });
  const disponivel = (f: { identidade: string; referencia: { asOf: number } }) => {
    if (f.referencia.asOf <= corte.asOf) return true;
    excluidas.push(f.identidade);
    return false;
  };

  const conhecida = disponivel(criacao);
  const versoes = h.estado === "presente" ? h.versoes.filter(disponivel).sort(comparar) : [];
  const provas = h.estado === "presente" ? h.atestados.filter(disponivel).sort(comparar) : [];
  const t = criacao.conteudo.instante;
  if (!conhecida || t > criacao.referencia.asOf)
    return insuficiente("criação não comprovada no corte");
  if (criacao.conteudo.solicitacao !== solicitacao) {
    return conflito("pedido:" + solicitacao, "criação:" + criacao.identidade);
  }
  if (!ordinaria(criacao)) return insuficiente("fora da criação ordinária");
  if (h.estado === "ausente") {
    if (h.referencia.asOf > corte.asOf) return insuficiente("sem evidência admissível da fonte");
    return saida({ estado: "ausente", fonte: h.fonte });
  }

  const atestados = provas.filter(
    (a) =>
      a.conteudo.solicitacao === solicitacao &&
      a.conteudo.criacao === criacao.identidade &&
      a.conteudo.instante === t &&
      a.referencia.asOf >= t,
  );
  const integral = atestados.find((a) => a.conteudo.abrangencia === "integral");
  const incompleto = atestados.find((a) => a.conteudo.abrangencia === "incompleta");
  if (integral && incompleto) return conflito(integral.identidade, incompleto.identidade);

  const porId = new Map<string, EvidenciaVersao>();
  const porNumero = new Map<number, EvidenciaVersao>();
  const ativacoes: AtivacaoQualificada[] = [];
  let incerta = false;
  let fronteira = false;
  for (const v of versoes) {
    const x = v.conteudo;
    const anterior = porId.get(x.versao);
    const mesmoNumero = porNumero.get(x.numero);
    if (
      anterior &&
      (anterior.conteudo.numero !== x.numero || anterior.conteudo.criadaEm !== x.criadaEm)
    ) {
      return conflito(anterior.identidade, v.identidade);
    }
    if (mesmoNumero && mesmoNumero.conteudo.versao !== x.versao) {
      return conflito(mesmoNumero.identidade, v.identidade);
    }
    porId.set(x.versao, v);
    porNumero.set(x.numero, v);
    if (!ativada(v)) continue;
    if (v.conteudo.ativadaEm > v.referencia.asOf) {
      incerta = true;
      continue;
    }
    for (const outra of ativacoes) {
      if (outra.conteudo.versao === x.versao && incompativeis(outra, v)) {
        return conflito(outra.identidade, v.identidade);
      }
    }
    ativacoes.push(v);
    const s = situacao(v, t);
    if (s === "fronteira") fronteira = true;
    if (s === "incerta") incerta = true;
  }

  const aplicaveis = ativacoes.filter((v) => situacao(v, t) === "aplicavel");
  const primeira = aplicaveis[0];
  if (primeira) {
    const outra = aplicaveis.find((v) => v.conteudo.versao !== primeira.conteudo.versao);
    if (outra) return conflito(primeira.identidade, outra.identidade);
  }
  if (fronteira) return insuficiente("fronteira sem decisão normativa");
  if (!integral) return insuficiente("histórico sem prova integral para a criação");
  if (incerta) return insuficiente("aplicabilidade não resolvida");
  if (!primeira) return insuficiente("sem versão demonstrada na criação");
  return saida({
    estado: "determinado",
    valor: {
      solicitacao,
      criacao,
      versao: primeira.conteudo.versao,
      corte,
      fundamento: "vigência inequívoca na criação ordinária",
      ativacoes: aplicaveis,
      atestados,
    },
  });
}
