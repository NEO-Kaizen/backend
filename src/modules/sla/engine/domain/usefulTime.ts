import { janela, referencia, type Operacao } from "../contracts/foundation.ts";
import type {
  CalendarioQualificado,
  EntradaJornadaUtil,
  FeriadoQualificado,
  HorarioDaGrade,
  JornadaUtil,
  LacunaDeCalendario,
  MotivoDaLacuna,
} from "../contracts/calendar.ts";
import { intersectar, normalizar, subtrair } from "./intervals.ts";

type Civil = Readonly<{ ano: number; mes: number; dia: number; hora: number; minuto: number }>;
type CivilComSegundos = Civil & Readonly<{ segundo: number }>;

function texto(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function minutos(valor: string): number | undefined {
  const m = /^(\d{2}):(\d{2})$/.exec(valor);
  if (!m) return undefined;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return undefined;
  return h * 60 + min;
}

function horario(x: unknown): x is HorarioDaGrade {
  if (!objeto(x)) return false;
  return (
    Number.isInteger(x.diaDaSemana) &&
    (x.diaDaSemana as number) >= 1 &&
    (x.diaDaSemana as number) <= 7 &&
    texto(x.inicio) &&
    texto(x.fim) &&
    minutos(x.inicio) !== undefined &&
    minutos(x.fim) !== undefined &&
    minutos(x.inicio)! < minutos(x.fim)!
  );
}

function feriado(x: unknown): x is FeriadoQualificado {
  return (
    objeto(x) &&
    typeof x.data === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(x.data) &&
    texto(x.identidade) &&
    referencia(x.referencia)
  );
}

function calendarioValido(x: unknown): x is CalendarioQualificado {
  if (
    !objeto(x) ||
    !texto(x.identidade) ||
    !texto(x.versao) ||
    !texto(x.timezone) ||
    !Array.isArray(x.grade) ||
    !Array.isArray(x.feriados)
  )
    return false;
  const chaves = new Set<string>();
  for (const g of x.grade) {
    if (!horario(g)) return false;
    const chave = g.diaDaSemana + ":" + g.inicio;
    if (chaves.has(chave)) return false;
    chaves.add(chave);
  }
  const ids = new Set<string>();
  for (const f of x.feriados) {
    if (!feriado(f) || ids.has(f.identidade)) return false;
    ids.add(f.identidade);
  }
  return true;
}

function formatador(timezone: string): Intl.DateTimeFormat | undefined {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
  } catch {
    return undefined;
  }
}

function partes(t: number, f: Intl.DateTimeFormat): CivilComSegundos | undefined {
  if (!Number.isSafeInteger(t)) return undefined;
  const data = new Date(t);
  // Date representa até ±8.64e15 ms; instantes seguros maiores não são conversíveis.
  if (!Number.isFinite(data.getTime())) return undefined;
  const p = f.formatToParts(data);
  const valor = (tipo: string) => {
    const v = p.find((x) => x.type === tipo)?.value;
    return v === undefined ? undefined : Number(v);
  };
  const ano = valor("year");
  const mes = valor("month");
  const dia = valor("day");
  const hora = valor("hour");
  const minuto = valor("minute");
  const segundo = valor("second");
  if (
    ano === undefined ||
    mes === undefined ||
    dia === undefined ||
    hora === undefined ||
    minuto === undefined ||
    segundo === undefined
  )
    return undefined;
  if (![ano, mes, dia, hora, minuto, segundo].every(Number.isInteger)) return undefined;
  return { ano, mes, dia, hora, minuto, segundo };
}

function comoUtc(c: Civil | CivilComSegundos): number {
  return Date.UTC(c.ano, c.mes - 1, c.dia, c.hora, c.minuto, "segundo" in c ? c.segundo : 0, 0);
}

function igual(a: CivilComSegundos, b: CivilComSegundos): boolean {
  return (
    a.ano === b.ano &&
    a.mes === b.mes &&
    a.dia === b.dia &&
    a.hora === b.hora &&
    a.minuto === b.minuto &&
    a.segundo === b.segundo
  );
}

function deslocamento(t: number, f: Intl.DateTimeFormat): number | undefined {
  const p = partes(t, f);
  return p === undefined ? undefined : comoUtc(p) - t;
}

