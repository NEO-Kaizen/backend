import { createHash } from "node:crypto";
import type { Knex } from "knex";
import type { Janela, Referencia } from "../sla/engine/contracts/foundation.ts";
import type { AcontecimentoDeExecucao } from "../sla/engine/contracts/executionIdentity.ts";
import type { AtivacaoQualificada } from "../sla/engine/contracts/policyBinding.ts";
import type { GradeQualificada } from "../sla/engine/contracts/statusMetadata.ts";
import type { LinhaDeGradeQualificada } from "../sla/engine/contracts/statusModeConsumption.ts";
import type { EventoOperacional } from "../sla/engine/contracts/evaluationTriggers.ts";
import { converterHorarioCivil } from "../sla/engine/domain/usefulTime.ts";
import { derivarIdentidadeDeExecucao } from "../sla/engine/domain/deriveExecutionIdentity.ts";
import {
  construirConsultaDeAuditoria,
  mapearLinhaDeAuditoria,
  type LinhaDeAuditoria,
} from "../sla/slaAuditSource.ts";
import type { LinhaDeSolicitacao } from "../sla/slaRequestContext.ts";
import type { EntradaOperacional } from "../sla/slaOperationalEvaluation.ts";
import { listPauses } from "../sla/slaPause.repository.ts";
import { listPolicyActivationEvents, listVersionActivationRows } from "../sla/sla.repository.ts";
import type { Attestation, EvidenceSource } from "./queueSla.repository.ts";

const GRUPO_DE_PRODUCAO = "maat-operacional";
const AUTORIDADE = "MAAT";

type LinhaDaSolicitacao = LinhaDeSolicitacao &
  Readonly<{
    updated_at: Date | string | null;
  }>;

type Pausa = Readonly<{
  pause_id: string;
  request_id: number | string;
  started_at: Date | string;
  ended_at: Date | string | null;
  created_at: Date | string;
}>;

type AtivacaoDaPolitica = Readonly<{
  ativacao: AtivacaoQualificada;
  versao: string;
  numero: number;
  timezone: string;
}>;

type Grade = Readonly<{
  catalogo: Extract<GradeQualificada, { estado: "presente" }>;
  modos: Readonly<{
    grade: readonly LinhaDeGradeQualificada[];
    completudeDaGrade: "comprovada" | "nao-demonstrada";
    referenciaDaGrade: string;
  }>;
}>;

type Transicao = Readonly<{
  fato: string;
  ocorridoEm: number;
  registradoEm: number;
  disponivelEm: number;
  anterior: string;
  novo: string;
  origem: string;
  destino: string;
}>;

type Composicao = Readonly<{
  requestId: number;
  protocolo: string;
  corte: Referencia;
  criadaEm: number;
  statusCorrente: number;
  prioridadeCorrente: number;
  ultimaReabertura: number | null;
  referenciaDeReabertura: string | null;
  lifecycle: LinhaDaSolicitacao;
  ativacoes: readonly AtivacaoDaPolitica[];
  ativacaoNaCriacao: AtivacaoDaPolitica | undefined;
  ativacaoDeTrabalho: AtivacaoDaPolitica;
  ativaAgora: AtivacaoDaPolitica | undefined;
  grade: Readonly<{
    fato: Readonly<{
      identidade: string;
      referencia: Referencia;
      conteudo: Grade & { versao: string };
    }>;
  }>;
  acontecimentos: readonly AcontecimentoDeExecucao[];
  eventosDePausa: readonly EventoOperacional[];
  transicoes: readonly Transicao[];
  pausas: readonly Readonly<{
    id: string;
    pertenca: Readonly<{
      solicitacao: string;
      ciclo: string;
      execucao: string;
      evidencia: readonly [string, ...string[]];
    }>;
    conhecidaAte: number;
    aberta: boolean;
  }>[];
  statusInicial: string;
  destinoNoInstante: boolean;
  ciclo: string;
  execucao: string;
  janela: Janela;
  revisao: string;
  coberturaComprovada: boolean;
  completudeDasMetas: "comprovada" | "nao-demonstrada";
}>;

