import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildEffectivePermissions } from "../../src/shared/catalog/permissionCatalog.ts";
import { makeRequestPayload } from "../helpers/factories.ts";
import {
  closeTestDb,
  insertAdmin,
  insertUser,
  resetTestDb,
  testDb,
  updateRequestStatusForTest,
} from "../helpers/testDb.ts";
import type { CreateTriagePayload } from "../../src/modules/requests/triage/triage.schema.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const requestsService = await import("../../src/modules/requests/requests.service.ts");
const triageService = await import("../../src/modules/requests/triage/triage.service.ts");

const TRIAGE_STATUS_ID = 3;
const AWAITING_MAPPING_STATUS_ID = 5;
const ELIGIBLE_STATUS_ID = 9;
const NOT_ELIGIBLE_STATUS_ID = 10;
const BACKLOG_STATUS_ID = 12;

function triagePayload(overrides: Partial<CreateTriagePayload> = {}): CreateTriagePayload {
  return {
    adherentToScope: "Sim",
    adherentJustification: "",
    changeCategory: "Não",
    newCategory: "",
    preliminaryComplexity: "Baixa",
    perceivedRisks: "Nenhum risco relevante.",
    suggestedResponsible: "",
    suggestedResponsibleJustification: "",
    exitStatus: ELIGIBLE_STATUS_ID,
    result: "Demanda aderente ao escopo.",
    conclusionJustification: "Pode seguir para mapeamento.",
    lastTechnicalMessage: null,
    ...overrides,
  };
}

