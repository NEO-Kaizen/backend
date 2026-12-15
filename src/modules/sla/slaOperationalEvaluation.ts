import { projetarMarco, type MarcoProjetado } from "./slaTemporalProjection.ts";
import type { Knex } from "knex";
import {
  adquirirContextoDaSolicitacao,
  type EntradaContexto,
  type ContextoDaSolicitacao,
} from "./slaRequestContext.ts";
import { adquirirFatosDeAuditoria } from "./slaAuditSource.ts";
import {
  adquirirConfiguracao,
  type EntradaConfiguracao,
  type ResultadoConfiguracao,
} from "./slaConfigurationSource.ts";
import { adquirirSuspensoes } from "./slaSuspensionSource.ts";
import {
  instante,
  referencia,
  type Conhecimento,
  type Fato,
  type Janela,
  type Operacao,
  type Referencia,
} from "./engine/contracts/foundation.ts";
import type { EntradaIdentidade } from "./engine/contracts/executionIdentity.ts";
import type { ReferenciaDePertenca } from "./engine/contracts/executionSuspension.ts";
import type {
  CoberturaHistorica,
  Precedencia,
  FatosNormalizados,
} from "./engine/contracts/operationalFacts.ts";
import type { EvidenciaTrajeto } from "./engine/contracts/statusTrajectory.ts";
import type { EntradaCooperacao } from "./engine/contracts/temporalCooperation.ts";
import type {
  CompatibilidadeConsumoAlvo,
  EntradaAlvo,
} from "./engine/contracts/targetResolution.ts";
import type { ResultadoAvaliacao } from "./engine/contracts/slaEvaluation.ts";
import { derivarIdentidadeDeExecucao } from "./engine/domain/deriveExecutionIdentity.ts";
import { associarSuspensoes } from "./engine/domain/associateExecutionSuspensions.ts";
import { normalizarFatos } from "./engine/domain/normalizeFacts.ts";
import { resolverModoDeStatus } from "./engine/domain/resolveStatusMode.ts";
import { interpretarStatus } from "./engine/domain/interpretStatus.ts";
import { reconstruirTrajeto } from "./engine/domain/reconstructStatusTrajectory.ts";
import { cooperar } from "./engine/domain/temporalCooperation.ts";
import { avaliarSla } from "./engine/domain/evaluateSla.ts";

// O adaptador lê valores auditados, que podem ser nomes. Somente uma fonte
// qualificada identifica os status correspondentes e a disponibilidade real.
type Registro = Readonly<{
  fato: string;
  ocorridoEm: number;
  registradoEm: number;
  disponivelEm: number;
  anterior: string;
  novo: string;
  origem: string;
  destino: string;
}>;
type Provas = Readonly<{
  solicitacao: string;
  ciclo: string;
  execucao: string;
  versao: string;
  identidade: Omit<
    EntradaIdentidade,
    | "solicitacao"
    | "corte"
    | "ultimaReabertura"
    | "referenciaDeReabertura"
    | "precedenciasQualificadas"
  >;
  statusInicial: string;
  destinoNoInstante: boolean;
  auditoria: CoberturaHistorica;
  registros: readonly Registro[];
  precedencias: readonly Precedencia[];
  coberturaDeSuspensoes: readonly Janela[];
  pausas: readonly { id: string; pertenca: ReferenciaDePertenca; conhecidaAte?: number }[];
  prioridade: { id: number; evento: string };
  completudeDasMetas: EntradaAlvo["completudeDasMetas"];
  coberturaDeSubstitutos: EntradaAlvo["coberturaDeSubstitutos"];
  camadas?: EntradaAlvo["camadas"];
  compatibilidade: CompatibilidadeConsumoAlvo;
  produtores: EntradaCooperacao["compatibilidade"];
}>;
export type EntradaOperacional = EntradaContexto &
  Readonly<{
    provas?: Fato<Provas>;
    projetarAte?: number;
    configuracao?: Pick<EntradaConfiguracao, "criacao" | "reabertura" | "territorio" | "lerGrade">;
  }>;