const ms = (v: Date | string | null | undefined): number | null => {
  if (v === null || v === undefined) return null;
  const t = new Date(v).getTime();
  return Number.isSafeInteger(t) ? t : null;
};
const dataCivil = (v: Date | string): { ano: number; mes: number; dia: number } | null => {
  if (typeof v === "string") {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
    if (m) return { ano: Number(m[1]), mes: Number(m[2]), dia: Number(m[3]) };
  }
  const d = v instanceof Date ? v : new Date(v);
  if (!Number.isFinite(d.getTime())) return null;
  return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate() };
};
const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");

function situacaoAtivacao(v: AtivacaoQualificada, t: number): string {
  const { ativadaEm, vigenciaDesde, corteAplicacao, limite } = v.conteudo;
  if (t < ativadaEm || t < vigenciaDesde || t < corteAplicacao) return "fora";
  if (limite?.tipo === "fim" && t > limite.instante) return "fora";
  if (t === ativadaEm || t === vigenciaDesde || t === corteAplicacao) return "fronteira";
  if (!limite) return "incerta";
  if (limite.tipo === "fim" && t === limite.instante) return "fronteira";
  if (limite.tipo === "confirmadaAte" && t > limite.instante) return "incerta";
  return "aplicavel";
}

type IntervaloDeAtivacao = {
  versao: string;
  inicio: number;
  fim: number | null;
  cutoverAt: number;
  effectiveFrom: string | null;
};

/**
 * Reconstrói as ativações conhecidas da Política de SLA.
 *
 * A linha de `sla_policy_versions` guarda apenas a ativação mais recente. Os
 * eventos `sla_policy.activate` da auditoria autoritativa são usados para
 * recuperar intervalos anteriores de uma versão reativada, sem criar um
 * segundo histórico de políticas. Quando não há evento para uma versão, a
 * leitura da linha permanece como fallback conservador. Nenhuma ativação é
 * inventada.
 */
