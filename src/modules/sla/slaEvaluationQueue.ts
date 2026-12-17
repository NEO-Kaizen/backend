import { isDeepStrictEqual } from "node:util";
import type { Knex } from "knex";
import type {
  AvaliacaoAnterior,
  ParametrosDeSelecao,
  SolicitacaoParaProcessar,
  EventoModificador,
} from "./engine/contracts/evaluationCandidates.ts";
import type {
  ParametrosDeAcionamento,
  EventoOperacional,
  ModalidadeDoAcionamento,
} from "./engine/contracts/evaluationTriggers.ts";
import type {
  ParametrosDeCoordenacao,
  TrabalhoDeAvaliacao,
} from "./engine/contracts/evaluationCoordination.ts";
import { selecionarCandidaturas } from "./engine/domain/selectEvaluationCandidates.ts";
import { qualificarAcionamentos } from "./engine/domain/qualifyEvaluationTriggers.ts";
import { coordenarTrabalho } from "./engine/domain/coordinateEvaluationWork.ts";

type Escopo = Readonly<{ requestId: number; solicitacao: string; ciclo: string; execucao: string }>;
export type Oferta = Escopo &
  Readonly<{
    prioridade: number;
    prioridadeHerdada?: number;
    // Identidade da necessidade entre páginas e usuários, independente do acesso.
    revisaoDaDemanda?: string;
    demandaGlobal?: boolean;
    selecao: ParametrosDeSelecao;
    acionamento: ParametrosDeAcionamento;
    candidato: SolicitacaoParaProcessar;
    anterior?: AvaliacaoAnterior;
    eventos: readonly EventoOperacional[];
  }>;
export type Lease = Escopo &
  Readonly<{
    id: string;
    prioridade: number;
    geracao: string;
    token: string;
    executor: string;
    expiraEm: number;
    modalidade: ModalidadeDoAcionamento;
    corte: number;
    eventos: readonly EventoOperacional[];
  }>;
export type Limites = Omit<ParametrosDeCoordenacao, "agora"> & { duracaoLeaseEmMs: number };
type Linha = {
  work_id: string;
  request_id: string;
  protocol: string;
  cycle_ref: string;
  execution_ref: string;
  generation: string;
  completed_generation: string;
  pending: boolean;
  queued_ms: string;
  evidence_ms: string;
  priority: string;
  interactive: boolean;
  mode: ModalidadeDoAcionamento;
  lease_token: string | null;
};
const fila = "sla_evaluation_work";
const controle = "sla_evaluation_dispatch";
const recibos = "sla_evaluation_receipts";
const relogio = "floor(extract(epoch from clock_timestamp())*1000)::bigint";
const liberar = { lease_token: null, worker: null, leased_generation: null, lease_until_ms: null };

// OPS-002 agrupa por solicitação. Delimitar o ciclo e a execução antes
// da qualificação impede que um grupo consuma os fatos de outro.
export function planejarOferta(o: Oferta) {
  const { solicitacao, ciclo, execucao, anterior, acionamento: p } = o;
  if (
    ![solicitacao, ciclo, execucao].every((x) => x?.trim() === x && x.length) ||
    !Number.isSafeInteger(o.requestId) ||
    o.requestId <= 0 ||
    !Number.isSafeInteger(o.prioridade) ||
    (o.prioridadeHerdada !== undefined && !Number.isSafeInteger(o.prioridadeHerdada)) ||
    o.candidato.solicitacao !== solicitacao ||
    p.agora !== o.selecao.agora ||
    p.corte > p.agora
  )
    throw new Error("Escopo inválido");
  const unicos = new Map<string, EventoOperacional>();
  for (const e of o.eventos) {
    if (
      e.solicitacao !== solicitacao ||
      (e.ciclo !== undefined && e.ciclo !== ciclo) ||
      (e.execucao !== undefined && e.execucao !== execucao)
    )
      continue;
    if (unicos.has(e.identidade) && !isDeepStrictEqual(unicos.get(e.identidade), e))
      throw new Error("Identidade de evento divergente");
    unicos.set(e.identidade, e);
  }
  const eventos = [...unicos.values()];
  const modificadores: EventoModificador[] = [];
  for (const e of eventos) {
    if (
      e.tipo === "irrelevante" ||
      e.tipo === "metadado" ||
      (e.aplicavelEm !== undefined && e.aplicavelEm > p.agora)
    )
      continue;
    // Disponibilidade posterior invalida uma previsão mesmo com ocorrência antiga.
    const instante = Math.max(
      e.instante,
      e.disponivelEm ?? e.instante,
      e.aplicavelEm ?? e.instante,
    );
    if (instante <= p.corte)
      modificadores.push({ identidade: e.identidade, solicitacao, instante, tipo: e.tipo });
  }
  const avaliacoes = anterior ? { [solicitacao]: anterior } : {};
  const s = selecionarCandidaturas({
    // Uma demanda explícita fora da página usa a seleção sob demanda,
    // sem ocupar a reserva interativa.
    parametros: o.demandaGlobal
      ? { ...o.selecao, pagina: { visualizadas: [solicitacao], proximaPagina: [] } }
      : o.selecao,
    solicitacoes: [o.candidato],
    avaliacoes,
    eventos: modificadores,
  });
  if (!s.ok) throw new Error(s.motivo);
  const r = qualificarAcionamentos({ parametros: p, eventos, selecao: s.valor, avaliacoes });
  if (!r.ok) throw new Error(r.motivo);
  const a = r.valor.acionamentos[0],
    c = s.valor.candidaturas[0];
  if (
    !a ||
    !c ||
    o.candidato.elegibilidade !== "elegivel" ||
    o.candidato.evidencia !== "suficiente" ||
    a.conhecimento !== "determinado"
  )
    return null;
  const fontes = a.eventos.map((id) => ({ source_id: "evento:" + id, source: unicos.get(id) }));
  const valida =
    anterior &&
    anterior.instanteDeAvaliacao <= p.corte &&
    anterior.validoAte >= p.agora &&
    anterior.condicoes.every((x) => o.candidato.condicoesAtuais.includes(x));
  return {
    modalidade: valida ? a.modalidade : ("recalculo" as const),
    interativo: !o.demandaGlobal && c.relevancia === "interativa",
    fontes:
      c.motivo === "evento-modificador"
        ? fontes
        : [...fontes, { source_id: "candidatura:" + c.identidade, source: c }],
  };
}

