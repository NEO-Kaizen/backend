import type { Knex } from "knex";
import {
  loadVersionSnapshotForEvaluation,
  type SlaPolicySnapshotForEvaluation,
  type SlaStagePolicyRow,
  type SlaVersionRow,
} from "./sla.repository.ts";
import {
  instante,
  referencia,
  type Conhecimento,
  type Fato,
  type Operacao,
  type Referencia,
} from "./engine/contracts/foundation.ts";
import type { CalendarioQualificado } from "./engine/contracts/calendar.ts";
import {
  entradaValida,
  type AtivacaoQualificada,
  type EntradaVinculo,
} from "./engine/contracts/policyBinding.ts";
import type { EntradaIdentidade } from "./engine/contracts/executionIdentity.ts";
import type { GradeQualificada } from "./engine/contracts/statusMetadata.ts";
import type { EntradaModo } from "./engine/contracts/statusModeConsumption.ts";
import type { LimitesDaManual, MetaCandidata } from "./engine/contracts/targetResolution.ts";
import { derivarIdentidadeDeExecucao } from "./engine/domain/deriveExecutionIdentity.ts";
import { resolverVinculo } from "./engine/domain/resolvePolicyBinding.ts";
import { converterHorarioCivil } from "./engine/domain/usefulTime.ts";

type ProvaReabertura = Fato<
  Readonly<{
    solicitacao: string;
    ciclo: string;
    evento: string;
    instante: number;
    ativacao: AtivacaoQualificada;
  }>
>;
type Grade = Readonly<{
  catalogo: Extract<GradeQualificada, { estado: "presente" }>;
  modos: Pick<EntradaModo, "grade" | "completudeDaGrade" | "referenciaDaGrade">;
}>;
export type EntradaConfiguracao = Readonly<{
  identidade: EntradaIdentidade;
  execucao: string;
  instanteDaAquisicao: number;
  criacao?: Pick<EntradaVinculo, "criacao" | "historico">;
  reabertura?: ProvaReabertura;
  territorio?: Fato<{ solicitacao: string; ciclo: string; estado: string; municipio: string }>;
  // A grade histórica não está em statuses. A fonte responde pela revisão aplicável.
  lerGrade?: (
    versao: string,
    corte: Referencia,
  ) => Promise<Fato<Grade & { versao: string }> | undefined>;
}>;

function falta(motivo: string): Conhecimento<never> {
  return { estado: "insuficiente", lacunas: [motivo] };
}
function conflito(a: string, b: string): Conhecimento<never> {
  return { estado: "divergente", evidencias: [a, b] };
}
function ausente(fonte: string): Conhecimento<never> {
  return { estado: "ausente", fonte };
}