type Config = Extract<ResultadoConfiguracao["conhecimento"], { estado: "determinado" }>["valor"];
export type ResultadoOperacional = Pick<ResultadoAvaliacao, "conhecimento" | "limitacoes"> &
  Readonly<{
    entrada: EntradaOperacional;
    avaliacao?: ResultadoAvaliacao;
    fatos?: FatosNormalizados;
    previsao?: MarcoProjetado;
    fontes?: Readonly<{
      solicitacao: readonly string[];
      politica: Referencia;
      vinculo: Config["vinculo"];
      grade: Referencia;
      suspensoes: readonly string[];
    }>;
  }>;

// Interrompe a composição e desfaz a transação inclusive quando um leitor
// converte uma exceção SQL em Operacao sem lançar erro.
class Interrupcao extends Error {
  readonly resultado: Operacao<ResultadoOperacional>;
  constructor(resultado: Operacao<ResultadoOperacional>) {
    super("composição interrompida");
    this.resultado = resultado;
  }
}
function exigir<T>(r: Operacao<T>): T {
  if (!r.ok) throw new Interrupcao(r);
  return r.valor;
}
function bloquear(
  entrada: EntradaOperacional,
  motivo: string,
  conhecimento: ResultadoOperacional["conhecimento"] = {
    estado: "insuficiente",
    lacunas: [motivo],
  },
): never {
  throw new Interrupcao({ ok: true, valor: { entrada, conhecimento, limitacoes: [motivo] } });
}
function divergir(e: EntradaOperacional, a: string, b: string): never {
  return bloquear(e, "evidências incompatíveis", { estado: "divergente", evidencias: [a, b] });
}
function determinado<T>(e: EntradaOperacional, k: Conhecimento<T>, fonte: string): T {
  if (k.estado === "determinado") return k.valor;
  if (k.estado === "parcial") return bloquear(e, fonte + ": cobertura parcial");
  return bloquear(e, fonte, k);
}

async function normalizar(db: Knex.Transaction, e: EntradaOperacional, p: Provas, janela: Janela) {
  const a = exigir(
    await adquirirFatosDeAuditoria(db, {
      solicitacao: e.solicitacao,
      corte: e.corte,
      instanteDaAquisicao: e.instanteDaAquisicao,
      janela,
      cobertura: p.auditoria,
    }),
  );
  if (a.naoQualificados.length || a.limitacoes.length)
    bloquear(e, "auditoria sem qualificação integral");
  const provas = new Map(p.registros.map((r) => [r.fato, r]));
  if (provas.size !== p.registros.length) divergir(e, "auditoria", "provas duplicadas");
  const observacoes = a.lote.observacoes.map((o) => {
    const c = o.fato.conteudo;
    if (c.tipo !== "transicao" || c.efetivo === undefined)
      return bloquear(e, "transição sem instante");
    if (
      c.contexto === "reabertura" &&
      !p.identidade.acontecimentos.some((a) => a.tipo === "reabertura" && a.instante === c.efetivo)
    )
      return divergir(e, o.fato.identidade, "reabertura sem correspondência");
    if (c.efetivo < janela.inicio || c.efetivo >= janela.fim) return o;
    const r = provas.get(o.fato.identidade);
    if (
      !r ||
      !instante(r.registradoEm) ||
      !instante(r.disponivelEm) ||
      r.disponivelEm > e.corte.asOf
    )
      return bloquear(e, "registro ou disponibilidade sem prova");
    if (
      r.ocorridoEm !== c.efetivo ||
      r.registradoEm < r.ocorridoEm ||
      r.disponivelEm < r.registradoEm ||
      c.origem !== r.anterior ||
      c.destino !== r.novo
    )
      return divergir(e, o.fato.identidade, "registro auditado");
    provas.delete(r.fato);
    return {
      ...o,
      fato: {
        ...o.fato,
        referencia: { ...o.fato.referencia, asOf: r.disponivelEm },
        conteudo: { ...c, origem: r.origem, destino: r.destino },
      },
    };
  });
  if (provas.size) bloquear(e, "provas sem registro na janela");
  const n = exigir(normalizarFatos({ ...a.lote, observacoes, precedencias: p.precedencias }));
  return determinado(e, n.conhecimento, "histórico de status");
}

