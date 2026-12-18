import { createHash, randomUUID } from "node:crypto";
import type { Knex } from "knex";
import type { ClassificacaoSla } from "./engine/contracts/slaEvaluation.ts";
import type { ComunicacaoConsolidada } from "./engine/contracts/evaluationChangeCommunication.ts";
import { instante } from "./engine/contracts/foundation.ts";
import {
  deLinhaPersistida,
  qualificarDisponibilizacao,
} from "./engine/domain/qualifyEvaluationPublication.ts";
import { consolidarComunicacao } from "./engine/domain/consolidateChangeCommunication.ts";
import { planejarAtualizacao, type Estrategias, type Item } from "./slaEvaluationStrategies.ts";
import {
  comPosicao,
  materiais,
  materiaisCorrentes,
  type MaterialCorrente,
  type Posicao,
} from "./slaPublication.repository.ts";

export type Visao = {
  usuario: number;
  identidade: string;
  classes: readonly ClassificacaoSla[];
  janelaEmMs: 60000;
};

/**
 * Visão canônica da fila RF01. A identidade e a ordem das classes compõem a
 * chave persistida em `sla_publication_state`; qualquer transporte ou leitor
 * que precise retomar a mesma publicação deve usar esta visão, sem criar uma
 * segunda janela de consolidação.
 */
export function visaoRf01(usuario: number): Visao {
  return {
    usuario,
    identidade: "RF01",
    classes: ["violado", "no-limite", "em-curso", "cumprido"],
    janelaEmMs: 60000,
  };
}
type Consulta = {
  agora: number;
  corte: number;
  inicio: number;
  tamanho: number;
  estrategias: Estrategias;
};
type Fonte = (
  trx: Knex.Transaction,
  autorizadas: ReadonlyMap<number, string>,
) => Promise<readonly Item[]>;
export type AvisoPublicado = ComunicacaoConsolidada & { recibo: string };
type Aviso = AvisoPublicado;
type Porta = {
  agora: () => number;
  agendar: (espera: number, executar: () => Promise<void>) => () => void;
  comunicar: (aviso: Aviso) => Promise<void>;
};
// Adaptador opcional de relógio local. O consumidor controla o ciclo de vida.
export function agendarPrazo(falhou: (erro: unknown) => void): Porta["agendar"] {
  return (espera, executar) => {
    const timer = setTimeout(() => {
      void executar().catch(falhou);
    }, espera);
    return () => clearTimeout(timer);
  };
}
const hash = (valor: unknown) => createHash("sha256").update(JSON.stringify(valor)).digest("hex");

/** Chave persistida da visão: identidade + classes, na ordem declarada. */
export function hashDaVisao(v: Pick<Visao, "identidade" | "classes">): string {
  return hash([v.identidade, v.classes]);
}
const chave = (id: number | string, ciclo: string | null, execucao: string) =>
  JSON.stringify([Number(id), ciclo, execucao]);
function classe(x: unknown): x is ClassificacaoSla {
  return x === "em-curso" || x === "no-limite" || x === "violado" || x === "cumprido";
}