type Vinculo = Readonly<{
  ciclo: string;
  evento: string;
  inicio: number;
  ativacao: AtivacaoQualificada;
  prova: string;
}>;
function vincular(e: EntradaConfiguracao): Operacao<Conhecimento<Vinculo>> {
  const r = derivarIdentidadeDeExecucao(e.identidade);
  if (!r.ok) return r;
  const { solicitacao, corte } = e.identidade;
  const exec = r.valor.execucoes.find((x) => x.execucao === e.execucao);
  if (r.valor.conhecimento === "divergente")
    return { ok: true, valor: conflito(solicitacao, e.execucao) };
  if (!exec || r.valor.conhecimento !== "determinado")
    return { ok: true, valor: falta("execução sem origem comprovada") };
  const ciclo = exec.ciclo;
  const primeira = r.valor.execucoes.find((x) => x.ciclo === ciclo);
  const evento = e.identidade.acontecimentos.find(
    (a) => a.identidade === primeira?.proveniencia[0],
  );
  if (!evento) return { ok: true, valor: falta("abertura do ciclo") };
  const base = { ciclo, evento: evento.identidade, inicio: evento.instante };
  if (evento.tipo === "criacao") {
    if (!e.criacao) return { ok: true, valor: falta("histórico da criação") };
    const v = resolverVinculo({
      criacao: e.criacao.criacao,
      historico: e.criacao.historico,
      solicitacao,
      corte,
    });
    if (!v.ok) return v;
    const k = v.valor.conhecimento;
    if (k.estado === "parcial") return { ok: true, valor: falta("vínculo parcial") };
    if (k.estado !== "determinado") return { ok: true, valor: k };
    const { criacao, ativacoes } = k.valor;
    if (criacao.identidade !== base.evento || criacao.conteudo.instante !== base.inicio)
      return { ok: true, valor: conflito(criacao.identidade, ciclo) };
    const ativacao = ativacoes[0];
    if (!ativacao) return { ok: true, valor: falta("ativação") };
    return {
      ok: true,
      valor: { estado: "determinado", valor: { ...base, ativacao, prova: criacao.identidade } },
    };
  }
  // FND-004 só decide criação ordinária. Reabertura exige atestado próprio do ciclo.
  const p = e.reabertura;
  if (
    evento.tipo !== "reabertura" ||
    !p ||
    !referencia(p.referencia) ||
    p.referencia.asOf > corte.asOf ||
    p.referencia.asOf < base.inicio ||
    typeof p.identidade !== "string" ||
    !p.identidade.trim() ||
    !p.conteudo
  )
    return { ok: true, valor: falta("vínculo de reabertura") };
  const x = p.conteudo;
  if (
    x.ciclo !== ciclo ||
    x.solicitacao !== solicitacao ||
    x.evento !== base.evento ||
    x.instante !== base.inicio
  )
    return { ok: true, valor: conflito(p.identidade, ciclo) };
  const { ativacao } = x;
  // Validar o contrato da evidência não atribui à reabertura a natureza de criação ordinária.
  if (
    !entradaValida({
      solicitacao,
      corte,
      criacao: {
        identidade: evento.identidade,
        referencia: evento.referencia,
        conteudo: { solicitacao, instante: evento.instante, natureza: "reabertura" },
      },
      historico: { estado: "presente", versoes: [ativacao], atestados: [] },
    }) ||
    ativacao.conteudo.estado !== "ativada"
  )
    return { ok: false, motivo: "evidência de reabertura inválida" };
  if (
    ativacao.referencia.asOf > p.referencia.asOf ||
    ativacao.referencia.asOf < ativacao.conteudo.ativadaEm
  )
    return { ok: true, valor: falta("ativação indisponível") };
  const l = ativacao.conteudo.limite;
  if (
    !l ||
    !instante(l.instante) ||
    l.instante < base.inicio ||
    (l.tipo === "fim" && l.instante === base.inicio)
  )
    return { ok: true, valor: falta("vigência na reabertura") };
  return {
    ok: true,
    valor: { estado: "determinado", valor: { ...base, ativacao, prova: p.identidade } },
  };
}

function calendario(
  b: SlaPolicySnapshotForEvaluation,
  v: Vinculo,
  ref: Referencia,
): Conhecimento<CalendarioQualificado> {
  if (!b.intervals.length) return falta("jornada não demonstrada");
  const grade = [];
  for (const h of b.intervals) {
    if (![h.start_time, h.end_time].every((t) => /^([01]\d|2[0-3]):[0-5]\d:00$/.test(t)))
      return falta("precisão da jornada");
    grade.push({
      diaDaSemana: h.weekday,
      inicio: h.start_time.slice(0, 5),
      fim: h.end_time.slice(0, 5),
    });
  }
  const feriados = [];
  for (const f of b.holidays) {
    const criacao = new Date(f.created_at).getTime();
    if (!Number.isSafeInteger(criacao) || criacao > v.ativacao.conteudo.ativadaEm)
      return falta("feriado sem prova na ativação");
    if (f.scope === "national" && f.scope_value !== null)
      return falta("escopo nacional inconsistente");
    // A RF10 aplica o calendário globalmente; o escopo do feriado é
    // classificatório e não exclui a data da jornada efetiva.
    feriados.push({
      identidade: "sla_holidays:" + f.holiday_id,
      data: f.holiday_date,
      referencia: { ...ref, origem: "sla_holidays", revisao: String(f.holiday_id) },
    });
  }
  const versao = String(b.version.policy_version_id);
  return {
    estado: "determinado",
    valor: {
      identidade: "sla_calendars:" + versao,
      versao,
      timezone: ref.fusoDeclarado,
      grade,
      feriados,
    },
  };
}