export async function lerAtivacoesDaPolitica(
  db: Knex,
  corte: Referencia,
  fusoFallback = "UTC",
): Promise<readonly AtivacaoDaPolitica[]> {
  const rows = await listVersionActivationRows(db);
  const eventos = await listPolicyActivationEvents(db);
  const porNumero = new Map(rows.map((r) => [r.version_number, String(r.policy_version_id)]));
  const intervalos: IntervaloDeAtivacao[] = [];
  let aberto: IntervaloDeAtivacao | undefined;
  for (const evento of eventos) {
    if (aberto) aberto.fim = evento.occurredAt;
    const versao =
      evento.versionId !== null
        ? String(evento.versionId)
        : evento.versionNumber !== null
          ? (porNumero.get(evento.versionNumber) ?? "")
          : "";
    aberto = {
      versao,
      inicio: evento.occurredAt,
      fim: null,
      cutoverAt: evento.cutoverAt ?? evento.occurredAt,
      effectiveFrom: evento.effectiveFrom,
    };
    intervalos.push(aberto);
  }
  const porVersao = new Map<string, IntervaloDeAtivacao[]>();
  for (const intervalo of intervalos) {
    const lista = porVersao.get(intervalo.versao) ?? [];
    lista.push(intervalo);
    porVersao.set(intervalo.versao, lista);
  }

  const historicos: AtivacaoDaPolitica[] = [];
  const fallback: AtivacaoDaPolitica[] = [];
  for (const r of rows) {
    const criadaEm = ms(r.created_at);
    if (criadaEm === null) continue;
    const timezone = r.timezone?.trim() || fusoFallback;
    const versao = String(r.policy_version_id);
    const intervalosDaVersao = porVersao.get(versao) ?? [];
    if (intervalosDaVersao.length) {
      for (const intervalo of intervalosDaVersao) {
        const effectiveFrom = intervalo.effectiveFrom ?? r.effective_from;
        if (!effectiveFrom) continue;
        const civil = dataCivil(effectiveFrom);
        if (!civil) continue;
        const inicio = converterHorarioCivil({ ...civil, hora: 0, minuto: 0 }, timezone);
        if (!inicio.ok) continue;
        historicos.push({
          versao,
          numero: r.version_number,
          timezone,
          ativacao: {
            identidade: "sla_policy_versions:" + versao + ":ativacao:" + intervalo.inicio,
            referencia: {
              origem: "sla_policy_versions",
              revisao: String(r.version_number),
              asOf: intervalo.inicio,
              precisao: "ms",
              fusoDeclarado: timezone,
            },
            conteudo: {
              versao,
              numero: r.version_number,
              estado: "ativada",
              criadaEm,
              ativadaEm: intervalo.inicio,
              vigenciaDesde: inicio.valor,
              corteAplicacao: intervalo.cutoverAt,
              limite:
                intervalo.fim === null
                  ? { tipo: "confirmadaAte", instante: corte.asOf }
                  : { tipo: "fim", instante: intervalo.fim },
            },
          },
        });
      }
      continue;
    }

    const ativadaEm = ms(r.activated_at);
    const corteAplicacao = ms(r.cutover_at);
    if (ativadaEm === null || corteAplicacao === null || !r.effective_from) continue;
    const civil = dataCivil(r.effective_from);
    if (!civil) continue;
    const inicio = converterHorarioCivil({ ...civil, hora: 0, minuto: 0 }, timezone);
    if (!inicio.ok) continue;
    fallback.push({
      versao,
      numero: r.version_number,
      timezone,
      ativacao: {
        identidade: "sla_policy_versions:" + versao,
        referencia: {
          origem: "sla_policy_versions",
          revisao: String(r.version_number),
          asOf: ativadaEm,
          precisao: "ms",
          fusoDeclarado: timezone,
        },
        conteudo: {
          versao,
          numero: r.version_number,
          estado: "ativada",
          criadaEm,
          ativadaEm,
          vigenciaDesde: inicio.valor,
          corteAplicacao,
          limite: null,
        },
      },
    });
  }
  fallback.sort((a, b) => a.ativacao.conteudo.ativadaEm - b.ativacao.conteudo.ativadaEm);
  const comLimite = fallback.map((x, i) => {
    const seguinte = fallback[i + 1];
    const limite =
      seguinte !== undefined && seguinte.ativacao.conteudo.ativadaEm > x.ativacao.conteudo.ativadaEm
        ? ({ tipo: "fim", instante: seguinte.ativacao.conteudo.ativadaEm } as const)
        : ({ tipo: "confirmadaAte", instante: corte.asOf } as const);
    return { ...x, ativacao: { ...x.ativacao, conteudo: { ...x.ativacao.conteudo, limite } } };
  });
  return [...historicos, ...comLimite].sort(
    (a, b) =>
      a.ativacao.conteudo.ativadaEm - b.ativacao.conteudo.ativadaEm ||
      a.versao.localeCompare(b.versao),
  );
}

function primeiraAplicavel(
  ativacoes: readonly AtivacaoDaPolitica[],
  t: number,
): AtivacaoDaPolitica | undefined {
  return ativacoes.find((a) => situacaoAtivacao(a.ativacao, t) === "aplicavel");
}

/** Grade de Status corrente. A revisão deriva do catálogo físico lido. */
export function lerGradeDeStatus(db: Knex, corte: Referencia) {
  return async (_versao: string, _corte: Referencia) => {
    const rows = (await db("statuses as s")
      .leftJoin("sla_stages as st", "st.stage_id", "s.stage_id")
      .select(
        "s.status_id",
        "s.name",
        "s.stage_id",
        "s.next_stage_id",
        "s.sla_mode",
        "s.is_terminal",
        "s.is_active",
        "st.stage_key",
      )
      .orderBy("s.status_id")) as LinhaDeStatusFisica[];
    return montarGradeDeStatus(rows, corte, _versao);
  };
}

export type LinhaDeStatusFisica = Readonly<{
  status_id: number;
  name: string;
  stage_id: number | null;
  next_stage_id: number | null;
  sla_mode: LinhaDeGradeQualificada["modo"];
  is_terminal: boolean;
  is_active: boolean;
  stage_key: string | null;
}>;

