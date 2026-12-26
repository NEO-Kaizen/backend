import { expect, it } from "vitest";
import type { Janela } from "../../src/modules/sla/engine/contracts/foundation.ts";
import type {
  CalendarioQualificado,
  HorarioDaGrade,
} from "../../src/modules/sla/engine/contracts/calendar.ts";
import {
  calcularJornadaUtil,
  converterHorarioCivil,
} from "../../src/modules/sla/engine/domain/usefulTime.ts";

const ref = (asOf = 10, revisao = "r1") => ({
  asOf,
  revisao,
  origem: "ensaio",
  precisao: "ms" as const,
  fusoDeclarado: "UTC",
});

const grade = (dias: readonly number[] = [1, 2, 3, 4, 5]): HorarioDaGrade[] =>
  dias.flatMap((d) => [
    { diaDaSemana: d, inicio: "09:00", fim: "12:00" },
    { diaDaSemana: d, inicio: "13:00", fim: "18:00" },
  ]);

function calendario(over: Partial<CalendarioQualificado> = {}): CalendarioQualificado {
  return {
    identidade: "CAL",
    versao: "v1",
    timezone: "America/Sao_Paulo",
    grade: grade(),
    feriados: [],
    ...over,
  };
}

function avaliar(j: Janela, cal: CalendarioQualificado = calendario()) {
  const r = calcularJornadaUtil({ janela: j, calendario: cal });
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

/** Formatação independente do algoritmo: usa apenas Intl. */
function local(t: number, tz = "America/Sao_Paulo"): string {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(t));
  const g = (tipo: string) => p.find((x) => x.type === tipo)?.value;
  return `${g("year")}-${g("month")}-${g("day")} ${g("hour")}:${g("minute")}`;
}

function deslocamentoLocal(t: number, tz: string): number {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(t));
  const g = (tipo: string) => Number(p.find((x) => x.type === tipo)?.value);
  return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")) - t;
}

const duracao = (js: readonly Janela[]) => js.reduce((s, j) => s + (j.fim - j.inicio), 0);
const limites = (js: readonly Janela[], tz?: string) =>
  js.map((j) => [local(j.inicio, tz), local(j.fim, tz)]);
const SEG = Date.UTC(2026, 0, 5); // segunda-feira
const diaInteiro: Janela = { inicio: SEG, fim: Date.UTC(2026, 0, 6) };

it("CAL-01 jornada ordinária de segunda a sexta", () => {
  const v = avaliar(diaInteiro);
  expect(limites(v.intervalos)).toEqual([
    ["2026-01-05 09:00", "2026-01-05 12:00"],
    ["2026-01-05 13:00", "2026-01-05 18:00"],
  ]);
  expect(duracao(v.intervalos)).toBe(8 * 3_600_000);
  expect(v.estado).toBe("determinado");
});

it("CAL-02 janela recortada dentro da jornada", () => {
  const v = avaliar({ inicio: Date.UTC(2026, 0, 5, 13, 30), fim: Date.UTC(2026, 0, 5, 16) });
  expect(limites(v.intervalos)).toEqual([["2026-01-05 10:30", "2026-01-05 12:00"]]);
  expect(duracao(v.intervalos)).toBe(90 * 60_000);
});

it("CAL-03 intrajornada não é útil", () => {
  const v = avaliar({ inicio: Date.UTC(2026, 0, 5, 15), fim: Date.UTC(2026, 0, 5, 16) });
  expect(v.intervalos).toEqual([]);
  expect(v.estado).toBe("determinado");
  expect(v.diasSemJornada).not.toContain("2026-01-05");
});

it("CAL-04 dia comprovadamente não útil", () => {
  const v = avaliar({ inicio: Date.UTC(2026, 0, 10), fim: Date.UTC(2026, 0, 11) });
  expect(v.intervalos).toEqual([]);
  expect(v.diasSemJornada).toContain("2026-01-10");
});

