import { afterEach, describe, expect, it, vi } from "vitest";
import { hashPassword } from "../../src/shared/utils/passwordHandler.ts";
import { makeAuthState, makeAuthUser } from "../helpers/factories.ts";
import { fakeDbState, resetFakeDb } from "../helpers/fakeDb.ts";
import { getCachedAuthState } from "../../src/modules/auth/auth.cache.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { createFakeDb } = await import("../helpers/fakeDb.ts");
  return { default: createFakeDb() };
});

vi.mock("../../src/modules/auth/auth.repository.ts", () => ({
  findUserByEmail: vi.fn(),
  findUserById: vi.fn(),
  getAuthState: vi.fn(),
  listProfilePermissions: vi.fn(),
  listUserPermissions: vi.fn(),
  changePassword: vi.fn(),
}));

vi.mock("../../src/shared/audit/auditLogger.ts", () => ({ recordAudit: vi.fn() }));

const authRepository = await import("../../src/modules/auth/auth.repository.ts");
const authService = await import("../../src/modules/auth/auth.service.ts");
const auditLogger = await import("../../src/shared/audit/auditLogger.ts");

const OLD_PASSWORD = "SenhaAtual@123";

afterEach(() => {
  vi.resetAllMocks();
  resetFakeDb();
});

describe("auth.service.authenticate", () => {
  it("autentica com credenciais válidas e normaliza o e-mail", async () => {
    const passwordHash = await hashPassword(OLD_PASSWORD);
    vi.mocked(authRepository.findUserByEmail).mockResolvedValue(
      makeAuthUser({ email: "maria@neo.com", password_hash: passwordHash }),
    );

    const result = await authService.authenticate({
      email: "  MARIA@neo.com ",
      password: OLD_PASSWORD,
    });

    expect(authRepository.findUserByEmail).toHaveBeenCalledWith("maria@neo.com");
    expect(result).toMatchObject({
      id: "1",
      email: "maria@neo.com",
      profile: { id: "2", name: "Analista" },
      mustChangePassword: false,
    });
  });

  it("rejeita senha incorreta com 401", async () => {
    const passwordHash = await hashPassword(OLD_PASSWORD);
    vi.mocked(authRepository.findUserByEmail).mockResolvedValue(
      makeAuthUser({ password_hash: passwordHash }),
    );

    await expect(
      authService.authenticate({ email: "maria@neo.com", password: "errada" }),
    ).rejects.toMatchObject({ statusCode: 401, message: "Credenciais inválidas" });
  });

  it("rejeita usuário inexistente sem revelar a causa (anti-enumeração)", async () => {
    vi.mocked(authRepository.findUserByEmail).mockResolvedValue(undefined);

    await expect(
      authService.authenticate({ email: "nao@existe.com", password: OLD_PASSWORD }),
    ).rejects.toMatchObject({ statusCode: 401, message: "Credenciais inválidas" });
  });

  it("rejeita usuário inativo mesmo com senha correta, sem revelar a causa", async () => {
    const passwordHash = await hashPassword(OLD_PASSWORD);
    vi.mocked(authRepository.findUserByEmail).mockResolvedValue(
      makeAuthUser({ is_active: false, password_hash: passwordHash }),
    );

    await expect(
      authService.authenticate({ email: "maria@neo.com", password: OLD_PASSWORD }),
    ).rejects.toMatchObject({ statusCode: 401, message: "Credenciais inválidas" });
  });

  it("rejeita perfil inativo com a mesma mensagem anti-enumeração", async () => {
    const passwordHash = await hashPassword(OLD_PASSWORD);
    vi.mocked(authRepository.findUserByEmail).mockResolvedValue(
      makeAuthUser({ profile_is_active: false, password_hash: passwordHash }),
    );

    await expect(
      authService.authenticate({ email: "maria@neo.com", password: OLD_PASSWORD }),
    ).rejects.toMatchObject({ statusCode: 401, message: "Credenciais inválidas" });
  });
});