/**
 * Traduz o catálogo físico de Status na grade qualificada do motor. A revisão
 * cobre o conjunto lido; a vigência é a janela observada até o corte.
 */
export function montarGradeDeStatus(
  rows: readonly LinhaDeStatusFisica[],
  corte: Referencia,
  versao: string,
):
  | Readonly<{ identidade: string; referencia: Referencia; conteudo: Grade & { versao: string } }>
  | undefined {
  if (!rows.length) return undefined;
  const revisao = "statuses:" + rows.length + ":" + rows[rows.length - 1]!.status_id;
  const vigencia: Janela = { inicio: 0, fim: corte.asOf };
  const catalogo: GradeQualificada = {
    estado: "presente",
    grade: revisao,
    linhas: rows.map((r) => ({
      identidade: "statuses:" + r.status_id,
      referencia: corte,
      conteudo: {
        status: String(r.status_id),
        nome: r.name,
        grade: revisao,
        inicio: { instante: vigencia.inicio, incluido: true },
        fim: { instante: vigencia.fim, incluido: false },
        modoTemporal: r.sla_mode,
        etapa: r.stage_key,
        nextStageId: r.next_stage_id,
      },
    })),
  };
  const modos = rows.map((r): LinhaDeGradeQualificada => ({
    status: String(r.status_id),
    nome: r.name,
    modo: r.sla_mode,
    vigencia,
    referencia: corte,
    revisao,
    terminalidade: r.is_terminal ? "terminal" : "nao-terminal",
    pausaOperacional: false,
  }));
  return {
    identidade: "grade:" + revisao,
    referencia: corte,
    conteudo: {
      versao,
      catalogo,
      modos: { grade: modos, completudeDaGrade: "comprovada", referenciaDaGrade: revisao },
    },
  };
}

async function lerPausas(db: Knex, requestId: number): Promise<Pausa[]> {
  const pausas = await listPauses(String(requestId), db);
  return pausas.map((p) => ({
    pause_id: p.pauseId,
    request_id: p.requestId,
    started_at: p.startedAt,
    ended_at: p.endedAt,
    created_at: p.createdAt,
  }));
}

/**
 * Compõe o escopo operacional de uma solicitação real: projeção corrente,
 * ativações da Política, grade de Status, acontecimentos auditados e pausas.
 * Retorna `null` quando não há projeção representável.
 */