function projetar(
  i: Item,
  r: Awaited<ReturnType<typeof materiais>>["linhas"][number],
  q: Consulta,
  custodia: string,
) {
  const linha = deLinhaPersistida(r);
  if (!linha || linha.corte > q.corte || linha.instanteAvaliacao > q.corte) return;
  const dados = r.proveniencia;
  const reuso = dados && typeof dados === "object" && "reuso" in dados ? dados.reuso : undefined;
  const plano = planejarAtualizacao({ ...i, impactoGlobal: true }, q.estrategias, { ...r, reuso });
  const { anterior, avaliacaoId, transicao } = plano.condicoes;
  if (
    !plano.admitir ||
    !anterior ||
    avaliacaoId !== linha.evaluationId ||
    plano.modalidade === "recalculo"
  )
    return;
  const resultado = qualificarDisponibilizacao(
    {
      solicitacao: String(i.requestId),
      execucaoRef: i.execucao,
      instanteDaConsulta: q.agora,
      corteDaConsulta: q.corte,
      autorizado: true,
      custodia,
    },
    [linha],
    { evaluationId: avaliacaoId, validoAte: anterior.validoAte },
  );
  if (!resultado.ok || resultado.valor.estado !== "valido-atual") return;
  const base = {
    requestId: i.requestId,
    solicitacao: i.solicitacao,
    ciclo: i.ciclo,
    execucao: i.execucao,
    avaliacaoId,
    politica: i.politica,
    corte: linha.corte,
  };
  if (transicao && transicao.instante <= q.corte) {
    const t =
      reuso && typeof reuso === "object" && "previsao" in reuso ? reuso.previsao : undefined;
    if (
      !t ||
      typeof t !== "object" ||
      !("classificacao" in t) ||
      !classe(t.classificacao) ||
      (i.previsao?.classificacao !== undefined && i.previsao.classificacao !== t.classificacao)
    )
      return;
    return { ...base, classificacao: t.classificacao, transicao };
  }
  if (!classe(r.classification)) return;
  return { ...base, classificacao: r.classification };
}

/**
 * Projeção conservadora a partir do resultado corrente. Exige o mesmo escopo de
 * execução, testemunho válido no instante da publicação e validade temporal;
 * não inventa transição prevista nem reaproveita recibo da fila histórica.
 */
function projetarCorrente(
  i: Item,
  materiais: readonly MaterialCorrente[] | undefined,
  q: Consulta,
  custodia: string,
) {
  // A prova de aplicabilidade é a execução/ciclo do item, não a ordem
  // cronológica das linhas persistidas.
  const r = materiais?.find(
    (x) => x.executionRef === i.execucao && (x.cycleRef === null || x.cycleRef === i.ciclo),
  );
  if (!r || r.condition !== "valid-determined") return;
  if (r.corte > q.corte || r.evaluatedAt > q.corte) return;
  const linha = {
    evaluationId: r.currentId,
    solicitacao: String(i.requestId),
    cicloRef: r.cycleRef,
    execucaoRef: r.executionRef,
    policyVersionId: r.policyVersionId,
    knowledgeState: r.knowledgeState,
    publicavel: r.publicavel,
    instanteAvaliacao: r.evaluatedAt,
    corte: r.corte,
    supersededBy: null,
    consolidadoEm: null,
    proveniencia: ["sla_current_results:" + r.currentId],
  };
  const resultado = qualificarDisponibilizacao(
    {
      solicitacao: String(i.requestId),
      execucaoRef: i.execucao,
      instanteDaConsulta: q.agora,
      corteDaConsulta: q.corte,
      autorizado: true,
      custodia,
    },
    [linha],
    { evaluationId: r.currentId, validoAte: r.validUntil },
  );
  if (!resultado.ok || resultado.valor.estado !== "valido-atual") return;
  if (!classe(r.classification)) return;
  return {
    requestId: i.requestId,
    solicitacao: i.solicitacao,
    ciclo: i.ciclo,
    execucao: i.execucao,
    avaliacaoId: r.currentId,
    politica: i.politica,
    corte: r.corte,
    classificacao: r.classification,
  };
}

