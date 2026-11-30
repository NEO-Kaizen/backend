#!/usr/bin/env node
/**
 * RF16 (issue #213) — teste de carga da busca de duplicidade.
 *
 * Uso:
 *   npm run duplicates:load
 *   npm run duplicates:load -- --docs 50000 --clients 5 --queries 200 --json
 *
 * O script NÃO roda no CI (npm run verify): ele constrói 50 mil projeções
 * sintéticas e mede p95 da busca e o consumo de memória, gravando o relatório
 * em docs/operations/duplicate-detection-load.md.
 */
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { MiniSearchIndex } from "../../src/modules/duplicates/miniSearchIndex.ts";
import { buildDuplicateQuery } from "../../src/modules/duplicates/query.ts";
import { DUPLICATE_SEARCH_LIMIT } from "../../src/modules/duplicates/similarityIndex.ts";
import {
  readOption,
  formatMs,
  DUPLICATE_LOAD_P95_LIMIT_MS,
  DUPLICATE_LOAD_MEMORY_LIMIT_MB,
} from "./options.mjs";

const ROOT_DIR = fileURLToPath(new URL("../../", import.meta.url));
const DEFAULT_OUTPUT = resolve(ROOT_DIR, "docs/operations/duplicate-detection-load.md");

const CATEGORIES = [
  "Automação",
  "Relatórios",
  "Integração",
  "Processos",
  "Operações",
  "RH",
  "Jurídico",
  "Cadastro",
  "Desenvolvimento",
  "Infraestrutura",
];

const STATUSES = ["Em andamento", "Concluída"];
const PERIODS = ["2025-Q4", "2026-Q1", "2026-Q2", "2026-Q3", "2026-Q4"];

function makeDocument(index) {
  const category = CATEGORIES[index % CATEGORIES.length];
  const status = STATUSES[index % STATUSES.length];
  const period = PERIODS[index % PERIODS.length];
  const seq = String(index).padStart(6, "0");
  return {
    publicId: `load-${seq}`,
    title: `Solicitação de ${category} em andamento ${seq}`,
    summary: `Solicitação ${status} da categoria ${category}, registrada no período ${period}, com termos de busca sintéticos ${seq}.`,
    category,
    status,
    period,
  };
}

function makeDemand(index) {
  const category = CATEGORIES[index % CATEGORIES.length];
  return {
    title: `Automatizar ${category.toLowerCase()}`,
    requestType: category,
    category,
    processName: `Processo de ${category}`,
    description: `Descrição detalhada do processo ${category} com termos sintéticos.`,
    problem: `Processo manual no fluxo de ${category}.`,
    expectedResult: `Automatização do fluxo de ${category}.`,
    justification: `Reduzir esforço manual no time de ${category}.`,
  };
}

function percentile(sortedValues, percentile) {
  if (sortedValues.length === 0) return 0;
  const index = Math.ceil((percentile / 100) * sortedValues.length) - 1;
  return sortedValues[Math.max(0, Math.min(sortedValues.length - 1, index))];
}

