import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { listUserPermissions } from "../../src/modules/auth/auth.repository.ts";
import { buildEffectivePermissions } from "../../src/shared/catalog/permissionCatalog.ts";
import { STATUS_IDS } from "../../src/shared/types/status.ts";
import { encryptCredential } from "../../src/shared/crypto/credentialCipher.ts";
import { makeConnectorConfig, makeRequestPayload } from "../helpers/factories.ts";
import {
  closeTestDb,
  insertAdmin,
  insertProfessional,
  insertUser,
  resetTestDb,
  testDb,
} from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const requests = await import("../../src/modules/requests/requests.service.ts");
const mapping = await import("../../src/modules/queue/mapping.service.ts");
const mappingRepository = await import("../../src/modules/queue/mapping.repository.ts");
const connectorsRepository = await import("../../src/modules/connectors/connectors.repository.ts");
const { bootstrapConnectors } = await import("../../src/modules/connectors/bootstrap.ts");

beforeEach(async () => {
  await resetTestDb();
  // Aqui exercitamos a persistência real da porta de e-mail, não o sink no-op.
  bootstrapConnectors();
});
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

async function enableEmailOperations(): Promise<void> {
  await connectorsRepository.upsertConnectorConfig(
    makeConnectorConfig({ credential: await encryptCredential("segredo-teste") }),
  );
}

it("resolve a audiência de mapping_scheduled pelo estado persistido, designação antes do executor", async () => {
  const f = await fixture();
  const designated = await insertUser({ email: "designado.audiencia@example.invalid" });
  const executor = await insertUser({ email: "executor.audiencia@example.invalid" });
  const designatedProfessional = await insertProfessional(designated.user_id);
  const executorProfessional = await insertProfessional(executor.user_id);
  const request = await requestRow(f.protocol);

  await testDb("mappings").insert({
    request_id: request.request_id,
    professional_id: executorProfessional,
    is_concluded: false,
    created_by: f.actor.email,
  });
  await testDb("requests")
    .where({ request_id: request.request_id })
    .update({ mapping_professional_id: designatedProfessional });

  await expect(
    mappingRepository.findMappingScheduledAssigneeUserId(testDb, String(request.request_id)),
  ).resolves.toBe(designated.user_id);

  await testDb("requests")
    .where({ request_id: request.request_id })
    .update({ mapping_professional_id: null });
  await expect(
    mappingRepository.findMappingScheduledAssigneeUserId(testDb, String(request.request_id)),
  ).resolves.toBe(executor.user_id);
});

it("notifica o Responsável do Mapeamento herdado da solicitação na criação", async () => {
  const f = await fixture();
  await enableEmailOperations();
  const designated = await insertUser({ email: "designado.herdado@example.invalid" });
  const designatedProfessional = await insertProfessional(designated.user_id);
  const request = await requestRow(f.protocol);
  await testDb("requests")
    .where({ request_id: request.request_id })
    .update({ mapping_professional_id: designatedProfessional });

  await create(f);

  const notification = await testDb("notifications")
    .where({ event_type: "mapping_scheduled", recipient_user_id: designated.user_id })
    .first();
  expect(notification).toBeTruthy();
  const operations = await testDb("external_operations").where({
    event_type: "mapping_scheduled",
    recipient_user_id: designated.user_id,
  });
  expect(operations).toHaveLength(1);
  expect(operations[0]).toMatchObject({ recipient_email: "designado.herdado@example.invalid" });
});

it("designação e conclusão no mesmo PUT notificam o novo Designado", async () => {
  const f = await fixture();
  await enableEmailOperations();
  const previous = await insertUser({ email: "designado.anterior@example.invalid" });
  const next = await insertUser({ email: "designado.novo@example.invalid" });
  const previousProfessional = await insertProfessional(previous.user_id);
  const nextProfessional = await insertProfessional(next.user_id);
  const request = await requestRow(f.protocol);

  // Sem designação formal na solicitação, o fallback é o executor persistido:
  // trocá-lo e concluir no mesmo PUT deve notificar o novo, não o antigo.
  await testDb("mappings").insert({
    request_id: request.request_id,
    professional_id: previousProfessional,
    is_concluded: false,
    created_by: f.actor.email,
  });

  await mapping.upsertMappingService(
    f.protocol,
    {
      ...APPOINTMENT,
      mappingAssigneeId: nextProfessional,
      completeMapping: true,
      targetStatus: STATUS_IDS.mappingScheduled,
    },
    f.actor,
    undefined,
  );

  expect(
    await testDb("notifications")
      .where({ event_type: "mapping_scheduled", recipient_user_id: next.user_id })
      .first(),
  ).toBeTruthy();
  expect(
    await testDb("notifications")
      .where({ event_type: "mapping_scheduled", recipient_user_id: previous.user_id })
      .first(),
  ).toBeUndefined();
  expect(
    await testDb("external_operations").where({
      event_type: "mapping_scheduled",
      recipient_email: "designado.novo@example.invalid",
    }),
  ).toHaveLength(1);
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
