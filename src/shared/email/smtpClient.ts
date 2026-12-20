import { randomUUID } from "node:crypto";
import net from "node:net";
import tls from "node:tls";
import Config from "../../configs.ts";

/**
 * Transporte SMTP genérico (Gmail, Outlook ou qualquer servidor).
 *
 * Sem biblioteca de e-mail: o necessário é o handshake SMTP com STARTTLS/TLS,
 * AUTH e o comando DATA. Toda chamada externa tem timeout; erros são
 * classificados em transitório/permanente para a política de retentativa.
 * Nenhuma mensagem de erro carrega credencial.
 */

const COMMAND_TIMEOUT_MS = 10_000;
const MAX_LINE_BYTES = 512 * 1024;
const IMPLICIT_TLS_PORT = 465;

/** Respostas SMTP usadas no handshake — números nomeados (§1). */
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
  readonly providerMessageId: string;
}

export class EmailDeliveryError extends Error {
  readonly isTransient: boolean;
  readonly smtpCode: number | null;

  constructor(message: string, isTransient: boolean, smtpCode: number | null = null) {
    super(message);
    this.name = "EmailDeliveryError";
    this.isTransient = isTransient;
    this.smtpCode = smtpCode;
  }
}

interface SmtpReply {
  readonly code: number;
  readonly lines: readonly string[];
}