type Publicada = NonNullable<ReturnType<typeof projetar>>;
function registrar(
  estado: Posicao,
  linhas: Publicada[],
  v: Visao,
  agora: number,
  protocolos: ReadonlyMap<number, string>,
  custodia: string,
) {
  if (!instante(agora) || agora < estado.instante || !instante(agora + v.janelaEmMs))
    throw new Error("Relógio de publicação inválido");
  const grupos = new Map<string, Publicada[]>();
  for (const l of linhas) {
    const id = String(l.requestId);
    const grupo = grupos.get(id) ?? [];
    grupo.push(l);
    grupos.set(id, grupo);
  }
  const marcas: Posicao["marcas"] = {};
  for (const [id, g] of grupos)
    marcas[id] = { versao: hash(g), ordem: v.classes.indexOf(g[0]!.classificacao) };
  for (const id of new Set([...Object.keys(estado.marcas), ...Object.keys(marcas)])) {
    const a = estado.marcas[id],
      b = marcas[id];
    if (!protocolos.has(Number(id)) || a?.versao === b?.versao) continue;
    const impacto = !a || !b ? "filtragem" : a.ordem !== b.ordem ? "ordenacao" : "composicao";
    const versao = b?.versao ?? "saida";
    const ultima = estado.alteracoes.at(-1);
    const inicio = ultima && agora < ultima.inicio + v.janelaEmMs ? ultima.inicio : agora;
    estado.alteracoes.push({
      inicio,
      identidade: randomUUID(),
      solicitacao: id,
      versao,
      referencia: b ? "entrada-ou-atualizacao" : "saida",
      instante: agora,
      impacto,
      global: true,
      autorizada: true,
      custodia,
    });
  }
  estado.marcas = marcas;
  estado.instante = agora;
}