export async function comporSolicitacao(
  db: Knex,
  protocolo: string,
  asOf: number,
): Promise<Composicao | null> {
  if (!Number.isSafeInteger(asOf) || asOf <= 0) return null;
  const r = (await db("requests")
    .select(
      "request_id",
      "protocol",
      "status_id",
      "priority_id",
      "reopen_ref",
      "last_reopened_at",
      "created_at",
      "updated_at",
    )
    .where("protocol", protocolo)
    .first()) as
    | (LinhaDaSolicitacao & {
        request_id: number | string;
        status_id: number | null;
        priority_id: number | null;
      })
    | undefined;
  if (!r) return null;
  const requestId = Number(r.request_id);
  const criadaEm = ms(r.created_at);
  const statusCorrente = r.status_id;
  const prioridadeCorrente = r.priority_id;
  if (
    !Number.isSafeInteger(requestId) ||
    requestId <= 0 ||
    criadaEm === null ||
    criadaEm > asOf ||
    statusCorrente === null ||
    prioridadeCorrente === null
  )
    return null;
  const ultimaReabertura = ms(r.last_reopened_at);

  const ativacoes = await lerAtivacoesDaPolitica(db, {
    origem: "requests",
    revisao: String(requestId),
    asOf,
    precisao: "ms",
    fusoDeclarado: "UTC",
  });
  const ativaAgora = [...ativacoes]
    .reverse()
    .find((a) => situacaoAtivacao(a.ativacao, asOf) !== "fora");
  const fuso = ativaAgora?.timezone ?? ativacoes[0]?.timezone ?? "UTC";
  const corte: Referencia = {
    origem: "requests",
    revisao: String(requestId),
    asOf,
    precisao: "ms",
    fusoDeclarado: fuso,
  };

  const auditoria = (await construirConsultaDeAuditoria(db, {
    solicitacao: protocolo,
    corte,
    janela: { inicio: criadaEm, fim: asOf },
    instanteDaAquisicao: asOf,
  })) as unknown as LinhaDeAuditoria[];

  const mapeadas = auditoria.map((l) => ({ linha: l, registro: mapearLinhaDeAuditoria(l, asOf) }));
  const statusRows = (await db("statuses").select("status_id", "name")) as Array<{
    status_id: number;
    name: string;
  }>;
  const idPorNome = new Map(statusRows.map((s) => [s.name, s.status_id]));

  const acontecimentos: AcontecimentoDeExecucao[] = [
    {
      identidade: "requests:" + requestId + ":criacao",
      tipo: "criacao",
      instante: criadaEm,
      referencia: corte,
    },
  ];
  const transicoes: Transicao[] = [];
  const eventosDePausa: EventoOperacional[] = [];
  let coberturaComprovada = true;
  for (const { linha, registro } of mapeadas) {
    const ocorridoEm = ms(linha.occurred_at);
    if (ocorridoEm === null) {
      coberturaComprovada = false;
      continue;
    }
    const acao = linha.action_type;
    if (acao.includes("reopen")) {
      acontecimentos.push({
        identidade: "audit:" + linha.audit_id,
        tipo: "reabertura",
        instante: ocorridoEm,
        referencia: corte,
        motivo: "audit_history",
        referenciaDeReabertura: r.reopen_ref ?? "audit:" + linha.audit_id,
      });
      continue;
    }
    if (!registro) continue; // ações administrativas não mudam a identidade da execução
    const novo = registro.statusNovo;
    const anterior = registro.statusAnterior;
    const destino = novo === undefined ? undefined : idPorNome.get(novo);
    const origem = anterior === undefined ? undefined : idPorNome.get(anterior);
    const transicao = destino !== undefined && origem !== undefined ? String(destino) : undefined;
    if (
      destino === undefined ||
      origem === undefined ||
      transicao === undefined ||
      anterior === undefined ||
      novo === undefined
    ) {
      coberturaComprovada = false;
      continue;
    }
    transicoes.push({
      fato: "audit:" + linha.audit_id,
      ocorridoEm,
      registradoEm: ocorridoEm,
      disponivelEm: asOf,
      anterior,
      novo,
      origem: String(origem),
      destino: String(destino),
    });
    if (transicao === "16" || transicao === "17") {
      acontecimentos.push({
        identidade: "audit:" + linha.audit_id,
        tipo: transicao === "17" ? "cancelamento" : "encerramento",
        instante: ocorridoEm,
        referencia: corte,
      });
    }
  }
  transicoes.sort((a, b) => a.ocorridoEm - b.ocorridoEm || (a.fato < b.fato ? -1 : 1));

  const pausas = (await lerPausas(db, requestId)).filter((p) => {
    const criada = ms(p.created_at);
    return criada !== null && criada <= asOf;
  });
  const pausasNoCorte = pausas.filter((p) => {
    const inicio = ms(p.started_at);
    return inicio !== null && inicio <= asOf;
  });

  const statusInicial =
    transicoes[0]?.origem ?? (statusCorrente !== null ? String(statusCorrente) : "1");
  const ultimoDestino = transicoes.at(-1)?.destino;
  const destinoNoInstante =
    ultimoDestino === undefined
      ? statusInicial === String(statusCorrente)
      : ultimoDestino === String(statusCorrente);

  const identidade = {
    solicitacao: protocolo,
    corte,
    acontecimentos,
    ...(r.reopen_ref === null ? {} : { referenciaDeReabertura: r.reopen_ref }),
    ...(ultimaReabertura === null ? {} : { ultimaReabertura }),
    coberturaDeAcontecimentos: coberturaComprovada
      ? ("comprovada" as const)
      : ("nao-demonstrada" as const),
  };
  const derivada = derivarIdentidadeDeExecucao(identidade);
  if (!derivada.ok) return null;
  if (derivada.valor.conhecimento === "divergente") return null;
  const execucoes = derivada.valor.execucoes;
  const execucao = [...execucoes].reverse().find((x) => x.estado === "aberta") ?? execucoes.at(-1);
  if (!execucao) return null;
  const janela: Janela = { inicio: execucao.inicio, fim: execucao.fim ?? asOf };

  const ativacaoNaCriacao = primeiraAplicavel(ativacoes, criadaEm);
  // Sem ativação aplicável na criação a avaliação é legitimamente indeterminada;
  // ainda assim há uma versão observável para compor a grade e a configuração.
  const ativacaoDeTrabalho = ativacaoNaCriacao ?? ativaAgora ?? ativacoes.at(-1);
  if (!ativacaoDeTrabalho) return null;
  const versao = ativacaoDeTrabalho.versao;

  const lerGrade = lerGradeDeStatus(db, corte);
  const gradeFato = await lerGrade(versao, corte);
  if (!gradeFato) return null;

  const metas = (await db("sla_targets")
    .select("stage_key", "context", "priority_id")
    .where("policy_version_id", Number(versao))) as Array<{
    stage_key: string;
    context: string | null;
    priority_id: number;
  }>;
  const etapaCorrente = gradeFato.conteudo.catalogo.linhas.find(
    (l) => l.conteudo.status === String(statusCorrente),
  )?.conteudo.etapa;
  const contexts = new Set(
    gradeFato.conteudo.catalogo.linhas
      .filter((l) => l.conteudo.etapa === etapaCorrente)
      .map((l) =>
        l.conteudo.nextStageId === 2 ? "triage" : l.conteudo.nextStageId === 3 ? "mapping" : null,
      ),
  );
  const prioridades = [1, 2, 3, 4].filter((p) => p === prioridadeCorrente);
  const temMetas =
    etapaCorrente !== null &&
    [...contexts].every((c) =>
      prioridades.every((p) =>
        metas.some(
          (m) =>
            m.stage_key === etapaCorrente &&
            (m.context === null ? c === null : m.context === "assignment_" + c) &&
            m.priority_id === p,
        ),
      ),
    );

  const revisao = hash([
    requestId,
    r.updated_at === null ? null : ms(r.updated_at),
    statusCorrente,
    prioridadeCorrente,
    r.reopen_ref,
    ultimaReabertura,
    pausas.map((p) => [p.pause_id, ms(p.started_at), ms(p.ended_at), ms(p.created_at)]),
    ativacoes.map((a) => [a.versao, a.ativacao.conteudo.ativadaEm]),
  ]);

  return {
    requestId,
    protocolo,
    corte,
    criadaEm,
    statusCorrente,
    prioridadeCorrente,
    ultimaReabertura,
    referenciaDeReabertura: r.reopen_ref,
    lifecycle: r,
    ativacoes,
    ativacaoNaCriacao,
    ativacaoDeTrabalho,
    ativaAgora,
    grade: { fato: gradeFato },
    acontecimentos,
    eventosDePausa,
    transicoes,
    pausas: pausasNoCorte.map((p) => {
      const fim = ms(p.ended_at);
      const aberta = fim === null || fim > asOf;
      return {
        id: p.pause_id,
        pertenca: {
          solicitacao: protocolo,
          ciclo: execucao.ciclo,
          execucao: execucao.execucao,
          evidencia: ["sla_pauses:" + p.pause_id, "requests:" + requestId],
        },
        conhecidaAte: asOf,
        aberta,
      };
    }),
    statusInicial,
    destinoNoInstante,
    ciclo: execucao.ciclo,
    execucao: execucao.execucao,
    janela,
    revisao,
    coberturaComprovada,
    completudeDasMetas: temMetas ? "comprovada" : "nao-demonstrada",
  };
}