export async function enfileirar(
  db: Knex,
  o: Oferta,
): Promise<"ignorado" | "duplicado" | "pendente"> {
  const plano = planejarOferta(o);
  if (!plano) return "ignorado";
  const chave = { request_id: o.requestId, cycle_ref: o.ciclo, execution_ref: o.execucao };
  const prioridade = Math.max(o.prioridade, o.prioridadeHerdada ?? o.prioridade);
  return db.transaction(async (trx) => {
    const pedido = await trx("requests")
      .where({ request_id: o.requestId, protocol: o.solicitacao })
      .first("request_id");
    if (!pedido) throw new Error("Solicitação incompatível");
    await trx(fila)
      .insert({
        ...chave,
        protocol: o.solicitacao,
        generation: 0,
        completed_generation: 0,
        pending: false,
        queued_ms: trx.raw(relogio),
        priority: prioridade,
        interactive: plano.interativo,
        mode: plano.modalidade,
        evidence_ms: o.acionamento.corte,
      })
      .onConflict(["request_id", "cycle_ref", "execution_ref"])
      .ignore();
    const l = await trx<Linha>(fila).where(chave).forUpdate().first();
    if (!l || l.protocol !== o.solicitacao) throw new Error("Fila inconsistente");
    const geracao = (BigInt(l.generation) + 1n).toString();
    const demanda = "demanda:" + l.completed_generation + ":" + o.revisaoDaDemanda;
    const fontes = plano.fontes.map((f) => ({
      ...f,
      source_id:
        o.revisaoDaDemanda && f.source_id.startsWith("candidatura:") ? demanda : f.source_id,
      work_id: l.work_id,
      generation: geracao,
    }));
    const novas = await trx(recibos)
      .insert(fontes)
      .onConflict(["work_id", "source_id"])
      .ignore()
      .returning("source_id");
    if (novas.length !== fontes.length) {
      const anteriores = await trx(recibos)
        .where({ work_id: l.work_id })
        .whereIn(
          "source_id",
          fontes.map((f) => f.source_id),
        )
        .select("source_id", "source");
      const porId = new Map(anteriores.map((f) => [f.source_id, f.source]));
      for (const f of fontes)
        if (
          f.source_id.startsWith("evento:") &&
          !isDeepStrictEqual(porId.get(f.source_id), JSON.parse(JSON.stringify(f.source)))
        )
          throw new Error("Identidade de evento divergente");
    }
    const atributos = {
      priority: l.pending ? Math.max(Number(l.priority), prioridade) : prioridade,
      interactive: (l.pending && l.interactive) || plano.interativo,
    };
    if (!novas.length) {
      if (l.pending) await trx(fila).where({ work_id: l.work_id }).update(atributos);
      return "duplicado";
    }
    // Se o fato chegou primeiro, uma página equivalente deve herdar o
    // trabalho, sem invalidar a geração já em cálculo.
    if (o.revisaoDaDemanda && fontes.every((f) => f.source_id.startsWith("evento:"))) {
      await trx(recibos)
        .insert({
          work_id: l.work_id,
          generation: geracao,
          source_id: demanda,
          source: { revisao: o.revisaoDaDemanda },
        })
        .onConflict(["work_id", "source_id"])
        .ignore();
    }
    const modo = l.pending && l.mode === "recalculo" ? "recalculo" : plano.modalidade;
    await trx(fila)
      .where({ work_id: l.work_id })
      .update({
        ...atributos,
        generation: geracao,
        pending: true,
        queued_ms: l.pending ? l.queued_ms : trx.raw(relogio),
        mode: modo,
        evidence_ms: Math.max(Number(l.evidence_ms), o.acionamento.corte),
      });
    return "pendente";
  });
}

