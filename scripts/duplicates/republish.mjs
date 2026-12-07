#!/usr/bin/env node
/**
 * RF16 (issue #309) — republica projeções publicadas antigas e cria a projeção
 * de Solicitações anteriores ao RF16 que ainda não têm linha.
 *
 * Uso:
 *   npm run duplicates:republish -- --dry-run
 *   npm run duplicates:republish
 *
 * O relatório é impresso em JSON, sem título, resumo ou PII. Uma segunda
 * execução sem mudanças não altera conteúdo nem incrementa `version`.
 */
import db from "../../src/database/conection.ts";
import { republishPublishedProjections } from "../../src/modules/duplicates/duplicates.republishPublished.ts";
import { describeFailure } from "../../src/shared/utils/describeFailure.ts";

const dryRun = process.argv.includes("--dry-run");

try {
  const report = await republishPublishedProjections({ dryRun });
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error(`[duplicates:republish] falha ao republicar (${describeFailure(error)})`);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
