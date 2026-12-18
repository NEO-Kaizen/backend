/**
 * Referência experimental de escala do portão de validade.
 *
 * Pré-requisito: banco isolado migrado e semeado, apontado por DB_*.
 * 2.000 solicitações, lote 50. Não é benchmark de produção.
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

const { selectDueRequests } = await import("../src/modules/sla/slaCurrentProgress.repository.ts");
const { captureValidityWitnesses } =
  await import("../src/modules/sla/slaCurrentResult.repository.ts");

let consultasSql = 0;
db.on("query", () => {
  consultasSql++;
});
const TOTAL = 2000;
const LOTE = 50;
const PRIMEIRO = 995001;
const agora = Date.now();
const duracao = async <T>(f: () => Promise<T>): Promise<[T, number, number]> => {
  const sql = consultasSql;
  const inicio = performance.now();
  const valor = await f();
  return [valor, performance.now() - inicio, consultasSql - sql];
};

await db.transaction(async (trx) => {
  await trx.raw("TRUNCATE TABLE requests RESTART IDENTITY CASCADE");
});
const categoria = await db("categories").first("category_id");
if (!categoria) throw new Error("Categoria ausente");
const email = "escala-r07@example.invalid";
await db("requesters")
  .insert({
    full_name: "Solicitante Escala",
    corporate_email: email,
    area: "TI",
    department: "TI",
    manager_name: "Gestor",
  })
  .onConflict("corporate_email")
  .ignore();
const requester = await db("requesters").where({ corporate_email: email }).first("requester_id");
if (!requester) throw new Error("Solicitante ausente");

const modelo = {
  requester_id: requester.requester_id,
  category_id: categoria.category_id,
  status_id: 1,
  priority_id: 1,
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
  created_by: "teste@example.invalid",
  created_at: new Date(agora - 60_000),
  updated_at: new Date(agora - 60_000),
};
for (let inicio = 0; inicio < TOTAL; inicio += 250) {
  const lote = [];
  for (let n = inicio; n < Math.min(inicio + 250, TOTAL); n++) {
    const id = PRIMEIRO + n;
    lote.push({ ...modelo, request_id: id, protocol: "ESCALA-" + id, title: "Escala " + id });
  }
  await db("requests").insert(lote);
}
await db.raw(
  `INSERT INTO sla_current_producer_progress (request_id, attempts, next_attempt_at)
   SELECT request_id, 0, ? FROM requests WHERE request_id >= ?`,
  [new Date(agora + 60_000), PRIMEIRO],
);
// Um em cada dez vence agora; os demais aguardam a janela normal.
await db.raw(
  `UPDATE sla_current_producer_progress
   SET next_attempt_at = ?
   WHERE request_id >= ? AND (request_id - ?) % 10 = 0`,
  [new Date(agora), PRIMEIRO, PRIMEIRO],
);

const [selecao, msSelecao, sqlSelecao] = await duracao(() =>
  selectDueRequests(db, { now: agora, limit: LOTE }),
);
const ids = selecao.selected.map((x) => x.requestId);
const [testemunhos, msTestemunho, sqlTestemunho] = await duracao(() =>
  captureValidityWitnesses(db, ids),
);

console.log(
  JSON.stringify(
    {
      configuracao: {
        universo: TOTAL,
        lote: LOTE,
        versoesDePolitica: await db("sla_policy_versions").count("* as n").first(),
      },
      selecao: {
        universoAberto: selecao.open,
        universoElegivel: selecao.eligible,
        selecionadas: ids.length,
        primeira: ids[0],
        ultima: ids.at(-1),
        duracaoMs: Number(msSelecao.toFixed(3)),
        consultasSql: sqlSelecao,
      },
      testemunho: {
        solicitacoes: testemunhos.size,
        duracaoMs: Number(msTestemunho.toFixed(3)),
        consultasSql: sqlTestemunho,
      },
      nota: "Referência experimental local; não é benchmark de produção.",
    },
    null,
    2,
  ),
);
await db.destroy();
