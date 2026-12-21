import { randomUUID } from "node:crypto";
import { lookup as dnsLookup } from "node:dns";
import net, { isIP } from "node:net";
import tls from "node:tls";
import Config from "../../configs.ts";

/** Transporte SMTP com TLS obrigatório, timeout total e proteção contra SSRF. */
const COMMAND_TIMEOUT_MS = 10_000;
const MAX_LINE_BYTES = 512 * 1024;
const IMPLICIT_TLS_PORT = 465;
const DATA_LINE_BYTES = 76;
const SMTP_REPLY = {
  SERVICE_READY: 220,
  AUTH_OK: 235,
  OK: 250,
  FORWARD_OK: 251,
  AUTH_CONTINUE: 334,
  START_DATA: 354,
  BYE: 221,
} as const;
const TRANSIENT_CODE_MIN = 400;
const TRANSIENT_CODE_MAX = 500;
const DATA_TERMINATOR = ".";
const SMTP_MESSAGE_ID_DOMAIN = "maat.invalid";
const TRANSIENT_SOCKET_CODES = new Set([
  "EAI_AGAIN",
  "ETIMEDOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "EPIPE",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENETDOWN",
]);
const PRIVATE_IPV4_RANGES: readonly [number, number][] = [
  [0x00000000, 8],
  [0x0a000000, 8],
  [0x64400000, 10],
  [0x7f000000, 8],
  [0xa9fe0000, 16],
  [0xac100000, 12],
  [0xc0000000, 24],
  [0xc0000200, 24],
  [0xc0a80000, 16],
  [0xc0586300, 24], // 192.88.99.0/24 (6to4 relay anycast)
  [0xc6120000, 15],
  [0xc6336400, 24],
  [0xcb007100, 24],
  [0xe0000000, 4],
  [0xf0000000, 4], // 240.0.0.0/4 (reservado + broadcast)
];

export interface SmtpSettings {
  readonly host: string;
  readonly port: number;
  readonly user: string;
  readonly password: string;
  readonly senderEmail: string;
  readonly senderName: string;
}

export interface OutgoingEmail {
  readonly to: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

export interface DeliveryResult {
  /** UUID local estável e limitado ao varchar(255); não copia texto SMTP. */
  readonly providerMessageId: string;
}

export class EmailDeliveryError extends Error {
  readonly isTransient: boolean;
  readonly smtpCode: number | null;
  /** Falha depois do DATA: o servidor pode ter aceito a mensagem. */
  readonly afterData: boolean;