/** Leitor de respostas SMTP multi-linha com timeout e limite de tamanho. */
function readReply(
  socket: net.Socket,
  expectCode: number,
  options: { allowForward?: boolean } = {},
): Promise<SmtpReply> {
  return new Promise((resolve, reject) => {
    let pending = "";
    const lines: string[] = [];
    let isSettled = false;

    const onSocketTimeout = () =>
      fail(new EmailDeliveryError("Tempo limite ao aguardar o provedor.", true));

    const cleanup = () => {
      socket.off("data", onData);
      socket.off("error", onError);
      socket.off("close", onClose);
      socket.off("timeout", onSocketTimeout);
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

        if (isSettled) return;
        isSettled = true;
        cleanup();
        if (code === expectCode || (options.allowForward && code === SMTP_REPLY.FORWARD_OK)) {
          resolve({ code, lines });
        } else {
          const isTransient = code >= TRANSIENT_CODE_MIN && code < TRANSIENT_CODE_MAX;
          fail(new EmailDeliveryError(`Provedor recusou o comando (${code}).`, isTransient, code));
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
    socket.once("timeout", onSocketTimeout);
    socket.setTimeout(COMMAND_TIMEOUT_MS);
  });
}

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

export function classifySocketError(error: Error): EmailDeliveryError {
  const code = "code" in error && typeof error.code === "string" ? error.code : "";
  if (TRANSIENT_SOCKET_CODES.has(code)) {
    return new EmailDeliveryError("Falha transitória na conexão com o provedor.", true);
  }
  // TLS, handshake, certificado e códigos desconhecidos são permanentes:
  // retentativa não resolve configuração inválida (critério 8).
  return new EmailDeliveryError("Falha permanente na conexão com o provedor.", false);
}

function encodeHeader(value: string): string {
  // Cabeçalhos RFC 2047 para valores não-ASCII (nome do remetente/assunto).
  return /^[\x20-\x7e]*$/.test(value)
    ? value
    : `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

export function dotStuff(lines: readonly string[]): string {
  return lines.map((line) => (line.startsWith(".") ? `.${line}` : line)).join("\r\n");
}

async function write(socket: net.Socket, command: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      socket.off("timeout", onTimeout);
      socket.setTimeout(0);
    };
    const onTimeout = () => {
      cleanup();
      reject(new EmailDeliveryError("Tempo limite ao escrever para o provedor.", true));
    };

    // A escrita também é chamada externa: arma o timeout antes de enviar e só
    // o desarma quando a resposta de escrita é recebida.
    socket.setTimeout(COMMAND_TIMEOUT_MS);
    socket.once("timeout", onTimeout);
    socket.write(`${command}\r\n`, (error) => {
      cleanup();
      if (error) reject(classifySocketError(error));
      else resolve();
    });
  });
}

async function connect(settings: SmtpSettings): Promise<net.Socket> {
  const isImplicitTls = settings.port === IMPLICIT_TLS_PORT;

  return new Promise((resolve, reject) => {
    const socket = isImplicitTls
      ? tls.connect({
          host: settings.host,
          port: settings.port,
          servername: settings.host,
        })
      : net.connect({ host: settings.host, port: settings.port });

    const readyEvent = isImplicitTls ? "secureConnect" : "connect";
    const onError = (error: Error) => fail(classifySocketError(error));
    const onTimeout = () =>
      fail(new EmailDeliveryError("Tempo limite ao conectar ao provedor.", true));
    const fail = (error: EmailDeliveryError) => {
      socket.off("error", onError);
      socket.off("timeout", onTimeout);
      socket.off(readyEvent, onReady);
      socket.destroy();
      reject(error);
    };
    const onReady = () => {
      socket.off("error", onError);
      socket.off("timeout", onTimeout);
      socket.setTimeout(0);
      resolve(socket);
    };

    socket.setTimeout(COMMAND_TIMEOUT_MS);
    socket.once("error", onError);
    socket.once("timeout", onTimeout);
    socket.once(readyEvent, onReady);
  });
}

async function upgradeToTls(socket: net.Socket, host: string): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const secure = tls.connect({ socket, servername: host, rejectUnauthorized: true });
    const onError = (error: Error) => fail(classifySocketError(error));
    const onTimeout = () =>
      fail(new EmailDeliveryError("Tempo limite no STARTTLS com o provedor.", true));
    const fail = (error: EmailDeliveryError) => {
      secure.off("error", onError);
      secure.off("timeout", onTimeout);
      secure.off("secureConnect", onReady);
      secure.destroy();
      reject(error);
    };
    const onReady = () => {
      secure.off("error", onError);
      secure.off("timeout", onTimeout);
      secure.setTimeout(0);
      resolve(secure);
    };

    secure.setTimeout(COMMAND_TIMEOUT_MS);
    secure.once("error", onError);
    secure.once("timeout", onTimeout);
    secure.once("secureConnect", onReady);
  });
}

/** Envia o e-mail. O chamador decide se a operação é durável ou apenas teste. */
export async function sendEmail(
  settings: SmtpSettings,
  message: OutgoingEmail,
  options: { provider?: "smtp" | "fake"; signal?: AbortSignal } = {},
): Promise<DeliveryResult> {
  const provider = options.provider ?? Config.EMAIL_PROVIDER;

  if (provider === "fake") {
    return { providerMessageId: `fake-${randomUUID()}` };
  }

  if (!settings.host || !settings.port || !settings.user || !settings.password) {
    throw new EmailDeliveryError("Conector de e-mail sem host, porta ou credencial.", false);
  }

  const signal = options.signal;
  if (signal?.aborted) {
    throw new EmailDeliveryError("Tempo limite total do envio.", true);
  }

  let socket: net.Socket | undefined;
  const onAbort = () => socket?.destroy();
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    socket = await connect(settings);
    await readReply(socket, SMTP_REPLY.SERVICE_READY);

    const domain = settings.senderEmail.split("@")[1] ?? "localhost";
    await write(socket, `EHLO ${domain}`);
    const ehlo = await readReply(socket, SMTP_REPLY.OK);
    const advertised = ehlo.lines.join("\n").toUpperCase();

    if (settings.port !== IMPLICIT_TLS_PORT && advertised.includes("STARTTLS")) {
      await write(socket, "STARTTLS");
      await readReply(socket, SMTP_REPLY.SERVICE_READY);
      socket = await upgradeToTls(socket, settings.host);
      await write(socket, `EHLO ${domain}`);
      await readReply(socket, SMTP_REPLY.OK);
    }

    if (advertised.includes("PLAIN")) {
      await write(
        socket,
        `AUTH PLAIN ${Buffer.from(`\0${settings.user}\0${settings.password}`, "utf8").toString("base64")}`,
      );
      await readReply(socket, SMTP_REPLY.AUTH_OK);
    } else {
      await write(socket, "AUTH LOGIN");
      await readReply(socket, SMTP_REPLY.AUTH_CONTINUE);
      await write(socket, Buffer.from(settings.user, "utf8").toString("base64"));
      await readReply(socket, SMTP_REPLY.AUTH_CONTINUE);
      await write(socket, Buffer.from(settings.password, "utf8").toString("base64"));
      await readReply(socket, SMTP_REPLY.AUTH_OK);
    }

    await write(socket, `MAIL FROM:<${settings.senderEmail}>`);
    await readReply(socket, SMTP_REPLY.OK);
    await write(socket, `RCPT TO:<${message.to}>`);
    await readReply(socket, SMTP_REPLY.OK, { allowForward: true });
    await write(socket, "DATA");
    await readReply(socket, SMTP_REPLY.START_DATA);

    const subject = encodeHeader(message.subject);
    const from = `${encodeHeader(settings.senderName)} <${settings.senderEmail}>`;
    const body = [
      `From: ${from}`,
      `To: ${message.to}`,
      `Subject: ${subject}`,
      "MIME-Version: 1.0",
      'Content-Type: text/html; charset="UTF-8"',
      "",
      message.html || message.text,
      DATA_TERMINATOR,
    ].join("\r\n");
    await write(socket, dotStuff(body.split("\r\n")));
    const accepted = await readReply(socket, SMTP_REPLY.OK);

    try {
      await write(socket, "QUIT");
      await readReply(socket, SMTP_REPLY.BYE);
    } catch {
      // QUIT é cortesia: o resultado do DATA já foi obtido.
    }

    return { providerMessageId: accepted.lines[0] ?? `smtp-${randomUUID()}` };
  } catch (error) {
    if (signal?.aborted) {
      throw new EmailDeliveryError("Tempo limite total do envio.", true);
    }
    if (error instanceof EmailDeliveryError) throw error;
    throw classifySocketError(error instanceof Error ? error : new Error("Falha SMTP"));
  } finally {
    signal?.removeEventListener("abort", onAbort);
    socket?.destroy();
  }
}
