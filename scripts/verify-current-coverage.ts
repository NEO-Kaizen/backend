/**
 * Cenário determinístico de cobertura do produtor corrente.
 *
 * Pré-requisito: banco isolado migrado e semeado, apontado por DB_*.
 * Executar fora do diretório do repositório para que o `.env` de
 * desenvolvimento não substitua o banco do ensaio.
 *
 * Universo maior que três vezes o lote, casos distribuídos por request_id,
 * avaliador real para o caminho principal e falhas controladas por wrapper.
 */
import knex from "knex";

const db = knex({
  client: "pg",
  connection: {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  },
});
let consultasSql = 0;
db.on("query", () => {
  consultasSql++;
});

const { processCurrentBatch, evaluateWithOperationalEngine } =
  await import("../src/modules/sla/slaCurrentProducer.ts");
const { selectDueRequests } = await import("../src/modules/sla/slaCurrentProgress.repository.ts");
const { captureValidityWitness, saveCurrentResult } =
  await import("../src/modules/sla/slaCurrentResult.repository.ts");

const LOTE = 6;
const VERIFICACAO_MS = 500;
const FALHA_BASE_MS = 200;
const FALHA_MAX_MS = 800;
const CICLOS = 30;
const PRIMEIRO_ID = 990101;
const CASOS = [
  "valido",
  "ausente",
  "expirado",
  "invalidado",
  "indeterminado",
  "falha-persistente",
  "valido",
  "ausente",
  "expirado",
  "invalidado",
  "indeterminado",
  "falha-transitoria",
  "valido",
  "ausente",
  "expirado",
  "invalidado",
  "indeterminado",
  "falha-persistente",
  "valido",
] as const;
const ids = CASOS.map((_, i) => PRIMEIRO_ID + i);
const idNovo = PRIMEIRO_ID + CASOS.length;
const casoPorId = new Map<number, string>([
  ...ids.map((id, i) => [id, CASOS[i]!] as const),
  [idNovo, "novo-durante-processamento"],
]);
const falhas = new Set(ids.filter((id) => casoPorId.get(id)?.startsWith("falha")));
const transitoria = ids.find((id) => casoPorId.get(id) === "falha-transitoria")!;
const todos = [...ids, idNovo];

function linhaDaSolicitacao(id: number, protocolo: string) {
  return {
    request_id: id,
    protocol: protocolo,
    requester_id: "",
    category_id: 0,
    status_id: 1,
    priority_id: 1,
    title: "Cenário R03 " + id,
    request_type: "Automação",
    process_name: "Processo",
    need_description: "N",
    problem_opportunity: "P",
    expected_result: "R",
    justification: "J",
    process_description: "D",
    process_steps: "S",
    systems_used: "S",
    execution_frequency: "Diário",
    approximate_volume: "1",
    people_involved: 1,
    average_duration: "1h",
    estimated_monthly_effort: 1,
    has_manual_controls: false,
    main_risks: "R",
    client_impact: "I",
    operational_impact: "Médio",
    desired_deadline: "2099-12-31",
    perceived_criticality: "Alta",
    created_by: "cenario-r03@example.invalid",
    created_at: new Date(),
  };
}

async function limpar() {
  await db("sla_current_results").whereIn("request_id", todos).del();
  await db("sla_current_producer_progress").whereIn("request_id", todos).del();
  await db("requests").whereIn("request_id", todos).del();
}

async function inserirSolicitacoes(categoria: number, requester: string) {
  await db("requests").insert(
    ids.map((id) => ({
      ...linhaDaSolicitacao(id, "TESTE-R03-" + String(id).padStart(4, "0")),
      requester_id: requester,
      category_id: categoria,
    })),
  );
}

async function prepararEstado(id: number, now: number) {
  const caso = casoPorId.get(id);
  const witness = await captureValidityWitness(db, id);
  const comum = {
    requestId: id,
    executionRef: "exec-r03",
    cycleRef: "ciclo-r03",
    knowledgeState: "determinado" as const,
    publicavel: true,
    classification: "em-curso" as const,
    corte: now - 1000,
    evaluatedAt: now - 1000,
    validUntil: now + 300_000,
    witness,
    reasons: [],
    provenance: { origem: "cenario-r03" },
  };
  if (caso === "valido") {
    await saveCurrentResult(db, comum);
  } else if (caso === "expirado") {
    await saveCurrentResult(db, {
      ...comum,
      corte: now - 2000,
      evaluatedAt: now - 2000,
      validUntil: now - 1,
    });
  } else if (caso === "indeterminado") {
    await saveCurrentResult(db, {
      ...comum,
      knowledgeState: "insuficiente",
      publicavel: false,
      classification: undefined,
      reasons: [{ estado: "insuficiente", lacunas: ["cenário controlado"] }],
    });
  } else if (caso === "invalidado") {
    await saveCurrentResult(db, comum);
    await db("requests")
      .where({ request_id: id })
      .update({ updated_at: new Date(now + 1) });
  }
}

await limpar();
// O cenário é dono do universo nesta base descartável: nenhuma solicitação
// semeada participa da seleção, e nenhum dado é alterado para favorecer casos.
await db.transaction(async (trx) => {
  await trx.raw("TRUNCATE TABLE requests RESTART IDENTITY CASCADE");
});
const categoria = await db("categories").first("category_id");
if (!categoria) throw new Error("Categoria ausente");
const emailSolicitante = "cobertura-r03@example.invalid";
await db("requesters")
  .insert({
    full_name: "Solicitante Cobertura R03",
    corporate_email: emailSolicitante,
    area: "TI",
    department: "TI",
    manager_name: "Gestor",
  })
  .onConflict("corporate_email")
  .ignore();