function eventosDaPausa(db: Knex, c: Composicao): Promise<EventoOperacional[]> {
  return lerPausas(db, c.requestId).then((rows) =>
    rows.flatMap((p) => {
      const inicio = ms(p.started_at);
      const fim = ms(p.ended_at);
      const criada = ms(p.created_at);
      if (inicio === null || criada === null || inicio > c.corte.asOf) return [];
      const eventos: EventoOperacional[] = [
        {
          identidade: "sla_pauses:" + p.pause_id + ":pausa",
          solicitacao: c.protocolo,
          ciclo: c.ciclo,
          execucao: c.execucao,
          instante: inicio,
          disponivelEm: criada,
          tipo: "pausa",
        },
      ];
      if (fim !== null && fim <= c.corte.asOf)
        eventos.push({
          identidade: "sla_pauses:" + p.pause_id + ":retomada",
          solicitacao: c.protocolo,
          ciclo: c.ciclo,
          execucao: c.execucao,
          instante: fim,
          disponivelEm: Math.max(fim, criada),
          tipo: "status",
        });
      return eventos;
    }),
  );
}

/**
 * Fonte leve de elegibilidade. Só atesta a solicitação quando o mesmo snapshot
 * prova o estado físico, o ciclo/execução corrente, a Política e a grade.
 */