describe("ordem triagem → priorização → mapeamento (Postgres real)", () => {
  let admin: Awaited<ReturnType<typeof insertAdmin>>;
  let actor: {
    id: number;
    email: string;
    name: string;
    permissions: ReturnType<typeof buildEffectivePermissions>;
  };

  beforeEach(async () => {
    await resetTestDb();
    admin = await insertAdmin();
    actor = {
      id: admin.user_id,
      email: admin.email,
      name: admin.full_name,
      permissions: buildEffectivePermissions([
        { permission_key: "request:read", custody: "all" },
        { permission_key: "request:assign", custody: "all" },
        { permission_key: "request:status_change", custody: "all" },
        { permission_key: "request:status_override", custody: "global" },
        { permission_key: "assignee_directory:read", custody: "global" },
        { permission_key: "triage:read", custody: "all" },
        { permission_key: "triage:write", custody: "all" },
      ]),
    };
  });

  afterAll(async () => {
    await closeTestDb();
  });

  async function createRequestInTriage(seed: string): Promise<string> {
    const payload = makeRequestPayload();
    payload.requester = {
      ...payload.requester,
      corporateEmail: `${seed}@neo.com`,
    };

    const response = await requestsService.registerRequest(payload, []);
    await updateRequestStatusForTest(response.protocol, TRIAGE_STATUS_ID, {
      userId: admin.user_id,
    });
    return response.protocol;
  }

  async function insertEvaluation(protocol: string): Promise<void> {
    await testDb("prioritization_evaluations").insert({
      protocol,
      notes: { urgency: 4 },
      score: 30,
      classification: "Alta",
      calculated_by: admin.user_id,
    });
  }

  async function insertAnalyst(email: string): Promise<{
    user: Awaited<ReturnType<typeof insertUser>>;
    professional: { professional_id: string };
  }> {
    const user = await insertUser({ profileName: "analista", email });
    const [professional] = (await testDb("details_professional")
      .insert({ user_id: user.user_id, job_title: "Analista" })
      .returning("professional_id")) as Array<{ professional_id: string }>;

    if (!professional) throw new Error("Falha ao inserir profissional de teste.");
    return { user, professional };
  }

  async function triageAsEligible(protocol: string): Promise<void> {
    await insertEvaluation(protocol);
    await triageService.createTriage(protocol, triagePayload(), actor);
  }

  it("recusa concluir a triagem sem priorização vigente e não grava nada", async () => {
    const protocol = await createRequestInTriage("sem-priorizacao");

    await expect(
      triageService.createTriage(protocol, triagePayload(), actor),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "request_triage_conflict",
      message: "Conclua a priorização antes de finalizar a triagem.",
    });

    const request = await testDb("requests").where({ protocol }).first();
    expect(request).toMatchObject({
      status_id: TRIAGE_STATUS_ID,
      screening_result: null,
    });
    await expect(testDb("triages").where({ request_id: request.request_id })).resolves.toHaveLength(
      0,
    );
  });

  it("recusa avaliação anterior à reabertura como priorização vigente", async () => {
    const protocol = await createRequestInTriage("reabertura");
    await insertEvaluation(protocol);
    await testDb("requests").where({ protocol }).update({ last_reopened_at: "2099-01-01" });

    await expect(
      triageService.createTriage(protocol, triagePayload(), actor),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "request_triage_conflict",
    });

    const request = await testDb("requests").where({ protocol }).first();
    expect(request.status_id).toBe(TRIAGE_STATUS_ID);
    await expect(testDb("triages").where({ request_id: request.request_id })).resolves.toHaveLength(
      0,
    );
  });

  it("conclui com priorização vigente, grava a elegibilidade e libera o responsável", async () => {
    const protocol = await createRequestInTriage("elegivel");
    const { professional } = await insertAnalyst("triagem@neo.com");
    await testDb("requests")
      .where({ protocol })
      .update({ professional_id: professional.professional_id });
    await insertEvaluation(protocol);

    await expect(
      triageService.createTriage(protocol, triagePayload(), actor),
    ).resolves.toMatchObject({
      exitStatus: ELIGIBLE_STATUS_ID,
    });

    const request = await testDb("requests").where({ protocol }).first();
    expect(request).toMatchObject({
      status_id: ELIGIBLE_STATUS_ID,
      screening_result: "elegivel",
      professional_id: null,
    });
    await expect(testDb("triages").where({ request_id: request.request_id })).resolves.toHaveLength(
      1,
    );
  });

  it("recusa adherentToScope 'Não' com saída Elegível", async () => {
    const protocol = await createRequestInTriage("nao-aderente");

    await expect(
      triageService.createTriage(
        protocol,
        triagePayload({
          adherentToScope: "Não",
          adherentJustification: "Fora do escopo do time.",
        }),
        actor,
      ),
    ).rejects.toMatchObject({
      statusCode: 422,
      fields: {
        exitStatus: "Solicitação não aderente ao escopo não pode ter saída Elegível.",
      },
    });

    const request = await testDb("requests").where({ protocol }).first();
    expect(request.status_id).toBe(TRIAGE_STATUS_ID);
    await expect(testDb("triages").where({ request_id: request.request_id })).resolves.toHaveLength(
      0,
    );
  });

  it("grava 'nao_elegivel' na saída Não elegível e NULL em Backlog", async () => {
    const notEligible = await createRequestInTriage("nao-elegivel");
    await insertEvaluation(notEligible);
    await triageService.createTriage(
      notEligible,
      triagePayload({
        adherentToScope: "Não",
        adherentJustification: "Fora do escopo.",
        exitStatus: NOT_ELIGIBLE_STATUS_ID,
      }),
      actor,
    );

    const backlog = await createRequestInTriage("backlog");
    await insertEvaluation(backlog);
    await triageService.createTriage(
      backlog,
      triagePayload({ exitStatus: BACKLOG_STATUS_ID }),
      actor,
    );

    await expect(
      testDb("requests").where({ protocol: notEligible }).first(),
    ).resolves.toMatchObject({
      status_id: NOT_ELIGIBLE_STATUS_ID,
      screening_result: "nao_elegivel",
    });
    await expect(testDb("requests").where({ protocol: backlog }).first()).resolves.toMatchObject({
      status_id: BACKLOG_STATUS_ID,
      screening_result: null,
    });
  });

  it("RN09: designar mapeamento em solicitação Elegível muda para Aguardando mapeamento", async () => {
    const protocol = await createRequestInTriage("rn09");
    await triageAsEligible(protocol);

    const { user, professional } = await insertAnalyst("mapeamento@neo.com");
    const result = await requestsService.assignAnalyst(
      protocol,
      { mappingAssigneeId: String(user.user_id) },
      actor,
      undefined,
    );

    expect(result).toMatchObject({ status: "Aguardando mapeamento" });

    const request = await testDb("requests").where({ protocol }).first();
    expect(request).toMatchObject({
      status_id: AWAITING_MAPPING_STATUS_ID,
      mapping_professional_id: professional.professional_id,
    });

    const audit = await testDb("audit_history")
      .where({ entity_id: protocol, action_type: "request.status_change" })
      .orderBy("audit_id", "desc")
      .first();
    expect(audit).toMatchObject({
      previous_value: "Elegível",
      new_value: "Aguardando mapeamento",
      note: "RN-09",
      change_origin: "system",
      user_id: admin.user_id,
    });
  });

  it("RN09 é idempotente: designações repetidas não duplicam a transição", async () => {
    const protocol = await createRequestInTriage("rn09-idempotente");
    await triageAsEligible(protocol);

    const { user } = await insertAnalyst("mapeamento2@neo.com");
    const payload = { mappingAssigneeId: String(user.user_id) };
    await requestsService.assignAnalyst(protocol, payload, actor, undefined);
    await requestsService.assignAnalyst(protocol, payload, actor, undefined);

    const transitions = await testDb("audit_history").where({
      entity_id: protocol,
      action_type: "request.status_change",
      note: "RN-09",
    });
    expect(transitions).toHaveLength(1);
  });

  it("atribuir responsável de triagem não dispara mais a RN-010", async () => {
    const protocol = await createRequestInTriage("rn010-removida");
    await triageAsEligible(protocol);

    const { user } = await insertAnalyst("triagem2@neo.com");
    await requestsService.assignAnalyst(
      protocol,
      { assigneeId: String(user.user_id) },
      actor,
      undefined,
    );

    const request = await testDb("requests").where({ protocol }).first();
    expect(request).toMatchObject({
      status_id: ELIGIBLE_STATUS_ID,
      screening_result: "elegivel",
    });
  });

  it("designar mapeamento fora de Elegível não altera o Status", async () => {
    const protocol = await createRequestInTriage("fora-elegivel");
    const { user, professional } = await insertAnalyst("mapeamento3@neo.com");

    await requestsService.assignAnalyst(
      protocol,
      { mappingAssigneeId: String(user.user_id) },
      actor,
      undefined,
    );

    await expect(testDb("requests").where({ protocol }).first()).resolves.toMatchObject({
      status_id: TRIAGE_STATUS_ID,
      mapping_professional_id: professional.professional_id,
    });
  });
});
