import { afterEach, describe, expect, it, vi } from "vitest";
import type { BaseProfileName } from "../helpers/factories.ts";
import { resetFakeDb } from "../helpers/fakeDb.ts";
import { BASE_PROFILES } from "../../src/shared/catalog/baseProfiles.ts";
import {
  buildEffectivePermissions,
  type EffectivePermission,
  type PermissionGrantSource,
} from "../../src/shared/catalog/permissionCatalog.ts";
import type { PermissionActor } from "../../src/shared/access/requestAccess.ts";
import type { SlaPauseRecord, SlaRequestRef } from "../../src/modules/sla/slaPause.repository.ts";
import { SYSTEM_RESUME_NOTE } from "../../src/modules/sla/slaPause.repository.ts";
import { pauseSlaSchema } from "../../src/modules/sla/slaPause.schema.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { createFakeDb } = await import("../helpers/fakeDb.ts");
  return { default: createFakeDb() };
});

// `recordAudit` resolve o snapshot do Perfil com um JOIN que o fakeDb não
// modela; os eventos observáveis aqui são os do fakeDb.
vi.mock("../../src/shared/audit/auditLogger.ts", () => ({
  recordAudit: vi.fn(),
}));

vi.mock("../../src/modules/sla/slaPause.repository.ts", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../src/modules/sla/slaPause.repository.ts")>();
  return {
    ...actual,
    findSlaRequestByProtocol: vi.fn(),
    lockSlaRequest: vi.fn(),
    listPauses: vi.fn(),
    findOpenPause: vi.fn(),
    insertPause: vi.fn(),
    closePause: vi.fn(),
  };
});

const repository = await import("../../src/modules/sla/slaPause.repository.ts");
const service = await import("../../src/modules/sla/slaPause.service.ts");
const auditLogger = await import("../../src/shared/audit/auditLogger.ts");

const PROTOCOL = "MAAT-8K3P-9X2M";
const REQUEST_ID = "9001";
const OWNER_ID = 104;
const NOW = new Date("2026-12-04T12:00:00.000Z");
const PAUSE_ID = "0f3c1d1e-7f1a-4f5b-9c2d-1a2b3c4d5e6f";

function grantRowsOf(profileName: BaseProfileName): PermissionGrantSource[] {
  const profile = BASE_PROFILES.find((candidate) => candidate.profileName === profileName);
  if (!profile) throw new Error(`Perfil base ausente: ${profileName}`);

  return profile.permissions.map(({ key, custody }) => ({ permission_key: key, custody }));
}

function permissionsOf(profileName: BaseProfileName): EffectivePermission[] {
  return buildEffectivePermissions(grantRowsOf(profileName));
}

function makeActor(
  profileName: BaseProfileName = "Analista",
  overrides: Partial<PermissionActor> = {},
): PermissionActor {
  return {
    id: OWNER_ID,
    email: "analista.teste@empresa.com",
    permissions: permissionsOf(profileName),
    ...overrides,
  };
}

function makeRequest(overrides: Partial<SlaRequestRef> = {}): SlaRequestRef {
  return {
    requestId: REQUEST_ID,
    protocol: PROTOCOL,
    statusId: 7,
    statusName: "Em mapeamento",
    isTerminal: false,
    responsibleUserId: OWNER_ID,
    mappingResponsibleUserId: null,
    ...overrides,
  };
}

function makePause(overrides: Partial<SlaPauseRecord> = {}): SlaPauseRecord {
  return {
    pauseId: PAUSE_ID,
    requestId: REQUEST_ID,
    reason: "requester",
    justification: "Aguardando detalhamento do processo",
    dependencyDescription: "Solicitante precisa enviar os passos do processo",
    supplierName: null,
    externalProtocol: null,
    statusAtPause: { statusId: 7, name: "Em mapeamento" },
    startedAt: new Date("2026-12-04T11:00:00.000Z"),
    endedAt: null,
    createdAt: new Date("2026-12-04T11:00:00.000Z"),
    createdBy: { userId: OWNER_ID, displayName: "Analista Teste" },
    endedBy: null,
    resumeNote: null,
    ...overrides,
  };
}

function arrangePause(
  request: SlaRequestRef = makeRequest(),
  open: SlaPauseRecord | null = null,
): SlaPauseRecord {
  const created = makePause();
  vi.mocked(repository.findSlaRequestByProtocol).mockResolvedValue(request);
  vi.mocked(repository.lockSlaRequest).mockResolvedValue(request);
  vi.mocked(repository.findOpenPause).mockResolvedValue(open);
  vi.mocked(repository.insertPause).mockResolvedValue(created);
  vi.mocked(repository.listPauses).mockResolvedValue([created]);
  return created;
}

afterEach(() => {
  vi.resetAllMocks();
  resetFakeDb();
});

