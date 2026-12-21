import { afterEach, describe, expect, it, vi } from "vitest";
import { buildEffectivePermissions } from "../../src/shared/catalog/permissionCatalog.ts";
import { resetFakeDb } from "../helpers/fakeDb.ts";
import type {
  MappingRequestContext,
  MappingRow,
} from "../../src/modules/queue/mapping.repository.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { createFakeDb } = await import("../helpers/fakeDb.ts");
  return { default: createFakeDb() };
});

vi.mock("../../src/shared/audit/accessDenied.ts", () => ({
  recordAccessDeniedAttempt: vi.fn(),
}));

vi.mock("../../src/shared/audit/auditLogger.ts", () => ({ recordAudit: vi.fn() }));

vi.mock("../../src/modules/queue/mapping.repository.ts", () => ({
  lockMappingRequest: vi.fn(),
  findMappingRequestContext: vi.fn(),
  findCurrentMapping: vi.fn(),
  findLatestOpenMapping: vi.fn(),
  findMappingById: vi.fn(),
  findMappingScheduledAssigneeUserId: vi.fn(async () => null),
  findLatestActiveAppointment: vi.fn(),
  findAppointmentById: vi.fn(),
  listAppointments: vi.fn(),
  listAppointmentHistory: vi.fn(),
  resolveMappingTarget: vi.fn(),
  findMappingAssigneeCandidate: vi.fn(),
  findMappingParticipants: vi.fn(),
  findMappingParticipantsByMappingIds: vi.fn(),
  findMappingAssigneesByProfessionalIds: vi.fn(),
  resolveParticipantUsers: vi.fn(),
  insertMapping: vi.fn(),
  updateMapping: vi.fn(),
  updateMappingAppointment: vi.fn(),
  insertMappingAppointmentEvent: vi.fn(),
  updateRequestMappingMeeting: vi.fn(),
  clearRequestMappingAssignee: vi.fn(),
  replaceMappingParticipants: vi.fn(),
}));

const repository = await import("../../src/modules/queue/mapping.repository.ts");
const mappingService = await import("../../src/modules/queue/mapping.service.ts");

const PROTOCOL = "MAAT-ABCD-EFGH";
const MAPPING_ASSIGNEE_ID = "550e8400-e29b-41d4-a716-446655440000";

afterEach(() => {
  vi.resetAllMocks();
  resetFakeDb();
});

function actorWith(
  permissions: Array<{ permission_key: string; custody: "global" | "own" | "assigned" | "all" }>,
) {
  return { id: 7, email: "mapeador@neo.com", permissions: buildEffectivePermissions(permissions) };
}

function mappingContext(overrides: Partial<MappingRequestContext> = {}): MappingRequestContext {
  return {
    request_id: "req-1",
    protocol: PROTOCOL,
    professional_id: null,
    mapping_professional_id: null,
    status: "Aguardando mapeamento",
    assignee_user_id: 7,
    mapping_assignee_user_id: 7,
    requester_user_id: 1,
    status_id: null,
    is_terminal: false,
    is_restricted: false,
    title: "Solicitação",
    ...overrides,
  };
}

describe("mapping.service.upsertMappingService — designação", () => {
  it("recusa trocar o designado a quem só tem mapping:write", async () => {
    vi.mocked(repository.findMappingRequestContext).mockResolvedValue(mappingContext());
    vi.mocked(repository.findLatestOpenMapping).mockResolvedValue(null);

    await expect(
      mappingService.upsertMappingService(
        PROTOCOL,
        { mappingAssigneeId: MAPPING_ASSIGNEE_ID, completeMapping: false },
        actorWith([{ permission_key: "mapping:write", custody: "assigned" }]),
        undefined,
      ),
    ).rejects.toMatchObject({ statusCode: 403, code: "INSUFFICIENT_ROLE_PERMISSIONS" });
  });

  it("deixa a designação passar para quem tem request:assign e custódia", async () => {
    vi.mocked(repository.findMappingRequestContext).mockResolvedValue(mappingContext());
    vi.mocked(repository.findLatestOpenMapping).mockResolvedValue(null);
    vi.mocked(repository.findMappingAssigneeCandidate).mockResolvedValue(null);

    await expect(
      mappingService.upsertMappingService(
        PROTOCOL,
        { mappingAssigneeId: MAPPING_ASSIGNEE_ID, completeMapping: false },
        actorWith([
          { permission_key: "mapping:write", custody: "assigned" },
          { permission_key: "request:assign", custody: "assigned" },
          { permission_key: "assignee_directory:read", custody: "global" },
        ]),
        undefined,
      ),
    ).rejects.toMatchObject({ statusCode: 400, code: "assignee_not_assignable" });
  });
});

