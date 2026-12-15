import type { Knex } from "knex";
import { z } from "zod";
import {
  SLA_ASSIGNMENT_CONTEXTS,
  SLA_HOLIDAY_SCOPES,
  SLA_STAGES,
  SLA_TARGET_STAGES,
} from "../../shared/types/sla.ts";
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

const id = z.number().int().positive();
const bloco = z.object({
  policy_version_id: id,
  version_number: id,
  state: z.enum(["draft", "active", "superseded"]),
  created_at: z.date(),
  activated_at: z.date().nullable(),
  effective_from: z.string().nullable(),
  cutover_at: z.date().nullable(),
  timezone: z.string().nullable(),
  etapas: z.array(z.object({ stage_key: z.enum(SLA_STAGES), sla_enabled: z.boolean() })),
  metas: z.array(
    z.object({
      target_id: id,
      stage_key: z.enum(SLA_TARGET_STAGES),
      context: z.enum(SLA_ASSIGNMENT_CONTEXTS).nullable(),
      priority_id: id,
      target_minutes: id,
    }),
  ),
  desenvolvimento: z.object({ min_hours: id, max_hours: id, default_hours: id }).nullable(),
  horarios: z.array(
    z.object({ interval_id: id, weekday: id.max(7), start_time: z.string(), end_time: z.string() }),
  ),
  feriados: z.array(
    z.object({
      holiday_id: id,
      holiday_date: z.string(),
      scope: z.enum(SLA_HOLIDAY_SCOPES),
      scope_value: z.string().nullable(),
      created_at: z.iso.datetime({ offset: true }),
    }),
  ),
});
type Bloco = z.infer<typeof bloco>;