describe("sla.service — pausa", () => {
  it("abre a pausa do solicitante e devolve o estado calculado", async () => {
    const created = arrangePause();

    const state = await service.pauseSla(
      PROTOCOL,
      {
        reason: "requester",
        justification: "Aguardando detalhamento do processo",
        dependencyDescription: "Solicitante precisa enviar os passos do processo",
      },
      makeActor(),
      "127.0.0.1",
      NOW,
    );

    expect(repository.insertPause).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        requestId: REQUEST_ID,
        reason: "requester",
        justification: "Aguardando detalhamento do processo",
        dependencyDescription: "Solicitante precisa enviar os passos do processo",
        supplierName: null,
        externalProtocol: null,
        statusId: 7,
        statusName: "Em mapeamento",
        createdByUserId: OWNER_ID,
      }),
    );
    expect(state).toMatchObject({
      protocol: PROTOCOL,
      isPaused: true,
      currentPause: {
        pauseId: created.pauseId,
        reason: "requester",
        statusAtPause: { statusId: 7, name: "Em mapeamento" },
        startedAt: "2026-12-04T11:00:00.000Z",
        createdBy: { userId: OWNER_ID, displayName: "Analista Teste" },
      },
      history: [],
      totalPausedMinutes: 60,
      calculatedAt: NOW.toISOString(),
    });
    expect(auditLogger.recordAudit).toHaveBeenCalledOnce();
    expect(auditLogger.recordAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        entityType: "sla_pause",
        entityId: PROTOCOL,
        actionType: "sla_pause.pause",
        userId: OWNER_ID,
        note: "Aguardando detalhamento do processo",
      }),
    );
  });

  it("persiste fornecedor e protocolo externo na pausa de terceiro", async () => {
    arrangePause();

    await service.pauseSla(
      PROTOCOL,
      {
        reason: "third_party",
        justification: "Aguardando retorno do fornecedor",
        dependencyDescription: "Fornecedor precisa confirmar o prazo de entrega",
        supplierName: "Fornecedor X",
        externalProtocol: "OS-123",
      },
      makeActor(),
      undefined,
      NOW,
    );

    expect(repository.insertPause).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        reason: "third_party",
        supplierName: "Fornecedor X",
        externalProtocol: "OS-123",
      }),
    );
  });

  it("recusa pausar uma solicitação já pausada", async () => {
    arrangePause(makeRequest(), makePause());

    await expect(
      service.pauseSla(
        PROTOCOL,
        {
          reason: "requester",
          justification: "Aguardando detalhamento",
          dependencyDescription: "Solicitante precisa responder",
        },
        makeActor(),
        undefined,
        NOW,
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: "sla_already_paused" });

    expect(repository.insertPause).not.toHaveBeenCalled();
    expect(auditLogger.recordAudit).not.toHaveBeenCalled();
  });

  it("recusa pausar uma solicitação em Status terminal", async () => {
    arrangePause(makeRequest({ isTerminal: true }));

    await expect(
      service.pauseSla(
        PROTOCOL,
        {
          reason: "requester",
          justification: "Aguardando detalhamento",
          dependencyDescription: "Solicitante precisa responder",
        },
        makeActor(),
        undefined,
        NOW,
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: "sla_request_closed" });

    expect(repository.insertPause).not.toHaveBeenCalled();
  });

  it("devolve 404 uniforme quando o protocolo não existe", async () => {
    vi.mocked(repository.findSlaRequestByProtocol).mockResolvedValue(null);

    await expect(
      service.pauseSla(
        PROTOCOL,
        {
          reason: "requester",
          justification: "Aguardando detalhamento",
          dependencyDescription: "Solicitante precisa responder",
        },
        makeActor(),
        undefined,
        NOW,
      ),
    ).rejects.toMatchObject({ statusCode: 404, code: "request_not_found" });

    expect(repository.lockSlaRequest).not.toHaveBeenCalled();
  });

  it("devolve 404 quando o analista não tem custódia da solicitação", async () => {
    arrangePause(makeRequest({ responsibleUserId: 999 }));

    await expect(
      service.pauseSla(
        PROTOCOL,
        {
          reason: "requester",
          justification: "Aguardando detalhamento",
          dependencyDescription: "Solicitante precisa responder",
        },
        makeActor(),
        undefined,
        NOW,
      ),
    ).rejects.toMatchObject({ statusCode: 404, code: "request_not_found" });

    expect(repository.insertPause).not.toHaveBeenCalled();
  });

  it("aceita a custódia do Responsável pelo Mapeamento corrente", async () => {
    arrangePause(makeRequest({ responsibleUserId: 999, mappingResponsibleUserId: OWNER_ID }));

    await expect(
      service.pauseSla(
        PROTOCOL,
        {
          reason: "requester",
          justification: "Aguardando detalhamento",
          dependencyDescription: "Solicitante precisa responder",
        },
        makeActor(),
        undefined,
        NOW,
      ),
    ).resolves.toMatchObject({ isPaused: true });
  });
});

