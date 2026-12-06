#!/usr/bin/env node
/**
 * RF16 (issue #213) — calibração offline do piso e da margem do Alerta de
 * duplicidade.
 *
 * Uso:
 *   npm run duplicates:calibrate
 *   npm run duplicates:calibrate -- --dataset scripts/duplicates/calibration-dataset.json
 *   npm run duplicates:calibrate -- --json
 *
 * O script monta o índice MiniSearch real, executa cada consulta rotulada e
 * varre piso × margem. O relatório Markdown é gravado por padrão em
 * `docs/operations/duplicate-detection-calibration.md`; a configuração adotada
 * é impressa no stdout para ser versionada em `confidence.ts`.
 */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { calibrateDuplicateConfidence } from "../../src/modules/duplicates/calibration.ts";
import { buildDuplicateQuery } from "../../src/modules/duplicates/query.ts";
import { MiniSearchIndex } from "../../src/modules/duplicates/miniSearchIndex.ts";
import { DUPLICATE_SEARCH_LIMIT } from "../../src/modules/duplicates/similarityIndex.ts";
import { readOption } from "./options.mjs";

const ROOT_DIR = fileURLToPath(new URL("../../", import.meta.url));
const DEFAULT_DATASET = resolve(ROOT_DIR, "scripts/duplicates/calibration-dataset.json");
const DEFAULT_OUTPUT = resolve(ROOT_DIR, "docs/operations/duplicate-detection-calibration.md");
const DEFAULT_VERSION = "calibrated-v3";

function fail(message) {
  throw new Error(`[duplicates:calibrate] ${message}`);
}

function assertString(value, field) {
  if (typeof value !== "string" || value.trim() === "") {
    fail(`Campo "${field}" ausente ou vazio no conjunto de calibração.`);
  }
  return value;
}

function parseDataset(raw) {
  if (typeof raw !== "object" || raw === null) {
    fail("O conjunto de calibração precisa ser um objeto JSON.");
  }

  const { version, documents, queries } = raw;
  assertString(version, "version");

  if (!Array.isArray(documents) || documents.length === 0) {
    fail("O conjunto de calibração precisa de pelo menos um documento.");
  }
  if (!Array.isArray(queries) || queries.length === 0) {
    fail("O conjunto de calibração precisa de pelo menos uma consulta.");
  }

  const seenIds = new Set();
  const parsedDocuments = documents.map((document, index) => {
    if (typeof document !== "object" || document === null) {
      fail(`Documento ${index} inválido.`);
    }
    const publicId = assertString(document.publicId, `documents[${index}].publicId`);
    if (seenIds.has(publicId)) {
      fail(`publicId duplicado no conjunto: ${publicId}.`);
    }
    seenIds.add(publicId);

    return {
      publicId,
      title: assertString(document.title, `documents[${index}].title`),
      summary: assertString(document.summary, `documents[${index}].summary`),
      category: assertString(document.category, `documents[${index}].category`),
      status: assertString(document.status, `documents[${index}].status`),
      period: assertString(document.period, `documents[${index}].period`),
    };
  });

  const parsedQueries = queries.map((query, index) => {
    if (typeof query !== "object" || query === null) {
      fail(`Consulta ${index} inválida.`);
    }
    const id = assertString(query.id, `queries[${index}].id`);
    const demand = query.demand;
    if (typeof demand !== "object" || demand === null) {
      fail(`Consulta ${id} sem bloco demand.`);
    }
    for (const field of [
      "title",
      "requestType",
      "category",
      "processName",
      "description",
      "problem",
      "expectedResult",
      "justification",
    ]) {
      assertString(demand[field], `queries[${index}].demand.${field}`);
    }

    if (!Array.isArray(query.relevantPublicIds)) {
      fail(`Consulta ${id} sem relevantPublicIds.`);
    }
    for (const publicId of query.relevantPublicIds) {
      if (!seenIds.has(publicId)) {
        fail(`Consulta ${id} aponta para publicId desconhecido: ${publicId}.`);
      }
    }

    return {
      id,
      demand,
      relevantPublicIds: query.relevantPublicIds,
    };
  });

  return {
    version,
    description: typeof raw.description === "string" ? raw.description : "",
    documents: parsedDocuments,
    queries: parsedQueries,
  };
}

function formatPercent(value) {
  return `${(value * 100).toFixed(1)}%`;
}

function formatNumber(value) {
  return value.toFixed(3);
}

function candidateRow(candidate, index) {
  return `| ${index + 1} | ${candidate.config.floor.toFixed(3)} | ${candidate.config.margin.toFixed(2)} | ${formatNumber(candidate.score)} | ${formatPercent(candidate.high.f1)} | ${formatPercent(candidate.high.precision)} | ${formatPercent(candidate.high.recall)} |`;
}