// Um snapshot MVCC. Agregações independentes evitam o produto entre metas, horários e feriados.
async function lerBloco(db: Knex, versao: number): Promise<unknown> {
  const resultado = await db.raw(
    `
 SELECT v.policy_version_id,v.version_number,v.state,v.created_at,v.activated_at,
 to_char(v.effective_from,'YYYY-MM-DD') AS effective_from,v.cutover_at,c.timezone,
 ARRAY(SELECT to_jsonb(e) FROM sla_stage_policies e WHERE e.policy_version_id=v.policy_version_id ORDER BY stage_key) etapas,
 ARRAY(SELECT to_jsonb(m) FROM sla_targets m WHERE m.policy_version_id=v.policy_version_id ORDER BY target_id) metas,
 (SELECT to_jsonb(d) FROM sla_development_params d WHERE d.policy_version_id=v.policy_version_id) desenvolvimento,
 ARRAY(SELECT to_jsonb(i) FROM sla_calendar_intervals i WHERE i.calendar_version_id=c.policy_version_id ORDER BY weekday,start_time) horarios,
 ARRAY(SELECT jsonb_build_object('holiday_id', f.holiday_id, 'holiday_date', f.holiday_date,
        'scope', f.scope, 'scope_value', f.scope_value, 'created_at', f.created_at)
       FROM sla_holidays f WHERE f.calendar_version_id=c.policy_version_id ORDER BY holiday_id) feriados
 FROM sla_policy_versions v LEFT JOIN sla_calendars c ON c.policy_version_id=v.policy_version_id
 WHERE v.policy_version_id=?`,
    [versao],
  );
  return resultado.rows[0];
}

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
  b: Bloco,
  e: EntradaConfiguracao,
  v: Vinculo,
  ref: Referencia,
): Conhecimento<CalendarioQualificado> {
  if (!b.horarios.length) return falta("jornada não demonstrada");
  const grade = [];
  for (const h of b.horarios) {
    if (![h.start_time, h.end_time].every((t) => /^([01]\d|2[0-3]):[0-5]\d:00$/.test(t)))
      return falta("precisão da jornada");
    grade.push({
      diaDaSemana: h.weekday,
      inicio: h.start_time.slice(0, 5),
      fim: h.end_time.slice(0, 5),
    });
  }
  const feriados = [];
  for (const f of b.feriados) {
    const criacao = Date.parse(f.created_at);
    if (criacao > v.ativacao.conteudo.ativadaEm) return falta("feriado sem prova na ativação");
    if (f.scope === "national" && f.scope_value !== null)
      return falta("escopo nacional inconsistente");
    if (f.scope !== "national") {
      const t = e.territorio;
      if (
        !t ||
        !referencia(t.referencia) ||
        t.referencia.asOf > e.identidade.corte.asOf ||
        !t.identidade.trim() ||
        !f.scope_value?.trim()
      )
        return falta("território não demonstrado");
      if (t.conteudo.ciclo !== v.ciclo || t.conteudo.solicitacao !== e.identidade.solicitacao)
        return conflito(t.identidade, v.ciclo);
      const local = f.scope === "state" ? t.conteudo.estado : t.conteudo.municipio;
      if (!local?.trim()) return falta("território incompleto");
      if (local !== f.scope_value) continue;
    }
    feriados.push({
      identidade: "sla_holidays:" + f.holiday_id,
      data: f.holiday_date,
      referencia: { ...ref, origem: "sla_holidays", revisao: String(f.holiday_id) },
    });
  }
  const versao = String(b.policy_version_id);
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
  estadoNaAquisicao: Bloco["state"];
  intervalosDeOrigem: readonly number[];
  etapas: readonly Bloco["etapas"][number][];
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
  if (!id.safeParse(Number(versao)).success || String(Number(versao)) !== versao)
    return saida(falta("identidade física da versão"));
  let linha: unknown;
  try {
    linha = await lerBloco(db, Number(versao));
  } catch {
    return { ok: false, motivo: "falha de leitura da configuração" };
  }
  if (linha === undefined) return saida(ausente("sla_policy_versions:" + versao));
  const parse = bloco.safeParse(linha);
  if (!parse.success) return { ok: false, motivo: "formato de configuração inválido" };
  const b = parse.data;
  if (!b.activated_at || !b.cutover_at || !b.effective_from || b.state === "draft")
    return saida(falta("ativação não comprovada"));
  if (
    b.policy_version_id !== Number(versao) ||
    b.version_number !== a.numero ||
    b.created_at.getTime() !== a.criadaEm ||
    b.activated_at.getTime() !== a.ativadaEm ||
    b.cutover_at.getTime() !== a.corteAplicacao
  )
    return saida(conflito(v.ativacao.identidade, "sla_policy_versions:" + versao));
  if (b.timezone === null) return saida(ausente("sla_calendars:" + versao));
  if (!b.timezone.trim()) return saida(falta("fuso do calendário ausente"));
  const data = b.effective_from;
  const inicio = converterHorarioCivil(
    {
      ano: Number(data.slice(0, 4)),
      mes: Number(data.slice(5, 7)),
      dia: Number(data.slice(8)),
      hora: 0,
      minuto: 0,
    },
    b.timezone,
  );
  if (!inicio.ok) return saida(falta(inicio.motivo));
  if (inicio.valor !== a.vigenciaDesde)
    return saida(conflito(v.ativacao.identidade, "effective_from"));
  if (Math.max(a.ativadaEm, a.vigenciaDesde, a.corteAplicacao) >= v.inicio)
    return saida(falta("vigência não demonstrada na abertura"));
  const ref: Referencia = {
    origem: "sla_policy_versions:" + versao,
    revisao: String(a.numero),
    asOf: v.ativacao.referencia.asOf,
    precisao: "ms",
    fusoDeclarado: b.timezone,
  };
  const metas = b.metas.map((m): MetaCandidata => {
    const habilitada = b.etapas.find((x) => x.stage_key === m.stage_key)?.sla_enabled;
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
  const d = b.desenvolvimento;
  return saida({
    estado: "determinado",
    valor: {
      vinculo: v,
      referencia: ref,
      versao,
      estadoNaAquisicao: b.state,
      etapas: b.etapas,
      intervalosDeOrigem: b.horarios.map((h) => h.interval_id),
      metas: metas.length ? { estado: "determinado", valor: metas } : ausente("sla_targets"),
      limitesDaManual: d
        ? { estado: "conhecidos", minutosMin: d.min_hours * 60, minutosMax: d.max_hours * 60 }
        : { estado: "desconhecidos" },
      coberturaDeSubstitutos: "nao-demonstrada",
      calendario: calendario(b, e, v, ref),
      grade,
    },
  });
}