describe("sla.service — retomada", () => {
  it("encerra a pausa aberta e registra a auditoria de retomada", async () => {
    const open = makePause();
    const closed = makePause({
      endedAt: NOW,
      endedBy: { userId: OWNER_ID, displayName: "Analista Teste" },
      resumeNote: "Passos recebidos e registrados no MAAT",
    });

    vi.mocked(repository.findSlaRequestByProtocol).mockResolvedValue(makeRequest());
    vi.mocked(repository.lockSlaRequest).mockResolvedValue(makeRequest());
    vi.mocked(repository.findOpenPause).mockResolvedValue(open);
    vi.mocked(repository.closePause).mockResolvedValue(closed);
    vi.mocked(repository.listPauses).mockResolvedValue([closed]);

    const state = await service.resumeSla(
      PROTOCOL,
      { resumeNote: "Passos recebidos e registrados no MAAT" },
      makeActor(),
      "127.0.0.1",
      NOW,
    );

    expect(repository.closePause).toHaveBeenCalledWith(expect.anything(), PAUSE_ID, {
      endedAt: NOW,
      endedByUserId: OWNER_ID,
      resumeNote: "Passos recebidos e registrados no MAAT",
    });
    expect(state.isPaused).toBe(false);
    expect(state.currentPause).toBeNull();
    expect(state.history).toEqual([
      expect.objectContaining({
        pauseId: PAUSE_ID,
        endedAt: NOW.toISOString(),
        durationMinutes: 60,
        endedBy: { userId: OWNER_ID, displayName: "Analista Teste" },
        resumeNote: "Passos recebidos e registrados no MAAT",
      }),
    ]);
    expect(auditLogger.recordAudit).toHaveBeenCalledOnce();
    expect(auditLogger.recordAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        entityType: "sla_pause",
        actionType: "sla_pause.resume",
        userId: OWNER_ID,
        note: "Passos recebidos e registrados no MAAT",
      }),
    );
  });

  it("recusa retomar quando não há pausa aberta", async () => {
    vi.mocked(repository.findSlaRequestByProtocol).mockResolvedValue(makeRequest());
    vi.mocked(repository.lockSlaRequest).mockResolvedValue(makeRequest());
    vi.mocked(repository.findOpenPause).mockResolvedValue(null);

    await expect(
      service.resumeSla(PROTOCOL, {}, makeActor(), undefined, NOW),
    ).rejects.toMatchObject({ statusCode: 409, code: "sla_not_paused" });

    expect(repository.closePause).not.toHaveBeenCalled();
  });

  it("preserva o histórico ao retomar uma pausa encerrada pelo sistema", async () => {
    const open = makePause({
      endedAt: NOW,
      resumeNote: SYSTEM_RESUME_NOTE,
      endedBy: null,
    });
    const current = makePause();

    vi.mocked(repository.findSlaRequestByProtocol).mockResolvedValue(makeRequest());
    vi.mocked(repository.lockSlaRequest).mockResolvedValue(makeRequest());
    vi.mocked(repository.findOpenPause).mockResolvedValue(current);
    vi.mocked(repository.closePause).mockResolvedValue(makePause({ endedAt: NOW }));
    vi.mocked(repository.listPauses).mockResolvedValue([makePause({ endedAt: NOW }), open]);

    const state = await service.resumeSla(PROTOCOL, {}, makeActor(), undefined, NOW);

    expect(state.history).toHaveLength(2);
    expect(state.history[1]?.resumeNote).toBe(SYSTEM_RESUME_NOTE);
    expect(state.history[1]?.endedBy).toBeNull();
  });
});

describe("pauseSlaSchema", () => {
  const valid = {
    reason: "third_party" as const,
    justification: "Aguardando fornecedor",
    dependencyDescription: "Fornecedor precisa responder",
    supplierName: "Fornecedor X",
  };

  it("exige fornecedor quando o motivo é third_party", () => {
    const parsed = pauseSlaSchema.safeParse({ ...valid, supplierName: undefined });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.path).toEqual(["supplierName"]);
    }
  });

  it("aceita requester sem fornecedor", () => {
    const parsed = pauseSlaSchema.safeParse({
      reason: "requester",
      justification: "Aguardando solicitante",
      dependencyDescription: "Solicitante precisa responder",
    });

    expect(parsed.success).toBe(true);
  });

  it("rejeita justificativa e dependência curtas", () => {
    const parsed = pauseSlaSchema.safeParse({
      ...valid,
      justification: "ok",
      dependencyDescription: "  ",
    });

    expect(parsed.success).toBe(false);
  });

  it("rejeita campos desconhecidos", () => {
    const parsed = pauseSlaSchema.safeParse({ ...valid, extra: true });

    expect(parsed.success).toBe(false);
  });
});
