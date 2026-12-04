import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { listUserPermissions } from "../../src/modules/auth/auth.repository.ts";
import { buildEffectivePermissions } from "../../src/shared/catalog/permissionCatalog.ts";
import { STATUS_IDS } from "../../src/shared/types/status.ts";
import { makeRequestPayload } from "../helpers/factories.ts";
import { closeTestDb, insertAdmin, insertUser, resetTestDb, testDb } from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const requests = await import("../../src/modules/requests/requests.service.ts");
const mapping = await import("../../src/modules/queue/mapping.service.ts");

beforeEach(resetTestDb);
afterAll(closeTestDb);

const APPOINTMENT = {
  scheduledFor: "2030-01-10T12:00:00Z",
  durationMinutes: 60,
  modality: "REMOTE" as const,
  meetingLink: "https://meet.example.invalid/sala",
};

async function fixture() {
  const requester = await insertUser({
    profileName: "solicitante",
    email: "titular@example.invalid",
  });
  const admin = await insertAdmin();
  const { protocol } = await requests.registerRequest(makeRequestPayload(), [], requester.user_id);
  const actor = {
    id: admin.user_id,
    name: admin.full_name,
    email: admin.email,
    profileName: "Administrador",
    profileId: String(admin.profile_id),
    permissions: buildEffectivePermissions(await listUserPermissions(admin.user_id)),
  };

  return { protocol, actor };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

const requestRow = (protocol: string) => testDb("requests").where({ protocol }).first();

const historyActions = async (protocol: string) => {
  const rows = await testDb("mapping_appointment_events as event")
    .join("mappings as mapping", "mapping.mapping_id", "event.mapping_id")
    .join("requests as request", "request.request_id", "mapping.request_id")
    .where("request.protocol", protocol)
    .orderBy("event.created_at", "asc")
    .orderBy("event.event_id", "asc");
  return rows.map((row) => (row as { action: string }).action);
};

async function create(f: Fixture) {
  return mapping.createMappingAppointmentService(f.protocol, APPOINTMENT, f.actor, undefined);
}

it("cria, confirma e expõe agendamento e histórico", async () => {
  const f = await fixture();

  const created = await create(f);
  expect(created).toMatchObject({
    appointmentStatus: "SCHEDULED",
    scheduledFor: APPOINTMENT.scheduledFor,
    meetingLink: APPOINTMENT.meetingLink,
  });
  if (!created.id) throw new Error("Agendamento sem ID.");

  const stored = await testDb("mappings").where({ mapping_id: created.id }).first();
  expect(stored).toMatchObject({
    appointment_status: "SCHEDULED",
    is_concluded: true,
    target_status_id: STATUS_IDS.mappingScheduled,
  });
  expect(await requestRow(f.protocol)).toMatchObject({
    status_id: STATUS_IDS.mappingScheduled,
    meeting_link: APPOINTMENT.meetingLink,
  });

  const confirmed = await mapping.confirmMappingAppointmentService(
    f.protocol,
    created.id,
    f.actor,
    undefined,
  );
  expect(confirmed.appointmentStatus).toBe("CONFIRMED");

  const repeated = await mapping.confirmMappingAppointmentService(
    f.protocol,
    created.id,
    f.actor,
    undefined,
  );
  expect(repeated.appointmentStatus).toBe("CONFIRMED");

  const listed = await mapping.listMappingAppointmentsService(f.protocol, f.actor, undefined);
  expect(listed.appointments).toHaveLength(1);
  expect(listed.appointments[0]).toMatchObject({ id: created.id, status: "CONFIRMED" });
  expect(await historyActions(f.protocol)).toEqual(["CREATED", "CONFIRMED"]);
});

it("recusa um segundo agendamento vigente e permite criar depois do cancelamento", async () => {
  const f = await fixture();
  const first = await create(f);
  if (!first.id) throw new Error("Agendamento sem ID.");

  await expect(create(f)).rejects.toMatchObject({
    statusCode: 409,
    code: "MAPPING_APPOINTMENT_ACTIVE",
  });

  const cancelled = await mapping.cancelMappingAppointmentService(
    f.protocol,
    first.id,
    { reason: "Solicitante indisponível." },
    f.actor,
    undefined,
  );
  expect(cancelled).toMatchObject({
    appointmentStatus: "CANCELLED",
    cancellationReason: "Solicitante indisponível.",
  });
  expect(await requestRow(f.protocol)).toMatchObject({
    meeting_scheduled_for: null,
    meeting_link: null,
  });

  const second = await create(f);
  expect(second.id).not.toBe(first.id);
  expect(second.appointmentStatus).toBe("SCHEDULED");
  expect(await historyActions(f.protocol)).toEqual(["CREATED", "CANCELLED", "CREATED"]);
});

it("reagenda vinculando o novo agendamento ao anterior", async () => {
  const f = await fixture();
  const first = await create(f);
  if (!first.id) throw new Error("Agendamento sem ID.");

  const rescheduled = await mapping.rescheduleMappingAppointmentService(
    f.protocol,
    first.id,
    {
      scheduledFor: "2030-02-10T12:00:00Z",
      reason: "Indisponibilidade do solicitante.",
    },
    f.actor,
    undefined,
  );

  expect(rescheduled).toMatchObject({
    appointmentStatus: "SCHEDULED",
    rescheduledFromId: first.id,
    scheduledFor: "2030-02-10T12:00:00Z",
  });

  expect(await testDb("mappings").where({ mapping_id: first.id }).first()).toMatchObject({
    appointment_status: "RESCHEDULED",
    reschedule_reason: "Indisponibilidade do solicitante.",
  });
  expect(await requestRow(f.protocol)).toMatchObject({
    meeting_scheduled_for: new Date("2030-02-10T12:00:00Z"),
  });

  const listed = await mapping.listMappingAppointmentsService(f.protocol, f.actor, undefined);
  expect(listed.appointments.map((appointment) => appointment.status)).toEqual([
    "SCHEDULED",
    "RESCHEDULED",
  ]);
  expect(await historyActions(f.protocol)).toEqual(["CREATED", "RESCHEDULED", "CREATED"]);
});

it("recusa confirmar e reagendar agendamento cancelado", async () => {
  const f = await fixture();
  const created = await create(f);
  if (!created.id) throw new Error("Agendamento sem ID.");

  await mapping.cancelMappingAppointmentService(
    f.protocol,
    created.id,
    { reason: "Cancelado." },
    f.actor,
    undefined,
  );

  await expect(
    mapping.confirmMappingAppointmentService(f.protocol, created.id, f.actor, undefined),
  ).rejects.toMatchObject({ statusCode: 409, code: "MAPPING_APPOINTMENT_STATE" });

  await expect(
    mapping.rescheduleMappingAppointmentService(
      f.protocol,
      created.id,
      { scheduledFor: "2030-03-10T12:00:00Z" },
      f.actor,
      undefined,
    ),
  ).rejects.toMatchObject({ statusCode: 409, code: "MAPPING_APPOINTMENT_STATE" });
});
