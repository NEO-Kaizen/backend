import type { Knex } from "knex";
import { expect, it, vi } from "vitest";
import {
  adquirirConfiguracao,
  type EntradaConfiguracao,
} from "../../src/modules/sla/slaConfigurationSource.ts";
import type { AtivacaoQualificada } from "../../src/modules/sla/engine/contracts/policyBinding.ts";

const ref = {
  origem: "ensaio",
  revisao: "r",
  asOf: 100,
  precisao: "ms",
  fusoDeclarado: "UTC",
} as const;
const ativacao: AtivacaoQualificada = {
  identidade: "at",
  referencia: { ...ref, asOf: 10 },
  conteudo: {
    estado: "ativada",
    versao: "7",
    numero: 2,
    criadaEm: 1,
    ativadaEm: 10,
    corteAplicacao: 10,
    vigenciaDesde: 0,
    limite: { tipo: "confirmadaAte", instante: 100 },
  },
};
const criacao = {
  identidade: "c",
  referencia: ref,
  conteudo: { natureza: "ordinaria", solicitacao: "S", instante: 20 },
} as const;
const historico = {
  estado: "presente",
  versoes: [ativacao],
  atestados: [
    {
      identidade: "h",
      referencia: ref,
      conteudo: { abrangencia: "integral", criacao: "c", solicitacao: "S", instante: 20 },
    },
  ],
} as const;
const entrada: EntradaConfiguracao = {
  identidade: {
    solicitacao: "S",
    corte: ref,
    coberturaDeAcontecimentos: "comprovada",
    acontecimentos: [{ tipo: "criacao", identidade: "c", instante: 20, referencia: ref }],
  },
  execucao: "S:ciclo:c:execucao:c",
  instanteDaAquisicao: 120,
  criacao: { criacao, historico },
};
const linha = {
  policy_version_id: 7,
  version_number: 2,
  state: "superseded",
  created_at: new Date(1),
  activated_at: new Date(10),
  cutover_at: new Date(10),
  effective_from: "1970-01-01",
  timezone: "UTC",
  etapas: [{ stage_key: "triage", sla_enabled: true }],
  metas: [{ target_id: 1, stage_key: "triage", context: null, priority_id: 1, target_minutes: 45 }],
  desenvolvimento: null,
  horarios: [{ interval_id: 2, weekday: 1, start_time: "08:00:00", end_time: "17:00:00" }],
  feriados: [],
};
function fonte(rows: unknown[]) {
  const raw = vi.fn().mockResolvedValue({ rows });
  return { db: { raw } as unknown as Knex, raw };
}
async function avaliar(
  over: Record<string, unknown> = {},
  params: Partial<EntradaConfiguracao> = {},
) {
  const { db } = fonte([{ ...linha, ...over }]);
  const r = await adquirirConfiguracao(db, { ...entrada, ...params });
  if (!r.ok) throw new Error(r.motivo);
  return r.valor.conhecimento;
}
it("consulta apenas o ID vinculado em uma leitura e separa estado atual da ativação", async () => {
  const { db, raw } = fonte([linha]);
  const r = await adquirirConfiguracao(db, entrada);
  expect(raw).toHaveBeenCalledTimes(1);
  expect(raw).toHaveBeenCalledWith(expect.stringContaining("WHERE v.policy_version_id=?"), [7]);
  expect(r).toMatchObject({
    ok: true,
    valor: {
      conhecimento: {
        estado: "determinado",
        valor: {
          versao: "7",
          estadoNaAquisicao: "superseded",
          referencia: { asOf: 10 },
          grade: { estado: "insuficiente" },
          limitesDaManual: { estado: "desconhecidos" },
          metas: { valor: [{ minutos: 45, aplicabilidade: "aplicavel" }] },
        },
      },
    },
  });
});
it("não consulta a ativa quando faltam histórico, cobertura, disponibilidade ou limite", async () => {
  const { db, raw } = fonte([linha]);
  for (const h of [
    { ...historico, atestados: [] },
    { ...historico, versoes: [{ ...ativacao, referencia: { ...ref, asOf: 101 } }] },
    { ...historico, versoes: [{ ...ativacao, conteudo: { ...ativacao.conteudo, limite: null } }] },
    {
      ...historico,
      versoes: [{ ...ativacao, conteudo: { ...ativacao.conteudo, corteAplicacao: 25 } }],
    },
  ]) {
    expect(
      await adquirirConfiguracao(db, { ...entrada, criacao: { criacao, historico: h } }),
    ).toMatchObject({ ok: true, valor: { conhecimento: { estado: "insuficiente" } } });
  }
  expect(raw).not.toHaveBeenCalled();
});
it("preserva ausência atestada e versão não encontrada", async () => {
  expect(
    await avaliar(
      {},
      {
        criacao: { criacao, historico: { estado: "ausente", fonte: "histórico", referencia: ref } },
      },
    ),
  ).toEqual({ estado: "ausente", fonte: "histórico" });
  expect(await adquirirConfiguracao(fonte([]).db, entrada)).toMatchObject({
    ok: true,
    valor: { conhecimento: { estado: "ausente", fonte: "sla_policy_versions:7" } },
  });
});
it("distingue cabeçalho divergente, rascunho e fuso sem autoridade", async () => {
  for (const over of [
    { version_number: 3 },
    { policy_version_id: 8 },
    { effective_from: "1970-01-02" },
    { cutover_at: new Date(30) },
  ])
    expect((await avaliar(over)).estado).toBe("divergente");
  expect(await avaliar({ timezone: null })).toEqual({
    estado: "ausente",
    fonte: "sla_calendars:7",
  });
  for (const over of [{ state: "draft" }, { timezone: "" }, { timezone: "inexistente" }])
    expect((await avaliar(over)).estado).toBe("insuficiente");
});
it("não arbitra entre ativações concorrentes", async () => {
  const outra = {
    ...ativacao,
    identidade: "outra",
    conteudo: { ...ativacao.conteudo, versao: "9", numero: 3 },
  };
  expect(
    (
      await avaliar(
        {},
        { criacao: { criacao, historico: { ...historico, versoes: [ativacao, outra] } } },
      )
    ).estado,
  ).toBe("divergente");
});
it("jornada ausente ou imprecisa e matriz vazia não viram zero", async () => {
  for (const horarios of [[], [{ ...linha.horarios[0], start_time: "08:00:03" }]]) {
    expect(await avaliar({ horarios, metas: [] })).toMatchObject({
      estado: "determinado",
      valor: { calendario: { estado: "insuficiente" }, metas: { estado: "ausente" } },
    });
  }
  expect(await avaliar({ etapas: [] })).toMatchObject({
    valor: { metas: { valor: [{ aplicabilidade: "desconhecida" }] } },
  });
  expect(await avaliar({ etapas: [{ stage_key: "triage", sla_enabled: false }] })).toMatchObject({
    valor: { metas: { valor: [{ aplicabilidade: "exterior" }] } },
  });
});
it("feriado regional exige território qualificado do ciclo e disponibilidade", async () => {
  const f = {
    holiday_id: 9,
    holiday_date: "1970-01-05",
    scope: "state",
    scope_value: "SP",
    created_at: new Date(1).toISOString(),
  };
  const territorio = {
    identidade: "t",
    referencia: ref,
    conteudo: { solicitacao: "S", ciclo: "S:ciclo:c", estado: "SP", municipio: "M" },
  };
  const calendario = async (estado: string, feriados: unknown[] = [f]) => {
    const k = await avaliar(
      { feriados },
      { territorio: { ...territorio, conteudo: { ...territorio.conteudo, estado } } },
    );
    if (k.estado !== "determinado") throw new Error(k.estado);
    return k.valor.calendario;
  };
  expect(await avaliar({ feriados: [f] })).toMatchObject({
    valor: { calendario: { estado: "insuficiente" } },
  });
  expect(await calendario("SP")).toMatchObject({
    estado: "determinado",
    valor: { feriados: [{ identidade: "sla_holidays:9" }] },
  });
  expect(await calendario("RJ")).toMatchObject({ estado: "determinado", valor: { feriados: [] } });
  expect(await calendario("SP", [{ ...f, created_at: new Date(110).toISOString() }])).toMatchObject(
    { estado: "insuficiente" },
  );
});
it("grade ausente, futura ou de outra versão não ganha autoridade", async () => {
  const g = {
    identidade: "g",
    referencia: ref,
    conteudo: {
      versao: "8",
      catalogo: { estado: "presente", grade: "G", linhas: [] },
      modos: { referenciaDaGrade: "G", completudeDaGrade: "comprovada", grade: [] },
    },
  } as const;
  expect(await avaliar({}, { lerGrade: async () => undefined })).toMatchObject({
    valor: { grade: { estado: "ausente" } },
  });
  expect(await avaliar({}, { lerGrade: async () => g })).toMatchObject({
    valor: { grade: { estado: "divergente" } },
  });
  expect(
    await avaliar({}, { lerGrade: async () => ({ ...g, referencia: { ...ref, asOf: 101 } }) }),
  ).toMatchObject({ valor: { grade: { estado: "insuficiente" } } });
});
it("falhas do banco, formato e fonte externa não viram ausência", async () => {
  const { db, raw } = fonte([linha]);
  raw.mockRejectedValueOnce(new Error("db"));
  expect(await adquirirConfiguracao(db, entrada)).toEqual({
    ok: false,
    motivo: "falha de leitura da configuração",
  });
  expect(await adquirirConfiguracao(fonte([{}]).db, entrada)).toEqual({
    ok: false,
    motivo: "formato de configuração inválido",
  });
  expect(
    await adquirirConfiguracao(db, {
      ...entrada,
      lerGrade: async () => {
        throw new Error("grade");
      },
    }),
  ).toEqual({ ok: false, motivo: "falha de leitura da grade" });
  expect(await adquirirConfiguracao(db, { ...entrada, instanteDaAquisicao: 90 })).toMatchObject({
    ok: false,
  });
});