const requester = await db("requesters")
  .where({ corporate_email: emailSolicitante })
  .first("requester_id");
if (!requester) throw new Error("Solicitante não criado");
await inserirSolicitacoes(categoria.category_id, requester.requester_id);

const nowInicial = Date.now();
for (const id of ids) await prepararEstado(id, nowInicial);

const chamadasAvaliador = new Map<number, number>();
const evaluate = async (entrada: {
  requestId: number;
  protocol: string;
  now: number;
  lookup: never;
  witness?: Record<string, unknown>;
}) => {
  const n = (chamadasAvaliador.get(entrada.requestId) ?? 0) + 1;
  chamadasAvaliador.set(entrada.requestId, n);
  if (falhas.has(entrada.requestId)) {
    if (entrada.requestId !== transitoria || n <= 2)
      throw new Error("falha controlada do avaliador");
  }
  return evaluateWithOperationalEngine(db, entrada, {
    baseTtlMs: 600_000,
    indeterminateTtlMs: 600_000,
  });
};

const ciclos: Array<Record<string, unknown>> = [];
let now = nowInicial + 1;
let novoInserido = false;
for (let ciclo = 1; ciclo <= CICLOS; ciclo++) {
  now += 100;
  if (ciclo === 5) {
    await db("requests").insert({
      ...linhaDaSolicitacao(idNovo, "TESTE-R03-" + idNovo),
      requester_id: requester.requester_id,
      category_id: categoria.category_id,
    });
    novoInserido = true;
  }
  const selecao = await selectDueRequests(db, { now, limit: LOTE });
  const sqlAntes = consultasSql;
  const indicadores = await processCurrentBatch(db, {
    now,
    limit: LOTE,
    evaluate,
    verificationIntervalMs: VERIFICACAO_MS,
    failureBaseMs: FALHA_BASE_MS,
    failureMaxMs: FALHA_MAX_MS,
  });
  ciclos.push({
    ciclo,
    now,
    universoAberto: indicadores.openUniverse,
    universoElegivel: indicadores.eligibleUniverse,
    selecionadas: selecao.selected.map((x) => x.requestId),
    verificacoesDeValidade: indicadores.checked,
    reutilizadas: indicadores.reused,
    produzidas: indicadores.produced,
    indeterminadas: indicadores.indeterminate,
    falhas: indicadores.failed,
    rejeicoes: indicadores.rejected,
    adiadas: indicadores.deferred,
    semResultadoCorrente: indicadores.withoutCurrentResult,
    consultasSql: consultasSql - sqlAntes,
    duracaoMs: indicadores.durationMs,
  });
}

const progresso = await db("sla_current_producer_progress")
  .whereIn("request_id", todos)
  .orderBy("request_id");
const matriz = todos.map((id) => {
  const p = progresso.find((x) => Number(x.request_id) === id);
  const selecionadoEm = ciclos
    .filter((c) => (c.selecionadas as number[]).includes(id))
    .map((c) => c.ciclo as number);
  return {
    requestId: id,
    caso: casoPorId.get(id),
    selecionadoEm,
    tentativas: Number(p?.attempts ?? 0),
    falhasConsecutivas: Number(p?.consecutive_failures ?? 0),
    ultimoDesfecho: p?.last_outcome ?? null,
    ultimoErro: p?.last_error ?? null,
    proximaTentativa: p?.next_attempt_at ?? null,
    chamadasAvaliador: chamadasAvaliador.get(id) ?? 0,
  };
});
const porCaso = (caso: string) => matriz.filter((x) => x.caso === caso);
const validos = porCaso("valido");
const indeterminados = porCaso("indeterminado");
const persistentes = ids.filter((id) => casoPorId.get(id) === "falha-persistente");
const transitoriaLinha = matriz.find((x) => x.requestId === transitoria)!;
const resumo = {
  lote: LOTE,
  universo: todos.length,
  ciclosExecutados: CICLOS,
  novoInseridoDuranteProcessamento: novoInserido,
  todosSelecionados: matriz.every((x) => x.selecionadoEm.length > 0),
  todosComTentativaPersistida: matriz.every((x) => x.tentativas > 0),
  solicitacoesPosterioresAoPrimeiroLote: matriz.some(
    (x) => (x.selecionadoEm[0] ?? 0) >= 1 && x.requestId > PRIMEIRO_ID + LOTE - 1,
  ),
  houveAdiamento: ciclos.some((c) => (c.adiadas as number) > 0),
  validosSemReavaliacao: validos.every((x) => x.chamadasAvaliador === 0),
  indeterminadosSemReavaliacao: indeterminados.every((x) => x.chamadasAvaliador === 0),
  falhasPersistentesComBackoff: persistentes.every((id) => {
    const x = matriz.find((m) => m.requestId === id)!;
    return x.falhasConsecutivas >= 2 && x.tentativas >= 2;
  }),
  falhaTransitoriaRecuperada:
    transitoriaLinha.falhasConsecutivas === 0 && transitoriaLinha.chamadasAvaliador === 3,
  reutilizacoesTotais: ciclos.reduce((s, c) => s + (c.reutilizadas as number), 0),
  producoesTotais: ciclos.reduce((s, c) => s + (c.produzidas as number), 0),
  falhasTotais: ciclos.reduce((s, c) => s + (c.falhas as number), 0),
  semAbandono: matriz.every((x) => x.tentativas > 0),
};
console.log(
  JSON.stringify(
    {
      config: {
        lote: LOTE,
        verificacaoMs: VERIFICACAO_MS,
        falhaBaseMs: FALHA_BASE_MS,
        falhaMaxMs: FALHA_MAX_MS,
      },
      resumo,
      matriz,
      ciclos,
    },
    null,
    2,
  ),
);
await db.destroy();
