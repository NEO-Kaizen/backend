import { describe, expect, it } from "vitest";
import db from "../../src/database/conection.ts";
import * as authRepository from "../../src/modules/auth/auth.repository.ts";
import { comparePassword, hashPassword } from "../../src/shared/utils/passwordHandler.ts";
import { DEFAULT_PASSWORD, insertUser, uniqueEmail } from "./support/fixtures.ts";

/**
 * Camada `db` — exercita o `auth.repository` contra um Postgres real.
 * Aqui o Knex/SQL, os JOINs e as colunas de `users`/`profiles` são validados
 * de verdade (sem mocks de `conection.ts`).
 */
describe("auth.repository (Postgres real)", () => {
  it("findUserByEmail devolve a linha com o JOIN de profiles", async () => {
    const email = uniqueEmail("auth.find");
    const created = await insertUser({ email, profileName: "analista" });

    const found = await authRepository.findUserByEmail(email);

    expect(found).toBeDefined();
    expect(found?.user_id).toBe(created.user_id);
    expect(found?.email).toBe(email);
    expect(found?.profile_name).toBe("analista");
    expect(found?.profile_is_active).toBe(true);
    expect(found?.password_hash).toBe(created.password_hash);
  });

  it("findUserByEmail devolve undefined para e-mail inexistente", async () => {
    await expect(authRepository.findUserByEmail(uniqueEmail("nao.existe"))).resolves.toBeUndefined();
  });

  it("findUserById devolve a linha do usuário", async () => {
    const created = await insertUser({ profileName: "gestor" });

    const found = await authRepository.findUserById(created.user_id);

    expect(found?.user_id).toBe(created.user_id);
    expect(found?.profile_name).toBe("gestor");
  });

  it("getAuthState devolve o estado de autenticação em tempo real", async () => {
    const created = await insertUser({
      profileName: "solicitante",
      mustChangePassword: true,
    });

    const state = await authRepository.getAuthState(created.user_id);

    expect(state).toMatchObject({
      is_active: true,
      profile_is_active: true,
      profile_name: "solicitante",
      must_change_password: true,
    });
    expect(state?.password_changed_at).toBeInstanceOf(Date);
  });

  it("changePassword atualiza hash, must_change_password e password_changed_at na transação", async () => {
    const email = uniqueEmail("auth.change");
    const created = await insertUser({
      email,
      password: DEFAULT_PASSWORD,
      mustChangePassword: true,
    });

    const newPassword = "NovaSenha@456";
    const newHash = await hashPassword(newPassword);

    const result = await db.transaction((trx) =>
      authRepository.changePassword(trx, created.user_id, newHash),
    );

    expect(result.password_changed_at).toBeInstanceOf(Date);

    const reloaded = await authRepository.findUserByEmail(email);
    expect(reloaded?.must_change_password).toBe(false);
    expect(await comparePassword(newPassword, reloaded?.password_hash ?? "")).toBe(true);
  });
});
