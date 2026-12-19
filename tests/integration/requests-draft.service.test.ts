import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";
import { makeAuthState, makeRequestDraftPayload } from "../helpers/factories.ts";
import { resetFakeDb } from "../helpers/fakeDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { createFakeDb } = await import("../helpers/fakeDb.ts");
  return { default: createFakeDb() };
});

vi.mock("../../src/modules/auth/auth.repository.ts", () => ({
  getAuthState: vi.fn(),
  listProfilePermissions: vi.fn(),
}));

vi.mock("../../src/modules/portalConfig/portalConfig.repository.ts", () => ({
  getSolicitationMode: vi.fn(),
}));

vi.mock("../../src/shared/audit/auditLogger.ts", () => ({ recordAudit: vi.fn() }));

vi.mock("../../src/modules/requests/requests.repository.ts", () => ({
  getRequestDraftByUserId: vi.fn(),
  upsertRequestDraft: vi.fn(),
  deleteRequestDraftByUserId: vi.fn(),
}));

const authRepository = await import("../../src/modules/auth/auth.repository.ts");
const repository = await import("../../src/modules/requests/requests.repository.ts");
const requestsService = await import("../../src/modules/requests/requests.service.ts");

const NOW = new Date("2026-12-19T12:00:00.000Z");
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

beforeEach(() => {
  clearAllCaches();
  vi.clearAllMocks();
  vi.mocked(authRepository.getAuthState).mockResolvedValue(
    makeAuthState({ full_name: "Ana Conta", email: "ana.conta@neo.com" }),
  );
});

afterEach(() => {
  vi.resetAllMocks();
  clearAllCaches();
  resetFakeDb();
});

describe("requests.service — rascunho (RF19)", () => {
  it("retorna nulo quando o usuário não tem rascunho", async () => {
    vi.mocked(repository.getRequestDraftByUserId).mockResolvedValue(null);

    await expect(requestsService.getRequestDraft(7, NOW)).resolves.toEqual({
      draft: null,
      updatedAt: null,
    });
  });

  it("devolve o rascunho com a identidade da conta e o updatedAt em ISO", async () => {
    const draft = makeRequestDraftPayload({
      identification: {
        fullName: "Nome antigo",
        corporateEmail: "antigo@externo.com",
        area: "Operações",
        department: "Atendimento",
        manager: "João Souza",
        additionalContact: "",
      },
    });
    vi.mocked(repository.getRequestDraftByUserId).mockResolvedValue({
      draft,
      updatedAt: new Date("2026-12-18T12:00:00.000Z"),
    });

    await expect(requestsService.getRequestDraft(7, NOW)).resolves.toEqual({
      draft: {
        ...draft,
        identification: {
          ...draft.identification,
          fullName: "Ana Conta",
          corporateEmail: "ana.conta@neo.com",
        },
      },
      updatedAt: "2026-12-18T12:00:00.000Z",
    });
    expect(repository.deleteRequestDraftByUserId).not.toHaveBeenCalled();
  });

  it("aceita rascunho exatamente no limite de 7 dias", async () => {
    const draft = makeRequestDraftPayload();
    vi.mocked(repository.getRequestDraftByUserId).mockResolvedValue({
      draft,
      updatedAt: new Date(NOW.getTime() - TTL_MS),
    });

    await expect(requestsService.getRequestDraft(7, NOW)).resolves.toMatchObject({
      draft: { identification: { fullName: "Ana Conta", corporateEmail: "ana.conta@neo.com" } },
    });
    expect(repository.deleteRequestDraftByUserId).not.toHaveBeenCalled();
  });

  it("remove o rascunho expirado e responde nulo", async () => {
    const draft = makeRequestDraftPayload();
    vi.mocked(repository.getRequestDraftByUserId).mockResolvedValue({
      draft,
      updatedAt: new Date(NOW.getTime() - TTL_MS - 1),
    });

    await expect(requestsService.getRequestDraft(7, NOW)).resolves.toEqual({
      draft: null,
      updatedAt: null,
    });
    expect(repository.deleteRequestDraftByUserId).toHaveBeenCalledWith(7);
  });

  it("reescreve a identidade a partir da conta ao salvar", async () => {
    const incoming = makeRequestDraftPayload({
      identification: {
        fullName: "Nome adulterado",
        corporateEmail: "adulterado@externo.com",
        area: "Operações",
        department: "Atendimento",
        manager: "João Souza",
        additionalContact: "",
      },
      currentStep: 2,
    });
    vi.mocked(repository.upsertRequestDraft).mockImplementation(async (_userId, draft) => ({
      draft,
      updatedAt: NOW,
    }));

    const result = await requestsService.saveRequestDraft(7, incoming, NOW);

    expect(repository.upsertRequestDraft).toHaveBeenCalledWith(
      7,
      {
        ...incoming,
        identification: {
          ...incoming.identification,
          fullName: "Ana Conta",
          corporateEmail: "ana.conta@neo.com",
        },
      },
      NOW,
    );
    expect(result).toEqual({
      draft: {
        ...incoming,
        identification: {
          ...incoming.identification,
          fullName: "Ana Conta",
          corporateEmail: "ana.conta@neo.com",
        },
      },
      updatedAt: NOW.toISOString(),
    });
    expect(incoming.identification.fullName).toBe("Nome adulterado");
  });

  it("recusa salvar quando a conta da sessão não está disponível", async () => {
    vi.mocked(authRepository.getAuthState).mockResolvedValue(undefined);

    await expect(
      requestsService.saveRequestDraft(7, makeRequestDraftPayload()),
    ).rejects.toMatchObject({ statusCode: 401 });
    expect(repository.upsertRequestDraft).not.toHaveBeenCalled();
  });

  it("descarta o rascunho do usuário", async () => {
    vi.mocked(repository.deleteRequestDraftByUserId).mockResolvedValue(undefined);

    await expect(requestsService.discardRequestDraft(7)).resolves.toBeUndefined();
    expect(repository.deleteRequestDraftByUserId).toHaveBeenCalledWith(7);
  });
});
