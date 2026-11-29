import { readFile } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import SVGtoPDF from "svg-to-pdfkit";
import Config from "../../configs.ts";
import type { ThemeTokens } from "../../shared/types/portalConfig.ts";
import { themeFromRow } from "../portalConfig/portalConfig.mappers.ts";
import { getSettingsRow, getThemeRow } from "../portalConfig/portalConfig.repository.ts";

const MARGIN = 48;
const BOTTOM_MARGIN = 54;
const COLUMN_GAP = 20;
const FIELD_GAP = 5;
const BODY_SIZE = 10.5;
const LABEL_SIZE = 9;
const LOGO_WIDTH = 108;
const LOGO_HEIGHT = 33;
const ASSETS = new URL("../../../assets/", import.meta.url);

interface Artwork {
  defaultLogo: string;
  inter: Buffer;
  montserrat: Buffer;
}

let artwork: Artwork | undefined;

async function loadArtwork(): Promise<Artwork> {
  if (artwork) return artwork;

  const [defaultLogo, inter, montserrat] = await Promise.all([
    readFile(new URL("MAAT-logo.svg", ASSETS), "utf8"),
    readFile(new URL("pdf/Inter-Regular.ttf", ASSETS)),
    readFile(new URL("pdf/Montserrat-SemiBold.ttf", ASSETS)),
  ]);

  artwork = { defaultLogo, inter, montserrat };
  return artwork;
}

async function loadPortalLogo(defaultLogo: string, url: string | null): Promise<string | Buffer> {
  // O upload pelo painel ADM salva a imagem em /uploads/portal/.
  const name = /^\/uploads\/portal\/([\w.-]+\.(?:svg|png))$/i.exec(url ?? "")?.[1];

  if (!name) return defaultLogo;

  try {
    const data = await readFile(path.join(Config.UPLOAD_DIR, "portal", name));
    return name.toLowerCase().endsWith(".svg") ? data.toString("utf8") : data;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return defaultLogo;
    throw error;
  }
}

// O contrato do portal aceita #RRGGBBAA. O PDFKit recebe RGB e opacidade em separado.
function pdfColor(hex: string): [rgb: string, opacity: number] {
  return [hex.slice(0, 7), hex.length === 9 ? parseInt(hex.slice(7), 16) / 255 : 1];
}

function reportColors(light: ThemeTokens) {
  return {
    primary: pdfColor(light.primary),
    secondary: pdfColor(light.secondary),
    heading: pdfColor(light.heading),
    tint: pdfColor(light.tint),
    border: pdfColor(light.border),
    text: pdfColor(light.textPrimary),
    caption: pdfColor(light.textSecondary),
  };
}

export type ReportDocument = PDFKit.PDFDocument & {
  readonly colors: ReturnType<typeof reportColors>;
};
type Field = readonly [label: string, value: string];

function contentWidth(doc: ReportDocument): number {
  return doc.page.width - 2 * MARGIN;
}

function ensureSpace(doc: ReportDocument, height: number): void {
  if (doc.y + height > doc.page.height - BOTTOM_MARGIN) doc.addPage();
}

function labelStyle(doc: ReportDocument): PDFKit.PDFDocument {
  return doc
    .font("Heading")
    .fontSize(LABEL_SIZE)
    .fillColor(...doc.colors.primary);
}

function bodyStyle(doc: ReportDocument): PDFKit.PDFDocument {
  return doc
    .font("Body")
    .fontSize(BODY_SIZE)
    .fillColor(...doc.colors.text);
}

function rule(doc: ReportDocument, y: number): void {
  doc
    .moveTo(MARGIN, y)
    .lineTo(doc.page.width - MARGIN, y)
    .lineWidth(0.75)
    .strokeColor(...doc.colors.border)
    .stroke();
}

export function addSectionTitle(doc: ReportDocument, title: string): void {
  ensureSpace(doc, 62);
  doc.y += 14;
  doc
    .font("Heading")
    .fontSize(12)
    .fillColor(...doc.colors.heading)
    .text(title);
  rule(doc, doc.y + 2);
  doc.y += 9;
}