  constructor(
    message: string,
    isTransient: boolean,
    smtpCode: number | null = null,
    afterData = false,
  ) {
    super(message);
    this.name = "EmailDeliveryError";
    this.isTransient = isTransient;
    this.smtpCode = smtpCode;
    this.afterData = afterData;
  }
}

interface SmtpReply {
  readonly code: number;
  readonly lines: readonly string[];
}

function isPrivateIpv4(address: string): boolean {
  const octets = address.split(".").map(Number);
  if (
    octets.length !== 4 ||
    octets.some((value) => !Number.isInteger(value) || value < 0 || value > 255)
  ) {
    return true;
  }
  const value = octets.reduce((result, octet) => (result * 256 + octet) >>> 0, 0);
  return PRIVATE_IPV4_RANGES.some(([network, prefix]) => {
    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    return (value & mask) === (network & mask);
  });
}

/** Expande um IPv6 para 16 grupos, eliminando variações de escrita. */
function ipv6Groups(address: string): number[] | null {
  const normalized = address.toLowerCase().split("%")[0] ?? "";
  const halves = normalized.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves[1] ? halves[1].split(":") : [];
  const missing = 8 - left.length - right.length;
  if (missing < 0) return null;
  const groups = [...left, ...Array<string>(missing).fill("0"), ...right];
  if (groups.length !== 8) return null;
  return groups.map((group) => Number.parseInt(group, 16));
}

function isPrivateIpv6(address: string): boolean {
  const normalized = address.toLowerCase();
  if (normalized.startsWith("::ffff:")) {
    const mapped = normalized.slice("::ffff:".length);
    if (isIP(mapped) === 4) return isPrivateIpv4(mapped);
  }
  const groups = ipv6Groups(normalized);
  if (!groups || groups.some((value) => !Number.isInteger(value))) return true;
  const [first, second, third] = groups;
  // Mesmo dentro de 2000::/3 há prefixos não globalmente roteáveis.
  return (
    (first ?? 0) < 0x2000 ||
    (first ?? 0) > 0x3fff ||
    // 2001:db8::/32 (documentação), 2001::/32 (Teredo), 2001:2::/48
    // (benchmarking) e 2001:10::/28 (ORCHID).
    (first === 0x2001 &&
      ((second ?? 0) === 0x0db8 ||
        (second ?? 0) === 0x0000 ||
        ((second ?? 0) === 0x0002 && (third ?? 0) === 0) ||
        ((second ?? 0) === 0x0010 && ((third ?? 0) & 0xf000) === 0))) ||
    first === 0x2002 || // 6to4
    (first === 0x3fff && ((second ?? 0) & 0xf000) === 0) // 3fff::/20
  );
}

/** Expõe a classificação para testes de allowlistSSRF; o transporte a usa ao fixar o IP. */
export function assertPublicAddress(address: string): void {
  const family = isIP(address);
  const blocked =
    family === 4 ? isPrivateIpv4(address) : family === 6 ? isPrivateIpv6(address) : true;
  if (blocked) {
    throw new EmailDeliveryError("Host SMTP resolve para um endereço não público.", false);
  }
}

export function assertSmtpHostSyntax(host: string): void {
  if (
    !/^[a-zA-Z0-9.-]+$/.test(host) ||
    host.startsWith(".") ||
    host.endsWith(".") ||
    host.includes("..") ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new EmailDeliveryError("Host SMTP inválido ou não público.", false);
  }
  const family = isIP(host);
  if (family === 4) assertPublicAddress(host);
  if (family === 6) throw new EmailDeliveryError("Host SMTP IPv6 não permitido.", false);
}

async function resolvePublicAddresses(
  host: string,
  allowPrivateHost: boolean,
): Promise<readonly string[]> {
  if (allowPrivateHost && Config.NODE_ENV === "test") return [host];
  assertSmtpHostSyntax(host);

  let addresses: { address: string; family: number }[];
  try {
    addresses = await new Promise<{ address: string; family: number }[]>((resolve, reject) => {
      dnsLookup(host, { all: true, verbatim: true }, (error, records) => {
        if (error) reject(error);
        else resolve(records);
      });
    });
  } catch (error) {
    throw classifySocketError(error instanceof Error ? error : new Error("Falha DNS"));
  }
  if (addresses.length === 0) {
    throw new EmailDeliveryError("Host SMTP não resolveu para um endereço.", false);
  }
  for (const address of addresses) assertPublicAddress(address.address);
  return addresses.map((address) => address.address);
}

export function classifySocketError(error: Error): EmailDeliveryError {
  const code = "code" in error && typeof error.code === "string" ? error.code : "";
  if (TRANSIENT_SOCKET_CODES.has(code)) {
    return new EmailDeliveryError("Falha transitória na conexão com o provedor.", true);
  }
  return new EmailDeliveryError("Falha permanente na conexão TLS/rede com o provedor.", false);
}

function rejectHeaderInjection(value: string, field: string): void {
  if (/[\r\n\0]/.test(value)) {
    throw new EmailDeliveryError(`Campo ${field} contém caractere de controle inválido.`, false);
  }
}

function validateAddress(address: string, field: string): void {
  rejectHeaderInjection(address, field);
  if (address.length > 254 || !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(address)) {
    throw new EmailDeliveryError(`Endereço ${field} inválido.`, false);
  }
}

function encodedWords(value: string): string {
  rejectHeaderInjection(value, "header");
  if (/^[\x20-\x7e]*$/.test(value) && value.length <= 78) return value;
  const chunks: string[] = [];
  let chunk = "";
  for (const character of value) {
    const candidate = chunk + character;
    if (Buffer.byteLength(candidate, "utf8") > 36 && chunk.length > 0) {
      chunks.push(chunk);
      chunk = character;
    } else {
      chunk = candidate;
    }
  }
  if (chunk) chunks.push(chunk);
  return chunks
    .map((part) => `=?UTF-8?B?${Buffer.from(part, "utf8").toString("base64")}?=`)
    .join("\r\n ");
}

function normalizeCrlf(value: string): string {
  return value
    .replace(/\r\n|\r|\n/g, "\n")
    .split("\n")
    .join("\r\n");
}

export function dotStuff(lines: readonly string[]): string {
  return lines.map((line) => (line.startsWith(".") ? `.${line}` : line)).join("\r\n");
}

function base64Lines(value: string): string[] {
  const encoded = Buffer.from(value, "utf8").toString("base64");
  const lines: string[] = [];
  for (let index = 0; index < encoded.length; index += DATA_LINE_BYTES) {
    lines.push(encoded.slice(index, index + DATA_LINE_BYTES));
  }
  return lines;
}

export interface SmtpDataInput {
  readonly senderName: string;
  readonly senderEmail: string;
  readonly recipientEmail: string;
  readonly subject: string;
  readonly body: string;
  readonly date: string;
  readonly messageId: string;
}

/** Monta bloco DATA completo; terminador fora do dot-stuffing do conteúdo. */
export function buildSmtpData(input: SmtpDataInput): string {
  validateAddress(input.senderEmail, "remetente");
  validateAddress(input.recipientEmail, "destinatário");
  rejectHeaderInjection(input.senderName, "nome do remetente");
  rejectHeaderInjection(input.subject, "assunto");
  if (/\0/.test(input.body)) {
    throw new EmailDeliveryError("Corpo contém caractere NUL inválido.", false);
  }

  const subjectLines = encodedWords(input.subject)
    .split("\r\n ")
    .map((line, index) => (index === 0 ? `Subject: ${line}` : ` ${line}`));
  const headers = [
    `From: ${encodedWords(input.senderName)} <${input.senderEmail}>`,
    `To: ${input.recipientEmail}`,
    ...subjectLines,
    `Date: ${input.date}`,
    `Message-ID: ${input.messageId}`,
    "MIME-Version: 1.0",
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
  ];
  return `${dotStuff([...headers, ...base64Lines(normalizeCrlf(input.body))])}\r\n${DATA_TERMINATOR}\r\n`;
}

async function writeRaw(socket: net.Socket, data: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    let isSettled = false;
    const cleanup = () => {
      socket.off("timeout", onTimeout);
      socket.setTimeout(0);
    };
    const onTimeout = () => {
      if (isSettled) return;
      isSettled = true;
      cleanup();
      reject(new EmailDeliveryError("Tempo limite ao escrever para o provedor.", true));
    };

    socket.setTimeout(COMMAND_TIMEOUT_MS);
    socket.once("timeout", onTimeout);
    socket.write(data, (error) => {
      if (isSettled) return;
      isSettled = true;
      cleanup();
      if (error) reject(classifySocketError(error));
      else resolve();
    });
  });
}