async function gradeTemporal(
  e: EntradaConfiguracao,
  versao: string,
): Promise<Conhecimento<Fato<Grade>>> {
  const corte = e.identidade.corte;
  if (!e.lerGrade) return falta("fonte histórica de status não demonstrada");
  const g = await e.lerGrade(versao, corte);
  if (!g) return ausente("grade temporal");
  if (!referencia(g.referencia) || g.referencia.asOf > corte.asOf)
    return falta("grade indisponível no corte");
  const { catalogo, modos } = g.conteudo;
  if (!g.identidade.trim() || !catalogo.grade.trim()) return falta("revisão sem identidade");
  if (g.conteudo.versao !== versao || catalogo.grade !== modos.referenciaDaGrade)
    return conflito(g.identidade, versao);
  if (modos.completudeDaGrade !== "comprovada" || !catalogo.linhas.length || !modos.grade.length)
    return falta("grade incompleta");
  if (
    catalogo.linhas.some((l) => l.conteudo.grade !== catalogo.grade) ||
    modos.grade.some((l) => l.revisao !== catalogo.grade)
  )
    return conflito(g.identidade, catalogo.grade);
  if (
    [...catalogo.linhas, ...modos.grade].some(
      (l) => !referencia(l.referencia) || l.referencia.asOf > corte.asOf,
    )
  )
    return falta("linha indisponível");
  return { estado: "determinado", valor: g };
}