export function addField(doc: ReportDocument, label: string, value: string): void {
  if (!value) return;
  ensureSpace(doc, 30);
  labelStyle(doc).text(label);
  bodyStyle(doc).text(value);
  doc.y += FIELD_GAP;
}

export function addFieldPair(doc: ReportDocument, left: Field, right: Field): void {
  if (!left[1] || !right[1]) {
    addField(doc, ...left);
    addField(doc, ...right);
    return;
  }

  const width = (contentWidth(doc) - COLUMN_GAP) / 2;
  const rowHeight = Math.max(
    ...[left, right].map(
      ([label, value]) =>
        labelStyle(doc).heightOfString(label, { width }) +
        bodyStyle(doc).heightOfString(value, { width }),
    ),
  );

  if (rowHeight > 48) {
    addField(doc, ...left);
    addField(doc, ...right);
    return;
  }

  ensureSpace(doc, rowHeight + FIELD_GAP);
  const y = doc.y;
  let bottom = y;
  for (const [index, [label, value]] of [left, right].entries()) {
    const x = MARGIN + index * (width + COLUMN_GAP);
    labelStyle(doc).text(label, x, y, { width });
    bodyStyle(doc).text(value, x, doc.y, { width });
    bottom = Math.max(bottom, doc.y);
  }
  doc.x = MARGIN;
  doc.y = bottom + FIELD_GAP;
}

export function addParagraph(doc: ReportDocument, value: string): void {
  bodyStyle(doc).text(value);
}

export function addBullet(doc: ReportDocument, value: string): void {
  addParagraph(doc, `• ${value}`);
  doc.y += 3;
}

interface PdfHeader {
  protocol: string;
  title: string;
  status: string;
  generatedAt: string;
}

// Uma máscara alfa preserva o contorno, recortes e transparências do SVG,
// inclusive em logos com gradientes ou imagens embutidas, como na máscara CSS do portal.
function drawLogoInPrimaryColor(doc: ReportDocument, drawSvg: () => void): void {
  const page = doc.page;
  const pageContent = page.content;
  const resources = doc.ref({});
  const mask = doc.ref({
    Type: "XObject",
    Subtype: "Form",
    BBox: [MARGIN, MARGIN, MARGIN + LOGO_WIDTH, MARGIN + LOGO_HEIGHT],
    Group: { Type: "Group", S: "Transparency", CS: "DeviceRGB", I: true },
    Resources: resources,
  });

  page.content = mask;
  try {
    drawSvg();
  } finally {
    page.content = pageContent;
  }
  Object.assign(resources.data, {
    Font: page.fonts,
    ExtGState: page.ext_gstates,
    XObject: page.xobjects,
    Pattern: page.patterns,
  });
  resources.end(undefined);
  mask.end(undefined);

  const [primary, opacity] = doc.colors.primary;
  const state = doc.ref({
    Type: "ExtGState",
    SMask: {
      S: "Alpha",
      G: mask,
      TR: { FunctionType: 2, Domain: [0, 1], C0: [0], C1: [opacity], N: 1 },
    },
  });
  state.end(undefined);
  page.ext_gstates.PortalLogoMask = state;
  doc
    .save()
    .addContent("/PortalLogoMask gs")
    .fillColor(primary, 1)
    .rect(MARGIN, MARGIN, LOGO_WIDTH, LOGO_HEIGHT)
    .fill()
    .restore();
}

