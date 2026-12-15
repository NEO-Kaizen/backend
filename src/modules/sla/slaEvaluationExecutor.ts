import type { Knex } from "knex";
import { avaliarOperacao, type EntradaOperacional } from "./slaOperationalEvaluation.ts";
import { registrarAvaliacao, recuperarAvaliacoes } from "./slaEvaluation.service.ts";
import type { EntradaDeAvaliacao } from "./slaEvaluation.repository.ts";
import {
  concluir,
  devolver,
  leaseValido,
  planejarOferta,
  type Lease,
  type Oferta,
} from "./slaEvaluationQueue.ts";

export type Condicoes = Pick<Oferta, "candidato" | "anterior" | "selecao" | "acionamento"> &
  Readonly<{
    demandaGlobal?: boolean;
    reuso?: {
      assinatura: string;
      politica: number;
      validoAte: number;
      previsao?: {
        instante: number;
        prova: string;
        validaAte: number;
        classificacao?: import("./engine/contracts/slaEvaluation.ts").ClassificacaoSla;
      };
    };
    avaliacaoId?: string;
    transicao?: { avaliacaoId: string; instante: number; prova: string };
  }>;
type Fontes = Readonly<{
  verificar: (l: Lease) => Promise<Condicoes>;
  preparar: (l: Lease) => Promise<EntradaOperacional>;
}>;
type Resultado =
  | { estado: "obsoleto" | "inelegivel" }
  | { estado: "recuperacao" | "recalculo"; avaliacaoId: string }
  | { estado: "transicao-prevista"; avaliacaoId: string; instante: number; prova: string };

async function persistir(db: Knex, l: Lease, dados: EntradaDeAvaliacao): Promise<Resultado> {
  let avaliacaoId: string | undefined;
  const obsoleto = new Error("Avaliação ultrapassada");
  try {
    const ok = await concluir(db, l, async (trx) => {
      const r = await registrarAvaliacao(trx, dados);
      if (!r.ok) {
        if (r.motivo === "avaliação antiga ou concorrente" || r.motivo === "avaliação concorrente")
          throw obsoleto;
        throw new Error(r.motivo);
      }
      avaliacaoId = r.valor.evaluationId;
      return avaliacaoId;
    });
    if (ok && avaliacaoId) return { estado: "recalculo", avaliacaoId };
  } catch (erro) {
    if (erro !== obsoleto) throw erro;
  }
  return { estado: "obsoleto" };
}

