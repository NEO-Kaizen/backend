import { beforeAll, describe, expect, it } from "vitest";
import db from "../../src/database/conection.ts";
import * as usersService from "../../src/modules/users/users.service.ts";
import { comparePassword } from "../../src/shared/utils/passwordHandler.ts";
import type { CreateUserRequest } from "../../src/modules/DTOs/users/UserRequests.dto.ts";
import {
  DEFAULT_PASSWORD,
  auditEntriesFor,
  insertUser,
  uniqueEmail,
} from "./support/fixtures.ts";

/**
 * Camada `db` — `users.service` contra um Postgres real. Substitui a antiga
 * versão de integração que mockava `conection.ts` + `users.repository.ts`.
 * Aqui a criação de conta (transação + auditoria + extensão requester),
 * a mudança de status, o reset de senha e a listagem batem no banco.
 */

const requesterBlock = {
  area: "Financeiro",
  department: "Contas",
  manager: "Gestor de Teste",
  additionalContact: null,
};

/** Ator (Administrador) exigido pela FK de `audit_history.user_id`. */
let actorId: number;

beforeAll(async () => {
  const actor = await insertUser({ fullName: "Admin Ator", profileName: "administrador" });
  actorId = actor.user_id;
});

describe("users.service.createUser (Postgres real)", () => {
  it("recusa perfil inexistente com 400", async () => {
    await expect(
      usersService.createUser(
        {
          fullName: "Sem Perfil",
          email: uniqueEmail("sem.perfil"),
          role: "inexistente",
          requester: requesterBlock,
        },
        actorId,
        undefined,
      ),
    ).rejects.toMatchObject({ statusCode: 400, message: "Perfil inválido." });
  });

  it("bloqueia criação de conta de Administrador (escalonamento vertical)", async () => {
    await expect(
      usersService.createUser(
        {
          fullName: "Novo Admin",
          email: uniqueEmail("novo.admin"),
          role: "administrador",
          requester: requesterBlock,
        },
        actorId,
        undefined,
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("cria o usuário, vincula requester, audita e devolve senha temporária", async () => {
    const email = uniqueEmail("create.solicitante");

    const result = await usersService.createUser(
      {
        fullName: "Novo Solicitante",
        email,
        role: "solicitante",
        requester: requesterBlock,
      },
      actorId,
      "127.0.0.1",
    );

    expect(result).toMatchObject({
      email,
      role: "Solicitante",
      isActive: true,
      mustChangePassword: true,
    });
    expect(result.temporaryPassword.length).toBeGreaterThanOrEqual(8);

    const requester = await db("requesters").where({ user_id: Number(result.id) }).first();
    expect(requester).toMatchObject({
      corporate_email: email,
      area: "Financeiro",
      manager_name: "Gestor de Teste",
    });

    const audits = await auditEntriesFor("user", result.id);
    const createAudit = audits.find((entry) => entry.action_type === "user.create");
    expect(createAudit?.user_id).toBe(actorId);
    expect(createAudit?.new_value).toBe(email);
  });

  it("cria a extensão details_professional para o perfil Analista", async () => {
    const email = uniqueEmail("create.analista");

    const result = await usersService.createUser(
      {
        fullName: "Nova Analista",
        email,
        role: "analista",
        professional: {
          jobTitle: "Analista de Processos",
          specialties: ["RPA", "BPM"],
          attendedCategoryIds: [],
        },
        requester: requesterBlock,
      },
      actorId,
      undefined,
    );

    const professional = await db("details_professional")
      .where({ user_id: Number(result.id) })
      .first();

    expect(professional?.job_title).toBe("Analista de Processos");
    expect(professional?.specialties).toBe("RPA, BPM");
    expect(professional?.status).toBe("active");
  });

  it("converte violação de unicidade em 409 (e-mail duplicado)", async () => {
    const email = uniqueEmail("duplicado");
    const payload: CreateUserRequest = {
      fullName: "Primeiro",
      email,
      role: "solicitante",
      requester: requesterBlock,
    };

    await usersService.createUser(payload, actorId, undefined);

    await expect(
      usersService.createUser({ ...payload, fullName: "Segundo" }, actorId, undefined),
    ).rejects.toMatchObject({ statusCode: 409, message: "E-mail já cadastrado" });
  });
});

describe("users.service.changeUserStatus (Postgres real)", () => {
  it("impede o admin de modificar a própria conta", async () => {
    await expect(
      usersService.changeUserStatus(String(actorId), { isActive: false }, actorId, undefined),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("retorna 404 quando o alvo não existe", async () => {
    await expect(
      usersService.changeUserStatus("999999999", { isActive: false }, actorId, undefined),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("bloqueia gestão de contas de Administrador", async () => {
    const admin = await insertUser({ profileName: "administrador" });

    await expect(
      usersService.changeUserStatus(String(admin.user_id), { isActive: false }, actorId, undefined),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("desativa o usuário e registra a auditoria", async () => {
    const target = await insertUser({ profileName: "solicitante" });

    const result = await usersService.changeUserStatus(
      String(target.user_id),
      { isActive: false },
      actorId,
      undefined,
    );

    expect(result).toEqual({ id: String(target.user_id), isActive: false });

    const reloaded = await db("users").where({ user_id: target.user_id }).first("is_active");
    expect(reloaded?.is_active).toBe(false);

    const audits = await auditEntriesFor("user", String(target.user_id));
    expect(audits.some((entry) => entry.action_type === "user.deactivate")).toBe(true);
  });
});

describe("users.service.resetPassword (Postgres real)", () => {
  it("impede redefinir a própria senha", async () => {
    await expect(
      usersService.resetPassword(String(actorId), actorId, undefined),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("gera senha temporária, persiste o hash e audita", async () => {
    const target = await insertUser({ profileName: "solicitante", mustChangePassword: false });

    const result = await usersService.resetPassword(String(target.user_id), actorId, undefined);

    expect(result.id).toBe(String(target.user_id));
    expect(result.temporaryPassword.length).toBeGreaterThanOrEqual(8);

    const reloaded = await db("users").where({ user_id: target.user_id }).first();
    expect(reloaded?.must_change_password).toBe(true);
    expect(await comparePassword(result.temporaryPassword, reloaded?.password_hash ?? "")).toBe(
      true,
    );

    const audits = await auditEntriesFor("user", String(target.user_id));
    expect(audits.some((entry) => entry.action_type === "user.reset_password")).toBe(true);
  });
});

describe("users.service.listUsers / getMyProfile (Postgres real)", () => {
  it("valida o filtro de perfil contra a tabela profiles", async () => {
    await expect(
      usersService.listUsers({ profile: "inexistente", page: 1, pageSize: 10 }),
    ).rejects.toMatchObject({ statusCode: 400, message: "Perfil inválido." });
  });

  it("lista apenas usuários do perfil filtrado", async () => {
    const analystEmail = uniqueEmail("lista.analista");
    const requesterEmail = uniqueEmail("lista.solicitante");
    await insertUser({ email: analystEmail, profileName: "analista" });
    await insertUser({ email: requesterEmail, profileName: "solicitante" });

    const page = await usersService.listUsers({ profile: "analista", page: 1, pageSize: 100 });

    const emails = page.data.map((user) => user.email);
    expect(emails).toContain(analystEmail);
    expect(emails).not.toContain(requesterEmail);
    expect(page.data.every((user) => user.profile === "Analista")).toBe(true);
  });

  it("analista legado sem extensão recebe bloco professional com defaults", async () => {
    const analyst = await insertUser({ fullName: "Ana Legada", profileName: "analista" });

    const profile = await usersService.getMyProfile(analyst.user_id);

    expect(profile.role).toBe("Analista");
    expect(profile.requester).toBeNull();
    expect(profile.professional).toEqual({
      jobTitle: null,
      specialties: [],
      attendedCategoryIds: [],
      notes: null,
    });
  });

  it("getMyProfile devolve o bloco requester criado junto com a conta", async () => {
    const email = uniqueEmail("perfil.requester");
    const created = await usersService.createUser(
      {
        fullName: "Solicitante com Perfil",
        email,
        role: "solicitante",
        requester: requesterBlock,
      },
      actorId,
      undefined,
    );

    const profile = await usersService.getMyProfile(Number(created.id));

    expect(profile.fullName).toBe("Solicitante com Perfil");
    expect(profile.requester).toEqual({
      area: "Financeiro",
      department: "Contas",
      manager: "Gestor de Teste",
      additionalContact: null,
    });
  });

  it("retorna 404 para perfil de usuário inexistente", async () => {
    await expect(usersService.getMyProfile(999_999_999)).rejects.toMatchObject({ statusCode: 404 });
  });

  it("senha do usuário criado confere com a senha temporária devolvida", async () => {
    const email = uniqueEmail("senha.temp");
    const created = await usersService.createUser(
      {
        fullName: "Senha Temporária",
        email,
        role: "solicitante",
        requester: requesterBlock,
      },
      actorId,
      undefined,
    );

    const reloaded = await db("users").where({ user_id: Number(created.id) }).first();
    expect(await comparePassword(created.temporaryPassword, reloaded?.password_hash ?? "")).toBe(
      true,
    );
    expect(DEFAULT_PASSWORD).not.toBe(created.temporaryPassword);
  });
});
