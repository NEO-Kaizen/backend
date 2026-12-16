import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RequesterUpdatePayload } from "../../src/modules/requests/requests.schema.ts";
import type { RequesterUpdateContext } from "../../src/modules/requests/requests-requester-update.repository.ts";
import { STATUS_IDS } from "../../src/shared/types/status.ts";
import { toSaoPauloDateOnly } from "../../src/shared/utils/date.ts";
import { resetFakeDb } from "../helpers/fakeDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { createFakeDb } = await import("../helpers/fakeDb.ts");
  return { default: createFakeDb() };
});

vi.mock("../../src/shared/audit/auditLogger.ts", () => ({ recordAudit: vi.fn() }));
vi.mock("../../src/shared/storage/fileStorage.ts", () => ({
  saveFiles: vi.fn(),
  removeFiles: vi.fn(),
}));

vi.mock("../../src/modules/requests/requests.repository.ts", () => ({
  lockRequestByDirectOwner: vi.fn(),
  findActiveCategoryId: vi.fn(),
  findSchedulePreferencesByRequestId: vi.fn(),
  countAttachmentsByRequestId: vi.fn(),
  replaceTimePreferences: vi.fn(),
  saveAttachments: vi.fn(),
  updateRequestBlocks: vi.fn(),
  updateRequesterEditable: vi.fn(),
}));

vi.mock("../../src/modules/requests/requests-requester-update.repository.ts", () => ({
  findRequesterUpdateContext: vi.fn(),
}));

const repository = await import("../../src/modules/requests/requests.repository.ts");
const updateRepository =
  await import("../../src/modules/requests/requests-requester-update.repository.ts");
const auditLogger = await import("../../src/shared/audit/auditLogger.ts");
const fileStorage = await import("../../src/shared/storage/fileStorage.ts");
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

function payload(desiredDeadline: string): RequesterUpdatePayload {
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
  };
}

const edit = (desiredDeadline: string, extra: Partial<RequesterUpdatePayload> = {}) =>
  updateRequesterRequest(
    PROTOCOL,
    { ...payload(desiredDeadline), ...extra },
    [],
    actor,
    "127.0.0.1",
  );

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
  vi.mocked(repository.findSchedulePreferencesByRequestId).mockResolvedValue([]);
  vi.mocked(repository.countAttachmentsByRequestId).mockResolvedValue(0);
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

  it("substitui horários e registra os valores anteriores e novos na auditoria", async () => {
    vi.mocked(repository.findSchedulePreferencesByRequestId).mockResolvedValue([
      { scheduled_for: "2099-12-30T09:00:00" },
    ]);

    await expect(
      edit(SAVED_DEADLINE, { schedulePreferences: ["2099-12-31T10:30"] }),
    ).resolves.toEqual({ protocol: PROTOCOL, updated: true });

    expect(repository.replaceTimePreferences).toHaveBeenCalledWith(
      "9001",
      ["2099-12-31T10:30"],
      expect.anything(),
    );
    expect(auditLogger.recordAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        previousValue: expect.stringContaining('"schedulePreferences":["2099-12-30T09:00"]'),
        newValue: expect.stringContaining('"schedulePreferences":["2099-12-31T10:30"]'),
      }),
    );
  });

  it("não grava nem audita quando os dados e horários são iguais", async () => {
    vi.mocked(repository.findSchedulePreferencesByRequestId).mockResolvedValue([
      { scheduled_for: "2099-12-31T10:30:00" },
    ]);

    await expect(
      edit(SAVED_DEADLINE, { schedulePreferences: ["2099-12-31T10:30"] }),
    ).resolves.toEqual({ protocol: PROTOCOL, updated: false });

    expect(repository.updateRequestBlocks).not.toHaveBeenCalled();
    expect(repository.replaceTimePreferences).not.toHaveBeenCalled();
    expect(auditLogger.recordAudit).not.toHaveBeenCalled();
  });

  it("rejeita novos anexos que ultrapassam o limite total antes de gravá-los", async () => {
    vi.mocked(repository.countAttachmentsByRequestId).mockResolvedValue(5);
    const file = {
      originalname: "novo.pdf",
      mimetype: "application/pdf",
      size: 12,
      buffer: Buffer.from("pdf"),
    } as Express.Multer.File;

    await expect(
      updateRequesterRequest(PROTOCOL, payload(SAVED_DEADLINE), [file], actor, "127.0.0.1"),
    ).rejects.toMatchObject({ statusCode: 400, message: "Máximo de 5 anexos por solicitação." });

    expect(fileStorage.saveFiles).not.toHaveBeenCalled();
  });

  it("revalida a elegibilidade antes de gravar qualquer anexo", async () => {
    vi.mocked(updateRepository.findRequesterUpdateContext).mockResolvedValue({
      ...context(SAVED_DEADLINE),
      status_id: 3,
    });
    const file = {
      fieldname: "attachments",
      originalname: "novo.pdf",
      encoding: "7bit",
      mimetype: "application/pdf",
      size: 12,
      buffer: Buffer.from("pdf"),
    } as Express.Multer.File;

    await expect(
      updateRequesterRequest(PROTOCOL, payload(SAVED_DEADLINE), [file], actor, "127.0.0.1"),
    ).rejects.toMatchObject({ statusCode: 422, code: "rf27_not_eligible" });

    expect(fileStorage.saveFiles).not.toHaveBeenCalled();
  });

  it("persiste anexos novos e registra seus nomes na auditoria", async () => {
    const file = {
      fieldname: "attachments",
      originalname: "novo.pdf",
      encoding: "7bit",
      mimetype: "application/pdf",
      size: 12,
      buffer: Buffer.from("pdf"),
    } as Express.Multer.File;
    const saved = {
      fileName: "novo.pdf",
      mimeType: "application/pdf",
      sizeBytes: 12,
      contentHash: null,
      storageKey: "novo-uuid.pdf",
      storagePath: "C:\\uploads\\novo-uuid.pdf",
    };
    vi.mocked(fileStorage.saveFiles).mockResolvedValue([saved]);

    await expect(
      updateRequesterRequest(PROTOCOL, payload(SAVED_DEADLINE), [file], actor, "127.0.0.1"),
    ).resolves.toEqual({ protocol: PROTOCOL, updated: true });

    expect(repository.saveAttachments).toHaveBeenCalledWith(
      "9001",
      [saved],
      actor.email,
      expect.anything(),
    );
    expect(auditLogger.recordAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        newValue: expect.stringContaining('"attachments":["novo.pdf"]'),
      }),
    );
    expect(fileStorage.removeFiles).not.toHaveBeenCalled();
  });

  it("remove arquivos recém-gravados se a transação de edição falhar", async () => {
    const file = {
      fieldname: "attachments",
      originalname: "novo.pdf",
      encoding: "7bit",
      mimetype: "application/pdf",
      size: 12,
      buffer: Buffer.from("pdf"),
    } as Express.Multer.File;
    const saved = {
      fileName: "novo.pdf",
      mimeType: "application/pdf",
      sizeBytes: 12,
      contentHash: null,
      storageKey: "novo-uuid.pdf",
      storagePath: "C:\\uploads\\novo-uuid.pdf",
    };
    vi.mocked(fileStorage.saveFiles).mockResolvedValue([saved]);
    vi.mocked(repository.updateRequestBlocks).mockRejectedValue(new Error("db failure"));

    await expect(
      updateRequesterRequest(PROTOCOL, payload(SAVED_DEADLINE), [file], actor, "127.0.0.1"),
    ).rejects.toThrow("db failure");

    expect(fileStorage.removeFiles).toHaveBeenCalledWith([saved]);
  });
});