// Uma invocação por lease, sem timer ou inicialização automática. A fonte
// leve de elegibilidade não precisa preparar as evidências de INT-006.
export async function executarAvaliacao(db: Knex, l: Lease, fontes: Fontes): Promise<Resultado> {
  if (db.isTransaction) throw new Error("O cálculo exige conexão sem transação externa");
  try {
    const resultado = await processar(db, l, fontes);
    if (resultado.estado === "obsoleto") await devolver(db, l);
    return resultado;
  } catch (erro) {
    await devolver(db, l);
    throw erro;
  }
}
async function processar(db: Knex, l: Lease, fontes: Fontes): Promise<Resultado> {
  if (!(await leaseValido(db, l))) return { estado: "obsoleto" };
  const estado = await fontes.verificar(l);
  if (estado.acionamento.corte < l.corte) throw new Error("Corte anterior ao trabalho");
  const plano = planejarOferta({
    ...estado,
    solicitacao: l.solicitacao,
    ciclo: l.ciclo,
    execucao: l.execucao,
    requestId: l.requestId,
    prioridade: l.prioridade,
    eventos: l.eventos,
  });
  if (!plano) {
    if (estado.candidato.evidencia !== "suficiente") throw new Error("Elegibilidade sem prova");
    return { estado: (await concluir(db, l, async () => null)) ? "inelegivel" : "obsoleto" };
  }
  const anterior = estado.anterior;
  if (plano.modalidade !== "recalculo" && anterior && estado.avaliacaoId) {
    const marcador = estado.transicao;

    const consulta = await recuperarAvaliacoes(db, l.requestId, {
      execucaoRef: l.execucao,
      somenteCorrente: true,
    });
    if (!consulta.ok) throw new Error(consulta.motivo);
    const resultado = consulta.valor[0];
    if (
      resultado &&
      resultado.evaluation_id === estado.avaliacaoId &&
      resultado.ciclo_ref === l.ciclo &&
      resultado.publicavel &&
      resultado.knowledge_state === "determinado" &&
      resultado.instante_avaliacao.getTime() === anterior.instanteDeAvaliacao &&
      resultado.corte.getTime() <= estado.acionamento.corte &&
      l.eventos.every(
        (e) => Math.max(e.instante, e.disponivelEm ?? e.instante) <= resultado.corte.getTime(),
      )
    ) {
      const avaliacaoId = resultado.evaluation_id;
      const transicao = plano.modalidade === "transicao-prevista";
      if (
        transicao &&
        (!marcador ||
          marcador.avaliacaoId !== avaliacaoId ||
          marcador.instante !== estado.candidato.proximaTransicaoTemporal ||
          !marcador.prova.trim() ||
          marcador.instante > anterior.validoAte)
      )
        throw new Error("Transição sem prova");
      const mudou = new Error("Avaliação substituída");
      try {
        const ok = await concluir(db, l, async (trx) => {
          if (
            !(await trx("sla_evaluations")
              .where({ evaluation_id: avaliacaoId })
              .whereNull("superseded_by")
              .forShare()
              .first("evaluation_id"))
          )
            throw mudou;
          return avaliacaoId;
        });
        if (!ok) return { estado: "obsoleto" };
        if (transicao && marcador)
          return {
            estado: "transicao-prevista",
            avaliacaoId,
            instante: marcador.instante,
            prova: marcador.prova,
          };
        return { estado: "recuperacao", avaliacaoId };
      } catch (erro) {
        if (erro === mudou) return { estado: "obsoleto" };
        throw erro;
      }
    }
  }
  if (!(await leaseValido(db, l))) return { estado: "obsoleto" };
  const entrada = await fontes.preparar(l);
  const p = entrada.provas?.conteudo;
  if (
    entrada.solicitacao !== l.solicitacao ||
    entrada.corte.asOf !== estado.acionamento.corte ||
    entrada.instanteDaAquisicao !== entrada.corte.asOf ||
    !p ||
    (estado.reuso && Number(p.versao) !== estado.reuso.politica) ||
    p.ciclo !== l.ciclo ||
    p.execucao !== l.execucao ||
    p.solicitacao !== l.solicitacao
  )
    throw new Error("Evidências incompatíveis com o lease");
  const r = await avaliarOperacao(
    db,
    estado.reuso && !estado.reuso.previsao
      ? {
          ...entrada,
          projetarAte: Math.min(
            estado.reuso.validoAte,
            entrada.corte.asOf + estado.selecao.horizonteEmMs,
          ),
        }
      : entrada,
  );
  if (!r.ok) throw new Error(r.motivo);
  const { conhecimento, avaliacao, fontes: origens, limitacoes } = r.valor;
  const valor = conhecimento.estado === "determinado" ? conhecimento.valor : undefined;
  const alvo = avaliacao?.entrada.alvo.vinculo;
  if (valor && (!alvo || !origens?.solicitacao.includes("requests:" + l.requestId)))
    throw new Error("Resultado sem vínculo físico");
  const dados: EntradaDeAvaliacao = {
    requestId: l.requestId,
    execucaoRef: l.execucao,
    cicloRef: l.ciclo,
    instanteAvaliacao: entrada.instanteDaAquisicao,
    corte: entrada.corte.asOf,
    knowledgeState: conhecimento.estado,
    publicavel: !!valor,
    ...(alvo
      ? {
          policyVersionId: Number(alvo.versaoDaPolitica),
          priorityId: alvo.prioridade,
          stageKey: alvo.etapa,
          context: alvo.contexto,
        }
      : {}),
    ...(valor
      ? {
          targetMs: valor.alvoEmMs,
          consumedMs: valor.consumoEmMs,
          balanceMs: valor.saldoEmMs,
          percentual: valor.percentual,
          classification: valor.classificacao,
        }
      : {}),
    proveniencia: {
      ...(estado.reuso && estado.reuso.validoAte >= entrada.corte.asOf && valor
        ? {
            reuso: { ...estado.reuso, ...(r.valor.previsao ? { previsao: r.valor.previsao } : {}) },
          }
        : {}),
      origens,
      prova: entrada.provas?.identidade,
      autoridade: entrada.provas?.referencia,
      prioridade: p.prioridade,
      acontecimentos: p.identidade?.acontecimentos?.map((a) => ({
        tipo: a.tipo,
        id: a.identidade,
        instante: a.instante,
        referencia: a.referencia,
      })),
      registros: p.registros?.map(({ fato, ocorridoEm, registradoEm, disponivelEm }) => ({
        fato,
        ocorridoEm,
        registradoEm,
        disponivelEm,
      })),
      meta: valor?.meta,
      eventos: l.eventos.map((e) => e.identidade),
    },
    payload: { conhecimento, limitacoes },
  };
  return await persistir(db, l, dados);
}