function buildReport({ dataset, result, generatedAt }) {
  const { best } = result;
  const topCandidates = result.candidates.slice(0, 10);

  return `# Calibração high-only do piso e da margem do Alerta de duplicidade

Gerado por \`npm run duplicates:calibrate\` em ${generatedAt}.

## Conjunto rotulado

- **Versão:** \`${dataset.version}\`
- **Documentos no corpus:** ${dataset.documents.length}
- **Consultas rotuladas:** ${result.observations} (${result.positives} positivas, ${result.negatives} negativas)
${dataset.description ? `- **Descrição:** ${dataset.description}` : ""}

O conjunto vive em \`scripts/duplicates/calibration-dataset.json\`. Ele é uma
amostra realista e pequena do staging de 2026-12-04, sem PII, derivada das
Solicitações reais daquele teste. Ela cobre os falsos positivos observados,
mas precisa ser ampliada com o corpus real antes do piloto em produção.

## Configuração adotada

| Versão           | Piso  | Margem |
| ---------------- | ----- | ------ |
| \`${best.config.version}\` | ${best.config.floor.toFixed(3)} | ${best.config.margin.toFixed(2)} |

| Faixa | Precisão | Recall | F1    | Previstos | TP | FP | FN |
| ----- | -------- | ------ | ----- | --------- | -- | -- | -- |
| Alta  | ${formatPercent(best.high.precision)} | ${formatPercent(best.high.recall)} | ${formatPercent(best.high.f1)} | ${best.high.predicted} | ${best.high.truePositives} | ${best.high.falsePositives} | ${best.high.falseNegatives} |

| Resultado                          | Consultas |
| ---------------------------------- | --------- |
| \`none\` em consultas sem relação   | ${best.none.trueNegatives} de ${result.negatives} |
| \`none\` em consultas com relação   | ${best.none.falseNegatives} de ${result.positives} |

A faixa **alta** é a única que exibe o modal bloqueante ("Possível duplicidade");
não há faixa média. O objetivo da varredura é \`F1(alta)\`. O piso decide a
faixa; a margem filtra os itens que acompanham o topo. Empates preferem o piso
com maior folga até o score observado mais próximo, depois o piso mais alto e a
margem mais alta.

## Faixa varrida

- **Piso:** ${result.grid.floors[0]?.toFixed(3)} a ${result.grid.floors.at(-1)?.toFixed(3)} (${result.grid.floors.length} valores)
- **Margem:** ${result.grid.margins[0]?.toFixed(2)} a ${result.grid.margins.at(-1)?.toFixed(2)} (${result.grid.margins.length} valores)
- **Combinações avaliadas:** ${result.candidates.length}

## Melhores candidatos

| # | Piso | Margem | Objetivo | F1 alta | Precisão alta | Recall alta |
| - | ---- | ------ | -------- | ------- | ------------- | ----------- |
${topCandidates.map(candidateRow).join("\n")}

## Metodologia

1. O índice MiniSearch é construído com os documentos do conjunto.
2. Cada consulta passa por \`buildDuplicateQuery\` e pelo motor real, com o
   mesmo limite de top 20 da produção.
3. Cada combinação de piso e margem classifica os hits com
   \`classifyDuplicateConfidence\`: o piso usa o score normalizado e decide
   \`high\`/\`none\`. \`selectDuplicateAlertHits\` usa a margem sobre os scores
   brutos para escolher até 3 itens próximos do topo; não há faixa média.
4. Uma consulta é verdadeira quando pelo menos um item selecionado pertence a
   \`relevantPublicIds\`.
5. A configuração de maior objetivo é registrada em
   \`DUPLICATE_CONFIDENCE_CONFIG\` com a versão \`${best.config.version}\`.

## Limitações

- O conjunto é uma amostra realista, porém pequena, do staging; ele valida o
  mecanismo e os falsos positivos conhecidos, não a qualidade final do corpus.
- A amostra precisa ser ampliada com o corpus real antes de ligar a flag em
  produção, e a calibração repetida por motor.
- O piso alto é conservador: ele reduz o ruído de termos genéricos, mas pode
  diminuir o recall de paráfrases mais distantes.
- A margem não é identificada por esta amostra: ela só afeta a lista de itens do
  modal e as positivas atuais têm apenas o topo relevante. O valor deve ser
  revisto com casos de múltiplas duplicatas.
- O resultado não substitui a revisão humana do canário de RN04.
`;
}

const datasetPath = resolve(ROOT_DIR, readOption("--dataset", DEFAULT_DATASET));
const outputPath = resolve(ROOT_DIR, readOption("--output", DEFAULT_OUTPUT));
const version = readOption("--version", DEFAULT_VERSION);
const jsonOnly = process.argv.includes("--json");

try {
  const raw = JSON.parse(await readFile(datasetPath, "utf8"));
  const dataset = parseDataset(raw);

  const index = new MiniSearchIndex();
  index.rebuild(dataset.documents);

  const observations = dataset.queries.map((query) => {
    const queryText = buildDuplicateQuery(query.demand);
    return {
      hits: index.search(queryText, DUPLICATE_SEARCH_LIMIT),
      relevantPublicIds: query.relevantPublicIds,
    };
  });

  const result = calibrateDuplicateConfidence(observations, { version });

  if (jsonOnly) {
    console.log(
      JSON.stringify(
        {
          dataset: dataset.version,
          observations: result.observations,
          positives: result.positives,
          negatives: result.negatives,
          adopted: result.best,
          topCandidates: result.candidates.slice(0, 10),
        },
        null,
        2,
      ),
    );
  } else {
    const generatedAt = new Date().toISOString();
    await writeFile(outputPath, buildReport({ dataset, result, generatedAt }), "utf8");

    console.log(
      JSON.stringify(
        {
          dataset: dataset.version,
          report: outputPath,
          adopted: result.best.config,
          metrics: {
            high: result.best.high,
            none: result.best.none,
            objective: result.best.score,
          },
        },
        null,
        2,
      ),
    );
  }
} catch (error) {
  console.error(
    `[duplicates:calibrate] falha: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
