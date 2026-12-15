import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicProjectionRow } from "../../src/modules/duplicates/duplicates.repository.ts";
import { DUPLICATE_INDEX_POLL_INTERVAL_MS } from "../../src/modules/duplicates/indexPoller.ts";

/**
 * Política de degradação do índice (#310).
 *
 * O poll é a única atualização depois do boot. Uma falha transitória de
 * banco/sweep não pode esconder o último snapshot bom: os dois endpoints
 * continuam respondendo com a defasagem limitada pelo próximo poll.
 */
const mocks = vi.hoisted(() => ({
  isDuplicateDetectionEnabled: vi.fn(),
  isIndexableProjection: vi.fn(),
  listIndexableProjections: vi.fn(),
  listProjectionChangesSince: vi.fn(),
  sweepCompletedWindow: vi.fn(),
}));

vi.mock("../../src/modules/duplicates/duplicates.repository.ts", () => ({
  isDuplicateDetectionEnabled: mocks.isDuplicateDetectionEnabled,
  isIndexableProjection: mocks.isIndexableProjection,
  listIndexableProjections: mocks.listIndexableProjections,
  listProjectionChangesSince: mocks.listProjectionChangesSince,
}));

vi.mock("../../src/modules/duplicates/completedWindowSweep.ts", () => ({
  sweepCompletedWindow: mocks.sweepCompletedWindow,
}));

import {
  rebuildDuplicateIndex,
  removeDuplicateIndexDocuments,
  resetDuplicateIndex,
  searchDuplicateIndex,
  startDuplicateIndexPolling,
  stopDuplicateIndexPolling,
} from "../../src/modules/duplicates/indexLifecycle.ts";

const ROW = {
  request_id: "1",
  public_id: "public-1",
  public_title: "Conciliação bancária",
  public_summary: "Conferência manual de extratos e lançamentos.",
  public_category: "Automação",
  public_status: "Em andamento",
  public_period: "2026-Q4",
  publication_status: "published",
  is_publicly_listable: true,
  redaction_version: "v1-open-regex",
  version: 1,
  public_concluded_at: null,
  updated_at: new Date("2026-12-07T00:00:00.000Z"),
} satisfies PublicProjectionRow;

beforeEach(() => {
  vi.useFakeTimers();
  stopDuplicateIndexPolling();
  resetDuplicateIndex();

  mocks.isDuplicateDetectionEnabled.mockResolvedValue(true);
  mocks.isIndexableProjection.mockReturnValue(true);
  mocks.listIndexableProjections.mockResolvedValue([ROW]);
  mocks.listProjectionChangesSince.mockResolvedValue([]);
  mocks.sweepCompletedWindow.mockResolvedValue(undefined);
});

afterEach(() => {
  stopDuplicateIndexPolling();
  resetDuplicateIndex();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("degradação do índice de duplicidade", () => {
  it("mantém o último snapshot quando o poll falha", async () => {
    await rebuildDuplicateIndex();

    startDuplicateIndexPolling();
    mocks.listProjectionChangesSince.mockRejectedValueOnce(new Error("falha transitória"));

    await vi.advanceTimersByTimeAsync(DUPLICATE_INDEX_POLL_INTERVAL_MS);

    expect(mocks.listProjectionChangesSince).toHaveBeenCalledTimes(1);
    expect(searchDuplicateIndex("conciliacao", 20)).toMatchObject([{ publicId: "public-1" }]);
  });

  it("aplica o lote incremental no poll seguinte", async () => {
    await rebuildDuplicateIndex();

    startDuplicateIndexPolling();
    mocks.listProjectionChangesSince.mockResolvedValueOnce([
      { ...ROW, public_title: "Orçamento de viagem" },
    ]);

    await vi.advanceTimersByTimeAsync(DUPLICATE_INDEX_POLL_INTERVAL_MS);

    expect(searchDuplicateIndex("conciliacao", 20)).toEqual([]);
    expect(searchDuplicateIndex("orcamento", 20)).toMatchObject([{ publicId: "public-1" }]);
  });

  it("remove documentos descartados e ignora ids ausentes", async () => {
    await rebuildDuplicateIndex();
    expect(searchDuplicateIndex("conciliacao", 20)).toMatchObject([{ publicId: "public-1" }]);

    expect(() => removeDuplicateIndexDocuments(["public-1", "public-inexistente"])).not.toThrow();

    expect(searchDuplicateIndex("conciliacao", 20)).toEqual([]);
  });
});
