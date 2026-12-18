/**
 * Investiga individualmente as ocorrências do universo semeado.
 *
 * Pré-requisito: banco isolado migrado e semeado, apontado por DB_*.
 * Não altera dados semeados; limpa apenas resultados/progresso derivados.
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

const { processCurrentBatch, evaluateWithOperationalEngine } =
  await import("../src/modules/sla/slaCurrentProducer.ts");

// Conjunto registrado como `failed=13` na certificação da R02.
const FALHAS_R02 = new Set([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 16]);

await db("sla_current_results").del();
await db("sla_current_producer_progress").del();

const chamadas = new Map<number, number>();
const avaliador = async (entrada: {
  requestId: number;
  protocol: string;
  now: number;
  lookup: never;
  witness?: Record<string, unknown>;
}) => {
  chamadas.set(entrada.requestId, (chamadas.get(entrada.requestId) ?? 0) + 1);
  return evaluateWithOperationalEngine(db, entrada);
};

const now = Date.now();
const indicadores = await processCurrentBatch(db, {
  now,
  limit: 1000,
  evaluate: avaliador,
  verificationIntervalMs: 60_000,
});

const pedidos = await db("requests as r")
  .join("statuses as s", "s.status_id", "r.status_id")
  .where("s.is_terminal", false)
  .orderBy("r.request_id")
  .select("r.request_id", "r.protocol", "r.status_id", "r.priority_id");
const correntes = await db("sla_current_results").select(
  "request_id",
  "execution_ref",
  "knowledge_state",
  "publicavel",
  "classification",
  "reasons",
  "provenance",
);
const porId = new Map(correntes.map((c) => [Number(c.request_id), c]));

const ocorrencias = pedidos.map((p) => {
  const id = Number(p.request_id);
  const c = porId.get(id);
  const motivo = c?.provenance?.motivo ?? null;
  const causa =
    p.priority_id === null
      ? "ausencia-legitima-de-sla"
      : c?.knowledge_state === "determinado"
        ? "determinada"
        : c
          ? "indeterminacao-por-insuficiencia"
          : "falha-tecnica";
  return {
    requestId: id,
    protocol: p.protocol,
    statusId: Number(p.status_id),
    priorityId: p.priority_id === null ? null : Number(p.priority_id),
    eraFalhaR02: FALHAS_R02.has(id),
    chamadasAvaliador: chamadas.get(id) ?? 0,
    conhecimento: c?.knowledge_state ?? null,
    publicavel: c?.publicavel ?? null,
    classificacao: c?.classification ?? null,
    motivo,
    causa,
    razoes: c?.reasons ?? null,
  };
});

console.log(
  JSON.stringify(
    {
      indicadores,
      resumo: {
        ocorrencias: ocorrencias.length,
        falhasR02: ocorrencias.filter((o) => o.eraFalhaR02).length,
        falhasR02ComCausa:
          ocorrencias.filter((o) => o.eraFalhaR02).every((o) => o.causa !== "falha-tecnica") &&
          ocorrencias.filter((o) => o.eraFalhaR02).length === FALHAS_R02.size,
        falhasTecnicasAtuais: ocorrencias.filter((o) => o.causa === "falha-tecnica").length,
      },
      ocorrencias,
    },
    null,
    2,
  ),
);
await db.destroy();