function interpretar(
  e: EntradaOperacional,
  p: Provas,
  janela: Janela,
  fatos: FatosNormalizados,
  config: Config,
) {
  const { solicitacao, corte } = e;
  const grade = determinado(e, config.grade, "grade");
  const { catalogo, modos } = grade.conteudo;
  const evidencias: EvidenciaTrajeto[] = [
    {
      identidade: "inicial",
      referencia: p.auditoria.referencia,
      conteudo: { tipo: "inicial", antesDe: janela.inicio, status: p.statusInicial, solicitacao },
    },
    {
      identidade: p.auditoria.evidencia,
      referencia: p.auditoria.referencia,
      conteudo: {
        tipo: "historico",
        janela,
        completo: true,
        destinoNoInstante: p.destinoNoInstante,
        solicitacao,
      },
    },
    ...fatos.diretas.map((d) => ({
      identidade: d.evidencia,
      referencia: d.referencia,
      conteudo: { tipo: "precedencia" as const, antes: d.antes, depois: d.depois, solicitacao },
    })),
  ];
  const entradas = [{ status: p.statusInicial, inicio: janela.inicio }];
  for (const f of fatos.fatos) {
    const c = f.conteudo;
    if (c.tipo !== "transicao" || !c.origem || !c.destino || c.efetivo === undefined)
      return bloquear(e, "transição incompleta");
    evidencias.push({
      ...f,
      conteudo: {
        tipo: "mudanca",
        acontecimento: f.identidade,
        instante: c.efetivo,
        origem: c.origem,
        destino: c.destino,
        solicitacao,
      },
    });
    entradas.push({ status: c.destino, inicio: c.efetivo });
  }
  entradas.sort((a, b) => a.inicio - b.inicio);
  let suporteAte = janela.fim;
  const interpretacoes: EntradaCooperacao["interpretacoes"][number][] = [];
  for (const [i, { status, inicio }] of entradas.entries()) {
    const fim = entradas[i + 1]?.inicio ?? janela.fim;
    if (inicio === fim) continue;
    const modo = determinado(
      e,
      exigir(resolverModoDeStatus({ ...modos, status, instante: inicio, corte })).conhecimento,
      "modo",
    );
    if (modo.modo !== "consume" || modo.vigencia.fim < fim)
      bloquear(e, "modo sem suporte contínuo");
    if (
      modos.grade.some(
        (l) =>
          l.status === status &&
          l.vigencia.inicio < fim &&
          l.vigencia.fim > inicio &&
          (l.modo !== modo.modo ||
            l.terminalidade !== modo.terminalidade ||
            l.pausaOperacional !== modo.pausaOperacional),
      )
    )
      divergir(e, status, "grade sobreposta");
    const evidencia = "interpretacao:" + i;
    const contexto = determinado(
      e,
      exigir(
        interpretarStatus({
          catalogo,
          corte,
          observacao: {
            identidade: "obs:" + i,
            referencia: p.auditoria.referencia,
            conteudo: { status, instante: inicio },
          },
        }),
      ).conhecimento,
      "interpretação",
    );
    if (contexto.suporte.inicio > inicio || contexto.suporte.fim < fim)
      bloquear(e, "classificação sem suporte contínuo");
    if (fim === janela.fim) {
      suporteAte = Math.min(modo.vigencia.fim, contexto.suporte.fim);
      for (const l of modos.grade)
        if (l.status === status && l.vigencia.inicio >= fim)
          suporteAte = Math.min(suporteAte, l.vigencia.inicio);
    }
    interpretacoes.push({ evidencia, contexto });
    evidencias.push({
      identidade: evidencia,
      referencia: modo.referencia,
      conteudo: {
        solicitacao,
        tipo: "interpretacao",
        status,
        vigencia: { inicio, fim },
        estavel: true,
        valor: contexto,
      },
    });
  }
  const trajeto = determinado(
    e,
    exigir(reconstruirTrajeto({ solicitacao, corte, janela, evidencias })).conhecimento,
    "trajeto",
  );
  return { trajeto, interpretacoes, grade: grade.referencia, suporteAte };
}