describe("mapping.service.getMappingService — custódia de leitura", () => {
  it("permite ao responsável da triagem ler o mapeamento", async () => {
    vi.mocked(repository.findMappingRequestContext).mockResolvedValue(
      mappingContext({ assignee_user_id: 7, mapping_assignee_user_id: 5 }),
    );
    vi.mocked(repository.findCurrentMapping).mockResolvedValue(null);

    const result = await mappingService.getMappingService(
      PROTOCOL,
      actorWith([{ permission_key: "mapping:read", custody: "assigned" }]),
      undefined,
    );

    expect(result.protocol).toBe(PROTOCOL);
    expect(result.id).toBeNull();
  });

  it("recusa a leitura de quem não tem mapping:read", async () => {
    vi.mocked(repository.findMappingRequestContext).mockResolvedValue(
      mappingContext({ assignee_user_id: 7, mapping_assignee_user_id: 5 }),
    );

    await expect(
      mappingService.getMappingService(
        PROTOCOL,
        actorWith([{ permission_key: "triage:read", custody: "assigned" }]),
        undefined,
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});

const APPOINTMENT_ID = "11111111-1111-4111-8111-111111111111";
const NEXT_APPOINTMENT_ID = "22222222-2222-4222-8222-222222222222";

function appointmentRow(overrides: Partial<MappingRow> = {}): MappingRow {
  return {
    mapping_id: APPOINTMENT_ID,
    request_id: "req-1",
    professional_id: null,
    target_status_id: 6,
    justification: null,
    last_technical_message: null,
    scheduled_for: "2030-01-10T12:00:00.000Z",
    duration_minutes: 60,
    modality: "REMOTE",
    meeting_link: "https://meet.example.invalid/sala",
    location: null,
    notes: null,
    is_concluded: true,
    concluded_at: "2030-01-01T12:00:00.000Z",
    appointment_status: "SCHEDULED",
    confirmed_at: null,
    cancelled_at: null,
    cancellation_reason: null,
    rescheduled_from_id: null,
    rescheduled_at: null,
    reschedule_reason: null,
    created_at: "2030-01-01T12:00:00.000Z",
    updated_at: null,
    ...overrides,
  };
}

describe("mapping.service — agendamento de reunião", () => {
  const writeActor = () => actorWith([{ permission_key: "mapping:write", custody: "assigned" }]);

  it("confirma um agendamento pendente e registra histórico", async () => {
    const appointment = appointmentRow();
    vi.mocked(repository.findMappingRequestContext).mockResolvedValue(mappingContext());
    vi.mocked(repository.findAppointmentById).mockResolvedValue(appointment);
    vi.mocked(repository.findMappingParticipants).mockResolvedValue([]);
    vi.mocked(repository.findMappingAssigneeCandidate).mockResolvedValue(null);

    const result = await mappingService.confirmMappingAppointmentService(
      PROTOCOL,
      APPOINTMENT_ID,
      writeActor(),
      undefined,
    );

    expect(result.appointmentStatus).toBe("CONFIRMED");
    expect(repository.updateMappingAppointment).toHaveBeenCalledWith(
      expect.anything(),
      APPOINTMENT_ID,
      { status: "CONFIRMED", confirmedAt: expect.any(Date) },
      "mapeador@neo.com",
    );
    expect(repository.insertMappingAppointmentEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ mappingId: APPOINTMENT_ID, action: "CONFIRMED" }),
    );
  });

  it("confirmação repetida é idempotente (não duplica histórico)", async () => {
    vi.mocked(repository.findMappingRequestContext).mockResolvedValue(mappingContext());
    vi.mocked(repository.findAppointmentById).mockResolvedValue(
      appointmentRow({ appointment_status: "CONFIRMED", confirmed_at: "2030-01-02T12:00:00.000Z" }),
    );
    vi.mocked(repository.findMappingParticipants).mockResolvedValue([]);
    vi.mocked(repository.findMappingAssigneeCandidate).mockResolvedValue(null);

    const result = await mappingService.confirmMappingAppointmentService(
      PROTOCOL,
      APPOINTMENT_ID,
      writeActor(),
      undefined,
    );

    expect(result.appointmentStatus).toBe("CONFIRMED");
    expect(repository.updateMappingAppointment).not.toHaveBeenCalled();
    expect(repository.insertMappingAppointmentEvent).not.toHaveBeenCalled();
  });

  it("recusa confirmar agendamento cancelado", async () => {
    vi.mocked(repository.findMappingRequestContext).mockResolvedValue(mappingContext());
    vi.mocked(repository.findAppointmentById).mockResolvedValue(
      appointmentRow({ appointment_status: "CANCELLED" }),
    );

    await expect(
      mappingService.confirmMappingAppointmentService(
        PROTOCOL,
        APPOINTMENT_ID,
        writeActor(),
        undefined,
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: "MAPPING_APPOINTMENT_STATE" });
  });

  it("cancela agendamento vigente, guarda o motivo e limpa a reunião da solicitação", async () => {
    vi.mocked(repository.findMappingRequestContext).mockResolvedValue(mappingContext());
    vi.mocked(repository.findAppointmentById).mockResolvedValue(appointmentRow());
    vi.mocked(repository.findMappingParticipants).mockResolvedValue([]);
    vi.mocked(repository.findMappingAssigneeCandidate).mockResolvedValue(null);

    const result = await mappingService.cancelMappingAppointmentService(
      PROTOCOL,
      APPOINTMENT_ID,
      { reason: "Solicitante indisponível." },
      writeActor(),
      undefined,
    );

    expect(result).toMatchObject({
      appointmentStatus: "CANCELLED",
      cancellationReason: "Solicitante indisponível.",
    });
    expect(repository.updateRequestMappingMeeting).toHaveBeenCalledWith(
      expect.anything(),
      "req-1",
      { scheduledFor: null, meetingLink: null },
      "mapeador@neo.com",
    );
  });

  it("reagenda criando novo agendamento vinculado e marcando o anterior", async () => {
    const appointment = appointmentRow();
    vi.mocked(repository.findMappingRequestContext).mockResolvedValue(
      mappingContext({ requester_user_id: null }),
    );
    vi.mocked(repository.findAppointmentById).mockResolvedValue(appointment);
    vi.mocked(repository.findMappingParticipants).mockResolvedValue([]);
    vi.mocked(repository.findMappingAssigneeCandidate).mockResolvedValue(null);
    vi.mocked(repository.insertMapping).mockResolvedValue(NEXT_APPOINTMENT_ID);

    const result = await mappingService.rescheduleMappingAppointmentService(
      PROTOCOL,
      APPOINTMENT_ID,
      { scheduledFor: "2030-02-10T12:00:00.000Z", reason: "Nova data." },
      writeActor(),
      undefined,
    );

    expect(result).toMatchObject({
      id: NEXT_APPOINTMENT_ID,
      appointmentStatus: "SCHEDULED",
      rescheduledFromId: APPOINTMENT_ID,
    });
    expect(repository.updateMappingAppointment).toHaveBeenCalledWith(
      expect.anything(),
      APPOINTMENT_ID,
      expect.objectContaining({ status: "RESCHEDULED" }),
      "mapeador@neo.com",
    );
    expect(repository.insertMapping).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        appointmentStatus: "SCHEDULED",
        rescheduledFromId: APPOINTMENT_ID,
      }),
    );
    expect(repository.updateRequestMappingMeeting).toHaveBeenCalledWith(
      expect.anything(),
      "req-1",
      {
        scheduledFor: "2030-02-10T12:00:00.000Z",
        meetingLink: "https://meet.example.invalid/sala",
      },
      "mapeador@neo.com",
    );
  });

  it("recusa reagendar quando os campos herdados deixam a reunião incompleta", async () => {
    vi.mocked(repository.findMappingRequestContext).mockResolvedValue(mappingContext());
    vi.mocked(repository.findAppointmentById).mockResolvedValue(appointmentRow());

    await expect(
      mappingService.rescheduleMappingAppointmentService(
        PROTOCOL,
        APPOINTMENT_ID,
        { scheduledFor: "2030-02-10T12:00:00.000Z", modality: "IN_PERSON" },
        writeActor(),
        undefined,
      ),
    ).rejects.toMatchObject({ statusCode: 422 });
  });

  it("recusa criar quando já existe agendamento vigente", async () => {
    vi.mocked(repository.findMappingRequestContext).mockResolvedValue(mappingContext());
    vi.mocked(repository.findLatestActiveAppointment).mockResolvedValue(appointmentRow());

    await expect(
      mappingService.createMappingAppointmentService(
        PROTOCOL,
        {
          scheduledFor: "2030-03-10T12:00:00.000Z",
          durationMinutes: 60,
          modality: "REMOTE",
          meetingLink: "https://meet.example.invalid/novo",
        },
        writeActor(),
        undefined,
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: "MAPPING_APPOINTMENT_ACTIVE" });
  });

  it("lista agendamentos e histórico do ciclo", async () => {
    vi.mocked(repository.findMappingRequestContext).mockResolvedValue(
      mappingContext({ assignee_user_id: 7, mapping_assignee_user_id: 7 }),
    );
    vi.mocked(repository.listAppointments).mockResolvedValue([
      appointmentRow({ mapping_id: NEXT_APPOINTMENT_ID }),
      appointmentRow(),
    ]);
    vi.mocked(repository.listAppointmentHistory).mockResolvedValue([
      {
        event_id: "33333333-3333-4333-8333-333333333333",
        mapping_id: APPOINTMENT_ID,
        action: "CREATED",
        scheduled_for: "2030-01-10T12:00:00.000Z",
        reason: null,
        actor_user_id: 7,
        actor_name: "Mapeador",
        created_at: "2030-01-01T12:00:00.000Z",
      },
    ]);
    vi.mocked(repository.findMappingParticipantsByMappingIds).mockResolvedValue(new Map());
    vi.mocked(repository.findMappingAssigneesByProfessionalIds).mockResolvedValue(new Map());

    const result = await mappingService.listMappingAppointmentsService(
      PROTOCOL,
      actorWith([{ permission_key: "mapping:read", custody: "assigned" }]),
      undefined,
    );

    expect(result.appointments.map((appointment) => appointment.id)).toEqual([
      NEXT_APPOINTMENT_ID,
      APPOINTMENT_ID,
    ]);
    expect(result.history).toEqual([
      expect.objectContaining({
        appointmentId: APPOINTMENT_ID,
        action: "CREATED",
        actor: { id: "7", name: "Mapeador" },
      }),
    ]);
  });

  it("recusa listar agendamentos sem custódia de leitura", async () => {
    vi.mocked(repository.findMappingRequestContext).mockResolvedValue(
      mappingContext({ assignee_user_id: 5, mapping_assignee_user_id: 5 }),
    );

    await expect(
      mappingService.listMappingAppointmentsService(
        PROTOCOL,
        actorWith([{ permission_key: "triage:read", custody: "assigned" }]),
        undefined,
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});