export const atestarOperacao: EvidenceSource = async (trx, requests, now) => {
  const saida: Attestation[] = [];
  for (const state of requests) {
    const c = await comporSolicitacao(trx, state.protocol, now);
    if (!c) continue;
    if (
      c.requestId !== state.requestId ||
      c.criadaEm !== state.createdAt ||
      c.statusCorrente !== state.status ||
      c.prioridadeCorrente !== state.priority ||
      c.ultimaReabertura !== state.reopenedAt ||
      c.referenciaDeReabertura !== state.reopenRef
    )
      continue;
    if (!c.destinoNoInstante || !c.coberturaComprovada) continue;
    const politica = c.ativacaoNaCriacao ?? c.ativacaoDeTrabalho;
    const eventos = await eventosDaPausa(trx, c);
    saida.push({
      state,
      asOf: now,
      cycle: c.ciclo,
      execution: c.execucao,
      policyVersion: Number(politica.versao),
      technology: "audit_history+requests",
      calendar: "sla_calendars:" + politica.versao,
      revision: c.revisao,
      validUntil: now + 60 * 60_000,
      conditions: [
        "aberta",
        "status:" + c.statusCorrente,
        "prioridade:" + c.prioridadeCorrente,
        "politica:" + politica.versao,
      ],
      eligibility: "elegivel",
      shifts: [],
      events: eventos,
      priority: c.prioridadeCorrente,
      globalImpact: false,
    });
  }
  return saida;
};