// O agendador e o destino são portas explícitas. Nenhum observador é iniciado
// ao importar o módulo. A retomada relê inclusive avisos ainda sem confirmação.
export function abrirPublicacao(
  db: Knex,
  v: Visao,
  porta: Porta,
  fontePublicacao: "avaliacoes" | "correntes" = "avaliacoes",
) {
  if (
    !instante(v.usuario) ||
    v.usuario <= 0 ||
    !v.identidade.trim() ||
    v.janelaEmMs !== 60000 ||
    !v.classes.length ||
    !v.classes.every(classe) ||
    new Set(v.classes).size !== v.classes.length
  )
    throw new Error("Visão inválida");
  const id = { user_id: v.usuario, view_hash: hashDaVisao(v) };
  let cancelar: (() => void) | undefined;
  let encerrada = false;
  function programar(fim?: number) {
    cancelar?.();
    cancelar = undefined;
    if (!encerrada && fim !== undefined)
      cancelar = porta.agendar(Math.max(0, fim - porta.agora()), async () => {
        await emitir(false);
      });
  }
  async function emitir(retomada: boolean) {
    if (encerrada) return;
    const lote = await comPosicao(db, id, async (_trx, estado, acesso) => {
      const agora = porta.agora();
      if (!instante(agora) || agora < estado.instante) throw new Error("Relógio regressivo");
      estado.alteracoes = estado.alteracoes.filter((a) =>
        acesso.protocolos.has(Number(a.solicitacao)),
      );
      const resultado = consolidarComunicacao({
        parametros: { agora, janelaDeConsolidacaoEmMs: v.janelaEmMs },
        escopo: { solicitacoes: [...new Set(estado.alteracoes.map((a) => a.solicitacao))] },
        // A revogação da primeira linha da janela não posterga as demais.
        alteracoes: estado.alteracoes.map((a) => ({ ...a, instante: a.inicio })),
      });
      if (!resultado.ok) throw new Error(resultado.motivo);
      const porId = new Map(estado.alteracoes.map((a) => [a.identidade, a]));
      const avisos: Aviso[] = [];
      let fim: number | undefined;
      for (const c of resultado.valor.comunicacoes) {
        if (c.janela.fim > agora) {
          fim = c.janela.fim;
          break;
        }
        const recibo = hash([id, c.alteracoes]);
        if (retomada || c.alteracoes.some((k) => porId.get(k)?.recibo !== recibo))
          avisos.push({ ...c, recibo });
        for (const k of c.alteracoes) porId.get(k)!.recibo = recibo;
      }
      return { avisos, fim };
    });
    programar(lote.fim);
    for (const a of lote.avisos) if (!encerrada) await porta.comunicar(a);
  }
  async function publicar(q: Consulta, fonte: Fonte) {
    if (
      encerrada ||
      !instante(q.inicio) ||
      q.inicio < 0 ||
      !instante(q.tamanho) ||
      q.tamanho <= 0 ||
      !instante(q.corte) ||
      !instante(q.agora) ||
      q.corte > q.agora
    )
      throw new Error("Consulta inválida");
    const snapshot = await comPosicao(db, id, async (trx, estado, acesso) => {
      const itens = await fonte(trx, new Map(acesso.protocolos));
      const autorizados = itens.filter((i) => acesso.protocolos.get(i.requestId) === i.solicitacao);
      const usaCorrentes = fontePublicacao === "correntes";
      let linhas: Awaited<ReturnType<typeof materiais>>["linhas"] = [];
      let eventos: Awaited<ReturnType<typeof materiais>>["eventos"] = [];
      let correntes: Awaited<ReturnType<typeof materiaisCorrentes>> | undefined;
      if (usaCorrentes) {
        correntes = await materiaisCorrentes(trx, autorizados, q.agora);
      } else {
        const materiaisLidos = await materiais(trx, [
          ...new Set(autorizados.map((i) => i.requestId)),
        ]);
        linhas = materiaisLidos.linhas;
        eventos = materiaisLidos.eventos;
      }
      const porId = new Map(
        linhas.map((r) => [chave(r.request_id, r.ciclo_ref, r.execucao_ref), r]),
      );
      const pendentes = new Map<string, Item["eventos"]>();
      for (const e of eventos) {
        const k = chave(e.request_id, e.cycle_ref, e.execution_ref);
        pendentes.set(k, [...(pendentes.get(k) ?? []), e.source]);
      }
      const publicadas: Publicada[] = [];
      const vistos = new Set<string>();
      for (const i of autorizados) {
        const k = chave(i.requestId, i.ciclo, i.execucao);
        if (vistos.has(k) || i.acionamento.corte !== q.corte || i.acionamento.agora !== q.agora)
          throw new Error("Escopo ou corte divergente");
        vistos.add(k);
        let valor: Publicada | undefined;
        if (correntes) {
          valor = projetarCorrente(i, correntes.get(i.requestId), q, acesso.custodia);
        } else {
          const r = porId.get(k);
          if (!r) continue;
          valor = projetar(
            { ...i, eventos: [...i.eventos, ...(pendentes.get(k) ?? [])] },
            r,
            q,
            acesso.custodia,
          );
        }
        if (valor && v.classes.includes(valor.classificacao)) publicadas.push(valor);
      }
      publicadas.sort(
        (a, b) =>
          v.classes.indexOf(a.classificacao) - v.classes.indexOf(b.classificacao) ||
          a.requestId - b.requestId ||
          a.execucao.localeCompare(b.execucao),
      );
      const agora = porta.agora();
      registrar(estado, publicadas, v, agora, acesso.protocolos, acesso.custodia);
      const ids = [...new Set(publicadas.map((x) => x.requestId))];
      const pagina = new Set(ids.slice(q.inicio, q.inicio + q.tamanho));
      const primeira = estado.alteracoes.find((a) => !a.recibo);
      return {
        linhas: publicadas.filter((l) => pagina.has(l.requestId)),
        total: ids.length,
        fim: primeira && primeira.inicio + v.janelaEmMs,
      };
    });
    programar(snapshot.fim);
    return { linhas: snapshot.linhas, total: snapshot.total };
  }
  async function confirmar(recibo: string) {
    if (typeof recibo !== "string" || !/^[a-f0-9]{64}$/.test(recibo)) return false;
    return comPosicao(db, id, async (_trx, estado) => {
      const antes = estado.alteracoes.length;
      estado.alteracoes = estado.alteracoes.filter((a) => a.recibo !== recibo);
      return antes !== estado.alteracoes.length;
    });
  }
  return {
    publicar,
    confirmar,
    retomar: () => emitir(true),
    fechar() {
      encerrada = true;
      cancelar?.();
    },
  };
}