async function write(socket: net.Socket, command: string): Promise<void> {
  rejectHeaderInjection(command, "SMTP command");
  await writeRaw(socket, `${command}\r\n`);
}

async function readReply(
  socket: net.Socket,
  expectCode: number,
  options: { allowForward?: boolean } = {},
): Promise<SmtpReply> {
  return new Promise((resolve, reject) => {
    let pending = "";
    const lines: string[] = [];
    let isSettled = false;
    const onTimeout = () =>
      fail(new EmailDeliveryError("Tempo limite ao aguardar o provedor.", true));
    const cleanup = () => {
      socket.off("data", onData);
      socket.off("error", onError);
      socket.off("close", onClose);
      socket.off("timeout", onTimeout);
      socket.setTimeout(0);
    };
    const fail = (error: EmailDeliveryError) => {
      if (isSettled) return;
      isSettled = true;
      cleanup();
      reject(error);
    };
    const onData = (chunk: Buffer) => {
      pending += chunk.toString("utf8");
      if (pending.length > MAX_LINE_BYTES) {
        fail(new EmailDeliveryError("Resposta do provedor muito grande.", true));
        return;
      }
      while (true) {
        const end = pending.indexOf("\r\n");
        if (end < 0) return;
        const line = pending.slice(0, end);
        pending = pending.slice(end + 2);
        lines.push(line);
        if (!/^\d{3}([ -]|$)/.test(line)) continue;
        const code = Number(line.slice(0, 3));
        if (line[3] === "-") continue;
        if (code === expectCode || (options.allowForward && code === SMTP_REPLY.FORWARD_OK)) {
          isSettled = true;
          cleanup();
          resolve({ code, lines });
        } else {
          isSettled = true;
          cleanup();
          const isTransient = code >= TRANSIENT_CODE_MIN && code < TRANSIENT_CODE_MAX;
          reject(
            new EmailDeliveryError(`Provedor recusou o comando (${code}).`, isTransient, code),
          );
        }
        return;
      }
    };
    const onError = (error: Error) => fail(classifySocketError(error));
    const onClose = () =>
      fail(new EmailDeliveryError("Conexão encerrada antes da resposta.", true));

    socket.on("data", onData);
    socket.once("error", onError);
    socket.once("close", onClose);
    socket.once("timeout", onTimeout);
    socket.setTimeout(COMMAND_TIMEOUT_MS);
  });
}

