import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { renderAsync } from "@resvg/resvg-js";
import Config from "../../configs.ts";
import { getSettingsRow } from "./portalConfig.repository.ts";

/**
 * Resolve a logo atual do portal (configurada em `PATCH /portal-config/assets`)
 * e devolve sempre um PNG pronto para ser embutido no XLSX.
 *
 * - Usa `logo_light_url` (fallback `logo_dark_url`) — Excel não tem tema escuro.
 * - Aceita PNG direto ou SVG (rasterizado de forma assíncrona com
 *   `@resvg/resvg-js`, fora do thread principal).
 * - URLs externas (http/https) não são buscadas na exportação (evita latência
 *   e SSRF); nesse caso cai para o PNG padrão em `assets/export-logo.png`.
 */
const FALLBACK_LOGO_PATH = path.resolve(process.cwd(), "assets/export-logo.png");
const UPLOAD_ROOT = path.resolve(Config.UPLOAD_DIR);
const LOGO_RENDER_WIDTH = 800;

interface CacheEntry {
  key: string;
  png: Buffer | null;
}

let cache: CacheEntry | null = null;

function isPng(buffer: Buffer): boolean {
  return buffer.length >= 8 && buffer.readUInt32BE(0) === 0x89504e47;
}

async function fileSignature(filePath: string): Promise<string> {
  const info = await stat(filePath);
  return `${filePath}:${info.mtimeMs}:${info.size}`;
}

async function rasterizeSvg(filePath: string): Promise<Buffer | null> {
  try {
    const svg = await readFile(filePath);
    const rendered = await renderAsync(svg, { fitTo: { mode: "width", value: LOGO_RENDER_WIDTH } });
    const png = rendered.asPng();
    return isPng(png) ? png : null;
  } catch {
    return null;
  }
}

async function readAsPng(filePath: string): Promise<Buffer | null> {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") {
    const buffer = await readFile(filePath);
    return isPng(buffer) ? buffer : null;
  }
  if (ext === ".svg") return rasterizeSvg(filePath);
  return null;
}

/**
 * Converte uma URL de asset do portal em caminho local, garantindo que o
 * caminho resolvido não saia de `uploads/`/`assets/`.
 */
export function resolveLocalAssetPath(url: string | null | undefined): string | null {
  if (!url) return null;

  const clean = url.split("?")[0]?.split("#")[0] ?? "";
  if (!clean || /^https?:\/\//i.test(clean)) return null;

  if (clean.startsWith("/uploads/")) {
    const relative = clean.slice("/uploads/".length);
    const absolute = path.resolve(UPLOAD_ROOT, relative);
    if (absolute === UPLOAD_ROOT || !absolute.startsWith(`${UPLOAD_ROOT}${path.sep}`)) return null;
    return absolute;
  }

  if (clean.startsWith("/assets/")) {
    const assetsRoot = path.resolve(process.cwd(), "assets");
    const absolute = path.resolve(assetsRoot, clean.slice("/assets/".length));
    if (absolute === assetsRoot || !absolute.startsWith(`${assetsRoot}${path.sep}`)) return null;
    return absolute;
  }

  return null;
}

async function loadCachedPng(filePath: string): Promise<Buffer | null> {
  try {
    const key = await fileSignature(filePath);
    if (cache?.key === key) return cache.png;

    const png = await readAsPng(filePath);
    cache = { key, png };
    return png;
  } catch {
    return null;
  }
}

/** Logo atual do portal como PNG (ou `null` se nem o fallback existir). */
export async function resolveExportLogo(): Promise<Buffer | null> {
  let urls: Array<string | null | undefined> = [];

  try {
    const settings = await getSettingsRow();
    urls = [settings.logo_light_url, settings.logo_dark_url];
  } catch {
    // Sem banco acessível (ex.: teste/ambiente recém-criado): usa o fallback.
  }

  for (const url of urls) {
    const filePath = resolveLocalAssetPath(url);
    if (!filePath) continue;

    const png = await loadCachedPng(filePath);
    if (png) return png;
  }

  return loadCachedPng(FALLBACK_LOGO_PATH);
}