function trabalho(l: Linha): TrabalhoDeAvaliacao {
  return {
    identidade: l.work_id,
    solicitacao: l.protocol,
    execucao: l.execution_ref,
    ciclo: l.cycle_ref,
    prioridade: Number(l.priority),
    interativo: l.interactive,
    enfileiradoEm: Number(l.queued_ms),
    corteDasEvidencias: Number(l.evidence_ms),
    estado: l.lease_token ? "interrompido" : "pendente",
    modalidade: l.mode,
    conhecimento: "determinado",
  };
}

// Somente a admissão é serializada. O limite é compartilhado entre processos.
export async function adquirirLote(
  db: Knex,
  executor: string,
  limites: Limites,
  apenasInterativas = false,
): Promise<Lease[]> {
  if (
    db.isTransaction ||
    !executor.trim() ||
    !Number.isSafeInteger(limites.duracaoLeaseEmMs) ||
    limites.duracaoLeaseEmMs <= 0
  )
    throw new Error("Executor ou lease inválido");
  return db.transaction(async (trx) => {
    const controleAtual = await trx(controle).where({ singleton: true }).forUpdate().first();
    if (!controleAtual) throw new Error("Controle ausente");
    const agora = Number((await trx.raw("SELECT " + relogio + " AS agora")).rows[0].agora);
    const parametros = { ...limites, agora };
    const validacao = coordenarTrabalho({ parametros, trabalhos: [] });
    if (!validacao.ok || !Number.isSafeInteger(agora + limites.duracaoLeaseEmMs))
      throw new Error("Parâmetros inválidos");
    if (Number(controleAtual.next_batch_ms) > agora) return [];
    const ativos = await trx(fila).where("lease_until_ms", ">", agora).count("* as n").first();
    const ocupados = Number(ativos?.n);
    if (ocupados && controleAtual.capacity !== limites.maxConcorrencia)
      throw new Error("Limite global divergente");
    const vagas = Math.min(limites.tamanhoDoLote, limites.maxConcorrencia - ocupados);
    if (vagas <= 0) return [];
    const disponiveis = () =>
      trx<Linha>(fila)
        .where(apenasInterativas ? { pending: true, interactive: true } : { pending: true })
        .where((q) => q.whereNull("lease_token").orWhere("lease_until_ms", "<=", agora))
        .forUpdate()
        .skipLocked();
    const antigas = await disponiveis()
      .where("queued_ms", "<=", agora - limites.esperaMaximaEmMs)
      .orderBy(["queued_ms", "work_id"])
      .limit(vagas);
    const candidatas = async (interactive: boolean) =>
      disponiveis()
        .where({ interactive })
        .orderBy("priority", "desc")
        .orderBy(["queued_ms", "work_id"])
        .limit(vagas);
    const interativas = await candidatas(true);
    const outras = await candidatas(false);
    // Uma vaga em rodízio garante avanço FIFO inclusive sob saturação interativa.
    const reserva = Math.min(vagas, limites.reservaInterativa, interativas.length);
    const alternar = reserva === vagas && antigas.length > 0;
    const lote = new Map<string, Linha>();
    function incluir(l: Linha) {
      if (lote.size < vagas) lote.set(l.work_id, l);
    }
    if (alternar && controleAtual.aging_turn && antigas[0]) incluir(antigas[0]);
    interativas.slice(0, reserva).forEach(incluir);
    antigas.forEach(incluir);
    const restantes = [...interativas, ...outras].filter((l) => !lote.has(l.work_id));
    if (lote.size < vagas) {
      const plano = coordenarTrabalho({
        parametros: {
          ...parametros,
          maxConcorrencia: vagas - lote.size,
          tamanhoDoLote: vagas - lote.size,
        },
        trabalhos: restantes.map(trabalho),
      });
      if (!plano.ok) throw new Error(plano.motivo);
      const mapa = new Map(restantes.map((l) => [l.work_id, l]));
      for (const t of plano.valor.selecionados) {
        const l = mapa.get(t.identidade);
        if (l) incluir(l);
      }
    }
    if (!lote.size) return [];
    const expiraEm = agora + limites.duracaoLeaseEmMs;

    const ids = [...lote.keys()];
    const tokens = await trx(fila)
      .whereIn("work_id", ids)
      .update({
        lease_token: trx.raw("gen_random_uuid()"),
        worker: executor,
        lease_until_ms: expiraEm,
        leased_generation: trx.ref("generation"),
      })
      .returning(["work_id", "lease_token"]);
    const porTrabalho = new Map<string, string>(tokens.map((t) => [t.work_id, t.lease_token]));
    await trx(controle)
      .where({ singleton: true })
      .update({
        capacity: limites.maxConcorrencia,
        next_batch_ms: agora + limites.intervaloEntreLotesEmMs,
        aging_turn: alternar && !controleAtual.aging_turn,
      });
    const eventos = await trx(recibos + " as r")
      .join(fila + " as w", "w.work_id", "r.work_id")
      .whereIn("r.work_id", ids)
      .whereRaw("r.generation > w.completed_generation")
      .where("source_id", "like", "evento:%")
      .orderBy("source_id")
      .select("r.work_id", "r.source");
    const porId = new Map<string, EventoOperacional[]>();
    for (const r of eventos) {
      const lista = porId.get(r.work_id) ?? [];
      lista.push(r.source);
      porId.set(r.work_id, lista);
    }
    return [...lote.values()].map((l) => ({
      id: l.work_id,
      prioridade: Number(l.priority),
      geracao: l.generation,
      token: porTrabalho.get(l.work_id)!,
      executor,
      expiraEm,
      requestId: Number(l.request_id),
      solicitacao: l.protocol,
      ciclo: l.cycle_ref,
      execucao: l.execution_ref,
      corte: Number(l.evidence_ms),
      modalidade: l.mode,
      eventos: porId.get(l.work_id) ?? [],
    }));
  });
}

