import { afterAll, expect, it, vi } from "vitest";
import type { Knex } from "knex";
import { closeTestDb, testDb } from "../helpers/testDb.ts";
import { makeSlaPolicyPayload } from "../helpers/factories.ts";
import {
  activateVersionRow,
  getNextVersionNumber,
  insertVersion,
  insertVersionBlocks,
  listPriorityIds,
} from "../../src/modules/sla/sla.repository.ts";
import { toSlaPolicyVersionWrite } from "../../src/modules/sla/sla.validation.ts";
import {
  adquirirConfiguracao,
  type EntradaConfiguracao,
} from "../../src/modules/sla/slaConfigurationSource.ts";
import type { AtivacaoQualificada } from "../../src/modules/sla/engine/contracts/policyBinding.ts";
import { calcularJornadaUtil } from "../../src/modules/sla/engine/domain/usefulTime.ts";
import { resolverMetaEfetiva } from "../../src/modules/sla/engine/domain/resolveTarget.ts";
import { interpretarStatus } from "../../src/modules/sla/engine/domain/interpretStatus.ts";
import { resolverModoDeStatus } from "../../src/modules/sla/engine/domain/resolveStatusMode.ts";

vi.mock("../../src/database/conection.ts", async () => ({
  default: (await import("../helpers/testDb.ts")).testDb,
}));
afterAll(closeTestDb);
const dia = (d: number, h = 3) => Date.UTC(2030, 0, d, h);
const corte = {
  origem: "ensaio",
  revisao: "R",
  asOf: dia(20),
  precisao: "ms",
  fusoDeclarado: "UTC",
} as const;
const solicitacao = "CFG";
async function publicar(
  trx: Knex.Transaction,
  d: number,
  minutos: number,
): Promise<AtivacaoQualificada> {
  const numero = await getNextVersionNumber(trx);
  const v = await insertVersion(trx, {
    versionNumber: numero,
    justification: "ensaio",
    createdBy: "fixture",
  });
  const payload = makeSlaPolicyPayload();
  const write = toSlaPolicyVersionWrite(
    {
      ...payload,
      targets: payload.targets.map((m) => ({ ...m, targetMinutes: minutos })),
      calendar: {
        ...payload.calendar,
        holidays:
          d === 1
            ? [
                {
                  date: "2030-01-07",
                  name: "Feriado de teste",
                  scope: "national",
                  scopeValue: null,
                  description: "Fixture",
                },
              ]
            : [],
      },
    },
    await listPriorityIds(trx),
  );
  await insertVersionBlocks(trx, v.policy_version_id, write, "fixture");
  const ativadaEm = dia(d, 6);
  await activateVersionRow(trx, v.policy_version_id, 1, {
    cutoverAt: new Date(ativadaEm),
    effectiveFrom: new Date(dia(d)).toISOString().slice(0, 10),
  });
  return {
    identidade: "ativacao-" + numero,
    referencia: { ...corte, asOf: ativadaEm },
    conteudo: {
      versao: String(v.policy_version_id),
      numero,
      estado: "ativada",
      criadaEm: new Date(v.created_at).getTime(),
      ativadaEm,
      vigenciaDesde: dia(d),
      corteAplicacao: ativadaEm,
      limite:
        d === 1
          ? { tipo: "fim", instante: dia(9, 6) }
          : { tipo: "confirmadaAte", instante: corte.asOf },
    },
  };
}

// A grade de ensaio é uma autoridade externa explícita. O catálogo corrente não a substitui.
const lerGrade: NonNullable<EntradaConfiguracao["lerGrade"]> = async (versao) => ({
  identidade: "grade-" + versao,
  referencia: corte,
  conteudo: {
    versao,
    catalogo: {
      estado: "presente",
      grade: "G",
      linhas: [
        {
          identidade: "linha",
          referencia: corte,
          conteudo: {
            status: "1",
            grade: "G",
            modoTemporal: "consume",
            etapa: "assignment",
            nextStageId: 2,
            inicio: { instante: dia(1), incluido: true },
            fim: { instante: dia(20), incluido: false },
          },
        },
      ],
    },
    modos: {
      referenciaDaGrade: "G",
      completudeDaGrade: "comprovada",
      grade: [
        {
          status: "1",
          modo: "consume",
          vigencia: { inicio: dia(1), fim: dia(20) },
          referencia: corte,
          revisao: "G",
          terminalidade: "nao-terminal",
          pausaOperacional: false,
        },
      ],
    },
  },
});
async function obter(trx: Knex.Transaction, entrada: EntradaConfiguracao) {
  const r = await adquirirConfiguracao(trx, entrada);
  if (!r.ok) throw new Error(r.motivo);
  const k = r.valor.conhecimento;
  if (k.estado !== "determinado") throw new Error(JSON.stringify(k));
  return k.valor;
}