it("CAL-05 feriado aplicável exclui a jornada", () => {
  const v = avaliar(
    diaInteiro,
    calendario({ feriados: [{ data: "2026-01-05", identidade: "H1", referencia: ref() }] }),
  );
  expect(v.intervalos).toEqual([]);
  expect(v.feriadosAplicados).toEqual(["H1"]);
  expect(v.diasSemJornada).toContain("2026-01-05");
});

it("CAL-06 feriado em dia não útil não produz exclusão adicional", () => {
  const j = { inicio: Date.UTC(2026, 0, 10), fim: Date.UTC(2026, 0, 11) };
  const sem = avaliar(j);
  const com = avaliar(
    j,
    calendario({ feriados: [{ data: "2026-01-10", identidade: "H", referencia: ref() }] }),
  );
  expect(com.intervalos).toEqual(sem.intervalos);
  expect(com.diasSemJornada).toEqual(sem.diasSemJornada);
  expect(com.feriadosAplicados).toEqual(["H"]);
});

it("CAL-07 múltiplos feriados na mesma data excluem uma única vez", () => {
  const um = avaliar(
    diaInteiro,
    calendario({ feriados: [{ data: "2026-01-05", identidade: "H1", referencia: ref() }] }),
  );
  const dois = avaliar(
    diaInteiro,
    calendario({
      feriados: [
        { data: "2026-01-05", identidade: "H1", referencia: ref() },
        { data: "2026-01-05", identidade: "H2", referencia: ref() },
      ],
    }),
  );
  expect(dois.intervalos).toEqual(um.intervalos);
  expect(dois.diasSemJornada).toEqual(um.diasSemJornada);
  expect(dois.feriadosAplicados).toEqual(["H1", "H2"]);
});

it("CAL-08 feriado exterior à janela não altera os períodos internos", () => {
  const sem = avaliar(diaInteiro);
  const com = avaliar(
    diaInteiro,
    calendario({ feriados: [{ data: "2026-01-06", identidade: "H", referencia: ref() }] }),
  );
  expect(com.intervalos).toEqual(sem.intervalos);
  expect(com.feriadosAplicados).toEqual([]);
});

it("CAL-09 calendário ausente não produz conjunto vazio determinado", () => {
  const r = calcularJornadaUtil({ janela: diaInteiro });
  if (!r.ok) throw new Error(r.motivo);
  const v = r.valor;
  expect(v.estado).toBe("ausente");
  expect(v.intervalos).toEqual([]);
  expect(v.cobertura).toEqual([]);
  expect(v.lacunas).toEqual([{ motivo: "sem-calendario" }]);
  expect(v.proveniencia.calendario).toBeNull();
});

it("CAL-10 cobertura parcial por horário civil inexistente", () => {
  const j = { inicio: Date.UTC(2018, 10, 4), fim: Date.UTC(2018, 10, 6) };
  const v = avaliar(j);
  expect(v.estado).toBe("parcial");
  expect(v.lacunas).toContainEqual({ motivo: "conversao-inexistente", data: "2018-11-04" });
  expect(v.cobertura.length).toBeGreaterThan(0);
});

it("CAL-11 estrutura inválida não é conclusão de domínio", () => {
  const r1 = calcularJornadaUtil({
    janela: diaInteiro,
    calendario: calendario({
      grade: [{ diaDaSemana: 1, inicio: "18:00", fim: "09:00" }],
    }),
  });
  expect(r1.ok).toBe(false);
  const r2 = calcularJornadaUtil({ janela: { inicio: 10, fim: 0 } });
  expect(r2.ok).toBe(false);
  const r3 = calcularJornadaUtil({
    janela: diaInteiro,
    calendario: calendario({
      grade: [
        { diaDaSemana: 1, inicio: "09:00", fim: "12:00" },
        { diaDaSemana: 1, inicio: "09:00", fim: "10:00" },
      ],
    }),
  });
  expect(r3.ok).toBe(false);
});