describe("auth.service.getSessionUser", () => {
  it("devolve a sessão do usuário ativo", async () => {
    vi.mocked(authRepository.getAuthState).mockResolvedValue(
      makeAuthState({ profile_name: "Analista" }),
    );
    vi.mocked(authRepository.listProfilePermissions).mockResolvedValue([
      { permission_key: "request:create", custody: "global" },
      { permission_key: "request:track", custody: "own" },
    ]);

    const result = await authService.getSessionUser(7);
    expect(result.id).toBe("7");
    expect(result.profile).toEqual({ id: "2", name: "Analista", isRoot: false });
  });

  it("usa o cache do estado e das Permissões na segunda leitura", async () => {
    vi.mocked(authRepository.getAuthState).mockResolvedValue(makeAuthState());
    vi.mocked(authRepository.listProfilePermissions).mockResolvedValue([
      { permission_key: "request:track", custody: "own" },
    ]);

    await authService.getSessionUser(7);
    await authService.getSessionUser(7);

    expect(authRepository.getAuthState).toHaveBeenCalledTimes(1);
    expect(authRepository.listProfilePermissions).toHaveBeenCalledTimes(1);
    expect(authRepository.findUserById).not.toHaveBeenCalled();
  });

  it("rejeita usuário inexistente, inativo ou com perfil inativo", async () => {
    vi.mocked(authRepository.getAuthState).mockResolvedValue(undefined);
    await expect(authService.getSessionUser(1)).rejects.toMatchObject({ statusCode: 401 });

    vi.mocked(authRepository.getAuthState).mockResolvedValue(makeAuthState({ is_active: false }));
    await expect(authService.getSessionUser(1)).rejects.toMatchObject({ statusCode: 401 });

    vi.mocked(authRepository.getAuthState).mockResolvedValue(
      makeAuthState({ profile_is_active: false }),
    );
    await expect(authService.getSessionUser(1)).rejects.toMatchObject({
      statusCode: 401,
      message: "Token inválido ou expirado",
    });
  });
});

describe("auth.service.changePassword", () => {
  const body = {
    currentPassword: OLD_PASSWORD,
    newPassword: "NovaSenha@456",
    confirmNewPassword: "NovaSenha@456",
  };

  it("troca a senha e devolve o novo passwordChangedAt", async () => {
    const passwordHash = await hashPassword(OLD_PASSWORD);
    const changedAt = new Date("2026-02-02T12:00:00.000Z");
    vi.mocked(authRepository.findUserById).mockResolvedValue(
      makeAuthUser({ password_hash: passwordHash }),
    );
    vi.mocked(authRepository.changePassword).mockResolvedValue({ password_changed_at: changedAt });
    vi.mocked(authRepository.getAuthState).mockResolvedValue(makeAuthState());
    await getCachedAuthState(1);

    const result = await authService.changePassword(1, body, "127.0.0.1");

    expect(result.mustChangePassword).toBe(false);
    expect(result.passwordChangedAt).toBe(changedAt.getTime());
    expect(authRepository.changePassword).toHaveBeenCalledOnce();
    await getCachedAuthState(1);
    expect(authRepository.getAuthState).toHaveBeenCalledTimes(2);

    // A troca de senha e a auditoria rodam na mesma transação.
    expect(fakeDbState.transactions).toBe(1);
    expect(fakeDbState.commits).toBe(1);
    expect(auditLogger.recordAudit).toHaveBeenCalledOnce();
    expect(auditLogger.recordAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        entityType: "user",
        entityId: "1",
        actionType: "user.change_password",
        userId: 1,
        ipAddress: "127.0.0.1",
        changeOrigin: "user",
      }),
    );
  });

  it("rejeita senha atual incorreta", async () => {
    const passwordHash = await hashPassword(OLD_PASSWORD);
    vi.mocked(authRepository.findUserById).mockResolvedValue(
      makeAuthUser({ password_hash: passwordHash }),
    );

    await expect(
      authService.changePassword(1, { ...body, currentPassword: "errada" }, undefined),
    ).rejects.toMatchObject({ statusCode: 401, message: "Senha atual incorreta" });
  });

  it("rejeita nova senha igual à atual", async () => {
    const passwordHash = await hashPassword(OLD_PASSWORD);
    vi.mocked(authRepository.findUserById).mockResolvedValue(
      makeAuthUser({ password_hash: passwordHash }),
    );

    await expect(
      authService.changePassword(
        1,
        {
          currentPassword: OLD_PASSWORD,
          newPassword: OLD_PASSWORD,
          confirmNewPassword: OLD_PASSWORD,
        },
        undefined,
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("retorna 404 quando o usuário não existe", async () => {
    vi.mocked(authRepository.findUserById).mockResolvedValue(undefined);
    await expect(authService.changePassword(1, body, undefined)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it("rejeita troca de senha para usuário ou perfil inativo", async () => {
    vi.mocked(authRepository.findUserById).mockResolvedValue(makeAuthUser({ is_active: false }));
    await expect(authService.changePassword(1, body, undefined)).rejects.toMatchObject({
      statusCode: 401,
      message: "Token inválido ou expirado",
    });

    vi.mocked(authRepository.findUserById).mockResolvedValue(
      makeAuthUser({ profile_is_active: false }),
    );
    await expect(authService.changePassword(1, body, undefined)).rejects.toMatchObject({
      statusCode: 401,
      message: "Token inválido ou expirado",
    });
  });
});
