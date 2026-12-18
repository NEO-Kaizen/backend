import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Config from "../../../src/configs.ts";

vi.mock("../../../src/modules/portalConfig/portalConfig.repository.ts", () => ({
  getSettingsRow: vi.fn(),
}));

const repository = await import("../../../src/modules/portalConfig/portalConfig.repository.ts");
const { resolveExportLogo, resolveLocalAssetPath } =
  await import("../../../src/modules/portalConfig/exportLogo.ts");

function isPng(buffer: Buffer): boolean {
  return buffer.length >= 8 && buffer.readUInt32BE(0) === 0x89504e47;
}

function mockLogo(url: string | null) {
  vi.mocked(repository.getSettingsRow).mockResolvedValue({
    logo_light_url: url,
    logo_dark_url: null,
  } as never);
}

beforeEach(() => {
  vi.mocked(repository.getSettingsRow).mockReset();
});

describe("resolveLocalAssetPath", () => {
  it("resolve /uploads/* e /assets/* para caminhos locais", () => {
    expect(resolveLocalAssetPath("/uploads/portal/logo-light-default.svg")).toBe(
      path.resolve(Config.UPLOAD_DIR, "portal/logo-light-default.svg"),
    );
    expect(resolveLocalAssetPath("/assets/MAAT-logo.svg")).toMatch(/assets[\\/]MAAT-logo\.svg$/);
  });

  it("rejeita URLs externas, vazias e tentativas de path traversal", () => {
    expect(resolveLocalAssetPath("https://example.com/logo.png")).toBeNull();
    expect(resolveLocalAssetPath("")).toBeNull();
    expect(resolveLocalAssetPath(null)).toBeNull();
    expect(resolveLocalAssetPath("/uploads/../assets/MAAT-logo.svg")).toBeNull();
    expect(resolveLocalAssetPath("/assets/../../etc/passwd")).toBeNull();
  });
});

describe("resolveExportLogo", () => {
  it("rasteriza a logo SVG configurada no portal para PNG", async () => {
    mockLogo("/assets/MAAT-logo.svg");

    const logo = await resolveExportLogo();

    expect(logo).not.toBeNull();
    expect(isPng(logo!)).toBe(true);
    expect(logo!.length).toBeGreaterThan(1000);
  });

  it("usa PNG configurado sem rasterizar", async () => {
    mockLogo("/assets/export-logo.png");

    const logo = await resolveExportLogo();

    expect(logo).not.toBeNull();
    expect(isPng(logo!)).toBe(true);
  });

  it("cai para o PNG padrão quando o banco falha", async () => {
    vi.mocked(repository.getSettingsRow).mockRejectedValue(new Error("db offline"));

    const logo = await resolveExportLogo();

    expect(logo).not.toBeNull();
    expect(isPng(logo!)).toBe(true);
  });

  it("cai para o PNG padrão quando a URL não é local", async () => {
    mockLogo("https://example.com/logo.svg");

    const logo = await resolveExportLogo();

    expect(logo).not.toBeNull();
    expect(isPng(logo!)).toBe(true);
  });
});