function identificar(e: EntradaOperacional, ctx: ContextoDaSolicitacao) {
  const { solicitacao, corte } = e;
  const prova = e.provas;
  if (
    !prova ||
    typeof prova.identidade !== "string" ||
    !prova.identidade.trim() ||
    !referencia(prova.referencia) ||
    prova.referencia.asOf !== corte.asOf
  )
    return bloquear(e, "atestação do corte ausente");
  const p = prova.conteudo;
  if (
    !p ||
    !p.identidade ||
    !p.auditoria ||
    !p.prioridade ||
    !p.produtores ||
    !p.compatibilidade ||
    !Array.isArray(p.registros) ||
    !Array.isArray(p.pausas) ||
    !Array.isArray(p.coberturaDeSuspensoes) ||
    p.coberturaDeSubstitutos !== "comprovada" ||
    p.completudeDasMetas !== "comprovada"
  )
    bloquear(e, "cobertura ou autoridade externa insuficiente");
  if (p.solicitacao !== solicitacao) divergir(e, p.solicitacao, solicitacao);
  const identidade: EntradaIdentidade = {
    solicitacao,
    corte,
    acontecimentos: p.identidade.acontecimentos,
    coberturaDeAcontecimentos: p.identidade.coberturaDeAcontecimentos,
    ...(ctx.ultimaReabertura === null
      ? {}
      : {
          ultimaReabertura: ctx.ultimaReabertura,
          referenciaDeReabertura: ctx.referenciaDeReabertura ?? undefined,
        }),
  };
  const derivada = exigir(derivarIdentidadeDeExecucao(identidade));
  if (derivada.conhecimento === "divergente") divergir(e, solicitacao, "identidade");
  if (derivada.conhecimento !== "determinado" || derivada.excluidas.length)
    bloquear(e, "identidade não comprovada");
  const eventos = identidade.acontecimentos;
  if (eventos.some((a) => a.referencia.asOf < a.instante))
    bloquear(e, "acontecimento sem disponibilidade");
  if (
    eventos.find((a) => a.tipo === "criacao")?.instante !== ctx.criadaEm ||
    eventos.some((a) => a.tipo === "reabertura") !== (ctx.ultimaReabertura !== null)
  )
    divergir(e, "requests", "abertura");
  const exec = derivada.execucoes.find((x) => x.execucao === p.execucao);
  if (!exec || exec.ciclo !== p.ciclo) return divergir(e, p.execucao, "ciclo");
  const janela = { inicio: exec.inicio, fim: exec.fim ?? corte.asOf };
  if (janela.inicio >= janela.fim) bloquear(e, "sem intervalo de execução");
  const ids = new Set(exec.proveniencia);
  const fechamento = eventos.find(
    (a) => a.tipo === "encerramento" && a.instante === exec.fim && ids.has(a.identidade),
  );
  if (exec.fim !== undefined && !fechamento) bloquear(e, "fim sem encerramento qualificado");
  const prioridade = eventos.find(
    (a) => a.identidade === p.prioridade.evento && ids.has(a.identidade),
  );
  if (
    !prioridade ||
    !["criacao", "prioridade", "reabertura"].includes(prioridade.tipo) ||
    eventos.some(
      (a) =>
        a.tipo === "prioridade" &&
        a.identidade !== prioridade.identidade &&
        ids.has(a.identidade) &&
        a.instante >= prioridade.instante,
    )
  )
    return bloquear(e, "prioridade aplicada sem prova");
  if (!fechamento && (ctx.prioridadeCorrente === null || ctx.statusCorrente === null))
    bloquear(e, "projeção corrente incompleta");
  if (!fechamento && ctx.prioridadeCorrente !== p.prioridade.id)
    divergir(e, "requests.priority_id", p.prioridade.evento);
  return { p, identidade, exec, janela, fechamento, execucoes: derivada.execucoes };
}

