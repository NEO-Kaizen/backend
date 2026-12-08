import knex, { type Knex } from "knex";

/**
 * Configuração do Postgres descartável usado pela camada `db`.
 *
 * Os defaults apontam para o serviço `postgres-test` do
 * `docker-compose.test.yml` (127.0.0.1:5433 / neo_test). Qualquer variável
 * `DB_*` presente no ambiente sobrescreve o default — útil para rodar a
 * camada contra outro Postgres (ex.: um banco local de verificação) sem
 * mexer no compose.
 */
export interface TestDbConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

export function testDbConfig(): TestDbConfig {
  return {
    host: process.env.DB_HOST ?? "127.0.0.1",
    port: Number(process.env.DB_PORT ?? 5433),
    user: process.env.DB_USER ?? "neo_test",
    password: process.env.DB_PASSWORD ?? "neo_test",
    database: process.env.DB_NAME ?? "neo_test",
  };
}

/** Mesmos diretórios do `knexfile.js` — migrations `.js` (ESM). */
export const migrations = {
  directory: ["./migrations", "./migrations/requester_request", "./migrations/users"],
  extension: "js",
} as const;

/**
 * Cria uma conexão knex independente (fora do singleton `conection.ts`).
 * Usada pelo `globalSetup`, que roda em outro contexto e precisa do seu
 * próprio pool para aplicar as migrations e depois encerrá-lo.
 */
export function createTestDb(): Knex {
  return knex({ client: "pg", connection: testDbConfig() });
}
