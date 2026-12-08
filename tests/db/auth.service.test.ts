import { describe, expect, it } from "vitest";
import * as authService from "../../src/modules/auth/auth.service.ts";
import { DEFAULT_PASSWORD, auditEntriesFor, insertUser, uniqueEmail } from "./support/fixtures.ts";

/**
 * Camada `db` — `auth.service` contra um Postgres real. Substitui a antiga
 * versão de integração que mockava `conection.ts` + `auth.repository.ts`:
 * agora o service lê e grava de verdade (inclusive a transação de troca de
 * senha com o `recordAudit`).
 */
describe("auth.service.authenticate (Postgres real)", () => {
  it("autentica com credenciais válidas e normaliza o e-mail", async () => {
    const email = uniqueEmail("auth.login");
    const created = await insertUser({
      email,
      fullName: "Maria Analista",
      profileName: "analista",
      password: DEFAULT_PASSWORD,
    });

    const result = await authService.authenticate({
      email: `  ${email.toUpperCase()} `,
      password: DEFAULT_PASSWORD,
    });

    expect(result).toMatchObject({
      id: String(created.user_id),
      email,
      name: "Maria Analista",
      role: "Analista",
      mustChangePassword: false,
    });
  });

  it("rejeita senha incorreta com 401", async () => {
    const created = await insertUser({ password: DEFAULT_PASSWORD });

    await expect(
      authService.authenticate({ email: created.email, password: "errada" }),
    ).rejects.toMatchObject({ statusCode: 401, message: "Credenciais inválidas" });
  });

  it("rejeita usuário inexistente sem revelar a causa (anti-enumeração)", async () => {
    await expect(
      authService.authenticate({ email: uniqueEmail("nao.existe"), password: DEFAULT_PASSWORD }),
    ).rejects.toMatchObject({ statusCode: 401, message: "Credenciais inválidas" });
  });

  it("rejeita usuário inativo mesmo com senha correta", async () => {
    const created = await insertUser({ password: DEFAULT_PASSWORD, isActive: false });

    await expect(
      authService.authenticate({ email: created.email, password: DEFAULT_PASSWORD }),
    ).rejects.toMatchObject({ statusCode: 401 });
  });
});

describe("auth.service.getSessionUser (Postgres real)", () => {
  it("devolve a sessão do usuário ativo", async () => {
    const created = await insertUser({ profileName: "analista" });

    const result = await authService.getSessionUser(created.user_id);

    expect(result.id).toBe(String(created.user_id));
    expect(result.role).toBe("Analista");
  });

  it("rejeita usuário inexistente ou inativo", async () => {
    await expect(authService.getSessionUser(999_999_999)).rejects.toMatchObject({
      statusCode: 401,
    });

    const inactive = await insertUser({ isActive: false });
    await expect(authService.getSessionUser(inactive.user_id)).rejects.toMatchObject({
      statusCode: 401,
    });
  });
});

describe("auth.service.changePassword (Postgres real)", () => {
  const newPassword = "NovaSenha@456";
  const body = {
    currentPassword: DEFAULT_PASSWORD,
    newPassword,
    confirmNewPassword: newPassword,
  };

  it("troca a senha, persiste no banco e registra a auditoria na mesma transação", async () => {
    const created = await insertUser({ password: DEFAULT_PASSWORD });

    const result = await authService.changePassword(created.user_id, body, "127.0.0.1");

    expect(result.mustChangePassword).toBe(false);
    expect(typeof result.passwordChangedAt).toBe("number");

    const audits = await auditEntriesFor("user", String(created.user_id));
    const changeAudit = audits.find((entry) => entry.action_type === "user.change_password");
    expect(changeAudit).toBeDefined();
    expect(changeAudit?.user_id).toBe(created.user_id);
    expect(changeAudit?.ip_address).toBe("127.0.0.1");
  });

  it("rejeita senha atual incorreta", async () => {
    const created = await insertUser({ password: DEFAULT_PASSWORD });

    await expect(
      authService.changePassword(created.user_id, { ...body, currentPassword: "errada" }, undefined),
    ).rejects.toMatchObject({ statusCode: 401, message: "Senha atual incorreta" });
  });

  it("rejeita nova senha igual à atual", async () => {
    const created = await insertUser({ password: DEFAULT_PASSWORD });

    await expect(
      authService.changePassword(
        created.user_id,
        {
          currentPassword: DEFAULT_PASSWORD,
          newPassword: DEFAULT_PASSWORD,
          confirmNewPassword: DEFAULT_PASSWORD,
        },
        undefined,
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("retorna 404 quando o usuário não existe", async () => {
    await expect(authService.changePassword(999_999_999, body, undefined)).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