async function associar(
  trx: Knex.Transaction,
  e: EntradaOperacional,
  ctx: ContextoDaSolicitacao,
  escopo: ReturnType<typeof identificar>,
) {
  const { solicitacao, corte, instanteDaAquisicao } = e;
  const { p, exec, janela, execucoes } = escopo;
  const ciclos = new Map(execucoes.map((x) => [x.execucao, x.ciclo]));
  const pausas = exigir(
    await adquirirSuspensoes(trx, {
      solicitacao,
      corte,
      instanteDaAquisicao,
      cobertura: p.coberturaDeSuspensoes,
    }),
  );
  if (pausas.limitacoes.some((l) => l.startsWith("indisponivel-no-corte:")))
    bloquear(e, "disponibilidade de pausa insuficiente");
  const adquiridas = determinado(e, pausas.conhecimento, "RF14");
  const porId = new Map(p.pausas.map((x) => [x.id, x]));
  if (porId.size !== p.pausas.length) divergir(e, "RF14", "provas duplicadas");
  const suspensoes = adquiridas.map(({ suspensao, evidencias }) => {
    if (!ctx.proveniencia.some((x) => evidencias.includes(x)))
      return divergir(e, suspensao.identidade, "requests");
    const prova = porId.get(suspensao.identidade);
    if (prova && prova.pertenca.solicitacao !== solicitacao)
      return divergir(e, suspensao.identidade, solicitacao);
    if (prova && ciclos.get(prova.pertenca.execucao) !== prova.pertenca.ciclo)
      return divergir(e, suspensao.identidade, "execução não identificada");
    if (
      suspensao.aberta &&
      prova?.pertenca.execucao === exec.execucao &&
      suspensao.intervalo.inicio < janela.fim &&
      (!instante(prova.conhecidaAte) ||
        prova.conhecidaAte < janela.fim ||
        prova.conhecidaAte > corte.asOf)
    )
      return bloquear(e, "continuidade de pausa não comprovada");
    porId.delete(suspensao.identidade);
    return {
      suspensao: { ...suspensao, conhecidaAte: prova?.conhecidaAte },
      pertenca: prova?.pertenca,
    };
  });
  if (porId.size) bloquear(e, "provas sem pausa adquirida");
  const associacao = exigir(
    associarSuspensoes({
      execucao: exec,
      corte,
      suspensoes,
      coberturaDeSuspensoes: p.coberturaDeSuspensoes,
    }),
  );
  if (associacao.conhecimento === "divergente") divergir(e, "RF14", exec.execucao);
  if (associacao.conhecimento !== "determinado")
    bloquear(e, "associação ou cobertura de pausas insuficiente");
  return {
    ...associacao,
    pausaEmAberto:
      adquiridas.some((a) => a.suspensao.aberta) ||
      pausas.limitacoes.some((l) => l.startsWith("futura:")),
  };
}