function vigente(db: Knex, l: Lease) {
  return db(fila)
    .where({
      work_id: l.id,
      lease_token: l.token,
      worker: l.executor,
      leased_generation: l.geracao,
      generation: l.geracao,
      request_id: l.requestId,
      protocol: l.solicitacao,
      cycle_ref: l.ciclo,
      execution_ref: l.execucao,
      evidence_ms: l.corte,
      mode: l.modalidade,
    })
    .whereRaw("lease_until_ms > " + relogio);
}
export async function leaseValido(db: Knex, l: Lease): Promise<boolean> {
  return !!(await vigente(db, l).first("work_id"));
}
export async function devolver(db: Knex, l: Lease): Promise<void> {
  await db(fila)
    .where({
      work_id: l.id,
      worker: l.executor,
      lease_token: l.token,
      leased_generation: l.geracao,
    })
    .whereRaw("lease_until_ms > " + relogio)
    .update(liberar);
}
export async function concluir(
  db: Knex,
  l: Lease,
  efeito: (trx: Knex.Transaction) => Promise<string | null>,
): Promise<boolean> {
  const expirou = new Error("Lease expirado");
  try {
    return await db.transaction(async (trx) => {
      if (!(await vigente(trx, l).forUpdate().first("work_id"))) return false;
      const id = await efeito(trx);
      const n = await vigente(trx, l).update({
        ...liberar,
        pending: false,
        completed_generation: l.geracao,
        evaluation_id: id,
      });
      if (n !== 1) throw expirou;
      return true;
    });
  } catch (erro) {
    if (erro === expirou) return false;
    throw erro;
  }
}

// Leitura coletiva de metadados. O executor confirma a identidade corrente
// antes de encerrar o trabalho, inclusive diante de substituição concorrente.
export async function consultarVigencia(db: Knex, ids: readonly number[]) {
  return db("sla_evaluations")
    .whereIn("request_id", ids)
    .whereNull("superseded_by")
    .select(
      "request_id",
      "ciclo_ref",
      "execucao_ref",
      "evaluation_id",
      "policy_version_id",
      "publicavel",
      "knowledge_state",
      "instante_avaliacao",
      "corte",
      db.raw("proveniencia->'reuso' as reuso"),
    );
}
export async function situacaoDaFila(db: Knex) {
  const r = await db(fila)
    .where({ pending: true })
    .select(
      db.raw(
        "count(*) as pendentes, count(*) filter(where lease_until_ms <= " +
          relogio +
          ") as interrompidos",
      ),
    )
    .first();
  return { pendentes: Number(r.pendentes), interrompidos: Number(r.interrompidos) };
}