it("CAL-12 timezone fornecido é usado, não o fuso da máquina", () => {
  const utc = avaliar(diaInteiro, calendario({ timezone: "UTC" }));
  const sp = avaliar(diaInteiro, calendario({ timezone: "America/Sao_Paulo" }));
  expect(limites(utc.intervalos, "UTC")[0]).toEqual(["2026-01-05 09:00", "2026-01-05 12:00"]);
  expect(limites(sp.intervalos)[0]).toEqual(["2026-01-05 09:00", "2026-01-05 12:00"]);
  expect(sp.intervalos[0]!.inicio - utc.intervalos[0]!.inicio).toBe(3 * 3_600_000);
});

it("CAL-13 conversão histórica respeita deslocamentos distintos", () => {
  const historico = converterHorarioCivil(
    { ano: 2018, mes: 11, dia: 5, hora: 9, minuto: 0 },
    "America/Sao_Paulo",
  );
  const atual = converterHorarioCivil(
    { ano: 2026, mes: 1, dia: 5, hora: 9, minuto: 0 },
    "America/Sao_Paulo",
  );
  if (!historico.ok || !atual.ok) throw new Error("conversão");
  expect(deslocamentoLocal(historico.valor, "America/Sao_Paulo")).toBe(-2 * 3_600_000);
  expect(deslocamentoLocal(atual.valor, "America/Sao_Paulo")).toBe(-3 * 3_600_000);
});

it("CAL-14 horários civis ambíguos e inexistentes não são arbitrados", () => {
  expect(
    converterHorarioCivil({ ano: 2021, mes: 3, dia: 14, hora: 2, minuto: 30 }, "America/New_York"),
  ).toEqual({ ok: false, motivo: "horário civil inexistente" });
  expect(
    converterHorarioCivil({ ano: 2021, mes: 11, dia: 7, hora: 1, minuto: 30 }, "America/New_York"),
  ).toEqual({ ok: false, motivo: "horário civil ambíguo" });
});

it("CAL-15 fronteiras semiabertas e mudança de mês/ano", () => {
  const v = avaliar({ inicio: Date.UTC(2026, 0, 5, 12), fim: Date.UTC(2026, 0, 5, 15) });
  expect(v.intervalos).toEqual([
    { inicio: Date.UTC(2026, 0, 5, 12), fim: Date.UTC(2026, 0, 5, 15) },
  ]);
  const virada = avaliar({ inicio: Date.UTC(2026, 11, 31), fim: Date.UTC(2027, 0, 2) });
  expect(
    virada.intervalos.every(
      (j) => j.inicio >= Date.UTC(2026, 11, 31) && j.fim <= Date.UTC(2027, 0, 2),
    ),
  ).toBe(true);
});

it("CAL-16 precisão de minuto e limites de representação", () => {
  const v = avaliar(
    diaInteiro,
    calendario({ grade: [{ diaDaSemana: 1, inicio: "09:30", fim: "10:30" }] }),
  );
  expect(v.intervalos[0]!.inicio % 60_000).toBe(0);
  expect(v.intervalos[0]!.fim % 60_000).toBe(0);
  const m = Number.MAX_SAFE_INTEGER;
  const limite = avaliar({ inicio: m - 10, fim: m - 5 });
  expect(limite.estado).toBe("insuficiente");
  expect(limite.intervalos).toEqual([]);
});

it("CAL-17 versões distintas fornecidas explicitamente não são substituídas", () => {
  const v1 = avaliar(diaInteiro, calendario({ versao: "v1" }));
  const v2 = avaliar(
    diaInteiro,
    calendario({ versao: "v2", grade: [{ diaDaSemana: 1, inicio: "10:00", fim: "11:00" }] }),
  );
  expect(v1.proveniencia.versao).toBe("v1");
  expect(v2.proveniencia.versao).toBe("v2");
  expect(v1.intervalos).not.toEqual(v2.intervalos);
});

