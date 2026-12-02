import { applyBaseProfiles } from "./support/loadBaseProfiles.js";

/**
 * Bootstrap dos cinco perfis base e da matriz de referência do RBAC (§ 4.1).
 *
 * Dado obrigatório não pode depender de `seed:run`: o deploy aplica apenas
 * `migrate:latest`. Esta migration garante as linhas de perfil, a marca de
 * Admin Root, as flags de Atribuibilidade e as concessões de Permissão em
 * qualquer ambiente que execute as migrations.
 *
 * A aplicação é idempotente e não reativa nem renomeia linhas existentes; as
 * concessões fora da matriz também não são removidas (não se apaga dado fora do
 * escopo). A matriz vem de `src/shared/catalog/baseProfiles.ts`, sem cópia
 * paralela das chaves.
 *
 * Rollback: no-op deliberado. Apagar as concessões deixaria todos os perfis base
 * sem acesso e não permitiria distinguir o que esta migration criou do que já
 * existia. Ver `docs/adr/0008-migrations-de-dados-sem-rollback.md`.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function up(knex) {
  await applyBaseProfiles(knex);
}

/**
 * Rollback não reversível por decisão de contrato: ver o bloco de `up`.
 *
 * @returns { Promise<void> }
 */
export async function down() {
  // No-op deliberado: ver a justificativa no bloco de `up`.
}