/**
 * Converte horário civil em instante absoluto, usando a base IANA do runtime.
 * Horários inexistentes (salto para frente) e ambíguos (salto para trás) são
 * recusados explicitamente, sem arbitragem.
 */
export function converterHorarioCivil(c: Civil, timezone: string): Operacao<number> {
  const f = formatador(timezone);
  if (!f) return { ok: false, motivo: "fuso inválido" };
  const alvo = comoUtc(c);
  if (!Number.isSafeInteger(alvo)) return { ok: false, motivo: "data civil inválida" };
  const esperado: CivilComSegundos = { ...c, segundo: 0 };
  const antes = deslocamento(alvo - 86_400_000, f);
  const depois = deslocamento(alvo + 86_400_000, f);
  if (antes === undefined || depois === undefined)
    return { ok: false, motivo: "conversão indisponível" };
  const candidatos = [...new Set([alvo - antes, alvo - depois])].filter((x) => {
    if (!Number.isSafeInteger(x)) return false;
    const p = partes(x, f);
    return p !== undefined && igual(p, esperado);
  });
  if (candidatos.length === 0) return { ok: false, motivo: "horário civil inexistente" };
  if (candidatos.length > 1) return { ok: false, motivo: "horário civil ambíguo" };
  return { ok: true, valor: candidatos[0]! };
}

function vazio(
  j: Readonly<{ inicio: number; fim: number }>,
  motivo: MotivoDaLacuna,
  cal?: CalendarioQualificado,
): JornadaUtil {
  return {
    janela: j,
    timezone: cal?.timezone ?? null,
    intervalos: [],
    feriadosAplicados: [],
    diasSemJornada: [],
    cobertura: [],
    lacunas: [{ motivo }],
    estado: motivo === "sem-calendario" ? "ausente" : "insuficiente",
    proveniencia: {
      calendario: cal?.identidade ?? null,
      versao: cal?.versao ?? null,
      grade: cal?.grade.length ?? 0,
      feriados: [],
    },
  };
}

function motivoDaConversao(r: Operacao<number>): MotivoDaLacuna {
  return !r.ok && r.motivo === "horário civil ambíguo"
    ? "conversao-ambigua"
    : "conversao-inexistente";
}

/**
 * Expande a grade semanal de um calendário qualificado dentro de uma janela,
 * remove feriados aplicáveis e preserva cobertura e lacunas. Não calcula
 * consumo de SLA nem decide território, versão aplicável ou autoridade.
 */
