import { createTestDb, migrations } from "./support/dbEnv.ts";

/**
 * Prepara o Postgres descartável antes da camada `db`.
 *
 * Recria o schema `public` do zero e aplica todas as migrations. Como
 * `audit_history` é append-only (triggers bloqueiam UPDATE/DELETE/TRUNCATE) e
 * `users` tem FK `RESTRICT` para ela, não é viável limpar tabela a tabela
 * entre os testes: a estratégia é um banco **limpo por execução** + dados
 * únicos por teste (ver `tests/db/support/fixtures.ts`).
 *
 * Rodar o setup é idempotente: o `DROP SCHEMA ... CASCADE` remove inclusive a
 * tabela `knex_migrations`, então o `migrate.latest` sempre parte do zero.
 */
export default async function setup(): Promise<void> {
  const db = createTestDb();

  try {
    await db.raw("DROP SCHEMA IF EXISTS public CASCADE");
    await db.raw("CREATE SCHEMA public");
    await db.migrate.latest(migrations);
  } finally {
    await db.destroy();
  }
}
