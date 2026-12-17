import { createHash } from "node:crypto";
import type { Knex } from "knex";
import { instante, janela } from "./engine/contracts/foundation.ts";
import {
  adquirirLote,
  consultarVigencia,
  devolver,
  enfileirar,
  planejarOferta,
  situacaoDaFila,
  type Lease,
  type Limites,
  type Oferta,
} from "./slaEvaluationQueue.ts";
import { executarAvaliacao, type Condicoes } from "./slaEvaluationExecutor.ts";
import type { EntradaOperacional } from "./slaOperationalEvaluation.ts";

type Reuso = NonNullable<Condicoes["reuso"]>;
export type Item = Omit<Oferta, "anterior" | "revisaoDaDemanda" | "demandaGlobal"> & {
  politica: number;
  tecnologia: string;
  revisaoDasEvidencias: string;
  calendario: string;
  validoAte: number;
  previsao?: Reuso["previsao"];
  impactoGlobal: boolean;
};
export type Estrategias = {
  antecedenciaEmMs: number;
  prioridades: { atual: number; seguinte: number; externa: number };
  reconciliar: boolean;
  recursos: "ocioso" | "normal" | "interativo" | "pausado";
};
type Vigencia = {
  request_id: number | string;
  ciclo_ref: string | null;
  execucao_ref: string;
  evaluation_id: string;
  policy_version_id: number | null;
  publicavel: boolean;
  knowledge_state: string;
  instante_avaliacao: Date;
  corte: Date;
  reuso: unknown;
};
const chave = (id: number | string, c: string | null, e: string) =>
  JSON.stringify([Number(id), c, e]);
const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
function validar(p: Estrategias) {
  const { atual, seguinte, externa } = p.prioridades;
  if (
    ![atual, seguinte, externa, p.antecedenciaEmMs].every(instante) ||
    p.antecedenciaEmMs < 0 ||
    atual <= seguinte ||
    seguinte <= externa ||
    typeof p.reconciliar !== "boolean" ||
    !["ocioso", "normal", "interativo", "pausado"].includes(p.recursos)
  )
    throw new Error("Estratégias inválidas");
}
function validarItem(i: Item) {
  const { agora, horizonteEmMs, expediente } = i.selecao;
  if (
    ![i.tecnologia, i.calendario, i.revisaoDasEvidencias].every((x) => x?.trim()) ||
    !instante(i.politica) ||
    i.politica <= 0 ||
    !instante(i.validoAte) ||
    typeof i.impactoGlobal !== "boolean" ||
    !instante(agora + horizonteEmMs) ||
    horizonteEmMs <= 0 ||
    expediente?.some((j) => !janela(j).ok) ||
    (i.previsao &&
      (!i.previsao.prova.trim() ||
        !instante(i.previsao.validaAte) ||
        !instante(i.previsao.instante) ||
        i.previsao.instante !== i.candidato.proximaTransicaoTemporal ||
        i.previsao.validaAte < i.previsao.instante))
  )
    throw new Error("Evidência de atualização inválida");
}
function lerReuso(x: unknown): Reuso | undefined {
  if (
    !x ||
    typeof x !== "object" ||
    !("assinatura" in x) ||
    typeof x.assinatura !== "string" ||
    !("politica" in x) ||
    !instante(x.politica) ||
    !("validoAte" in x) ||
    !instante(x.validoAte)
  )
    return;
  const t = "previsao" in x ? x.previsao : undefined;
  if (
    t &&
    typeof t === "object" &&
    "instante" in t &&
    instante(t.instante) &&
    "prova" in t &&
    typeof t.prova === "string" &&
    "validaAte" in t &&
    instante(t.validaAte)
  )
    return {
      assinatura: x.assinatura,
      politica: x.politica,
      validoAte: x.validoAte,
      previsao: { instante: t.instante, prova: t.prova, validaAte: t.validaAte },
    };
  return { assinatura: x.assinatura, politica: x.politica, validoAte: x.validoAte };
}

