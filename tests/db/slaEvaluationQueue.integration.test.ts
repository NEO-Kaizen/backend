import { abrirPublicacao, agendarPrazo } from "../../src/modules/sla/slaPublication.ts";
import { registrarAvaliacao } from "../../src/modules/sla/slaEvaluation.service.ts";
import { planejarAtualizacao } from "../../src/modules/sla/slaEvaluationStrategies.ts";
import * as contexto from "../../src/modules/sla/slaRequestContext.ts";
import * as composicao from "../../src/modules/sla/slaOperationalEvaluation.ts";
import * as consumo from "../../src/modules/sla/engine/domain/temporalCooperation.ts";
import {
  solicitarAtualizacoes,
  processarAtualizacoes,
  type Item,
  type Estrategias,
} from "../../src/modules/sla/slaEvaluationStrategies.ts";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import knex, { type Knex } from "knex";
import { closeTestDb, testDb, TEST_DB_CONFIG } from "../helpers/testDb.ts";
import { makeSlaPolicyPayload } from "../helpers/factories.ts";
import {
  activateVersionRow,
  getNextVersionNumber,
  insertVersion,
  insertVersionBlocks,
  listPriorityIds,
} from "../../src/modules/sla/sla.repository.ts";
import { toSlaPolicyVersionWrite } from "../../src/modules/sla/sla.validation.ts";
import { type EntradaConfiguracao } from "../../src/modules/sla/slaConfigurationSource.ts";
import type { AtivacaoQualificada } from "../../src/modules/sla/engine/contracts/policyBinding.ts";
import { randomUUID } from "node:crypto";
import { type EntradaOperacional } from "../../src/modules/sla/slaOperationalEvaluation.ts";
vi.mock("../../src/database/conection.ts", async () => ({
  default: (await import("../helpers/testDb.ts")).testDb,
}));
import {
  adquirirLote,
  concluir,
  devolver,
  enfileirar,
  leaseValido,
  type Oferta,
  type Limites,
  type Lease,
} from "../../src/modules/sla/slaEvaluationQueue.ts";
import { executarAvaliacao } from "../../src/modules/sla/slaEvaluationExecutor.ts";
import { recuperarAvaliacoes } from "../../src/modules/sla/slaEvaluation.service.ts";
const dia = (d: number, h = 3) => Date.UTC(2030, 0, d, h);
const corte = {
  origem: "ensaio",
  revisao: "R",
  asOf: dia(20),
  precisao: "ms",
  fusoDeclarado: "UTC",
} as const;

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
      targets: payload.targets.map((m) => ({
        ...m,
        targetMinutes: d === 1 && m.priorityId === 2 ? 180 : minutos,
      })),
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
const lerGrade: NonNullable<EntradaConfiguracao["lerGrade"]> = async (versao, corte) => ({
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

        {
          identidade: "linha-2",
          referencia: corte,
          conteudo: {
            status: "2",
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

        {
          status: "2",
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
const CORTE = dia(10, 13);
const criacao = dia(7, 12);
async function valoresObrigatorios(
  trx: Knex.Transaction,
  tabela: string,
  fixos: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const cols = (await trx("information_schema.columns")
    .where({ table_schema: "public", table_name: tabela, is_nullable: "NO" })
    .whereNull("column_default")
    .select("column_name", "data_type", "udt_name")) as {
    column_name: string;
    data_type: string;
    udt_name: string;
  }[];
  const valores: Record<string, unknown> = { ...fixos };
  for (const c of cols) {
    if (c.column_name in valores) continue;
    if (c.data_type === "USER-DEFINED") {
      const r = await trx.raw(
        "SELECT e.enumlabel FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid WHERE t.typname=? ORDER BY e.enumsortorder LIMIT 1",
        [c.udt_name],
      );
      valores[c.column_name] = r.rows[0]?.enumlabel ?? "teste";
    } else if (c.data_type === "integer" || c.data_type === "bigint") valores[c.column_name] = 1;
    else if (c.data_type === "numeric") valores[c.column_name] = 0;
    else if (c.data_type === "boolean") valores[c.column_name] = false;
    else if (c.data_type === "date") valores[c.column_name] = "2030-01-01";
    else if (c.data_type.includes("timestamp")) valores[c.column_name] = new Date(CORTE - 1_000);
    else if (c.data_type === "uuid") valores[c.column_name] = randomUUID();
    else valores[c.column_name] = "teste";
  }
  return valores;
}

async function criarSolicitacao(
  trx: Knex.Transaction,
  protocolo: string,
  requisitanteId: string,
): Promise<string> {
  const categoria = (await trx("categories").first("category_id")) as { category_id: number };

  const valores = await valoresObrigatorios(trx, "requests", {
    protocol: protocolo,
    requester_id: requisitanteId,
    category_id: categoria.category_id,
    status_id: 1,
    priority_id: 1,
    created_at: new Date(criacao),
    request_id: 7201,
    created_by: "fixture",
  });
  const [row] = (await trx("requests").insert(valores, ["request_id"])) as { request_id: string }[];
  if (!row) throw new Error("Solicitação ausente");
  return row.request_id;
}

const esquema = "ops_" + randomUUID().replaceAll("-", "");
const db = knex({
  client: "pg",
  connection: { ...TEST_DB_CONFIG, options: "-c search_path=" + esquema + ",public" },
  pool: { min: 0, max: 6 },
});
const protocolo = "OPS-" + randomUUID().slice(0, 8);
const ciclo = protocolo + ":ciclo:c";
const execucao = ciclo + ":execucao:c";
let antiga: AtivacaoQualificada;
let requestId: number;
async function migration(nome: string) {
  const url = new URL("../../migrations/" + nome + ".js", import.meta.url);
  return (await import(url.href)) as {
    up: (t: Knex.Transaction) => Promise<void>;
    down: (t: Knex.Transaction) => Promise<void>;
  };
}
const nomePub = "20261215180000_create_sla_publication_state";
const nomeFila = "20261215160000_create_sla_evaluation_queue";
beforeAll(async () => {
  await testDb.raw("CREATE SCHEMA ??", [esquema]);
  await db.transaction(async (trx) => {
    expect((await trx.raw("select current_schema() as s")).rows[0].s).toBe(esquema);
    // Estruturas de entrada isoladas, sem copiar dados pessoais do laboratório.
    for (const t of [
      "requests",
      "audit_history",
      "users",
      "profiles",
      "profile_permissions",
      "details_professional",
    ])
      await trx.raw("CREATE TABLE ?? (LIKE public.?? INCLUDING ALL)", [t, t]);
    await (await migration("20261205120000_create_sla_policy_schema")).up(trx);
    await (await migration("20261205120300_adjust_sla_holidays_name_and_scope")).up(trx);
    await (await migration("20261204120000_create_sla_pauses")).up(trx);
    await (await migration("20261215120000_create_sla_evaluations")).up(trx);
    await (await migration(nomeFila)).up(trx);
    await (await migration(nomePub)).up(trx);
    requestId = Number(await criarSolicitacao(trx, protocolo, randomUUID()));
    antiga = await publicar(trx, 1, 240);
  });
});
beforeEach(async () => {
  await db("sla_evaluation_work").del();
  await db("sla_evaluations").del();
  await db("sla_evaluation_dispatch").update({
    next_batch_ms: null,
    capacity: null,
    aging_turn: false,
  });
});
afterAll(async () => {
  await db.destroy();
  await testDb.raw("DROP SCHEMA ?? CASCADE", [esquema]);
  expect(await testDb("pg_namespace").where({ nspname: esquema }).first()).toBeUndefined();
  await closeTestDb();
});
const limites: Limites = {
  maxConcorrencia: 2,
  tamanhoDoLote: 2,
  intervaloEntreLotesEmMs: 0,
  reservaInterativa: 1,
  esperaMaximaEmMs: 60000,
  duracaoLeaseEmMs: 30000,
};
function oferta(id: string, over: Partial<Oferta> = {}): Oferta {
  return {
    requestId,
    solicitacao: protocolo,
    ciclo,
    execucao,
    prioridade: 1,
    selecao: { agora: CORTE, horizonteEmMs: 1000 },
    acionamento: {
      agora: CORTE,
      corte: CORTE,
      janelaDeConsolidacaoEmMs: 0,
      limiteDeEsperaEmMs: 1000,
    },
    candidato: {
      solicitacao: protocolo,
      condicoesAtuais: ["A"],
      evidencia: "suficiente",
      elegibilidade: "elegivel",
    },
    eventos: [{ identidade: id, tipo: "status", instante: CORTE - 5, solicitacao: protocolo }],
    ...over,
  };
}
async function um() {
  const [l] = await adquirirLote(db, "A", limites);
  if (!l) throw new Error("Sem lease");
  return l;
}
async function expirar(l: Lease) {
  await db("sla_evaluation_work").where({ work_id: l.id }).update({ lease_until_ms: 1 });
}
function evidencias(instante = CORTE): EntradaOperacional {
  const ref = { ...corte, asOf: instante };
  const janela = { inicio: criacao, fim: instante };
  return {
    solicitacao: protocolo,
    corte: ref,
    instanteDaAquisicao: instante,
    configuracao: {
      lerGrade,
      criacao: {
        criacao: {
          identidade: "c",
          referencia: ref,
          conteudo: { natureza: "ordinaria", solicitacao: protocolo, instante: criacao },
        },
        historico: {
          estado: "presente",
          versoes: [antiga],
          atestados: [
            {
              identidade: "h",
              referencia: ref,
              conteudo: {
                solicitacao: protocolo,
                criacao: "c",
                instante: criacao,
                abrangencia: "integral",
              },
            },
          ],
        },
      },
    },
    provas: {
      identidade: "ensaio",
      referencia: ref,
      conteudo: {
        solicitacao: protocolo,
        ciclo,
        execucao,
        versao: antiga.conteudo.versao,
        identidade: {
          acontecimentos: [
            { identidade: "c", tipo: "criacao", instante: criacao, referencia: ref },
          ],
          coberturaDeAcontecimentos: "comprovada",
        },
        statusInicial: "1",
        destinoNoInstante: true,
        auditoria: { referencia: ref, evidencia: "hist", conhecida: [janela], completa: [janela] },
        registros: [],
        precedencias: [],
        coberturaDeSuspensoes: [janela],
        pausas: [],
        prioridade: { id: 1, evento: "c" },
        completudeDasMetas: "comprovada",
        coberturaDeSubstitutos: "comprovada",
        produtores: { id: "comp", grupo: "g", procedencia: "ensaio", evidencias: ["p"] },
        compatibilidade: {
          autoridade: "ensaio",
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
}
it("limite global, exclusividade, SKIP LOCKED e identidade composta", async () => {
  for (const [c, x] of [
    ["a:b", "c"],
    ["a", "b:c"],
    ["a", "c"],
    ["b", "c"],
  ] as const)
    expect(await enfileirar(db, oferta("igual", { ciclo: c, execucao: x }))).toBe("pendente");
  const lotes = await Promise.all(
    ["a", "b", "c"].map((w) => adquirirLote(db, w, { ...limites, tamanhoDoLote: 1 })),
  );
  const todos = lotes.flat();
  expect(todos).toHaveLength(2);
  expect(new Set(todos.map((l) => l.id)).size).toBe(2);
  for (const l of todos) await concluir(db, l, async () => null);
  await db.transaction(async (trx) => {
    const bloqueada = await trx("sla_evaluation_work").where({ pending: true }).forUpdate().first();
    const livres = await adquirirLote(db, "livre", limites);
    expect(livres).toHaveLength(1);
    expect(livres[0]?.id).not.toBe(bloqueada.work_id);
  });
});
it("acontecimento tardio durante lease preserva pendência, rejeita resultado e herda prioridade", async () => {
  const a = oferta("primeiro");
  expect(await enfileirar(db, a)).toBe("pendente");
  const l = await um();
  expect(await enfileirar(db, a)).toBe("duplicado");
  expect(await leaseValido(db, l)).toBe(true);
  const novo = oferta("tardio", {
    prioridadeHerdada: 99,
    eventos: [
      {
        identidade: "tardio",
        tipo: "pausa",
        solicitacao: protocolo,
        instante: 1,
        disponivelEm: CORTE,
      },
    ],
  });
  await enfileirar(db, novo);
  expect(await adquirirLote(db, "B", limites)).toEqual([]);
  const efeito = vi.fn(async () => null);
  expect(await concluir(db, l, efeito)).toBe(false);
  expect(efeito).not.toHaveBeenCalled();
  await devolver(db, l);
  const outro = await um();
  expect(outro.prioridade).toBe(99);
  expect(outro.eventos.map((e) => e.identidade)).toEqual(["primeiro", "tardio"]);
  expect(await concluir(db, outro, efeito)).toBe(true);
  expect(await enfileirar(db, novo)).toBe("duplicado");
  expect(await adquirirLote(db, "B", limites)).toEqual([]);
});
it("recupera interrupção, recusa token, executor e lease expirados e desfaz efeito incompleto", async () => {
  await enfileirar(db, oferta("interrompido"));
  const l = await um();
  expect(await concluir(db, { ...l, executor: "B" }, async () => null)).toBe(false);
  await expirar(l);
  expect(await concluir(db, l, async () => null)).toBe(false);
  const novo = await um();
  expect(novo.token).not.toBe(l.token);
  expect(await concluir(db, l, async () => null)).toBe(false);
  await expect(
    concluir(db, novo, async (trx) => {
      await trx("sla_evaluation_work").where({ work_id: l.id }).update({ priority: 999 });
      throw new Error("interrupção");
    }),
  ).rejects.toThrow("interrupção");
  expect(Number((await db("sla_evaluation_work").first()).priority)).toBe(1);
  expect(await concluir(db, novo, async () => null)).toBe(true);
  expect(await concluir(db, novo, async () => null)).toBe(false);
});
it("reserva, lote, intervalo global e promoção FIFO sob demanda contínua", async () => {
  const pagina = { visualizadas: [protocolo], proximaPagina: [] };
  const a = oferta("a", { execucao: "antiga" });
  await enfileirar(db, a);
  await db("sla_evaluation_work").update({ queued_ms: 1 });
  for (const x of ["i", "j", "k"])
    await enfileirar(
      db,
      oferta(x, { execucao: x, selecao: { ...a.selecao, pagina }, prioridade: 100 }),
    );
  const p = { ...limites, tamanhoDoLote: 1, intervaloEntreLotesEmMs: 60000 };
  const lote = await adquirirLote(db, "B", p);
  expect(lote).toHaveLength(1);
  expect(lote[0]?.execucao).not.toBe("antiga");
  expect(await adquirirLote(db, "C", p)).toEqual([]);
  await db("sla_evaluation_dispatch").update({ next_batch_ms: 1 });
  expect((await adquirirLote(db, "C", p)).map((l) => l.execucao)).toEqual(["antiga"]);
});
it("INT-006 e PER-001 reais, repetição idempotente, recuperação e previsão sem recomposição", async () => {
  const o = oferta("evento");
  const preparar = vi.fn(async () => evidencias());
  await enfileirar(db, o);
  const inicial = await executarAvaliacao(db, await um(), { verificar: async () => o, preparar });
  if (inicial.estado !== "recalculo") throw new Error(inicial.estado);
  const lista = await recuperarAvaliacoes(db, requestId);
  if (!lista.ok) throw new Error(lista.motivo);
  expect(lista.valor).toHaveLength(1);
  expect(lista.valor[0]).toMatchObject({
    evaluation_id: inicial.avaliacaoId,
    publicavel: true,
    consumed_ms: "61200000",
    target_ms: "14400000",
    classification: "violado",
  });
  expect(await enfileirar(db, o)).toBe("duplicado");
  const anterior = { instanteDeAvaliacao: CORTE, validoAte: CORTE + 5000, condicoes: ["A"] };
  for (const modo of ["recuperacao", "transicao-prevista"]) {
    const instante = CORTE + (modo === "recuperacao" ? 3000 : 500);
    const ofertaAtual = oferta("sem-evento", {
      eventos: [],
      anterior,
      candidato: { ...o.candidato, proximaTransicaoTemporal: instante },
      selecao: { ...o.selecao, pagina: { visualizadas: [protocolo], proximaPagina: [] } },
    });
    expect(await enfileirar(db, ofertaAtual)).toBe("pendente");
    const estado = {
      ...ofertaAtual,
      avaliacaoId: inicial.avaliacaoId,
      transicao: { avaliacaoId: inicial.avaliacaoId, instante, prova: "previsão externa" },
    };
    const resultado = await executarAvaliacao(db, await um(), {
      verificar: async () => estado,
      preparar,
    });
    expect(resultado).toMatchObject({ estado: modo, avaliacaoId: inicial.avaliacaoId });
  }
  expect(preparar).toHaveBeenCalledTimes(1);
  expect(await db("sla_evaluations")).toHaveLength(1);
});
it("invalidação enquanto INT-006 calcula impede gravação obsoleta", async () => {
  const o = oferta("a");
  await enfileirar(db, o);
  const l = await um();
  const r = await executarAvaliacao(db, l, {
    verificar: async () => o,
    preparar: async () => {
      const e = evidencias();
      return {
        ...e,
        configuracao: {
          ...e.configuracao,
          lerGrade: async (v, c) => {
            await enfileirar(db, oferta("b"));
            return lerGrade(v, c);
          },
        },
      };
    },
  });
  expect(r.estado).toBe("obsoleto");
  expect(await db("sla_evaluations")).toHaveLength(0);
  expect((await um()).eventos.map((x) => x.identidade)).toEqual(["a", "b"]);
});
it("migration da fila reversível em schema transacional isolado", async () => {
  const local = "reversao_" + randomUUID().replaceAll("-", "");
  const m = await migration(nomeFila);
  const fim = new Error("rollback");
  await expect(
    db.transaction(async (trx) => {
      await trx.raw("CREATE SCHEMA ??", [local]);
      await trx.raw("SET LOCAL search_path TO ??, ??, public", [local, esquema]);
      await m.up(trx);
      expect(await trx("pg_tables").where({ schemaname: local })).toHaveLength(3);
      await m.down(trx);
      expect(await trx("pg_tables").where({ schemaname: local })).toHaveLength(0);
      throw fim;
    }),
  ).rejects.toBe(fim);
  expect(await db("pg_namespace").where({ nspname: local })).toHaveLength(0);
});
it("expiração durante o efeito reverte a transação e tokens são exclusivos por item", async () => {
  for (const x of ["x", "y"]) await enfileirar(db, oferta(x, { execucao: x }));
  const [a, b] = await adquirirLote(db, "A", limites);
  if (!a || !b) throw new Error("Lote incompleto");
  expect(await concluir(db, { ...a, token: b.token }, async () => null)).toBe(false);
  expect(
    await concluir(db, a, async (trx) => {
      await trx("sla_evaluation_work")
        .where({ work_id: a.id })
        .update({ priority: 999, lease_until_ms: 1 });
      return null;
    }),
  ).toBe(false);
  expect(await leaseValido(db, a)).toBe(true);
  expect(Number((await db("sla_evaluation_work").where({ work_id: a.id }).first()).priority)).toBe(
    1,
  );
});
it("prioridade herdada em duplicata e revalidação sem composição", async () => {
  const o = oferta("a");
  await enfileirar(db, oferta("b", { execucao: "outra", prioridade: 20 }));
  await enfileirar(db, o);
  expect(await enfileirar(db, { ...o, prioridadeHerdada: 30 })).toBe("duplicado");
  const [l] = await adquirirLote(db, "A", { ...limites, tamanhoDoLote: 1 });
  if (!l) throw new Error("Sem lease");
  expect(l.execucao).toBe(o.execucao);
  const preparar = vi.fn(async () => evidencias());
  expect(
    await executarAvaliacao(db, l, {
      verificar: async () => ({ ...o, candidato: { ...o.candidato, elegibilidade: "suspensa" } }),
      preparar,
    }),
  ).toEqual({ estado: "inelegivel" });
  expect(preparar).not.toHaveBeenCalled();
  expect((await um()).execucao).toBe("outra");
});

const estrategias: Estrategias = {
  antecedenciaEmMs: 200,
  prioridades: { atual: 30, seguinte: 20, externa: 10 },
  reconciliar: false,
  recursos: "ocioso",
};
function item(delta = 0): Item {
  const a = oferta("x");
  const agora = CORTE + delta;
  return {
    ...a,
    eventos: [],
    politica: Number(antiga.conteudo.versao),
    tecnologia: "v1",
    calendario: "j1",
    revisaoDasEvidencias: "r1",
    validoAte: CORTE + 800,
    impactoGlobal: false,
    selecao: { ...a.selecao, agora, expediente: [{ inicio: CORTE + 100, fim: CORTE + 1000 }] },
    acionamento: { ...a.acionamento, agora, corte: agora },
    candidato: { ...a.candidato, proximaTransicaoTemporal: CORTE + 500 },
    previsao: { instante: CORTE + 500, validaAte: CORTE + 700, prova: "projeção qualificada" },
  };
}
it("OPS-004 compartilha uma única composição entre antecipação, acessos concorrentes e transição", async () => {
  const aquisicao = vi.spyOn(contexto, "adquirirContextoDaSolicitacao");
  const compor = vi.spyOn(composicao, "avaliarOperacao");
  const calcular = vi.spyOn(consumo, "cooperar");
  try {
    let x = item();
    const preparar = vi.fn(async () => evidencias());
    const fontes = { verificar: async () => x, preparar, ceder: () => false };
    const executar = () => processarAtualizacoes(db, "A", limites, estrategias, fontes);
    const oferecer = () => solicitarAtualizacoes(db, [x], estrategias);
    expect((await oferecer()).antecipados).toBe(1);
    const pagina = { visualizadas: [protocolo], proximaPagina: [] };
    x = { ...x, selecao: { ...x.selecao, pagina } };
    const acessos = await Promise.all([oferecer(), oferecer(), oferecer()]);
    expect(acessos.map((a) => a.duplicado)).toEqual([1, 1, 1]);
    const lotes = await Promise.all([executar(), executar()]);
    expect(lotes.flatMap((l) => l.resultados)).toMatchObject([
      { status: "fulfilled", value: { estado: "recalculo" } },
    ]);
    for (const [delta, horizonteEmMs, estado] of [
      [1, 10, "recuperacao"],
      [2, 1000, "previsao"],
      [500, 1000, "transicao-prevista"],
    ] as const) {
      const y = item(delta);
      x = { ...y, previsao: undefined, selecao: { ...y.selecao, horizonteEmMs, pagina } };
      expect((await oferecer()).pendente).toBe(1);
      const r = await executar();
      expect(r.resultados).toMatchObject([{ status: "fulfilled", value: { estado } }]);
      expect(r.indicadores[estado]).toBe(1);
    }
    for (const f of [preparar, aquisicao, compor, calcular]) expect(f).toHaveBeenCalledTimes(1);
    const linhas = await db("sla_evaluations");
    expect(linhas).toHaveLength(1);
    expect(linhas[0].corte.getTime()).toBe(CORTE);
    expect(linhas[0].proveniencia.reuso.previsao.instante).toBe(CORTE + 500);
    const vencida = item(900);
    expect(
      (await solicitarAtualizacoes(db, [vencida], { ...estrategias, reconciliar: true })).residuais,
    ).toBe(1);
    expect((await um()).modalidade).toBe("recalculo");
  } finally {
    vi.restoreAllMocks();
  }
});
it("OPS-004 preserva o lote silencioso sob pressão, cessão, falha e interrupção", async () => {
  const a = item();
  const interativa = {
    ...a,
    execucao: "visivel",
    selecao: { ...a.selecao, pagina: { visualizadas: [protocolo], proximaPagina: [] } },
  };
  await solicitarAtualizacoes(db, [a, interativa], estrategias);
  const fontes = {
    verificar: async () => a,
    preparar: async () => evidencias(),
    ceder: () => true,
  };
  const r = await processarAtualizacoes(
    db,
    "A",
    limites,
    { ...estrategias, recursos: "interativo" },
    fontes,
  );
  expect(r.indicadores).toMatchObject({ pendentes: 2, cedido: 1 });
  expect(
    (await db("sla_evaluation_work").where({ execution_ref: "visivel" }).first()).lease_token,
  ).toBeNull();
  const [l] = await adquirirLote(db, "B", { ...limites, tamanhoDoLote: 1 });
  if (!l) throw new Error("Sem trabalho");
  expect(l.execucao).toBe("visivel");
  await expirar(l);
  const pausa = await processarAtualizacoes(
    db,
    "C",
    limites,
    { ...estrategias, recursos: "pausado" },
    fontes,
  );
  expect(pausa.indicadores).toMatchObject({ interrompidos: 1, pendentes: 2 });
  const falha = await processarAtualizacoes(db, "D", limites, estrategias, {
    ...fontes,
    ceder: () => false,
    verificar: async () => {
      throw new Error("fonte indisponível");
    },
  });
  expect(falha.indicadores).toMatchObject({ falhas: 2, pendentes: 2, interrompidos: 0 });
  expect((await adquirirLote(db, "E", limites)).map((t) => t.execucao)).toEqual([
    "visivel",
    execucao,
  ]);
});
it("OPS-004 reconcilia evidências e reúne evento, demanda e impacto externo", async () => {
  const a = item();
  const p = { ...estrategias, recursos: "normal" as const, reconciliar: true };
  const lacunas = await solicitarAtualizacoes(
    db,
    ["divergente", "insuficiente"].map((evidencia) => ({
      ...a,
      candidato: { ...a.candidato, evidencia: evidencia as "divergente" | "insuficiente" },
    })),
    p,
  );
  expect(lacunas).toMatchObject({ divergente: 1, insuficiente: 1, ignorado: 2 });
  const global = { ...a, impactoGlobal: true };
  const evento = { ...a, eventos: oferta("modificador").eventos };
  await solicitarAtualizacoes(db, [global, evento, evento], p);
  const l = await um();
  expect(l.eventos.map((e) => e.identidade)).toEqual(["modificador"]);
  expect(l.prioridade).toBe(10);
  expect(await adquirirLote(db, "outro", limites)).toEqual([]);
  await devolver(db, l);
  const r = await processarAtualizacoes(db, "A", limites, p, {
    verificar: async () => a,
    preparar: async () => evidencias(),
    ceder: () => false,
  });
  expect(r.indicadores).toMatchObject({ recalculo: 1, pendentes: 0 });
});
it("OPS-004 acesso posterior ao evento preserva o lease e herda demanda sem novo cálculo", async () => {
  const a = item();
  const evento = { ...a, eventos: oferta("evento-inicial").eventos };
  await solicitarAtualizacoes(db, [evento], estrategias);
  const l = await um();
  const b = item(1);
  const pagina = {
    ...b,
    selecao: { ...b.selecao, pagina: { visualizadas: [], proximaPagina: [protocolo] } },
  };
  expect((await solicitarAtualizacoes(db, [pagina], estrategias)).duplicado).toBe(1);
  expect(await leaseValido(db, l)).toBe(true);
  await devolver(db, l);
  const retomado = await um();
  expect(retomado.prioridade).toBe(20);
  expect(retomado.geracao).toBe(l.geracao);
  expect(retomado.eventos).toEqual(evento.eventos);
});
it("OPS-004 registra modificador descoberto ao revalidar e retoma sem cálculo obsoleto", async () => {
  const a = item();
  await solicitarAtualizacoes(db, [a], estrategias);
  const preparar = vi.fn(async () => evidencias());
  const fontes = {
    verificar: async () => ({ ...a, eventos: oferta("descoberto").eventos }),
    preparar,
    ceder: () => false,
  };
  const executar = () => processarAtualizacoes(db, "A", limites, estrategias, fontes);
  expect((await executar()).indicadores).toMatchObject({ obsoleto: 1, pendentes: 1 });
  expect(preparar).not.toHaveBeenCalled();
  expect((await executar()).indicadores).toMatchObject({ recalculo: 1, pendentes: 0 });
  expect(preparar).toHaveBeenCalledTimes(1);
  expect((await db("sla_evaluations").first()).proveniencia.eventos).toEqual(["descoberto"]);
});

const outroProtocolo = "PUB-" + randomUUID().slice(0, 8);
const usuario = 801;
const profissional = randomUUID();
async function acessoPub() {
  await db("sla_publication_state").del();
  await db("profile_permissions").del();
  await db("details_professional").del();
  await db("users").del();
  await db("profiles").del();
  await db("profiles").insert({ profile_id: 801, name: "Observador", is_active: true });
  await db("users").insert({
    user_id: usuario,
    profile_id: 801,
    full_name: "Observador",
    email: "pub@example.test",
    password_hash: "fixture",
    is_active: true,
  });
  await db("profile_permissions").insert({
    profile_id: 801,
    permission_key: "queue:read",
    custody: "assigned",
  });
  await db("details_professional").insert({ professional_id: profissional, user_id: usuario });
  await db("requests").where({ request_id: requestId }).update({ professional_id: profissional });
  if (!(await db("requests").where({ request_id: 7202 }).first())) {
    const original = await db("requests").where({ request_id: requestId }).first();
    await db("requests").insert({
      ...original,
      request_id: 7202,
      protocol: outroProtocolo,
      professional_id: null,
      requester_id: randomUUID(),
    });
  }
}
const visao = {
  usuario,
  identidade: "consulta",
  classes: ["em-curso", "violado"],
  janelaEmMs: 60000,
} as const;
const consultaPub = (d = 0) => ({
  agora: CORTE + d,
  corte: CORTE + d,
  inicio: 0,
  tamanho: 1,
  estrategias,
});
function ambiente() {
  let agora = CORTE;
  let timer: { quando: number; rodar: () => Promise<void> } | undefined;
  const comunicar = vi.fn(
    async (_aviso: Parameters<Parameters<typeof abrirPublicacao>[2]["comunicar"]>[0]) => {},
  );
  const porta = {
    agora: () => agora,
    comunicar,
    agendar: (ms: number, rodar: () => Promise<void>) => {
      timer = { quando: agora + ms, rodar };
      return () => {
        timer = undefined;
      };
    },
  };
  return {
    porta,
    comunicar,
    avancar: async (d: number) => {
      agora = CORTE + d;
      if (timer && timer.quando <= agora) {
        const t = timer;
        timer = undefined;
        await t.rodar();
      }
    },
  };
}
function outroItem(d = 0): Item {
  const x = item(d);
  return {
    ...x,
    requestId: 7202,
    solicitacao: outroProtocolo,
    ciclo: "C2",
    execucao: "E2",
    candidato: { ...x.candidato, solicitacao: outroProtocolo },
  };
}
async function persistirPub(i: Item, classification: string) {
  const t = i.acionamento.corte;
  const r = await registrarAvaliacao(db, {
    requestId: i.requestId,
    execucaoRef: i.execucao,
    cicloRef: i.ciclo,
    policyVersionId: i.politica,
    instanteAvaliacao: t,
    corte: t,
    knowledgeState: "determinado",
    publicavel: true,
    classification,
    targetMs: 100,
    percentual: classification === "violado" ? 101 : 50,
    consumedMs: classification === "violado" ? 101 : 50,
    balanceMs: classification === "violado" ? -1 : 50,
    proveniencia: { reuso: planejarAtualizacao(i, estrategias).condicoes.reuso },
  });
  if (!r.ok) throw new Error(r.motivo);
  return r.valor.evaluationId;
}
it("PUB-004 snapshot inclui custódia, concessões e PER mesmo com substituição concorrente", async () => {
  await acessoPub();
  const a = await persistirPub(item(), "em-curso");
  await persistirPub(outroItem(), "violado");
  const { porta } = ambiente();
  const observador = abrirPublicacao(db, visao, porta);
  const fonte = async () => [item(1), outroItem(1)];
  const anterior = await observador.publicar(consultaPub(1), async (trx, permitidos) => {
    expect([...permitidos.keys()]).toEqual([requestId]);
    const pid = (await trx.raw("select pg_backend_pid() as pid")).rows[0].pid;
    expect((await db.raw("select pg_backend_pid() as pid")).rows[0].pid).not.toBe(pid);
    await persistirPub(item(1), "violado");
    await db("profile_permissions").update({ custody: "all" });
    return fonte();
  });
  expect(anterior).toMatchObject({
    total: 1,
    linhas: [{ avaliacaoId: a, classificacao: "em-curso" }],
  });
  const depois = await observador.publicar(consultaPub(1), fonte);
  expect(depois).toMatchObject({ total: 2, linhas: [{ classificacao: "violado" }] });
  await db("profile_permissions").del();
  await expect(observador.publicar(consultaPub(1), fonte)).rejects.toThrow("não autorizado");
});
it("PUB-004 projeção OPS-004 aplica no marco, sem outra composição, evento pendente invalida", async () => {
  await acessoPub();
  const x = item();
  const ofertaPub = { ...x, previsao: { ...x.previsao!, classificacao: "no-limite" as const } };
  await solicitarAtualizacoes(db, [ofertaPub], estrategias);
  const espioes = [
    vi.spyOn(contexto, "adquirirContextoDaSolicitacao"),
    vi.spyOn(composicao, "avaliarOperacao"),
    vi.spyOn(consumo, "cooperar"),
  ];
  try {
    const r = await processarAtualizacoes(db, "A", limites, estrategias, {
      verificar: async () => ofertaPub,
      preparar: async () => evidencias(),
      ceder: () => false,
    });
    expect(r.indicadores.recalculo).toBe(1);
    const { porta } = ambiente();
    const leitor = abrirPublicacao(db, { ...visao, classes: ["violado", "no-limite"] }, porta);
    const ler = (d: number) => leitor.publicar(consultaPub(d), async () => [item(d)]);
    expect((await ler(499)).linhas[0]).toMatchObject({ classificacao: "violado", corte: CORTE });
    expect((await ler(500)).linhas[0]).toMatchObject({
      classificacao: "no-limite",
      corte: CORTE,
      transicao: { instante: CORTE + 500 },
    });
    expect((await ler(501)).total).toBe(1);
    await solicitarAtualizacoes(
      db,
      [
        {
          ...item(502),
          eventos: [
            { identidade: "mudou", tipo: "status", solicitacao: protocolo, instante: CORTE + 502 },
          ],
        },
      ],
      estrategias,
    );
    expect((await ler(502)).total).toBe(0);
    for (const f of espioes) expect(f).toHaveBeenCalledTimes(1);
    expect(await db("sla_evaluations")).toHaveLength(1);
  } finally {
    vi.restoreAllMocks();
  }
});
it("PUB-004 janela controlada de consolidação, páginas, retomada, deduplicação e confirmação seletiva", async () => {
  await acessoPub();
  await db("profile_permissions").update({ custody: "all" });
  await persistirPub(item(), "em-curso");
  await persistirPub(outroItem(), "violado");
  const amb = ambiente();
  let o = abrirPublicacao(db, visao, amb.porta);
  const ler = (d: number, inicio = 0) =>
    o.publicar({ ...consultaPub(d), inicio }, async () => [item(d), outroItem(d)]);
  expect(await ler(0)).toMatchObject({ total: 2, linhas: [{ requestId }] });
  expect((await ler(0, 1)).linhas[0]?.requestId).toBe(7202);
  await amb.avancar(100);
  await persistirPub(outroItem(100), "cumprido");
  expect((await ler(100)).total).toBe(1);
  o.fechar();
  o = abrirPublicacao(db, visao, amb.porta);
  await o.retomar();
  await amb.avancar(59999);
  expect(amb.comunicar).not.toHaveBeenCalled();
  await amb.avancar(60000);
  expect(amb.comunicar).toHaveBeenCalledTimes(1);
  const aviso = amb.comunicar.mock.calls[0]![0];
  expect(aviso).toMatchObject({ quantidadeDeSolicitacoes: 2, sincronizada: false, global: true });
  expect(aviso.alteracoes).toHaveLength(3);
  await persistirPub(outroItem(200), "violado");
  expect((await ler(200)).total).toBe(2);
  expect(await o.confirmar(aviso.recibo)).toBe(true);
  expect(await o.confirmar(aviso.recibo)).toBe(false);
  await amb.avancar(120000);
  expect(amb.comunicar).toHaveBeenCalledTimes(2);
  const posterior = amb.comunicar.mock.calls[1]![0];
  expect(posterior.solicitacoes).toEqual(["7202"]);
  o.fechar();
  o = abrirPublicacao(db, visao, amb.porta);
  await o.retomar();
  expect(amb.comunicar.mock.calls[2]![0].recibo).toBe(posterior.recibo);
  expect(await o.confirmar(posterior.recibo)).toBe(true);
  await o.retomar();
  expect(amb.comunicar).toHaveBeenCalledTimes(3);
});
it("PUB-004 deduplica concorrência, conta solicitações distintas e revalida custódia ao comunicar", async () => {
  await acessoPub();
  await db("profile_permissions").update({ custody: "all" });
  const segundo = { ...item(), execucao: "segunda" };
  await persistirPub(item(), "em-curso");
  await persistirPub(segundo, "em-curso");
  await persistirPub(outroItem(), "violado");
  const a = ambiente(),
    b = ambiente();
  const primeira = abrirPublicacao(db, visao, a.porta),
    segunda = abrirPublicacao(db, visao, b.porta);
  const fonte = vi.fn(async () => [item(), segundo, outroItem()]);
  const snapshots = await Promise.all([
    primeira.publicar(consultaPub(), fonte),
    segunda.publicar(consultaPub(), fonte),
  ]);
  for (const s of snapshots) {
    expect(s.total).toBe(2);
    expect(s.linhas).toHaveLength(2);
  }
  expect(fonte).toHaveBeenCalledTimes(2);
  await db("profile_permissions").update({ custody: "assigned" });
  await Promise.all([a.avancar(60000), b.avancar(60000)]);
  const chamadas = [...a.comunicar.mock.calls, ...b.comunicar.mock.calls];
  expect(chamadas).toHaveLength(1);
  expect(chamadas[0]![0].solicitacoes).toEqual([String(requestId)]);
  expect(chamadas[0]![0].alteracoes).toHaveLength(1);
});
it("PUB-004 reverte a estrutura em schema isolado", async () => {
  const local = "reversao_" + randomUUID().replaceAll("-", "");
  const m = await migration(nomePub);
  await db.transaction(async (trx) => {
    await trx.raw("CREATE SCHEMA ??", [local]);
    await trx.raw("SET LOCAL search_path TO ??, ??, public", [local, esquema]);
    await m.up(trx);
    expect(await trx("pg_tables").where({ schemaname: local })).toHaveLength(1);
    await m.down(trx);
    expect(await trx("pg_tables").where({ schemaname: local })).toHaveLength(0);
    await trx.raw("DROP SCHEMA ??", [local]);
  });
});
it("PUB-004 entrega ao fim de 60 segundos reais sem novo acontecimento", async () => {
  await acessoPub();
  await persistirPub(item(), "em-curso");
  const entrega = Promise.withResolvers<number>();
  const o = abrirPublicacao(db, visao, {
    agora: Date.now,
    agendar: agendarPrazo(entrega.reject),
    comunicar: async (aviso) => {
      entrega.resolve(Date.now() - aviso.janela.inicio);
    },
  });
  try {
    await o.publicar(consultaPub(), async () => [item()]);
    const decorrido = await entrega.promise;
    console.info("PUB-004 entrega em ms", decorrido);
    expect(decorrido).toBeGreaterThanOrEqual(60000);
  } finally {
    o.fechar();
  }
}, 75000);

it("RES-001 RF14, jornada, projeção derivada, publicação, invalidação e histórico no mesmo percurso", async () => {
  await acessoPub();
  const inicio = dia(8, 13),
    marco = dia(8, 17) + 1800000;
  const pausa = randomUUID();
  await db("sla_pauses").insert({
    pause_id: pausa,
    request_id: requestId,
    reason: "requester",
    justification: "aguarda retorno",
    dependency_description: "documentação",
    created_at: new Date(dia(8, 12)),
    started_at: new Date(dia(8, 12) + 900000),
    ended_at: new Date(dia(8, 12) + 2700000),
  });
  try {
    let agora = inicio;
    function candidato(): Item {
      const a = item(agora - CORTE);
      return {
        ...a,
        previsao: undefined,
        candidato: { ...a.candidato, proximaTransicaoTemporal: undefined },
        validoAte: dia(8, 19),
        selecao: {
          agora,
          horizonteEmMs: 6 * 3600000,
          pagina: { visualizadas: [protocolo], proximaPagina: [] },
        },
      };
    }
    const preparar = vi.fn(async () => {
      const e = evidencias(agora);
      const provas = e.provas!;
      return {
        ...e,
        provas: {
          ...provas,
          conteudo: {
            ...provas.conteudo,
            pausas: [
              {
                id: pausa,
                pertenca: {
                  solicitacao: protocolo,
                  ciclo,
                  execucao,
                  evidencia: ["registro-de-pertenca"] as const,
                },
              },
            ],
          },
        },
      };
    });
    const rodada = (worker: string) =>
      processarAtualizacoes(db, worker, limites, estrategias, {
        verificar: async () => candidato(),
        preparar,
        ceder: () => false,
      });
    await solicitarAtualizacoes(db, [candidato()], estrategias);
    const lotes = await Promise.all([rodada("A"), rodada("B")]);
    expect(lotes.flatMap((l) => l.resultados)).toMatchObject([
      { status: "fulfilled", value: { estado: "recalculo" } },
    ]);
    const primeira = await db("sla_evaluations").first();
    // Feriado no dia 7. Dia 8, 12–13 UTC menos pausa de 30 min.
    // Restam 3h30 úteis, com almoço 15–16. Igualdade às 17:30.
    expect(primeira).toMatchObject({
      publicavel: true,
      consumed_ms: "1800000",
      target_ms: "14400000",
      classification: "em-curso",
      proveniencia: {
        prioridade: { id: 1, evento: "c" },
        reuso: { previsao: { instante: marco, validaAte: marco, classificacao: "no-limite" } },
      },
    });
    const amb = ambiente();
    const abrir = () =>
      abrirPublicacao(db, { ...visao, classes: ["em-curso", "no-limite", "violado"] }, amb.porta);
    let pub = abrir();
    const ler = () => pub.publicar(consultaPub(agora - CORTE), async () => [candidato()]);
    expect((await ler()).linhas[0]?.classificacao).toBe("em-curso");
    agora = marco;
    await solicitarAtualizacoes(db, [candidato()], estrategias);
    expect((await rodada("B")).indicadores["transicao-prevista"]).toBe(1);
    expect((await ler()).linhas[0]?.classificacao).toBe("no-limite");
    expect(preparar).toHaveBeenCalledTimes(1);
    pub.fechar();
    pub = abrir();
    await pub.retomar();
    await amb.avancar(60000);
    const aviso = amb.comunicar.mock.calls[0]![0];
    expect(aviso.quantidadeDeSolicitacoes).toBe(1);
    expect(aviso.alteracoes).toHaveLength(2);
    agora = marco + 1;
    await solicitarAtualizacoes(
      db,
      [
        {
          ...candidato(),
          eventos: [
            {
              identidade: "retorno",
              tipo: "pausa",
              solicitacao: protocolo,
              instante: dia(8, 12),
              disponivelEm: agora,
            },
          ],
        },
      ],
      estrategias,
    );
    expect((await ler()).total).toBe(0);
    expect((await rodada("C")).indicadores.recalculo).toBe(1);
    expect((await ler()).linhas[0]?.classificacao).toBe("violado");
    expect(await pub.confirmar(aviso.recibo)).toBe(true);
    await amb.avancar(120000);
    expect(amb.comunicar).toHaveBeenCalledTimes(2);
    const historico = await recuperarAvaliacoes(db, requestId);
    if (!historico.ok) throw new Error(historico.motivo);
    expect(historico.valor).toHaveLength(2);
    expect(historico.valor[1]).toMatchObject({
      evaluation_id: primeira.evaluation_id,
      classification: "em-curso",
      superseded_by: historico.valor[0]?.evaluation_id,
    });
    expect(historico.valor[0]?.consumed_ms).toBe("14400001");
    pub.fechar();
  } finally {
    await db("sla_pauses").where({ pause_id: pausa }).del();
  }
});
it("RES-001 migration original RF14 reverte no schema isolado preservando o ledger público", async () => {
  const m = await migration("20261204120000_create_sla_pauses");
  const local = "rf14_" + randomUUID().replaceAll("-", "");
  const oid = async () =>
    (await db.raw("SELECT 'public.sla_pauses'::regclass::oid as id")).rows[0].id;
  const antes = await oid();
  await db.transaction(async (trx) => {
    await trx.raw("CREATE SCHEMA ??", [local]);
    await trx.raw("SET LOCAL search_path TO ??, ??, public", [local, esquema]);
    await m.up(trx);
    expect(
      await trx("pg_tables").where({ schemaname: local, tablename: "sla_pauses" }),
    ).toHaveLength(1);
    await m.down(trx);
    await trx.raw("DROP SCHEMA ??", [local]);
  });
  expect(await oid()).toEqual(antes);
});
