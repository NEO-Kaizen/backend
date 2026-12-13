import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeRequestPayload } from "../helpers/factories.ts";
import { closeTestDb, insertUser, resetTestDb, testDb } from "../helpers/testDb.ts";
import type { RequesterUpdatePayload } from "../../src/modules/requests/requests.schema.ts";
import { toDateTimeMinutes } from "../../src/shared/utils/date.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const requestsService = await import("../../src/modules/requests/requests.service.ts");
const { updateRequesterRequest } =
  await import("../../src/modules/requests/requests-requester-update.service.ts");

beforeEach(async () => {
  await resetTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

describe("requests.service (Postgres real)", () => {
  it("substitui horários no PATCH e preserva-os quando schedulePreferences é omitido", async () => {
    const user = await insertUser({
      fullName: "Maria Solicitante",
      email: "maria@neo.com",
      profileName: "solicitante",
    });
    const createPayload = makeRequestPayload();
    const created = await requestsService.registerRequest(createPayload, [], user.user_id);
    const updatePayload: RequesterUpdatePayload = {
      requester: {
        area: createPayload.requester.area,
        department: createPayload.requester.department,
        manager: createPayload.requester.manager,
        additionalContact: createPayload.requester.additionalContact,
      },
      demand: createPayload.demand,
      operational: createPayload.operational,
      complementary: createPayload.complementary,
      schedulePreferences: ["2099-12-29T11:00"],
    };

    await expect(
      updateRequesterRequest(
        created.protocol,
        updatePayload,
        [],
        { id: user.user_id, email: user.email },
        "127.0.0.1",
      ),
    ).resolves.toEqual({ protocol: created.protocol, updated: true });

    const request = await testDb("requests").where({ protocol: created.protocol }).first();
    const preferences = await testDb("request_time_preferences")
      .where({ request_id: request.request_id })
      .orderBy("scheduled_for", "asc");
    expect(preferences).toHaveLength(1);
    expect(preferences.map((preference) => toDateTimeMinutes(preference.scheduled_for))).toEqual([
      "2099-12-29T11:00",
    ]);

    const { schedulePreferences: _schedulePreferences, ...withoutSchedule } = updatePayload;
    await expect(
      updateRequesterRequest(
        created.protocol,
        withoutSchedule,
        [],
        { id: user.user_id, email: user.email },
        "127.0.0.1",
      ),
    ).resolves.toEqual({ protocol: created.protocol, updated: false });

    await expect(
      testDb("request_time_preferences").where({ request_id: request.request_id }),
    ).resolves.toHaveLength(1);
  });

  it("persiste a solicitação, o requester e as preferências de horário", async () => {
    const response = await requestsService.registerRequest(makeRequestPayload(), []);

    expect(response.protocol).toMatch(/^MAAT-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    expect(response.status).toBe("Solicitação enviada");

    const request = await testDb("requests").where({ protocol: response.protocol }).first();
    expect(request).toMatchObject({
      title: "Automatizar conciliação",
      process_name: "Conciliação bancária",
      operational_impact: "Médio",
    });
    expect(request.requester_user_id).toBeNull();

    const requester = await testDb("requesters")
      .where({ requester_id: request.requester_id })
      .first();
    expect(requester).toMatchObject({
      full_name: "Maria Solicitante",
      corporate_email: "maria@neo.com",
      area: "Financeiro",
    });

    const preferences = await testDb("request_time_preferences").where({
      request_id: request.request_id,
    });
    expect(preferences).toHaveLength(2);
  });

  it("persiste anexos vinculados à solicitação", async () => {
    const response = await requestsService.registerRequest(makeRequestPayload(), [
      {
        fileName: "documento.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1234,
        contentHash: "0".repeat(64),
        storageKey: "documento.pdf",
        storagePath: "/tmp/nao-existe/documento.pdf",
      },
    ]);

    const request = await testDb("requests").where({ protocol: response.protocol }).first();
    const attachments = await testDb("attachments").where({ request_id: request.request_id });

    expect(attachments).toHaveLength(1);
    expect(attachments[0]).toMatchObject({
      file_name: "documento.pdf",
      file_path: "documento.pdf",
      content_type: "application/pdf",
      uploaded_by: "maria@neo.com",
    });
  });

  it("usa a identidade do cadastro no modo autenticado (anti-spoofing)", async () => {
    const user = await insertUser({
      fullName: "Maria do Cadastro",
      email: "cadastro@neo.com",
      profileName: "solicitante",
    });

    const payload = makeRequestPayload();
    payload.requester.fullName = "Nome Falso";
    payload.requester.corporateEmail = "falso@neo.com";

    const response = await requestsService.registerRequest(payload, [], user.user_id);
    const request = await testDb("requests").where({ protocol: response.protocol }).first();
    const requester = await testDb("requesters")
      .where({ requester_id: request.requester_id })
      .first();

    expect(request.requester_user_id).toBe(user.user_id);
    expect(requester).toMatchObject({
      full_name: "Maria do Cadastro",
      corporate_email: "cadastro@neo.com",
    });
  });

  it("reutiliza a extensão requester 1:1 do usuário autenticado", async () => {
    const user = await insertUser({
      fullName: "Maria do Cadastro",
      email: "cadastro@neo.com",
      profileName: "solicitante",
    });
    const [existing] = await testDb("requesters")
      .insert({
        user_id: user.user_id,
        full_name: "Maria do Cadastro",
        corporate_email: "cadastro@neo.com",
        area: "Área antiga",
        manager_name: "Gestor antigo",
      })
      .returning("*");

    const payload = makeRequestPayload();
    payload.requester.area = "Financeiro";
    payload.requester.manager = "Novo Gestor";
    payload.requester.department = "Contas a Pagar";
    payload.requester.additionalContact = "11999999999";

    const response = await requestsService.registerRequest(payload, [], user.user_id);
    const request = await testDb("requests").where({ protocol: response.protocol }).first();
    const requesters = await testDb("requesters").where({ user_id: user.user_id });

    expect(requesters).toHaveLength(1);
    expect(requesters[0]).toMatchObject({
      requester_id: existing.requester_id,
      area: "Financeiro",
      department: "Contas a Pagar",
      manager_name: "Novo Gestor",
      additional_contact: "11999999999",
      full_name: "Maria do Cadastro",
      corporate_email: "cadastro@neo.com",
    });
    expect(request.requester_id).toBe(existing.requester_id);
    expect(request.requester_user_id).toBe(user.user_id);
  });

  it("lista solicitações reais por e-mail", async () => {
    await requestsService.registerRequest(makeRequestPayload(), []);

    const page = await requestsService.listRequestsByEmail({
      email: "maria@neo.com",
      page: 1,
      pageSize: 10,
    });

    expect(page.total).toBe(1);
    expect(page.data[0]).toMatchObject({
      processName: "Conciliação bancária",
      requesterName: "Maria Solicitante",
      status: "Solicitação enviada",
    });
  });

  it("expõe a foto do solicitante só na listagem autenticada", async () => {
    const user = await insertUser({
      fullName: "Maria do Cadastro",
      email: "cadastro@neo.com",
      profileName: "solicitante",
    });
    await testDb("users")
      .where({ user_id: user.user_id })
      .update({ avatar_url: "/uploads/avatars/1-foto.jpg" });
    await requestsService.registerRequest(makeRequestPayload(), [], user.user_id);

    const authenticatedPage = await requestsService.listRequestsByEmail(
      { page: 1, pageSize: 10 },
      user.user_id,
    );
    const anonymousPage = await requestsService.listRequestsByEmail({
      email: "cadastro@neo.com",
      page: 1,
      pageSize: 10,
    });

    expect(authenticatedPage.data[0]?.requesterAvatarUrl).toBe("/uploads/avatars/1-foto.jpg");
    expect(anonymousPage.data[0]?.requesterAvatarUrl).toBeNull();
  });

  it("lista o Designado do mapeamento da solicitação", async () => {
    const { protocol } = await requestsService.registerRequest(makeRequestPayload(), []);
    const mappingUser = await insertUser({
      fullName: "Mapeador Custódia",
      email: "mapeador.custodia@neo.com",
    });
    const [professional] = (await testDb("details_professional")
      .insert({ user_id: mappingUser.user_id, job_title: "Analista" })
      .returning("professional_id")) as Array<{ professional_id: string }>;

    const query = { email: "maria@neo.com", page: 1, pageSize: 10 };
    const before = await requestsService.listRequestsByEmail(query);
    await testDb("requests")
      .where({ protocol })
      .update({ mapping_professional_id: professional?.professional_id });
    const after = await requestsService.listRequestsByEmail(query);

    expect(before.data[0]?.mappingAssignee).toBeNull();
    expect(after.data[0]?.mappingAssignee).toBe("Mapeador Custódia");
  });

  it("não grava solicitação quando a categoria não existe", async () => {
    const payload = makeRequestPayload();
    payload.demand.category = "Categoria inexistente";

    await expect(requestsService.registerRequest(payload, [])).rejects.toMatchObject({
      statusCode: 400,
    });

    await expect(testDb("requests")).resolves.toHaveLength(0);
    await expect(testDb("requesters")).resolves.toHaveLength(0);
    await expect(testDb("request_time_preferences")).resolves.toHaveLength(0);
    await expect(testDb("attachments")).resolves.toHaveLength(0);
  });

  it("faz rollback de request, requester, preferências e anexos quando o anexo viola o CHECK", async () => {
    const payload = makeRequestPayload();

    await expect(
      requestsService.registerRequest(payload, [
        {
          fileName: "vazio.pdf",
          mimeType: "application/pdf",
          sizeBytes: 0, // CHECK size_bytes > 0 falha depois do INSERT da request
          contentHash: "0".repeat(64),
          storageKey: "vazio.pdf",
          storagePath: "/tmp/nao-existe/vazio.pdf",
        },
      ]),
    ).rejects.toThrow(/size_bytes|check constraint/i);

    await expect(testDb("requests")).resolves.toHaveLength(0);
    await expect(testDb("requesters")).resolves.toHaveLength(0);
    await expect(testDb("request_time_preferences")).resolves.toHaveLength(0);
    await expect(testDb("attachments")).resolves.toHaveLength(0);
  });

  it("rejeita status inexistente na listagem e filtra pelo status real", async () => {
    await requestsService.registerRequest(makeRequestPayload(), []);

    const filtered = await requestsService.listRequestsByEmail({
      email: "maria@neo.com",
      status: "Solicitação enviada",
      page: 1,
      pageSize: 10,
    });
    expect(filtered.total).toBe(1);

    await expect(
      requestsService.listRequestsByEmail({
        email: "maria@neo.com",
        status: "Status inexistente",
        page: 1,
        pageSize: 10,
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("rejeita anexo com content_type fora da lista e com tamanho acima de 30 MB", async () => {
    const response = await requestsService.registerRequest(makeRequestPayload(), []);
    const request = await testDb("requests").where({ protocol: response.protocol }).first();

    await expect(
      testDb("attachments").insert({
        request_id: request.request_id,
        file_name: "nota.pdf",
        file_path: "nota.pdf",
        content_type: "text/plain",
        size_bytes: 10,
      }),
    ).rejects.toThrow(/ck_attachments_content_type|check constraint/i);

    await expect(
      testDb("attachments").insert({
        request_id: request.request_id,
        file_name: "grande.pdf",
        file_path: "grande.pdf",
        content_type: "application/pdf",
        size_bytes: 30 * 1024 * 1024 + 1,
      }),
    ).rejects.toThrow(/ck_attachments_size_bytes|check constraint/i);
  });
});