async function compor(
  trx: Knex.Transaction,
  e: EntradaOperacional,
): Promise<Operacao<ResultadoOperacional>> {
  const { solicitacao, corte, instanteDaAquisicao } = e;
  const ctx = determinado(
    e,
    exigir(await adquirirContextoDaSolicitacao(trx, { solicitacao, corte, instanteDaAquisicao }))
      .conhecimento,
    "contexto corrente",
  );
  const escopo = identificar(e, ctx);
  const { p, identidade, exec, janela, fechamento } = escopo;
  if (!e.configuracao) return bloquear(e, "configuração sem evidência");
  const config = determinado(
    e,
    exigir(
      await adquirirConfiguracao(trx, {
        ...e.configuracao,
        identidade,
        execucao: exec.execucao,
        instanteDaAquisicao,
      }),
    ).conhecimento,
    "configuração",
  );
  if (config.versao !== p.versao || config.vinculo.ciclo !== exec.ciclo)
    divergir(e, p.versao, config.versao);
  const calendario = determinado(e, config.calendario, "calendário");
  const fatos = await normalizar(trx, e, p, janela);
  const { trajeto, interpretacoes, grade, suporteAte } = interpretar(e, p, janela, fatos, config);
  const ultimo = trajeto.trechos.at(-1);
  if (!ultimo) return bloquear(e, "sem etapa");
  if (!fechamento && ultimo.status !== String(ctx.statusCorrente))
    divergir(e, "requests.status_id", ultimo.status);
  const { etapa, contexto } = ultimo.classificacao;
  if (
    trajeto.trechos.some(
      (t) => t.classificacao.etapa !== etapa || t.classificacao.contexto !== contexto,
    )
  )
    bloquear(e, "obrigação não uniforme");
  if (!config.etapas.some((s) => s.stage_key === etapa && s.sla_enabled))
    bloquear(e, "etapa sem habilitação");
  const associacao = await associar(trx, e, ctx, escopo);
  const consumo = exigir(
    cooperar({
      trajeto,
      interpretacoes,
      identidade,
      calendario,
      janelaDeMedida: janela,
      ciclo: { identidade: exec.ciclo, janela },
      compatibilidade: p.produtores,
      suspensoes: associacao.associadas.map((s) => ({ ...s, ciclo: exec.ciclo })),
      coberturaDeSuspensoes: associacao.cobertura,
    }),
  );
  if (consumo.proveniencia.execucao.identidade !== exec.execucao)
    bloquear(e, "consumo sem identidade compatível");
  const metas = determinado(e, config.metas, "metas");
  // A entrada de saldo certificada não transporta o contexto especial de distribuição.
  if (
    etapa === "assignment" &&
    p.camadas?.some((x) => x.estado === "aplicavel" || x.estado === "desconhecido")
  )
    bloquear(e, "camadas sem contexto de distribuição");
  if (p.camadas?.some((x) => !referencia(x.referencia) || x.referencia.asOf > corte.asOf))
    bloquear(e, "camada indisponível");
  const alvo: EntradaAlvo = {
    solicitacao,
    corte,
    ciclo: exec.ciclo,
    execucao: exec.execucao,
    metas,
    limitesDaManual: config.limitesDaManual,
    vinculo: {
      versaoDaPolitica: config.versao,
      etapa,
      contexto: contexto ?? undefined,
      prioridade: p.prioridade.id,
      prioridadeQualificada: true,
      referencia: config.referencia,
    },
    camadas: p.camadas,
    completudeDasMetas: p.completudeDasMetas,
    coberturaDeSubstitutos: p.coberturaDeSubstitutos,
  };
  const base = {
    solicitacao,
    corte,
    ciclo: exec.ciclo,
    politica: "RF10",
    instanteDeAvaliacao: corte.asOf,
    unidade: "ms",
    precisao: "ms",
  } as const;
  const avaliacao = exigir(
    avaliarSla({
      consumo,
      alvo,
      compatibilidade: p.compatibilidade,
      referencias: {
        consumo: {
          ...base,
          versao: calendario.versao,
          execucao: consumo.proveniencia.execucao.identidade,
        },
        alvo: { ...base, versao: alvo.vinculo.versaoDaPolitica, execucao: alvo.execucao },
      },
      ...(fechamento
        ? { encerramento: { instante: fechamento.instante, referencia: fechamento.referencia } }
        : {}),
    }),
  );
  const previsao =
    !fechamento &&
    !associacao.pausaEmAberto &&
    instante(e.projetarAte) &&
    avaliacao.conhecimento.estado === "determinado"
      ? projetarMarco(
          corte.asOf,
          Math.min(e.projetarAte, suporteAte),
          avaliacao.conhecimento.valor.saldoEmMs,
          calendario,
          JSON.stringify([
            exec.execucao,
            corte.asOf,
            p.versao,
            p.prioridade.evento,
            grade.revisao,
            calendario.identidade,
            e.provas?.identidade,
          ]),
        )
      : undefined;
  return {
    ok: true,
    valor: {
      entrada: e,
      fatos,
      ...(previsao ? { previsao } : {}),
      fontes: {
        solicitacao: ctx.proveniencia,
        politica: config.referencia,
        vinculo: config.vinculo,
        grade,
        suspensoes: associacao.proveniencia.suspensoes,
      },
      avaliacao,
      conhecimento: avaliacao.conhecimento,
      limitacoes: avaliacao.limitacoes,
    },
  };
}

export async function avaliarOperacao(
  db: Knex,
  e: EntradaOperacional,
): Promise<Operacao<ResultadoOperacional>> {
  if (
    !e ||
    !referencia(e.corte) ||
    !instante(e.instanteDaAquisicao) ||
    typeof e.solicitacao !== "string" ||
    !e.solicitacao.trim()
  )
    return { ok: false, motivo: "entrada operacional inválida" };
  try {
    if (db.isTransaction) {
      const isolamento = await db.raw("SHOW transaction_isolation");
      if (!["repeatable read", "serializable"].includes(isolamento.rows[0]?.transaction_isolation))
        return { ok: false, motivo: "isolamento insuficiente" };
      return await db.transaction((trx) => compor(trx, e));
    }
    return await db.transaction((trx) => compor(trx, e), {
      isolationLevel: "repeatable read",
      readOnly: true,
    });
  } catch (erro) {
    if (erro instanceof Interrupcao) return erro.resultado;
    return { ok: false, motivo: "falha na composição operacional" };
  }
}