it("RF10 física preserva a criação, isola a reabertura e alimenta grade, jornada e meta", async () => {
  const antes = await testDb("sla_policy_versions").orderBy("policy_version_id").select("*");
  const rollback = new Error("fim da fixture");
  await testDb
    .transaction(async (trx) => {
      const antiga = await publicar(trx, 1, 240);
      const nova = await publicar(trx, 9, 360);
      const entrada: EntradaConfiguracao = {
        identidade: {
          solicitacao,
          corte,
          coberturaDeAcontecimentos: "comprovada",
          acontecimentos: [
            {
              identidade: "c",
              tipo: "criacao",
              instante: dia(2),
              referencia: corte,
              obrigacao: "a",
            },
            { identidade: "m", tipo: "meta", instante: dia(10), referencia: corte, obrigacao: "b" },
            { identidade: "f", tipo: "encerramento", instante: dia(11), referencia: corte },
            {
              identidade: "r",
              tipo: "reabertura",
              instante: dia(12),
              referencia: corte,
              motivo: "RF02",
              referenciaDeReabertura: "RF02-R",
            },
          ],
        },
        execucao: "CFG:ciclo:c:execucao:c",
        instanteDaAquisicao: corte.asOf,
        lerGrade,
        criacao: {
          criacao: {
            identidade: "c",
            referencia: corte,
            conteudo: { solicitacao, instante: dia(2), natureza: "ordinaria" },
          },
          historico: {
            estado: "presente",
            versoes: [nova, antiga],
            atestados: [
              {
                identidade: "integral",
                referencia: corte,
                conteudo: { solicitacao, criacao: "c", instante: dia(2), abrangencia: "integral" },
              },
            ],
          },
        },
      };
      // Mesmo consultando após a substituição, um corte anterior só enxerga a prova disponível.
      const anterior = { ...corte, asOf: dia(5) };
      const conhecida = {
        ...antiga,
        referencia: anterior,
        conteudo: {
          ...antiga.conteudo,
          limite: { tipo: "confirmadaAte" as const, instante: anterior.asOf },
        },
      };
      const original = await obter(trx, {
        ...entrada,
        identidade: {
          ...entrada.identidade,
          corte: anterior,
          acontecimentos: [
            {
              identidade: "c",
              tipo: "criacao",
              instante: dia(2),
              referencia: anterior,
              obrigacao: "a",
            },
          ],
        },
        criacao: {
          criacao: {
            identidade: "c",
            referencia: anterior,
            conteudo: { solicitacao, instante: dia(2), natureza: "ordinaria" },
          },
          historico: {
            estado: "presente",
            versoes: [nova, conhecida],
            atestados: [
              {
                identidade: "integral",
                referencia: anterior,
                conteudo: { solicitacao, criacao: "c", instante: dia(2), abrangencia: "integral" },
              },
            ],
          },
        },
      });
      expect(original.versao).toBe(antiga.conteudo.versao);
      expect(original.grade.estado).toBe("insuficiente");
      const config = await obter(trx, entrada);
      expect(config.versao).toBe(antiga.conteudo.versao);
      expect(config.estadoNaAquisicao).toBe("superseded");
      expect(await obter(trx, { ...entrada, execucao: "CFG:ciclo:c:execucao:m" })).toEqual(config);
      expect(config.limitesDaManual).toEqual({
        estado: "conhecidos",
        minutosMin: 240,
        minutosMax: 9600,
      });
      const { grade, calendario, metas } = config;
      if (
        grade.estado !== "determinado" ||
        calendario.estado !== "determinado" ||
        metas.estado !== "determinado"
      )
        throw new Error(JSON.stringify([grade, calendario, metas]));
      expect(metas.valor).toHaveLength(20);
      expect(
        metas.valor.every((m) => m.versaoDaPolitica === config.versao && m.minutos === 240),
      ).toBe(true);
      const { catalogo, modos } = grade.valor.conteudo;
      expect(
        resolverModoDeStatus({ ...modos, corte, status: "1", instante: dia(7) }),
      ).toMatchObject({
        ok: true,
        valor: { conhecimento: { estado: "determinado", valor: { modo: "consume" } } },
      });
      const status = interpretarStatus({
        catalogo,
        corte,
        observacao: {
          identidade: "obs",
          referencia: corte,
          conteudo: { status: "1", instante: dia(7) },
        },
      });
      if (!status.ok || status.valor.conhecimento.estado !== "determinado")
        throw new Error("grade");
      const { etapa, contexto } = status.valor.conhecimento.valor;
      const alvo = {
        solicitacao,
        corte,
        vinculo: {
          etapa,
          contexto: contexto ?? undefined,
          prioridade: 1,
          prioridadeQualificada: true,
          versaoDaPolitica: config.versao,
          referencia: config.referencia,
        },
        metas: metas.valor,
        completudeDasMetas: "comprovada",
        coberturaDeSubstitutos: config.coberturaDeSubstitutos,
      } as const;
      expect(resolverMetaEfetiva({ alvo })).toMatchObject({
        ok: true,
        valor: { conhecimento: { estado: "insuficiente" } },
      });
      expect(
        resolverMetaEfetiva({ alvo: { ...alvo, coberturaDeSubstitutos: "comprovada" } }),
      ).toMatchObject({
        ok: true,
        valor: {
          conhecimento: { estado: "determinado", valor: { camada: "matriz", alvoEmMs: 14400000 } },
        },
      });
      expect(calendario.valor.timezone).toBe("America/Sao_Paulo");
      expect(calendario.valor.grade).toHaveLength(10);
      expect(calendario.valor.feriados).toHaveLength(1);
      const jornada = calcularJornadaUtil({
        calendario: calendario.valor,
        janela: { inicio: dia(7), fim: dia(9) },
      });
      expect(jornada).toMatchObject({
        ok: true,
        valor: {
          estado: "determinado",
          intervalos: [
            { inicio: dia(8, 12), fim: dia(8, 15) },
            { inicio: dia(8, 16), fim: dia(8, 21) },
          ],
        },
      });
      const reaberta = { ...entrada, execucao: "CFG:ciclo:r:execucao:r" };
      expect(await adquirirConfiguracao(trx, reaberta)).toMatchObject({
        ok: true,
        valor: { conhecimento: { estado: "insuficiente" } },
      });
      const prova = {
        identidade: "prova-r",
        referencia: corte,
        conteudo: {
          solicitacao,
          ciclo: "CFG:ciclo:r",
          evento: "r",
          instante: dia(12),
          ativacao: nova,
        },
      };
      const atual = await obter(trx, { ...reaberta, reabertura: prova });
      expect(atual.versao).toBe(nova.conteudo.versao);
      expect(atual.calendario).toMatchObject({ estado: "determinado", valor: { feriados: [] } });
      expect(atual.metas).toMatchObject({
        estado: "determinado",
        valor: expect.arrayContaining([expect.objectContaining({ minutos: 360 })]),
      });
      expect(
        await adquirirConfiguracao(trx, {
          ...reaberta,
          reabertura: { ...prova, conteudo: { ...prova.conteudo, ativacao: antiga } },
        }),
      ).toMatchObject({ ok: true, valor: { conhecimento: { estado: "insuficiente" } } });
      const divergente = {
        ...nova,
        conteudo: { ...nova.conteudo, numero: antiga.conteudo.numero },
      };
      expect(
        await adquirirConfiguracao(trx, {
          ...reaberta,
          reabertura: { ...prova, conteudo: { ...prova.conteudo, ativacao: divergente } },
        }),
      ).toMatchObject({ ok: true, valor: { conhecimento: { estado: "divergente" } } });
      const inexistente = { ...nova, conteudo: { ...nova.conteudo, versao: "2147483647" } };
      expect(
        await adquirirConfiguracao(trx, {
          ...reaberta,
          reabertura: { ...prova, conteudo: { ...prova.conteudo, ativacao: inexistente } },
        }),
      ).toMatchObject({ ok: true, valor: { conhecimento: { estado: "ausente" } } });
      expect(
        await adquirirConfiguracao(trx, {
          ...reaberta,
          reabertura: { ...prova, conteudo: { ...prova.conteudo, ciclo: "CFG:ciclo:c" } },
        }),
      ).toMatchObject({ ok: true, valor: { conhecimento: { estado: "divergente" } } });
      throw rollback;
    })
    .catch((erro: unknown) => {
      if (erro !== rollback) throw erro;
    });
  expect(await testDb("sla_policy_versions").orderBy("policy_version_id").select("*")).toEqual(
    antes,
  );
});