/** Prepara a entrada operacional completa para o lease revalidado. */
export async function prepararOperacao(
  db: Knex,
  lease: Readonly<{ solicitacao: string; corte: number; requestId: number }>,
): Promise<EntradaOperacional> {
  const asOf = lease.corte;
  const c = await comporSolicitacao(db, lease.solicitacao, asOf);
  if (!c) throw new Error("Evidência operacional não representável");
  const ativacao = c.ativacaoNaCriacao ?? c.ativacaoDeTrabalho;
  const criacaoEvento = c.acontecimentos.find((a) => a.tipo === "criacao");
  if (!criacaoEvento) throw new Error("Criação sem acontecimento");
  const prioridadeEvento = [...c.acontecimentos]
    .reverse()
    .find((a) => ["criacao", "prioridade", "reabertura"].includes(a.tipo) && a.instante <= asOf);
  if (!prioridadeEvento) throw new Error("Prioridade sem acontecimento");
  const reaberturaEvento = [...c.acontecimentos]
    .reverse()
    .find((a) => a.tipo === "reabertura" && a.instante <= asOf);
  const ativacaoReabertura = reaberturaEvento
    ? (primeiraAplicavel(c.ativacoes, reaberturaEvento.instante) ?? c.ativacaoDeTrabalho)
    : undefined;

  const precedencias = c.transicoes.slice(0, -1).map((t, i) => {
    const seguinte = c.transicoes[i + 1]!;
    return {
      antes: t.fato,
      depois: seguinte.fato,
      evidencia: "audit_history:ordem",
      referencia: { ...c.corte, asOf: seguinte.disponivelEm },
    };
  });

  const entrada: EntradaOperacional = {
    solicitacao: c.protocolo,
    corte: c.corte,
    instanteDaAquisicao: asOf,
    projetarAte: asOf + 60 * 60_000,
    configuracao: {
      lerGrade: lerGradeDeStatus(db, c.corte),
      ...(reaberturaEvento && ativacaoReabertura
        ? {
            reabertura: {
              identidade: reaberturaEvento.identidade,
              referencia: c.corte,
              conteudo: {
                solicitacao: c.protocolo,
                ciclo: c.ciclo,
                evento: reaberturaEvento.identidade,
                instante: reaberturaEvento.instante,
                ativacao: ativacaoReabertura.ativacao,
              },
            },
          }
        : {}),
      criacao: {
        criacao: {
          identidade: criacaoEvento.identidade,
          referencia: c.corte,
          conteudo: {
            natureza: "ordinaria",
            solicitacao: c.protocolo,
            instante: c.criadaEm,
          },
        },
        historico: {
          estado: "presente",
          versoes: c.ativacoes.map((a) => a.ativacao),
          atestados: [
            {
              identidade: "audit_history:integral:" + c.requestId,
              referencia: c.corte,
              conteudo: {
                solicitacao: c.protocolo,
                criacao: criacaoEvento.identidade,
                instante: c.criadaEm,
                abrangencia: "integral",
              },
            },
          ],
        },
      },
    },
    provas: {
      identidade: "operacional:" + c.protocolo + ":" + asOf,
      referencia: c.corte,
      conteudo: {
        solicitacao: c.protocolo,
        ciclo: c.ciclo,
        execucao: c.execucao,
        versao: ativacao.versao,
        identidade: {
          acontecimentos: [...c.acontecimentos].filter((a) => a.instante <= asOf),
          coberturaDeAcontecimentos: c.coberturaComprovada ? "comprovada" : "nao-demonstrada",
        },
        statusInicial: c.statusInicial,
        destinoNoInstante: c.destinoNoInstante,
        auditoria: {
          referencia: c.corte,
          evidencia: "audit_history",
          conhecida: [c.janela],
          completa: c.coberturaComprovada ? [c.janela] : [],
        },
        registros: c.transicoes
          .filter((t) => t.ocorridoEm >= c.janela.inicio && t.ocorridoEm < c.janela.fim)
          .map((t) => ({
            fato: t.fato,
            ocorridoEm: t.ocorridoEm,
            registradoEm: t.registradoEm,
            disponivelEm: t.disponivelEm,
            anterior: t.anterior,
            novo: t.novo,
            origem: t.origem,
            destino: t.destino,
          })),
        precedencias,
        coberturaDeSuspensoes: [c.janela],
        pausas: c.pausas.map((p) => ({
          id: p.id,
          pertenca: p.pertenca,
          conhecidaAte: p.conhecidaAte,
        })),
        prioridade: { id: c.prioridadeCorrente, evento: prioridadeEvento.identidade },
        completudeDasMetas: c.completudeDasMetas,
        coberturaDeSubstitutos: "comprovada",
        produtores: {
          id: GRUPO_DE_PRODUCAO,
          grupo: "sla",
          procedencia: "requests+audit_history+sla_pauses+sla_policy_versions",
          evidencias: [
            "requests:" + c.requestId,
            "audit_history",
            "sla_pauses",
            "sla_policy_versions:" + ativacao.versao,
          ],
        },
        compatibilidade: {
          autoridade: AUTORIDADE,
          solicitacao: true,
          ciclo: true,
          politica: true,
          versao: true,
          prioridade: true,
          unidade: true,
          calendario: true,
          duracao: true,
          corte: true,
          proveniencia: true,
        },
      },
    },
  };
  return entrada;
}

export type { Composicao };
export type ProducaoDeEvidencia = {
  atestar: EvidenceSource;
  preparar: (
    lease: Readonly<{ solicitacao: string; corte: number; requestId: number }>,
  ) => Promise<EntradaOperacional>;
};

export function producaoOperacional(db: Knex): ProducaoDeEvidencia {
  return {
    atestar: atestarOperacao,
    preparar: (lease) => prepararOperacao(db, lease),
  };
}
