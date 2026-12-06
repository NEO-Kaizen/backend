import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SlaPolicySnapshot } from "../../src/modules/sla/sla.repository.ts";

vi.mock("../../src/modules/sla/sla.repository.ts", () => ({
  getActivePolicySnapshot: vi.fn(),
}));

const repository = await import("../../src/modules/sla/sla.repository.ts");
const service = await import("../../src/modules/sla/sla.service.ts");
const cache = await import("../../src/modules/sla/sla.cache.ts");

const SNAPSHOT = {
  version: {
    policy_version_id: 1,
    version_number: 1,
    state: "active",
    justification: "Versão de fábrica da Política de SLA.",
    created_by: "seed",
    created_at: new Date("2026-12-05T12:00:00.000Z"),
    activated_by: "seed",
    activated_at: new Date("2026-12-05T12:00:00.000Z"),
    effective_from: "2026-12-05",
    cutover_at: new Date("2026-12-05T12:00:00.000Z"),
  },
  stages: [
    { stage_key: "assignment", sla_enabled: true },
    { stage_key: "triage", sla_enabled: true },
  ],
  targets: [
    {
      stage_key: "assignment",
      context: "assignment_triage",
      priority_id: 4,
      target_minutes: 240,
    },
    { stage_key: "triage", context: null, priority_id: 4, target_minutes: 480 },
  ],
  development: { default_hours: 40, min_hours: 4, max_hours: 160 },
  calendar: { timezone: "America/Sao_Paulo" },
  intervals: [{ weekday: 1, start_time: "09:00:00", end_time: "12:00:00" }],
  holidays: [],
  consumptionTriggers: [{ stage_key: "triage", threshold_percent: 70 }],
} satisfies SlaPolicySnapshot;

beforeEach(() => {
  vi.mocked(repository.getActivePolicySnapshot).mockResolvedValue(SNAPSHOT);
});

describe("sla.service — leitura da versão vigente", () => {
  it("mapeia o snapshot para o contrato camelCase", async () => {
    const response = await service.getActivePolicy();

    expect(response).toMatchObject({
      versionId: 1,
      versionNumber: 1,
      state: "active",
      createdBy: "seed",
      activatedBy: "seed",
      effectiveFrom: "2026-12-05",
      development: { defaultHours: 40, minHours: 4, maxHours: 160 },
      calendar: {
        timezone: "America/Sao_Paulo",
        intervals: [{ weekday: 1, startTime: "09:00", endTime: "12:00" }],
        holidays: [],
      },
    });
    expect(response.targets).toEqual([
      {
        stageKey: "assignment",
        context: "assignment_triage",
        priorityId: 4,
        targetMinutes: 240,
      },
      { stageKey: "triage", context: null, priorityId: 4, targetMinutes: 480 },
    ]);
    expect(response.consumptionTriggers).toEqual([{ stageKey: "triage", thresholdPercent: 70 }]);
  });

  it("responde 404 com código estável quando não há versão ativa", async () => {
    vi.mocked(repository.getActivePolicySnapshot).mockResolvedValue(null);

    await expect(service.getActivePolicy()).rejects.toMatchObject({
      statusCode: 404,
      code: "sla_policy_no_active_version",
    });
  });

  it("cacheia a versão vigente e invalida após uma escrita confirmada", async () => {
    const first = await service.getActivePolicy();
    expect(first.versionNumber).toBe(1);

    vi.mocked(repository.getActivePolicySnapshot).mockResolvedValue({
      ...SNAPSHOT,
      version: { ...SNAPSHOT.version, version_number: 2 },
    });

    const cached = await service.getActivePolicy();
    expect(cached.versionNumber).toBe(1);

    cache.invalidateActivePolicyCache();

    const refreshed = await service.getActivePolicy();
    expect(refreshed.versionNumber).toBe(2);
  });
});
