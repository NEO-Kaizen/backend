import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UpdateRequestPayload } from "../../src/modules/requests/requests.schema.ts";
import type { RequesterUpdateContext } from "../../src/modules/requests/requests-requester-update.repository.ts";
import { STATUS_IDS } from "../../src/shared/types/status.ts";
import { toSaoPauloDateOnly } from "../../src/shared/utils/date.ts";
import { resetFakeDb } from "../helpers/fakeDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { createFakeDb } = await import("../helpers/fakeDb.ts");
  return { default: createFakeDb() };
});

vi.mock("../../src/shared/audit/auditLogger.ts", () => ({ recordAudit: vi.fn() }));

vi.mock("../../src/modules/requests/requests.repository.ts", () => ({
  lockRequestByDirectOwner: vi.fn(),
  findActiveCategoryId: vi.fn(),
  updateRequestBlocks: vi.fn(),
  updateRequesterEditable: vi.fn(),
}));

vi.mock("../../src/modules/requests/requests-requester-update.repository.ts", () => ({
  findRequesterUpdateContext: vi.fn(),
}));

const repository = await import("../../src/modules/requests/requests.repository.ts");
const updateRepository =
  await import("../../src/modules/requests/requests-requester-update.repository.ts");
const { updateRequesterRequest } =
  await import("../../src/modules/requests/requests-requester-update.service.ts");

const PROTOCOL = "MAAT-ABCD-EFGH";
const SAVED_DEADLINE = "2000-01-01";
const actor = { id: 1, email: "maria@neo.com" };
const today = String(toSaoPauloDateOnly(new Date()));

function context(desiredDeadline: string) {
  return {
    request_id: "9001",
    protocol: PROTOCOL,
    requester_id: "requester-1",
    requester_user_id: actor.id,
    status_id: STATUS_IDS.requestSent,
    has_triage: false,
    title: "Título",
    request_type: "Automação",
    category: "Categoria",
    process_name: "Processo",
    need_description: "Descrição",
    problem_opportunity: "Problema",
    expected_result: "Resultado",
    justification: "Justificativa",
    process_description: "Processo",
    process_steps: "Etapas",
    systems_used: "ERP",
    execution_frequency: "Diário",
    approximate_volume: "100",
    people_involved: 2,
    average_duration: "1h",
    estimated_monthly_effort: 10,
    has_manual_controls: true,
    manual_controls_detail: "Controle",
    main_risks: "Risco",
    client_impact: "Impacto",
    operational_impact: "Médio",
    desired_deadline: desiredDeadline,
    perceived_criticality: "Média",
    requester_area: "Financeiro",
    requester_department: "Contas",
    requester_manager: "Gestor",
    requester_additional_contact: null,
    has_process_documentation: null,
    process_documentation_detail: null,
    has_similar_solution: null,
    similar_solution_detail: null,
    depends_on_other_areas: null,
    other_areas_detail: null,
    handles_restricted_info: null,
    restricted_info_detail: null,
    additional_notes: null,
  } as unknown as RequesterUpdateContext;
}

function payload(desiredDeadline: string) {
  return {
    requester: {
      area: "Financeiro",
      department: "Contas",
      manager: "Gestor",
      additionalContact: undefined,
    },
    demand: {
      title: "Título",
      requestType: "Automação",
      category: "Categoria",
      processName: "Processo",
      description: "Descrição",
      problem: "Problema",
      expectedResult: "Resultado",
      justification: "Justificativa",
    },
    operational: {
      processDescription: "Processo",
      processSteps: "Etapas",
      systemsUsed: "ERP",
      executionFrequency: "Diário",
      volumetry: "100",
      peopleInvolved: 2,
      averageExecutionTime: "1h",
      monthlyEffortHours: 10,
      hasManualControls: "Controle",
      mainRisks: "Risco",
      clientImpact: "Impacto",
      operationalImpact: "Médio",
      desiredDeadline,
      perceivedCriticality: "Média",
    },
  } as UpdateRequestPayload;
}

const edit = (desiredDeadline: string) =>
  updateRequesterRequest(PROTOCOL, payload(desiredDeadline), actor, "127.0.0.1");

beforeEach(() => {
  vi.mocked(repository.lockRequestByDirectOwner).mockResolvedValue({
    request_id: "9001",
    status_id: STATUS_IDS.requestSent,
    closure_ref: null,
    meeting_scheduled_for: null,
    meeting_link: null,
  });
  vi.mocked(updateRepository.findRequesterUpdateContext).mockResolvedValue(context(SAVED_DEADLINE));
  // O service resolve a categoria (nome → id) antes do diff; id válido evita o 400.
  vi.mocked(repository.findActiveCategoryId).mockResolvedValue(42);
});

afterEach(() => {
  vi.resetAllMocks();
  resetFakeDb();
});

describe("PATCH /requests/:protocol — prazo desejado", () => {
  it("aceita prazo passado igual ao salvo, sem gravar alteração", async () => {
    await expect(edit(SAVED_DEADLINE)).resolves.toEqual({ protocol: PROTOCOL, updated: false });
    expect(repository.updateRequestBlocks).not.toHaveBeenCalled();
  });

  it("recusa prazo alterado para o passado", async () => {
    await expect(edit("1999-01-01")).rejects.toMatchObject({
      statusCode: 422,
      fields: {
        "operational.desiredDeadline": "O prazo desejado deve ser hoje ou uma data futura.",
      },
    });
    expect(repository.updateRequestBlocks).not.toHaveBeenCalled();
  });

  it("aceita prazo alterado para hoje", async () => {
    await expect(edit(today)).resolves.toEqual({ protocol: PROTOCOL, updated: true });
  });

  it("aceita prazo alterado para uma data futura", async () => {
    await expect(edit("2099-12-31")).resolves.toEqual({ protocol: PROTOCOL, updated: true });
  });
});
