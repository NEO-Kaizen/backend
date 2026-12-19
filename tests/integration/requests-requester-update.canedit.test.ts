import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InternalRequestRow } from "../../src/shared/types/requests.ts";
import { STATUS_IDS } from "../../src/shared/types/status.ts";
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
  findRequestByProtocolWithOwner: vi.fn(),
  findInternalRequestByProtocol: vi.fn(),
  findAttachmentsByRequestId: vi.fn(),
  findSchedulePreferencesByRequestId: vi.fn(),
  findEvaluationByProtocol: vi.fn(),
  findAssignmentContextByProtocol: vi.fn(),
}));

vi.mock("../../src/modules/requests/requestDuplicates.repository.ts", () => ({
  findDuplicateOfProtocol: vi.fn(),
  findDuplicateProtocolsByPrimaryId: vi.fn(),
}));

const repository = await import("../../src/modules/requests/requests.repository.ts");
const { getTracking } = await import("../../src/modules/requests/requests.service.ts");

const PROTOCOL = "MAAT-ABCD-EFGH";
const owner = {
  id: "1",
  name: "Maria",
  email: "maria@neo.com",
  profileId: "1",
  profileName: "Solicitante",
};

function trackingRow(overrides: Record<string, unknown> = {}) {
  return {
    request_id: "9001",
    requester_user_id: 1,
    requester_name: "Maria",
    requester_email: "maria@neo.com",
    desired_deadline: "2099-12-31",
    status_id: STATUS_IDS.requestSent,
    has_triage: false,
    ...overrides,
  } as unknown as InternalRequestRow;
}

beforeEach(() => {
  vi.mocked(repository.findAttachmentsByRequestId).mockResolvedValue([]);
  vi.mocked(repository.findSchedulePreferencesByRequestId).mockResolvedValue([]);
});

afterEach(() => {
  vi.resetAllMocks();
  resetFakeDb();
});

describe("GET /requests/:protocol/tracking — canEdit", () => {
  it("informa canEdit quando a solicitação está enviada e sem triagem", async () => {
    vi.mocked(repository.findInternalRequestByProtocol).mockResolvedValue(trackingRow());

    const response = await getTracking(PROTOCOL, { user: owner, requesterIdentity: null });

    expect(response.mode).toBe("authenticated");
    expect(response.details).toMatchObject({ canEdit: true, canCancel: true, canReopen: false });
  });

  it("informa canEdit falso quando o Status não é Solicitação enviada", async () => {
    vi.mocked(repository.findInternalRequestByProtocol).mockResolvedValue(
      trackingRow({ status_id: STATUS_IDS.inTriage }),
    );

    const response = await getTracking(PROTOCOL, { user: owner, requesterIdentity: null });

    expect(response.details).toMatchObject({ canEdit: false });
  });

  it("informa canEdit falso quando a solicitação enviada já tem triagem", async () => {
    vi.mocked(repository.findInternalRequestByProtocol).mockResolvedValue(
      trackingRow({ has_triage: true }),
    );

    const response = await getTracking(PROTOCOL, { user: owner, requesterIdentity: null });

    expect(response.details).toMatchObject({ canEdit: false });
  });
});