function formatMb(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function gcIfAvailable() {
  if (typeof global.gc === "function") global.gc();
}

const docsCount = Number(readOption("--docs", "50000"));
const clients = Number(readOption("--clients", "5"));
const queriesPerClient = Number(readOption("--queries", "200"));
const jsonOnly = process.argv.includes("--json");
const outputPath = resolve(ROOT_DIR, readOption("--output", DEFAULT_OUTPUT));

if (!Number.isInteger(docsCount) || docsCount <= 0) {
  throw new Error("--docs precisa ser um inteiro positivo.");
}
if (!Number.isInteger(clients) || clients <= 0) {
  throw new Error("--clients precisa ser um inteiro positivo.");
}
if (!Number.isInteger(queriesPerClient) || queriesPerClient <= 0) {
  throw new Error("--queries precisa ser um inteiro positivo.");
}

const documents = Array.from({ length: docsCount }, (_, index) => makeDocument(index));

gcIfAvailable();
const memoryBefore = process.memoryUsage();
const rebuildStart = process.hrtime.bigint();
const searchIndex = new MiniSearchIndex();
searchIndex.rebuild(documents);
const rebuildElapsedMs = Number(process.hrtime.bigint() - rebuildStart) / 1e6;
gcIfAvailable();
const memoryAfterRebuild = process.memoryUsage();

for (let warmup = 0; warmup < 50; warmup += 1) {
  searchIndex.search(buildDuplicateQuery(makeDemand(warmup)), DUPLICATE_SEARCH_LIMIT);
}

const latencies = [];
let totalHits = 0;
const queryStart = process.hrtime.bigint();

// Cada cliente é uma promise independente; o "await setImmediate" cede o
// controle ao event loop entre as consultas, de modo que os 5 clientes
// intercalam de fato em vez de executarem em série.
const clientRuns = Array.from({ length: clients }, (_, clientIndex) =>
  (async () => {
    for (let queryIndex = 0; queryIndex < queriesPerClient; queryIndex += 1) {
      const globalIndex = clientIndex * queriesPerClient + queryIndex;
      const queryText = buildDuplicateQuery(makeDemand(globalIndex));
      await new Promise((resolve) => setImmediate(resolve));
      const start = process.hrtime.bigint();
      const hits = searchIndex.search(queryText, DUPLICATE_SEARCH_LIMIT);
      const elapsed = Number(process.hrtime.bigint() - start) / 1e6;
      latencies.push(elapsed);
      totalHits += hits.length;
    }
  })(),
);

await Promise.all(clientRuns);
const queryElapsedMs = Number(process.hrtime.bigint() - queryStart) / 1e6;

gcIfAvailable();
const memoryAfterQueries = process.memoryUsage();

latencies.sort((left, right) => left - right);
const summary = {
  docs: docsCount,
  clients,
  queriesPerClient,
  totalQueries: latencies.length,
  rebuildMs: rebuildElapsedMs,
  queryElapsedMs,
  queriesPerSecond: latencies.length / (queryElapsedMs / 1000),
  p50Ms: percentile(latencies, 50),
  p95Ms: percentile(latencies, 95),
  p99Ms: percentile(latencies, 99),
  maxMs: latencies.at(-1) ?? 0,
  minMs: latencies[0] ?? 0,
  meanMs: latencies.reduce((sum, value) => sum + value, 0) / latencies.length,
  totalHits,
  memoryBeforeMb: memoryBefore.heapUsed / 1024 / 1024,
  memoryAfterRebuildMb: memoryAfterRebuild.heapUsed / 1024 / 1024,
  memoryAfterQueriesMb: memoryAfterQueries.heapUsed / 1024 / 1024,
  memoryRssAfterRebuildMb: memoryAfterRebuild.rss / 1024 / 1024,
  memoryRssAfterQueriesMb: memoryAfterQueries.rss / 1024 / 1024,
};

if (jsonOnly) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  const generatedAt = new Date().toISOString();
  const report = `# Teste de carga da detecção de duplicidade (RF16)

Gerado por npm run duplicates:load em ${generatedAt}.

## Parâmetros

- Documentos sintéticos: ${summary.docs.toLocaleString("pt-BR")}
- Clientes concorrentes: ${summary.clients}
- Consultas por cliente: ${summary.queriesPerClient}
- Total de consultas: ${summary.totalQueries.toLocaleString("pt-BR")}
- Limite de resultados por consulta: ${DUPLICATE_SEARCH_LIMIT}

Os documentos são sintéticos, sem PII, e distribuídos por ${CATEGORIES.length} categorias,
${STATUSES.length} status e ${PERIODS.length} períodos, para exercitar a varredura
lexical de ponta a ponta.

## Resultado

| Métrica | Valor |
| ------- | ----- |
| Tempo de rebuild | ${formatMs(summary.rebuildMs)} |
| Tempo total das consultas | ${formatMs(summary.queryElapsedMs)} |
| Vazão | ${summary.queriesPerSecond.toFixed(1)} consultas/s |
| Latência mínima | ${formatMs(summary.minMs)} |
| Latência p50 | ${formatMs(summary.p50Ms)} |
| Latência p95 | ${formatMs(summary.p95Ms)} |
| Latência p99 | ${formatMs(summary.p99Ms)} |
| Latência máxima | ${formatMs(summary.maxMs)} |
| Latência média | ${formatMs(summary.meanMs)} |
| Total de hits retornados | ${summary.totalHits.toLocaleString("pt-BR")} |

## Memória

| Momento | Heap usado | RSS |
| ------- | ---------- | --- |
| Antes do rebuild | ${formatMb(summary.memoryBeforeMb * 1024 * 1024)} | - |
| Após o rebuild | ${formatMb(summary.memoryAfterRebuildMb * 1024 * 1024)} | ${formatMb(summary.memoryRssAfterRebuildMb * 1024 * 1024)} |
| Após as consultas | ${formatMb(summary.memoryAfterQueriesMb * 1024 * 1024)} | ${formatMb(summary.memoryRssAfterQueriesMb * 1024 * 1024)} |

## Critério de aceite

- p95 da busca <= ${DUPLICATE_LOAD_P95_LIMIT_MS} ms: ${summary.p95Ms <= DUPLICATE_LOAD_P95_LIMIT_MS ? "APROVADO" : "REPROVADO"} (${formatMs(summary.p95Ms)}).
- Rebuild em memória compatível com a estimativa do ADR 0004 (0,5 a 0,8 GB para 50 mil documentos): ${summary.memoryRssAfterRebuildMb <= DUPLICATE_LOAD_MEMORY_LIMIT_MB ? "APROVADO" : "ATENCAO"} (${summary.memoryRssAfterRebuildMb.toFixed(1)} MB de RSS).

## Limitações

- O teste é sintético e não roda no CI (npm run verify); deve ser executado
  manualmente antes de cada mudança de motor ou de normalização.
- A memória medida depende do runtime e do coletor de lixo; valores são
  indicativos, não uma garantia de teto.
- Os documentos sintéticos não reproduzem a distribuição real do corpus; a
  latência real pode variar.
`;

  await writeFile(outputPath, report, "utf8");

  console.log(JSON.stringify(summary, null, 2));
  console.log(`\nRelatório gravado em ${outputPath}`);
}