// "Determinado" no nível externo qualifica o vínculo e o cabeçalho.
// Grade, calendário e metas têm estados independentes e exigem verificação própria.
type Configuracao = Readonly<{
  vinculo: Vinculo;
  referencia: Referencia;
  versao: string;
  estadoNaAquisicao: SlaVersionRow["state"];
  etapas: readonly SlaStagePolicyRow[];
  metas: Conhecimento<readonly MetaCandidata[]>;
  limitesDaManual: LimitesDaManual;
  coberturaDeSubstitutos: "nao-demonstrada";
  calendario: Conhecimento<CalendarioQualificado>;
  grade: Conhecimento<Fato<Grade>>;
}>;
export type ResultadoConfiguracao = Readonly<{
  entrada: EntradaConfiguracao;
  conhecimento: Conhecimento<Configuracao>;
}>;
export async function adquirirConfiguracao(
  db: Knex,
  e: EntradaConfiguracao,
): Promise<Operacao<ResultadoConfiguracao>> {
  if (
    !e ||
    !instante(e.instanteDaAquisicao) ||
    !referencia(e.identidade?.corte) ||
    e.instanteDaAquisicao < e.identidade.corte.asOf
  )
    return { ok: false, motivo: "corte de aquisição inválido" };
  const saida = (conhecimento: Conhecimento<Configuracao>): Operacao<ResultadoConfiguracao> => ({
    ok: true,
    valor: { entrada: e, conhecimento },
  });
  const r = vincular(e);
  if (!r.ok) return r;
  if (r.valor.estado !== "determinado")
    return saida(r.valor.estado === "parcial" ? falta("vínculo parcial") : r.valor);
  const v = r.valor.valor;
  const a = v.ativacao.conteudo;
  const versao = a.versao;
  const numeroVersao = Number(versao);
  if (!Number.isSafeInteger(numeroVersao) || numeroVersao <= 0 || String(numeroVersao) !== versao)
    return saida(falta("identidade física da versão"));
  let b: SlaPolicySnapshotForEvaluation | undefined;
  try {
    b = await loadVersionSnapshotForEvaluation(db, numeroVersao);
  } catch {
    return { ok: false, motivo: "falha de leitura da configuração" };
  }
  if (!b) return saida(ausente("sla_policy_versions:" + versao));
  const versaoFisica = b.version;
  // Guarda de compatibilidade do avaliador: campos temporais ausentes não
  // podem ser interpretados como ausência de política.
  if (
    !Number.isSafeInteger(versaoFisica.policy_version_id) ||
    !Number.isSafeInteger(versaoFisica.version_number) ||
    typeof versaoFisica.state !== "string" ||
    !versaoFisica.created_at ||
    !versaoFisica.activated_at ||
    !versaoFisica.cutover_at ||
    typeof versaoFisica.effective_from !== "string"
  )
    return { ok: false, motivo: "formato de configuração inválido" };
  if (versaoFisica.state === "draft") return saida(falta("ativação não comprovada"));
  const ativadaFisica = new Date(versaoFisica.activated_at).getTime();
  const corteFisico = new Date(versaoFisica.cutover_at).getTime();
  const mesmaAtivacao = ativadaFisica === a.ativadaEm && corteFisico === a.corteAplicacao;
  // A linha guarda a ativação mais recente; uma ativação histórica recuperada
  // da auditoria tem ambos os instantes anteriores. Um único campo divergente
  // é inconsistência, não histórico.
  const outraAtivacao =
    v.ativacao.referencia.origem === "audit_history" &&
    ativadaFisica !== a.ativadaEm &&
    corteFisico !== a.corteAplicacao;
  if (
    versaoFisica.policy_version_id !== numeroVersao ||
    versaoFisica.version_number !== a.numero ||
    new Date(versaoFisica.created_at).getTime() !== a.criadaEm ||
    (!mesmaAtivacao && !outraAtivacao)
  )
    return saida(conflito(v.ativacao.identidade, "sla_policy_versions:" + versao));
  const timezone = b.calendar?.timezone ?? null;
  if (timezone === null) return saida(ausente("sla_calendars:" + versao));
  if (!timezone.trim()) return saida(falta("fuso do calendário ausente"));
  const data = versaoFisica.effective_from;
  const inicio = converterHorarioCivil(
    {
      ano: Number(data.slice(0, 4)),
      mes: Number(data.slice(5, 7)),
      dia: Number(data.slice(8)),
      hora: 0,
      minuto: 0,
    },
    timezone,
  );
  if (!inicio.ok) return saida(falta(inicio.motivo));
  // Em ativação histórica, a data efetiva vem do evento de auditoria e pode
  // diferir do ponteiro mais recente da linha.
  if (!outraAtivacao && inicio.valor !== a.vigenciaDesde)
    return saida(conflito(v.ativacao.identidade, "effective_from"));
  if (Math.max(a.ativadaEm, a.vigenciaDesde, a.corteAplicacao) >= v.inicio)
    return saida(falta("vigência não demonstrada na abertura"));
  const ref: Referencia = {
    origem: "sla_policy_versions:" + versao,
    revisao: String(a.numero),
    asOf: v.ativacao.referencia.asOf,
    precisao: "ms",
    fusoDeclarado: timezone,
  };
  const metas = b.targets.map((m): MetaCandidata => {
    const habilitada = b.stages.find((x) => x.stage_key === m.stage_key)?.sla_enabled;
    return {
      identidade: "sla_targets:" + m.target_id,
      versaoDaPolitica: versao,
      etapa: m.stage_key,
      ...(m.context ? { contexto: m.context.slice("assignment_".length) } : {}),
      prioridade: m.priority_id,
      minutos: m.target_minutes,
      referencia: { ...ref, origem: "sla_targets:" + m.target_id },
      aplicabilidade:
        habilitada === undefined ? "desconhecida" : habilitada ? "aplicavel" : "exterior",
    };
  });
  let grade: Conhecimento<Fato<Grade>>;
  try {
    grade = await gradeTemporal(e, versao);
  } catch {
    return { ok: false, motivo: "falha de leitura da grade" };
  }
  const d = b.development;
  return saida({
    estado: "determinado",
    valor: {
      vinculo: v,
      referencia: ref,
      versao,
      estadoNaAquisicao: versaoFisica.state,
      etapas: b.stages,
      metas: metas.length ? { estado: "determinado", valor: metas } : ausente("sla_targets"),
      limitesDaManual: d
        ? { estado: "conhecidos", minutosMin: d.min_hours * 60, minutosMax: d.max_hours * 60 }
        : { estado: "desconhecidos" },
      coberturaDeSubstitutos: "nao-demonstrada",
      calendario: calendario(b, v, ref),
      grade,
    },
  });
}