// O universo recebido inclui dependências externas às páginas. As janelas
// já são as jornadas efetivas do calendário qualificado, descontadas exceções.
export function planejarAtualizacao(i: Item, p: Estrategias, r?: Vigencia) {
  validar(p);
  validarItem(i);
  const { agora, horizonteEmMs, pagina, expediente } = i.selecao;
  const atual = pagina?.visualizadas.includes(i.solicitacao);
  const seguinte = pagina?.proximaPagina.includes(i.solicitacao);
  const interativa = !!(atual || seguinte);
  const assinatura = hash([
    i.solicitacao,
    i.politica,
    i.tecnologia,
    i.revisaoDasEvidencias,
    i.calendario,
    [...i.candidato.condicoesAtuais].sort(),
  ]);
  const reuso: Reuso = {
    assinatura,
    politica: i.politica,
    validoAte: i.validoAte,
    ...(i.previsao && i.previsao.instante > i.acionamento.corte && i.previsao.validaAte >= agora
      ? { previsao: i.previsao }
      : {}),
  };
  const cache = lerReuso(r?.reuso);
  const compativel =
    r &&
    chave(r.request_id, r.ciclo_ref, r.execucao_ref) === chave(i.requestId, i.ciclo, i.execucao) &&
    r.publicavel &&
    r.knowledge_state === "determinado" &&
    Number(r.policy_version_id) === i.politica &&
    cache?.assinatura === assinatura &&
    cache.politica === i.politica &&
    r.corte.getTime() <= i.acionamento.corte &&
    r.instante_avaliacao.getTime() <= i.acionamento.corte;
  const t = cache?.previsao;
  // Não deixar um marco mais distante mascarar a transição já ligada a PER.
  const informado = i.candidato.proximaTransicaoTemporal;
  const marco = compativel && t ? Math.min(informado ?? t.instante, t.instante) : informado;
  const devido = marco !== undefined && marco <= i.acionamento.corte;
  const antes =
    p.recursos === "ocioso" &&
    marco !== undefined &&
    marco > agora &&
    marco <= agora + horizonteEmMs &&
    !expediente?.some((j) => j.inicio <= agora && agora < j.fim) &&
    expediente?.some(
      (j) =>
        agora < j.inicio &&
        j.inicio - agora <= p.antecedenciaEmMs &&
        j.inicio <= marco &&
        marco < j.fim,
    );
  const prevista =
    compativel &&
    t &&
    t.instante === marco &&
    (!i.previsao || t.prova === i.previsao.prova) &&
    t.validaAte >= agora &&
    (!i.previsao || i.previsao.validaAte >= agora) &&
    marco <= agora + horizonteEmMs &&
    t.validaAte >= marco;
  const valido =
    compativel &&
    Math.min(cache.validoAte, i.validoAte) >= agora &&
    (!devido || r.corte.getTime() >= marco);
  const usarTransicao = prevista && (devido || valido);
  const reutilizar = valido || usarTransicao;
  const residual = p.reconciliar && (!reutilizar || !!(t && t.validaAte < agora && devido));
  const global = !interativa && (i.impactoGlobal || residual);
  const prioridade = atual
    ? p.prioridades.atual
    : seguinte
      ? p.prioridades.seguinte
      : i.impactoGlobal
        ? p.prioridades.externa
        : i.prioridade;
  // Um marco sem prova não encurta por si só a validade do resultado presente.
  const candidato = { ...i.candidato };
  if (marco !== undefined) candidato.proximaTransicaoTemporal = marco;
  if (!usarTransicao && ((!devido && !antes) || valido)) delete candidato.proximaTransicaoTemporal;
  const anterior =
    reutilizar && r
      ? {
          instanteDeAvaliacao: r.instante_avaliacao.getTime(),
          validoAte: usarTransicao
            ? Math.min(t.validaAte, i.previsao?.validaAte ?? t.validaAte)
            : Math.min(cache!.validoAte, i.validoAte),
          condicoes: i.candidato.condicoesAtuais,
        }
      : undefined;
  const oferta: Oferta = {
    ...i,
    candidato,
    prioridade: Math.max(prioridade, i.prioridade),
    demandaGlobal: global,
    revisaoDaDemanda: hash([
      assinatura,
      r?.evaluation_id,
      marco,
      devido,
      reutilizar,
      usarTransicao || false,
      i.previsao?.prova,
    ]),
    ...(anterior ? { anterior } : {}),
  };
  const plano = planejarOferta(oferta);
  const eventosQualificados = plano?.fontes.filter(
    (f) =>
      f.source_id.startsWith("evento:") &&
      f.source &&
      "tipo" in f.source &&
      f.source.tipo !== "metadado",
  );
  const admitir =
    !!plano && (interativa || global || devido || !!antes || !!eventosQualificados?.length);
  const condicoes: Condicoes = {
    ...oferta,
    reuso,
    ...(reutilizar && r ? { avaliacaoId: r.evaluation_id } : {}),
    ...(usarTransicao && r
      ? { transicao: { avaliacaoId: r.evaluation_id, instante: t.instante, prova: t.prova } }
      : {}),
  };
  return {
    oferta,
    condicoes,
    admitir,
    eventosQualificados,
    antes: !!antes,
    residual,
    modalidade: plano?.modalidade,
  };
}