it("CAL-18 proveniência preservada", () => {
  const v = avaliar(
    diaInteiro,
    calendario({ feriados: [{ data: "2026-01-05", identidade: "H1", referencia: ref(7, "r7") }] }),
  );
  expect(v.proveniencia).toEqual({ calendario: "CAL", versao: "v1", grade: 10, feriados: ["H1"] });
  expect(v.timezone).toBe("America/Sao_Paulo");
  for (const j of v.intervalos) {
    expect(j.inicio).toBeGreaterThanOrEqual(diaInteiro.inicio);
    expect(j.fim).toBeLessThanOrEqual(diaInteiro.fim);
  }
});

it("CAL-19 propriedades metamórficas", () => {
  const base = avaliar(diaInteiro);
  const permutada = avaliar(diaInteiro, calendario({ grade: [...grade()].reverse() }));
  expect(permutada.intervalos).toEqual(base.intervalos);
  expect(avaliar(diaInteiro)).toEqual(base);
  const exterior = avaliar(
    diaInteiro,
    calendario({ feriados: [{ data: "2026-01-06", identidade: "H", referencia: ref() }] }),
  );
  expect(exterior.intervalos).toEqual(base.intervalos);
  const aplicavel = avaliar(
    diaInteiro,
    calendario({ feriados: [{ data: "2026-01-05", identidade: "H", referencia: ref() }] }),
  );
  expect(duracao(aplicavel.intervalos)).toBeLessThanOrEqual(duracao(base.intervalos));
});

it("CAL-20 nenhuma jornada, cobertura ou instante é fabricado", () => {
  const sem = calcularJornadaUtil({ janela: diaInteiro });
  if (!sem.ok) throw new Error(sem.motivo);
  expect(sem.valor.intervalos).toEqual([]);
  const feriado = avaliar(
    diaInteiro,
    calendario({ feriados: [{ data: "2026-01-05", identidade: "H", referencia: ref() }] }),
  );
  expect(feriado.intervalos).toEqual([]);
  const util = avaliar(diaInteiro);
  for (const j of util.intervalos) {
    expect(j.inicio).toBeGreaterThanOrEqual(diaInteiro.inicio);
    expect(j.fim).toBeLessThanOrEqual(diaInteiro.fim);
    const [h1, m1] = local(j.inicio).slice(11).split(":").map(Number);
    const [h2, m2] = local(j.fim).slice(11).split(":").map(Number);
    const a = h1! * 60 + m1!;
    const b = h2! * 60 + m2!;
    expect((a >= 540 && b <= 720) || (a >= 780 && b <= 1080)).toBe(true);
  }
  const sabado = avaliar({ inicio: Date.UTC(2026, 0, 10), fim: Date.UTC(2026, 0, 11) });
  expect(sabado.intervalos).toEqual([]);
});

it("CAL-21 fronteira histórica com segundos preserva o início exato do minuto", () => {
  const r = converterHorarioCivil(
    { ano: 1900, mes: 1, dia: 1, hora: 8, minuto: 53 },
    "America/Sao_Paulo",
  );
  // Contraexemplo registrado: o comportamento anterior devolvia -2208945600000.
  expect(r).toEqual({ ok: true, valor: -2208945632000 });
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(-2208945632000));
  const g = (tipo: string) => p.find((x) => x.type === tipo)?.value;
  expect(`${g("year")}-${g("month")}-${g("day")} ${g("hour")}:${g("minute")}:${g("second")}`).toBe(
    "1900-01-01 08:53:00",
  );
  // Deslocamento moderno fracionário em horas (Nepal, +05:45).
  const k = converterHorarioCivil(
    { ano: 2026, mes: 1, dia: 5, hora: 9, minuto: 0 },
    "Asia/Kathmandu",
  );
  expect(k).toEqual({ ok: true, valor: Date.UTC(2026, 0, 5, 3, 15) });
});