export function calcularJornadaUtil(entrada: EntradaJornadaUtil): Operacao<JornadaUtil> {
  const w = janela(entrada?.janela);
  if (!w.ok) return w;
  if (entrada.calendario !== undefined && !calendarioValido(entrada.calendario)) {
    return { ok: false, motivo: "calendário inválido" };
  }
  if (entrada.calendario === undefined)
    return { ok: true, valor: vazio(w.valor, "sem-calendario") };
  const cal = entrada.calendario;
  const f = formatador(cal.timezone);
  if (!f) return { ok: true, valor: vazio(w.valor, "fuso-invalido", cal) };

  const inicioCivil = partes(w.valor.inicio, f);
  const fimCivil = partes(w.valor.fim > w.valor.inicio ? w.valor.fim - 1 : w.valor.inicio, f);
  if (!inicioCivil || !fimCivil) return { ok: true, valor: vazio(w.valor, "fuso-invalido", cal) };

  const mapaFeriados = new Map<string, string[]>();
  for (const h of cal.feriados) {
    const lista = mapaFeriados.get(h.data) ?? [];
    lista.push(h.identidade);
    mapaFeriados.set(h.data, lista);
  }

  const intervalos: Readonly<{ inicio: number; fim: number }>[] = [];
  const cobertura: Readonly<{ inicio: number; fim: number }>[] = [];
  const diasSemJornada: string[] = [];
  const feriadosAplicados: string[] = [];
  const lacunas: LacunaDeCalendario[] = [];
  const limite = Date.UTC(fimCivil.ano, fimCivil.mes - 1, fimCivil.dia);
  const pad = (n: number) => String(n).padStart(2, "0");

  for (
    let cursor = Date.UTC(inicioCivil.ano, inicioCivil.mes - 1, inicioCivil.dia);
    cursor <= limite;
    cursor += 86_400_000
  ) {
    const d = new Date(cursor);
    const a = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const dd = d.getUTCDate();
    const data = `${a}-${pad(m)}-${pad(dd)}`;
    const semana = d.getUTCDay() === 0 ? 7 : d.getUTCDay();
    const seguinte = new Date(Date.UTC(a, m - 1, dd + 1));
    const inicioDia = converterHorarioCivil(
      { ano: a, mes: m, dia: dd, hora: 0, minuto: 0 },
      cal.timezone,
    );
    const fimDia = converterHorarioCivil(
      {
        ano: seguinte.getUTCFullYear(),
        mes: seguinte.getUTCMonth() + 1,
        dia: seguinte.getUTCDate(),
        hora: 0,
        minuto: 0,
      },
      cal.timezone,
    );
    if (!inicioDia.ok || !fimDia.ok || inicioDia.valor >= fimDia.valor) {
      lacunas.push({
        motivo: !inicioDia.ok
          ? motivoDaConversao(inicioDia)
          : !fimDia.ok
            ? motivoDaConversao(fimDia)
            : "cobertura-parcial",
        data,
      });
      continue;
    }
    const noRecorte = intersectar([{ inicio: inicioDia.valor, fim: fimDia.valor }], [w.valor]);
    if (!noRecorte.ok) return noRecorte;
    if (!noRecorte.valor.length) continue;

    const doDia = mapaFeriados.get(data) ?? [];
    if (doDia.length) {
      feriadosAplicados.push(...doDia);
      cobertura.push(...noRecorte.valor);
      diasSemJornada.push(data);
      continue;
    }

    const uteis: Readonly<{ inicio: number; fim: number }>[] = [];
    let daGrade = 0;
    let falhou = false;
    for (const g of cal.grade) {
      if (g.diaDaSemana !== semana) continue;
      daGrade++;
      const mi = minutos(g.inicio);
      const mf = minutos(g.fim);
      if (mi === undefined || mf === undefined) {
        falhou = true;
        lacunas.push({ motivo: "cobertura-parcial", data });
        break;
      }
      const cs = converterHorarioCivil(
        { ano: a, mes: m, dia: dd, hora: Math.floor(mi / 60), minuto: mi % 60 },
        cal.timezone,
      );
      const cf = converterHorarioCivil(
        { ano: a, mes: m, dia: dd, hora: Math.floor(mf / 60), minuto: mf % 60 },
        cal.timezone,
      );
      if (!cs.ok || !cf.ok) {
        falhou = true;
        lacunas.push({ motivo: !cs.ok ? motivoDaConversao(cs) : motivoDaConversao(cf), data });
        break;
      }
      const recorte = intersectar([{ inicio: cs.valor, fim: cf.valor }], noRecorte.valor);
      if (!recorte.ok) return recorte;
      uteis.push(...recorte.valor);
    }
    if (falhou) continue;
    const norm = normalizar(uteis);
    if (!norm.ok) return norm;
    intervalos.push(...norm.valor);
    cobertura.push(...noRecorte.valor);
    if (!norm.valor.length && daGrade === 0) diasSemJornada.push(data);
  }

  const uteisFinal = normalizar(intervalos);
  if (!uteisFinal.ok) return uteisFinal;
  const coberturaFinal = normalizar(cobertura);
  if (!coberturaFinal.ok) return coberturaFinal;
  const faltante = subtrair([w.valor], coberturaFinal.valor);
  if (!faltante.ok) return faltante;
  for (const j of faltante.valor) lacunas.push({ motivo: "cobertura-parcial", intervalo: j });

  const estado = !faltante.valor.length
    ? "determinado"
    : coberturaFinal.valor.length
      ? "parcial"
      : "insuficiente";

  return {
    ok: true,
    valor: {
      janela: w.valor,
      timezone: cal.timezone,
      intervalos: uteisFinal.valor,
      feriadosAplicados,
      diasSemJornada,
      cobertura: coberturaFinal.valor,
      lacunas,
      estado,
      proveniencia: {
        calendario: cal.identidade,
        versao: cal.versao,
        grade: cal.grade.length,
        feriados: feriadosAplicados,
      },
    },
  };
}