async function vigencias(db: Knex, itens: readonly { requestId: number }[]) {
  const registros: Vigencia[] = await consultarVigencia(db, [
    ...new Set(itens.map((i) => i.requestId)),
  ]);
  return new Map(registros.map((r) => [chave(r.request_id, r.ciclo_ref, r.execucao_ref), r]));
}
export async function solicitarAtualizacoes(db: Knex, itens: readonly Item[], p: Estrategias) {
  validar(p);
  const atuais = await vigencias(db, itens);
  const indicadores = {
    pendente: 0,
    duplicado: 0,
    ignorado: 0,
    insuficiente: 0,
    divergente: 0,
    antecipados: 0,
    residuais: 0,
  };
  for (const i of itens) {
    const a = planejarAtualizacao(i, p, atuais.get(chave(i.requestId, i.ciclo, i.execucao)));
    if (i.candidato.evidencia !== "suficiente") indicadores[i.candidato.evidencia]++;
    const estado = a.admitir ? await enfileirar(db, a.oferta) : "ignorado";
    indicadores[estado]++;
    if (estado === "pendente" && a.antes) indicadores.antecipados++;
    if (estado === "pendente" && a.residual) indicadores.residuais++;
  }
  return indicadores;
}

type Fontes = {
  verificar: (l: Lease) => Promise<Item>;
  preparar: (l: Lease) => Promise<EntradaOperacional>;
  ceder: (l: Lease) => boolean;
};
// Uma rodada explícita. O controle de admissão e os leases continuam em OPS-003.
export async function processarAtualizacoes(
  db: Knex,
  executor: string,
  limites: Limites,
  p: Estrategias,
  fontes: Fontes,
) {
  validar(p);
  const lote =
    p.recursos === "pausado"
      ? []
      : await adquirirLote(db, executor, limites, p.recursos === "interativo");
  const atuais = lote.length
    ? await vigencias(db, lote).catch(async (erro) => {
        await Promise.all(lote.map((l) => devolver(db, l)));
        throw erro;
      })
    : new Map<string, Vigencia>();
  const resultados = await Promise.allSettled(
    lote.map(async (l) => {
      try {
        if (fontes.ceder(l)) {
          await devolver(db, l);
          return { estado: "cedido" as const };
        }
        const i = await fontes.verificar(l);
        const id = chave(l.requestId, l.ciclo, l.execucao);
        if (i.solicitacao !== l.solicitacao || id !== chave(i.requestId, i.ciclo, i.execucao))
          throw new Error("Escopo divergente");
        const r = atuais.get(id);
        // Fatos descobertos na revalidação também passam pelos recibos
        // duráveis. Uma geração nova impede a composição com o lease antigo.
        if (i.eventos.length) {
          const atualizada = planejarAtualizacao(
            { ...i, eventos: [...l.eventos, ...i.eventos] },
            p,
            r,
          );
          if (
            atualizada.admitir &&
            atualizada.eventosQualificados?.some(
              (f) => !l.eventos.some((e) => "evento:" + e.identidade === f.source_id),
            )
          ) {
            await enfileirar(db, atualizada.oferta);
          }
        }
        // O lease representa demanda já admitida, mesmo após troca de página.
        const a = planejarAtualizacao({ ...i, eventos: l.eventos, impactoGlobal: true }, p, r);
        const resultado = await executarAvaliacao(db, l, {
          verificar: async () => a.condicoes,
          preparar: fontes.preparar,
        });
        if (resultado.estado === "transicao-prevista" && resultado.instante > i.acionamento.corte)
          return { ...resultado, estado: "previsao" as const };
        return resultado;
      } catch (e) {
        await devolver(db, l);
        throw e;
      }
    }),
  );
  const indicadores = {
    previsao: 0,
    recuperacao: 0,
    "transicao-prevista": 0,
    recalculo: 0,
    inelegivel: 0,
    obsoleto: 0,
    cedido: 0,
    falhas: 0,
  };
  for (const r of resultados)
    if (r.status === "rejected") indicadores.falhas++;
    else indicadores[r.value.estado]++;
  return { resultados, indicadores: { ...indicadores, ...(await situacaoDaFila(db)) } };
}