function renderHeader(
  doc: ReportDocument,
  header: PdfHeader,
  logo: string | Buffer,
  usePrimaryLogo: boolean,
): void {
  const width = contentWidth(doc);

  if (typeof logo === "string") {
    const drawSvg = () =>
      SVGtoPDF(doc, logo, MARGIN, MARGIN, {
        width: LOGO_WIDTH,
        height: LOGO_HEIGHT,
        preserveAspectRatio: "xMinYMid meet",
        imageCallback: (href) => (/^data:image\/(png|jpeg);base64,/i.test(href) ? href : ""),
      });
    if (usePrimaryLogo) drawLogoInPrimaryColor(doc, drawSvg);
    else drawSvg();
  } else {
    doc.image(logo, MARGIN, MARGIN, { fit: [LOGO_WIDTH, LOGO_HEIGHT], valign: "center" });
  }

  doc
    .font("Body")
    .fontSize(9)
    .fillColor(...doc.colors.caption)
    .text(`Gerado em ${header.generatedAt}`, MARGIN + 120, MARGIN + 8, {
      width: width - 120,
      align: "right",
    });
  rule(doc, MARGIN + 42);
  labelStyle(doc).text("Relatório de solicitação", MARGIN, MARGIN + 56);
  doc
    .font("Heading")
    .fontSize(22)
    .fillColor(...doc.colors.heading)
    .text(header.title || "Relatório de solicitação", { lineGap: 3 });

  const padding = 13;
  const protocolWidth = 178;
  const statusX = MARGIN + padding + protocolWidth;
  const statusWidth = width - protocolWidth - 2 * padding;
  const statusStyle = () =>
    doc
      .font("Heading")
      .fontSize(12)
      .fillColor(...doc.colors.secondary);
  const statusHeight = statusStyle().heightOfString(header.status, { width: statusWidth });
  const panelHeight = Math.max(60, 2 * padding + 15 + statusHeight);
  doc.y += 12;

  // Status personalizados extensos continuam no fluxo normal de texto.
  if (panelHeight > 110) {
    addField(doc, "Protocolo", header.protocol);
    addField(doc, "Status", header.status);
    return;
  }

  ensureSpace(doc, panelHeight);
  const top = doc.y;
  doc
    .fillColor(...doc.colors.tint)
    .roundedRect(MARGIN, top, width, panelHeight, 8)
    .fill();
  labelStyle(doc).text("Protocolo", MARGIN + padding, top + padding, { lineBreak: false });
  labelStyle(doc).text("Status", statusX, top + padding, { lineBreak: false });
  doc
    .font("Heading")
    .fontSize(17)
    .fillColor(...doc.colors.primary)
    .text(header.protocol, MARGIN + padding, top + padding + 15, { lineBreak: false });
  statusStyle().text(header.status, statusX, top + padding + 15, { width: statusWidth });
  doc.x = MARGIN;
  doc.y = top + panelHeight;
}

function renderPageMargins(doc: ReportDocument, protocol: string): void {
  const { start, count } = doc.bufferedPageRange();
  for (let index = start; index < start + count; index++) {
    doc.switchToPage(index);
    if (index > start) {
      labelStyle(doc).text(`MAAT Flow  /  ${protocol}`, MARGIN, 23, { lineBreak: false });
      rule(doc, 39);
    }

    const footer = `Página ${index - start + 1} de ${count}`;
    const footerY = doc.page.height - 33;
    rule(doc, footerY - 8);
    doc
      .font("Body")
      .fontSize(8)
      .fillColor(...doc.colors.caption);
    doc.text("MAAT Flow", MARGIN, footerY, { lineBreak: false });
    doc.text(footer, doc.page.width - MARGIN - doc.widthOfString(footer), footerY, {
      lineBreak: false,
    });
  }
}

export async function buildPdf(
  header: PdfHeader,
  render: (doc: ReportDocument) => void,
): Promise<Buffer> {
  const [{ defaultLogo, inter, montserrat }, settings, themeRow] = await Promise.all([
    loadArtwork(),
    getSettingsRow(),
    getThemeRow(),
  ]);
  const logo = await loadPortalLogo(defaultLogo, settings.logo_light_url);
  const colors = reportColors(themeFromRow(themeRow).light);
  return new Promise((resolve, reject) => {
    const doc = Object.assign(
      new PDFDocument({
        size: "A4",
        pdfVersion: "1.4",
        margins: { top: MARGIN, bottom: BOTTOM_MARGIN, left: MARGIN, right: MARGIN },
        bufferPages: true,
        info: {
          Title: `Solicitação ${header.protocol}`,
          Author: "Portal MAAT",
          Subject: "Relatório de solicitação",
        },
      }),
      { colors },
    );

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    try {
      doc.registerFont("Body", inter).registerFont("Heading", montserrat);
      renderHeader(doc, header, logo, settings.logo_use_primary_color);
      render(doc);
      renderPageMargins(doc, header.protocol);
      doc.end();
    } catch (error) {
      doc.destroy();
      reject(error);
    }
  });
}