const abortError = (afterData = false) =>
  new EmailDeliveryError("Tempo limite total do envio.", true, null, afterData);

async function connect(
  settings: SmtpSettings,
  address: string,
  signal?: AbortSignal,
): Promise<net.Socket> {
  if (signal?.aborted) throw abortError();
  const isImplicitTls = settings.port === IMPLICIT_TLS_PORT;
  return new Promise((resolve, reject) => {
    const socket = isImplicitTls
      ? tls.connect({ host: address, port: settings.port, servername: settings.host })
      : net.connect({ host: address, port: settings.port });
    const readyEvent = isImplicitTls ? "secureConnect" : "connect";
    const onError = (error: Error) => fail(classifySocketError(error));
    const onTimeout = () =>
      fail(new EmailDeliveryError("Tempo limite ao conectar ao provedor.", true));
    const onClose = () =>
      fail(new EmailDeliveryError("Conexão encerrada antes da prontidão.", true));
    const onAbort = () => fail(abortError());
    const cleanup = () => {
      socket.off("error", onError);
      socket.off("timeout", onTimeout);
      socket.off("close", onClose);
      signal?.removeEventListener("abort", onAbort);
    };
    const fail = (error: EmailDeliveryError) => {
      cleanup();
      socket.off(readyEvent, onReady);
      socket.destroy();
      reject(error);
    };
    const onReady = () => {
      cleanup();
      if (signal?.aborted) {
        socket.destroy();
        reject(abortError());
        return;
      }
      socket.setTimeout(0);
      resolve(socket);
    };
    socket.setTimeout(COMMAND_TIMEOUT_MS);
    socket.once("error", onError);
    socket.once("timeout", onTimeout);
    socket.once("close", onClose);
    socket.once(readyEvent, onReady);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function upgradeToTls(
  socket: net.Socket,
  host: string,
  signal?: AbortSignal,
): Promise<net.Socket> {
  if (signal?.aborted) throw abortError();
  return new Promise((resolve, reject) => {
    // `rejectUnauthorized` mantém o padrão seguro do Node (true); não é
    // sobrescrito aqui para que o harness de testes possa injetar sua CA.
    const secure = tls.connect({ socket, servername: host });
    const onError = (error: Error) => fail(classifySocketError(error));
    const onTimeout = () => fail(new EmailDeliveryError("Tempo limite no STARTTLS.", true));
    const onClose = () =>
      fail(new EmailDeliveryError("Conexão encerrada durante o STARTTLS.", true));
    const onAbort = () => fail(abortError());
    const cleanup = () => {
      secure.off("error", onError);
      secure.off("timeout", onTimeout);
      secure.off("close", onClose);
      signal?.removeEventListener("abort", onAbort);
    };
    const fail = (error: EmailDeliveryError) => {
      cleanup();
      secure.off("secureConnect", onReady);
      secure.destroy();
      reject(error);
    };
    const onReady = () => {
      cleanup();
      if (signal?.aborted) {
        secure.destroy();
        reject(abortError());
        return;
      }
      secure.setTimeout(0);
      resolve(secure);
    };
    secure.setTimeout(COMMAND_TIMEOUT_MS);
    secure.once("error", onError);
    secure.once("timeout", onTimeout);
    secure.once("close", onClose);
    secure.once("secureConnect", onReady);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function parseCapabilities(reply: SmtpReply): Set<string> {
  return new Set(reply.lines.map((line) => line.slice(4).trim().toUpperCase()).filter(Boolean));
}

function authMechanisms(capabilities: ReadonlySet<string>): ReadonlySet<string> {
  const auth = [...capabilities].find((capability) => /^AUTH(?:\s|=)/.test(capability)) ?? "";
  return new Set(
    auth
      .replace(/^AUTH(?:\s|=)+/, "")
      .split(/\s+/)
      .filter(Boolean),
  );
}

/** Envia o e-mail. O chamador decide se a operação é durável ou apenas teste. */
export async function sendEmail(
  settings: SmtpSettings,
  message: OutgoingEmail,
  options: {
    provider?: "smtp" | "fake";
    signal?: AbortSignal;
    allowPrivateHost?: boolean;
  } = {},
): Promise<DeliveryResult> {
  const provider = options.provider ?? Config.EMAIL_PROVIDER;
  if (provider === "fake") {
    if (Config.NODE_ENV !== "development" && Config.NODE_ENV !== "test") {
      throw new EmailDeliveryError("Provedor fake não permitido neste ambiente.", false);
    }
    return { providerMessageId: randomUUID() };
  }

  validateAddress(settings.senderEmail, "remetente");
  validateAddress(message.to, "destinatário");
  rejectHeaderInjection(settings.senderName, "nome do remetente");
  rejectHeaderInjection(message.subject, "assunto");

  if (!settings.host || !settings.port || !settings.user || !settings.password) {
    throw new EmailDeliveryError("Conector de e-mail sem host, porta ou credencial.", false);
  }
  const signal = options.signal;
  if (signal?.aborted) throw new EmailDeliveryError("Tempo limite total do envio.", true);
  const resolution = resolvePublicAddresses(settings.host, options.allowPrivateHost === true);
  const addresses = signal
    ? await new Promise<readonly string[]>((resolve, reject) => {
        const cleanup = () => signal.removeEventListener("abort", onAbort);
        const onAbort = () => {
          cleanup();
          reject(new EmailDeliveryError("Tempo limite total do envio.", true));
        };
        signal.addEventListener("abort", onAbort, { once: true });
        void resolution.then(
          (resolved) => {
            cleanup();
            resolve(resolved);
          },
          (error: unknown) => {
            cleanup();
            reject(error);
          },
        );
      })
    : await resolution;
  if (signal?.aborted) throw new EmailDeliveryError("Tempo limite total do envio.", true);
  if (addresses.length === 0) {
    throw new EmailDeliveryError("Host SMTP sem endereço público.", false);
  }

  return sendEmailToAddresses(settings, message, addresses, { signal });
}

/** Falha elegível para tentar o próximo endereço resolvido. */
export function isFallbackEligible(error: unknown): boolean {
  if (!(error instanceof EmailDeliveryError)) return true;
  return error.smtpCode === null && !error.afterData;
}

/**
 * Tenta os endereços já resolvidos em sequência. Exportado para testes de
 * fallback/pinning; o chamador normal é `sendEmail`.
 */
export async function sendEmailToAddresses(
  settings: SmtpSettings,
  message: OutgoingEmail,
  addresses: readonly string[],
  options: { signal?: AbortSignal } = {},
): Promise<DeliveryResult> {
  const signal = options.signal;
  let lastError: EmailDeliveryError | undefined;
  for (const address of addresses) {
    if (signal?.aborted) throw abortError();
    try {
      return await sendToAddress(settings, message, address, signal);
    } catch (error) {
      if (signal?.aborted) {
        // Preserva afterData: abort após o DATA não é falha comum de conexão.
        if (error instanceof EmailDeliveryError) throw error;
        throw abortError();
      }
      const deliveryError =
        error instanceof EmailDeliveryError
          ? error
          : classifySocketError(error instanceof Error ? error : new Error("Falha SMTP"));
      // Recusa SMTP e qualquer falha após o DATA não são problemas de
      // conectividade: tentar outro IP duplicaria a mensagem aceita.
      if (!isFallbackEligible(deliveryError)) throw deliveryError;
      lastError = deliveryError;
    }
  }
  throw lastError ?? new EmailDeliveryError("Host SMTP sem endereço utilizável.", false);
}

async function sendToAddress(
  settings: SmtpSettings,
  message: OutgoingEmail,
  address: string,
  signal?: AbortSignal,
): Promise<DeliveryResult> {
  let dataPhase = false;
  const currentAbortError = () => abortError(dataPhase);
  const assertNotAborted = () => {
    if (signal?.aborted) throw currentAbortError();
  };
  let socket: net.Socket | undefined;
  const onAbort = () => socket?.destroy();
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    socket = await connect(settings, address, signal);
    assertNotAborted();
    await readReply(socket, SMTP_REPLY.SERVICE_READY);
    assertNotAborted();
    const domain = settings.host;
    await write(socket, `EHLO ${domain}`);
    let capabilities = parseCapabilities(await readReply(socket, SMTP_REPLY.OK));
    assertNotAborted();
    const isImplicitTls = settings.port === IMPLICIT_TLS_PORT;

    if (!isImplicitTls) {
      if (!capabilities.has("STARTTLS")) {
        throw new EmailDeliveryError("Servidor SMTP não oferece STARTTLS; envio cancelado.", false);
      }
      await write(socket, "STARTTLS");
      await readReply(socket, SMTP_REPLY.SERVICE_READY);
      assertNotAborted();
      socket = await upgradeToTls(socket, settings.host, signal);
      assertNotAborted();
      await write(socket, `EHLO ${domain}`);
      capabilities = parseCapabilities(await readReply(socket, SMTP_REPLY.OK));
      assertNotAborted();
    }

    const auth = authMechanisms(capabilities);
    if (auth.has("PLAIN")) {
      await write(
        socket,
        `AUTH PLAIN ${Buffer.from(`\0${settings.user}\0${settings.password}`, "utf8").toString("base64")}`,
      );
      await readReply(socket, SMTP_REPLY.AUTH_OK);
    } else if (auth.has("LOGIN")) {
      await write(socket, "AUTH LOGIN");
      await readReply(socket, SMTP_REPLY.AUTH_CONTINUE);
      await write(socket, Buffer.from(settings.user, "utf8").toString("base64"));
      await readReply(socket, SMTP_REPLY.AUTH_CONTINUE);
      await write(socket, Buffer.from(settings.password, "utf8").toString("base64"));
      await readReply(socket, SMTP_REPLY.AUTH_OK);
    } else {
      throw new EmailDeliveryError("Servidor SMTP não oferece AUTH suportado.", false);
    }
    assertNotAborted();

    await write(socket, `MAIL FROM:<${settings.senderEmail}>`);
    await readReply(socket, SMTP_REPLY.OK);
    await write(socket, `RCPT TO:<${message.to}>`);
    await readReply(socket, SMTP_REPLY.OK, { allowForward: true });
    await write(socket, "DATA");
    await readReply(socket, SMTP_REPLY.START_DATA);
    assertNotAborted();

    const trackingId = randomUUID();
    const data = buildSmtpData({
      senderName: settings.senderName,
      senderEmail: settings.senderEmail,
      recipientEmail: message.to,
      subject: message.subject,
      body: message.html || message.text,
      date: new Date().toUTCString(),
      messageId: `<${trackingId}@${SMTP_MESSAGE_ID_DOMAIN}>`,
    });
    // A partir daqui o provedor já pode ter aceito a mensagem: um timeout na
    // resposta não pode fazer o fallback tentar outro endereço e duplicar.
    dataPhase = true;
    await writeRaw(socket, data);
    await readReply(socket, SMTP_REPLY.OK);

    try {
      await write(socket, "QUIT");
      await readReply(socket, SMTP_REPLY.BYE);
    } catch {
      // QUIT é cortesia: a aceitação de DATA já foi recebida.
    }

    return { providerMessageId: trackingId };
  } catch (error) {
    if (signal?.aborted) throw currentAbortError();
    const deliveryError =
      error instanceof EmailDeliveryError
        ? error
        : classifySocketError(error instanceof Error ? error : new Error("Falha SMTP"));
    if (dataPhase && !deliveryError.afterData) {
      throw new EmailDeliveryError(
        deliveryError.message,
        deliveryError.isTransient,
        deliveryError.smtpCode,
        true,
      );
    }
    throw deliveryError;
  } finally {
    signal?.removeEventListener("abort", onAbort);
    socket?.destroy();
  }
}
