import net from "node:net";
import tls from "node:tls";
import { afterEach, describe, expect, it } from "vitest";
import {
  assertPublicAddress,
  buildSmtpData,
  classifySocketError,
  dotStuff,
  EmailDeliveryError,
  isFallbackEligible,
  sendEmail,
  sendEmailToAddresses,
} from "../../src/shared/email/smtpClient.ts";

const servers: net.Server[] = [];
const sockets = new Set<net.Socket>();

/** Certificado autoassinado apenas para o servidor SMTP falso dos testes. */
const TEST_TLS_CERT = `-----BEGIN CERTIFICATE-----
MIIDJTCCAg2gAwIBAgIUGqoUqBX/FdGGPVmCnOgBJmr9Y+wwDQYJKoZIhvcNAQEL
BQAwFDESMBAGA1UEAwwJbG9jYWxob3N0MB4XDTI2MTIyMTE3MjYyMloXDTM2MTIx
ODE3MjYyMlowFDESMBAGA1UEAwwJbG9jYWxob3N0MIIBIjANBgkqhkiG9w0BAQEF
AAOCAQ8AMIIBCgKCAQEAl2ghcB6ustGDOfw4Kt9qe5WeuemcYd2j9C2Cmr1+ddzt
xn/tLtQjInafJcq+wA+BXRcqlx7RODUh0V02h+IiLTkVefMclVMFzlnNJ3VMcXCQ
jHfqB844jCPRgi59++yIqLo25A77BofqbZPTVl421qA0jlEuONk1QN3vkbU9f7fZ
BmJootGPLO0xHMMPhrBu9fNf4nx5ncS+5z+F799pO5xfeDNGi1IBCa5LiMoCzYi3
9Pe2EcJsFcWI19X82OlbSatvWSeScMlB7Ib94GYUGdYgdEM8DTN77WbxvOJrOcbD
YGPMr52EqBq/mWtqTttkcuTVtsiQA0R1OC1J3zvZQQIDAQABo28wbTAdBgNVHQ4E
FgQU111kJhhwjtODLWesGqMjt8a+HyYwHwYDVR0jBBgwFoAU111kJhhwjtODLWes
GqMjt8a+HyYwDwYDVR0TAQH/BAUwAwEB/zAaBgNVHREEEzARgglsb2NhbGhvc3SH
BH8AAAEwDQYJKoZIhvcNAQELBQADggEBAH5AvzMq9N524eoIcCVuFkfo2cLQ/Rnx
lcuamaXDOcmCSGwZLf+5rDUQJNWgKmudH1x3d/f8TCVRmWqJa9H08J+4RjC0AKPS
/UUZUNN/dP5D/0tkp5hR+A7KlX+9itAc2W40zYxfY/yC/s4CmeKPYdyGiuATNxud
OwgNO5hdUlMZH7Og45vQ+bVHcitFX/PXAQ1B49aIaMeMR043onPTdNvInLwfjKoG
b5xgI89+0jh2OOSRYA+nkVbxng5acmw0oQDY1MYXbSisd6OlzYIHTLPO4R9R+/Ih
Mk5S1WS371sqqIj3M4R1gDpGIHHCkYkzToRDZVZ3UpB2rvEUmsG/04M=
-----END CERTIFICATE-----`;

const TEST_TLS_KEY = `-----BEGIN PRIVATE KEY-----
MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQCXaCFwHq6y0YM5
/Dgq32p7lZ656Zxh3aP0LYKavX513O3Gf+0u1CMidp8lyr7AD4FdFyqXHtE4NSHR
XTaH4iItORV58xyVUwXOWc0ndUxxcJCMd+oHzjiMI9GCLn377IioujbkDvsGh+pt
k9NWXjbWoDSOUS442TVA3e+RtT1/t9kGYmii0Y8s7TEcww+GsG7181/ifHmdxL7n
P4Xv32k7nF94M0aLUgEJrkuIygLNiLf097YRwmwVxYjX1fzY6VtJq29ZJ5JwyUHs
hv3gZhQZ1iB0QzwNM3vtZvG84ms5xsNgY8yvnYSoGr+Za2pO22Ry5NW2yJADRHU4
LUnfO9lBAgMBAAECggEACGSLIfduxgEgzeiMxoJJmUh9xXQifoxLh9VeqCw5OS2s
zTQ51hQypGOV8SwwGbO3qeIxsrHQdYCrJhC4Mp0W5DyF/mi7B2NURDrXHp5Sb/aw
6eXFxnaod3WO1LFgu25s/t60/JGrWZJ+12HP37mWPvHKKATDqVQPryT+Stc/Qvfn
SW9GV3TdUea9zBFMx/eUSvss87W7c1c5XsNGN93DBdTarb8q/Ay1pna5FN4cJOfZ
7rXjPd0/koH40j3TnbnFgGQFLwkkBurnUw0DoMQ5zhhxbOjes6zsgUKM5qAi4rLA
nnJZFTGioPcSFrdqc7Md8JpedhnEOd52ORXyU2feRwKBgQDOKmnewDZuANo+UcZT
uL5rOJ0HsYmLfk3bar26MAhqqkiJg9nFE0ddLyqOe4CT9cwDyV/8NyDa4wLNy4X6
wC1NUGDl5uHUJ4Y4S1k8UqtA26AHCotp/aZoLS33KCggxa7UEvYbkeCXUVe9jbjv
UuxUtvUrfrUgID9EpiEhvFaVywKBgQC8ATiHJ+WqagXu2TEIJmGeRccxT/0yDKAT
BKpRCs7Q7sz+ZXBSOl42l4IRSl6VnGovWD9Bmvyy9UYbih+bPol9PmVJQeiCWUNZ
czWfyo3og3nda2NzRAqLkcetguiHcZ4MjmoYjJHHF0p3zToDuE2DuKxB4YZQEo+8
Y2Ksu6hLowKBgQDCkszwab/0+eD/x/XBti4gy4GIbUo+2KlqV8dQHV0ULjnfbwzs
LlG/5G/poS2sduJhAIESbIUZj/5pc5ezHASlXyLUV57yt4q5PoOtpufxglX5zz3c
foO69kjXZpLYuzlQ9cRIKNkqdp60Szkqxbw+B55DuoX/F/AePhwu1q1xGQKBgQCh
NtLIYxf35+6qgCghevgehmtnB9Zwgo8Jf+ikkgYC96NlSorkmBSN76GjPgiZdoU/
kAa+NS8YLmct2mV79EZl1Yl5JkFA9VZhb/+9xC2oAoYPrrSa9O+t+xYk3aqT6oPC
9KRZ5MBk3r4GuT9UTUh6+XMNE1zfcOs8emT1Bf4szQKBgBs4MOe2+tMyW7MOd0UC
5/kxM32qfN+bZY3KC/+ejscLqv3NYzLwSY1v5sn/IYmIV1ZosqBJ7n9uEiF4Ou28
Wbu4oy4Jke/QhvCQR8LccD/8/v8mjuNOf1FoCkCi7Y/hzM40pgwDGXQ/IVkHznOV
KGCBKtP5ptSfOqM/FCmkiRo5
-----END PRIVATE KEY-----`;

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          for (const socket of sockets) socket.destroy();
          sockets.clear();
          server.close(() => resolve());
        }),
    ),
  );
});

describe("transporte SMTP", () => {
  it("aplica dot-stuffing preservando CRLF", () => {
    expect(dotStuff(["From: a@b", ".linha", "fim"])).toBe("From: a@b\r\n..linha\r\nfim");
  });

  it("bloqueia intervalos IPv4/IPv6 reservados mesmo em escrita não canônica", () => {
    for (const address of [
      "0.0.0.0",
      "127.0.0.1",
      "169.254.169.254",
      "192.88.99.1",
      "198.51.100.7",
      "224.0.0.1",
      "240.0.0.1",
      "255.255.255.255",
      "::1",
      "::ffff:127.0.0.1",
      "2001:0db8::1",
      "2001::1",
      "2001:2::1",
      "2001:10::1",
      "2002::1",
      "3fff::1",
    ]) {
      expect(() => assertPublicAddress(address), address).toThrow(EmailDeliveryError);
    }
    expect(() => assertPublicAddress("8.8.8.8")).not.toThrow();
    expect(() => assertPublicAddress("2001:4860:4860::8888")).not.toThrow();
  });

  it("só faz fallback antes do DATA e em falhas de conectividade", () => {
    expect(isFallbackEligible(new EmailDeliveryError("conexão", true))).toBe(true);
    expect(isFallbackEligible(new EmailDeliveryError("recusa", false, 550))).toBe(false);
    expect(isFallbackEligible(new EmailDeliveryError("timeout", true, null, true))).toBe(false);
  });

  it("tenta o próximo endereço quando o primeiro não aceita a conexão", async () => {
    const visited: string[] = [];
    const first = net.createServer((socket) => {
      visited.push("primeiro");
      sockets.add(socket);
      socket.once("close", () => sockets.delete(socket));
      socket.destroy();
    });
    const second = net.createServer((socket) => {
      visited.push("segundo");
      sockets.add(socket);
      socket.once("close", () => sockets.delete(socket));
      socket.destroy();
    });
    servers.push(first, second);
    await new Promise<void>((resolve) => first.listen(0, "127.0.0.1", resolve));
    const address = first.address();
    if (!address || typeof address === "string") throw new Error("SMTP fake não obteve porta");
    await new Promise<void>((resolve) => second.listen(address.port, "127.0.0.2", resolve));

    await expect(
      sendEmailToAddresses(
        {
          host: "smtp.test",
          port: address.port,
          user: "maat@example.com",
          password: "not-a-real-secret",
          senderEmail: "maat@example.com",
          senderName: "MAAT",
        },
        { to: "person@example.com", subject: "Teste", html: "<p>ok</p>", text: "ok" },
        ["127.0.0.1", "127.0.0.2"],
      ),
    ).rejects.toBeInstanceOf(EmailDeliveryError);

    expect(visited).toEqual(["primeiro", "segundo"]);
  });

  it("não faz fallback quando a resposta 250 do DATA se perde", async () => {
    const previousTlsSetting = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
    let dataReceived = false;
    let secondAddressVisited = false;
    try {
      const first = net.createServer((socket) => {
        sockets.add(socket);
        socket.once("close", () => sockets.delete(socket));
        socket.write("220 smtp.test ESMTP\r\n");
        let plainBuffer = "";
        let secureBuffer = "";
        let secure: tls.TLSSocket | undefined;
        let inData = false;
        let dataBuffer = "";

        const onSecureData = (chunk: Buffer) => {
          if (inData) {
            dataBuffer += chunk.toString("utf8");
            if (dataBuffer.includes("\r\n.\r\n")) {
              // Servidor aceitou o DATA e caiu antes de responder 250.
              dataReceived = true;
              secure?.destroy();
            }
            return;
          }
          secureBuffer += chunk.toString("utf8");
          for (;;) {
            const end = secureBuffer.indexOf("\r\n");
            if (end < 0) return;
            const line = secureBuffer.slice(0, end);
            secureBuffer = secureBuffer.slice(end + 2);
            if (line.startsWith("EHLO ")) {
              secure?.write("250-smtp.test\r\n250 AUTH PLAIN\r\n250 SIZE 1024\r\n");
            } else if (line.startsWith("AUTH PLAIN ")) {
              secure?.write("235 OK\r\n");
            } else if (line.startsWith("MAIL FROM:") || line.startsWith("RCPT TO:")) {
              secure?.write("250 OK\r\n");
            } else if (line === "DATA") {
              inData = true;
              secure?.write("354 go\r\n");
            }
          }
        };
        const onPlainData = (chunk: Buffer) => {
          plainBuffer += chunk.toString("utf8");
          for (;;) {
            const end = plainBuffer.indexOf("\r\n");
            if (end < 0) return;
            const line = plainBuffer.slice(0, end);
            plainBuffer = plainBuffer.slice(end + 2);
            if (line.startsWith("EHLO ")) {
              socket.write("250-smtp.test\r\n250-STARTTLS\r\n250 SIZE 1024\r\n");
            } else if (line === "STARTTLS") {
              socket.write("220 pronto para TLS\r\n");
              socket.off("data", onPlainData);
              secure = new tls.TLSSocket(socket, {
                isServer: true,
                secureContext: tls.createSecureContext({
                  cert: TEST_TLS_CERT,
                  key: TEST_TLS_KEY,
                }),
              });
              secure.on("data", onSecureData);
              secure.on("error", () => {});
            }
          }
        };
        socket.on("data", onPlainData);
      });
      const second = net.createServer((socket) => {
        secondAddressVisited = true;
        sockets.add(socket);
        socket.once("close", () => sockets.delete(socket));
        socket.destroy();
      });
      servers.push(first, second);
      await new Promise<void>((resolve) => first.listen(0, "127.0.0.1", resolve));
      const address = first.address();
      if (!address || typeof address === "string") throw new Error("SMTP fake não obteve porta");
      await new Promise<void>((resolve) => second.listen(address.port, "127.0.0.2", resolve));

      await expect(
        sendEmailToAddresses(
          {
            host: "localhost",
            port: address.port,
            user: "maat@example.com",
            password: "not-a-real-secret",
            senderEmail: "maat@example.com",
            senderName: "MAAT",
          },
          { to: "person@example.com", subject: "Teste", html: "<p>ok</p>", text: "ok" },
          ["127.0.0.1", "127.0.0.2"],
        ),
      ).rejects.toMatchObject({ afterData: true });

      expect(dataReceived).toBe(true);
      expect(secondAddressVisited).toBe(false);
    } finally {
      if (previousTlsSetting === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
      else process.env.NODE_TLS_REJECT_UNAUTHORIZED = previousTlsSetting;
    }
  });

  it("mantém EAI_AGAIN como transitório", () => {
    const error = Object.assign(new Error("dns"), { code: "EAI_AGAIN" });
    expect(classifySocketError(error).isTransient).toBe(true);
  });

  it("trata falhas de TLS/handshake como permanentes", () => {
    for (const code of [
      "ERR_SSL_WRONG_VERSION_NUMBER",
      "ERR_SSL_TLSV1_ALERT_UNKNOWN_CA",
      "UNABLE_TO_GET_ISSUER_CERT",
      "CERT_REVOKED",
      "EPROTO",
    ]) {
      const error = Object.assign(new Error(code), { code });
      const classified = classifySocketError(error);
      expect(classified).toBeInstanceOf(EmailDeliveryError);
      expect(classified.isTransient).toBe(false);
    }
  });

  it("monta DATA com CRLF, MIME base64 e terminador SMTP fora do dot-stuffing", () => {
    const data = buildSmtpData({
      senderName: "MAAT",
      senderEmail: "maat@example.com",
      recipientEmail: "person@example.com",
      subject: "Atualização",
      body: "<p>linha um</p>\n<p>.linha com ponto</p>",
      date: "Sun, 20 Dec 2026 12:00:00 GMT",
      messageId: "<local-id@maat.invalid>",
    });

    expect(data.endsWith("\r\n.\r\n")).toBe(true);
    expect(data).toContain("Content-Transfer-Encoding: base64\r\n");
    expect(data).toContain("\r\nMessage-ID: <local-id@maat.invalid>\r\n");
    expect(data).not.toContain("\r\n..\r\n.\r\n");
    const encodedBody = data.split("\r\n\r\n").at(-1)?.slice(0, -5);
    expect(
      Buffer.from((encodedBody ?? "").replaceAll("\r\n", ""), "base64").toString("utf8"),
    ).toContain("<p>.linha com ponto</p>");
  });

  it("falha fechado sem STARTTLS e nunca envia AUTH em TCP claro", async () => {
    const seen: string[] = [];
    const server = net.createServer((socket) => {
      sockets.add(socket);
      socket.once("close", () => sockets.delete(socket));
      socket.write("220 smtp.test ESMTP\r\n");
      let buffer = "";
      socket.on("data", (chunk) => {
        buffer += chunk.toString("utf8");
        while (buffer.includes("\r\n")) {
          const end = buffer.indexOf("\r\n");
          const line = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          seen.push(line);
          if (line.startsWith("EHLO ")) socket.write("250-smtp.test\r\n250 SIZE 1024\r\n");
        }
      });
    });
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("SMTP fake não obteve porta");

    await expect(
      sendEmail(
        {
          host: "127.0.0.1",
          port: address.port,
          user: "maat@example.com",
          password: "not-a-real-secret",
          senderEmail: "maat@example.com",
          senderName: "MAAT",
        },
        { to: "person@example.com", subject: "Teste", html: "<p>teste</p>", text: "teste" },
        { allowPrivateHost: true },
      ),
    ).rejects.toMatchObject({ isTransient: false });

    expect(seen.some((line) => line.startsWith("AUTH "))).toBe(false);
    expect(seen.some((line) => line.startsWith("EHLO "))).toBe(true);
  });

  it("executa STARTTLS, segundo EHLO, AUTH e DATA em servidor falso local", async () => {
    const commands: string[] = [];
    let acceptedData = "";
    const previousTlsSetting = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
    try {
      const server = net.createServer((socket) => {
        sockets.add(socket);
        socket.once("close", () => sockets.delete(socket));
        socket.write("220 smtp.test ESMTP\r\n");

        let plainBuffer = "";
        let secureBuffer = "";
        let secure: tls.TLSSocket | undefined;
        let inData = false;
        let dataBuffer = "";

        const onSecureData = (chunk: Buffer) => {
          if (inData) {
            dataBuffer += chunk.toString("utf8");
            const end = dataBuffer.indexOf("\r\n.\r\n");
            if (end >= 0) {
              acceptedData = dataBuffer.slice(0, end + 5);
              dataBuffer = dataBuffer.slice(end + 5);
              inData = false;
              // ID longo na resposta: o id persistido é o UUID local.
              secure?.write(`250 2.0.0 accepted <${"x".repeat(400)}>\r\n`);
            }
            return;
          }
          secureBuffer += chunk.toString("utf8");
          for (;;) {
            const end = secureBuffer.indexOf("\r\n");
            if (end < 0) return;
            const line = secureBuffer.slice(0, end);
            secureBuffer = secureBuffer.slice(end + 2);
            commands.push(`tls:${line}`);
            if (line.startsWith("EHLO ")) {
              secure?.write("250-smtp.test\r\n250-AUTH PLAIN LOGIN\r\n250 SIZE 1024\r\n");
            } else if (line.startsWith("AUTH PLAIN ")) {
              secure?.write("235 2.7.0 OK\r\n");
            } else if (line.startsWith("MAIL FROM:")) {
              secure?.write("250 OK\r\n");
            } else if (line.startsWith("RCPT TO:")) {
              secure?.write("251 usuário não local; será encaminhado\r\n");
            } else if (line === "DATA") {
              inData = true;
              secure?.write("354 termine com <CR><LF>.<CR><LF>\r\n");
            } else if (line === "QUIT") {
              secure?.write("221 Bye\r\n");
            }
          }
        };

        const onPlainData = (chunk: Buffer) => {
          plainBuffer += chunk.toString("utf8");
          for (;;) {
            const end = plainBuffer.indexOf("\r\n");
            if (end < 0) return;
            const line = plainBuffer.slice(0, end);
            plainBuffer = plainBuffer.slice(end + 2);
            commands.push(`plain:${line}`);
            if (line.startsWith("EHLO ")) {
              socket.write("250-smtp.test\r\n250-STARTTLS\r\n250 SIZE 1024\r\n");
            } else if (line === "STARTTLS") {
              socket.write("220 pronto para TLS\r\n");
              socket.off("data", onPlainData);
              secure = new tls.TLSSocket(socket, {
                isServer: true,
                secureContext: tls.createSecureContext({ cert: TEST_TLS_CERT, key: TEST_TLS_KEY }),
              });
              secure.on("data", onSecureData);
              secure.on("error", () => {});
            }
          }
        };
        socket.on("data", onPlainData);
      });
      servers.push(server);
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("SMTP fake não obteve porta");

      const result = await sendEmail(
        {
          host: "localhost",
          port: address.port,
          user: "maat@example.com",
          password: "not-a-real-secret",
          senderEmail: "maat@example.com",
          senderName: "MAAT",
        },
        { to: "person@example.com", subject: "Teste", html: "<p>ok</p>", text: "ok" },
        { allowPrivateHost: true },
      );

      expect(result.providerMessageId).toMatch(/^[0-9a-f-]{36}$/);
      expect(commands.filter((command) => command === "plain:EHLO localhost")).toHaveLength(1);
      expect(commands).toContain("plain:STARTTLS");
      expect(commands).toContain("tls:EHLO localhost");
      expect(commands.some((command) => command.startsWith("plain:AUTH "))).toBe(false);
      expect(commands.some((command) => command.startsWith("tls:AUTH PLAIN "))).toBe(true);
      expect(commands).toContain("tls:DATA");
      expect(acceptedData.endsWith("\r\n.\r\n")).toBe(true);
      expect(acceptedData).toContain("Content-Transfer-Encoding: base64\r\n");
      const bodyPart = acceptedData.split("\r\n\r\n").at(-1)?.slice(0, -5);
      expect(
        bodyPart && Buffer.from(bodyPart.replaceAll("\r\n", ""), "base64").toString("utf8"),
      ).toContain("<p>ok</p>");
    } finally {
      if (previousTlsSetting === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
      else process.env.NODE_TLS_REJECT_UNAUTHORIZED = previousTlsSetting;
    }
  });

  it("rejeita injeção CR/LF em cabeçalhos e dobra assunto codificado", () => {
    const base = {
      senderName: "MAAT",
      senderEmail: "maat@example.com",
      recipientEmail: "person@example.com",
      subject: "Atualização",
      body: "<p>ok</p>",
      date: "Sun, 20 Dec 2026 12:00:00 GMT",
      messageId: "<local-id@maat.invalid>",
    };
    expect(() => buildSmtpData({ ...base, subject: "Oi\r\nBcc: x@example.com" })).toThrow(
      EmailDeliveryError,
    );
    expect(() =>
      buildSmtpData({ ...base, recipientEmail: "x@example.com\r\nBcc: y@example.com" }),
    ).toThrow(EmailDeliveryError);
    expect(() => buildSmtpData({ ...base, senderName: "MAAT\nBcc: x@example.com" })).toThrow(
      EmailDeliveryError,
    );

    const encoded = buildSmtpData({
      ...base,
      subject: `Atualização ${"ç".repeat(60)}`,
      body: `<p>${"linha\n".repeat(200)}</p>`,
    });
    expect(encoded).not.toContain("Bcc:");
    expect(encoded).toMatch(/Subject: =\?UTF-8\?B\?/);
    const headerBlock = encoded.split("\r\n\r\n")[0] ?? "";
    expect(headerBlock.split("\r\n").every((line) => Buffer.byteLength(line) <= 998)).toBe(true);
    const bodyPart = (encoded.split("\r\n\r\n").at(-1) ?? "").slice(0, -5);
    const bodyLines = bodyPart.split("\r\n");
    expect(bodyLines.length).toBeGreaterThan(2);
    expect(bodyLines.every((line) => line.length <= 76)).toBe(true);
  });

  it("falha fechado quando STARTTLS é anunciado mas o handshake TLS não conclui", async () => {
    const seen: string[] = [];
    const server = net.createServer((socket) => {
      sockets.add(socket);
      socket.once("close", () => sockets.delete(socket));
      socket.write("220 smtp.test ESMTP\r\n");
      let buffer = "";
      let upgraded = false;
      socket.on("data", (chunk) => {
        if (upgraded) {
          socket.destroy();
          return;
        }
        buffer += chunk.toString("utf8");
        while (buffer.includes("\r\n")) {
          const end = buffer.indexOf("\r\n");
          const line = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          seen.push(line);
          if (line.startsWith("EHLO ")) {
            socket.write("250-smtp.test\r\n250-STARTTLS\r\n250 AUTH PLAIN\r\n");
          } else if (line === "STARTTLS") {
            upgraded = true;
            socket.write("220 pronto para TLS\r\n");
          }
        }
      });
    });
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("SMTP fake não obteve porta");

    await expect(
      sendEmail(
        {
          host: "127.0.0.1",
          port: address.port,
          user: "maat@example.com",
          password: "not-a-real-secret",
          senderEmail: "maat@example.com",
          senderName: "MAAT",
        },
        { to: "person@example.com", subject: "Teste", html: "<p>teste</p>", text: "teste" },
        { allowPrivateHost: true },
      ),
    ).rejects.toBeInstanceOf(EmailDeliveryError);

    expect(seen).toContain("STARTTLS");
    expect(seen.some((line) => line.startsWith("AUTH "))).toBe(false);
  });

  it("aborta o envio quando o prazo total expira", async () => {
    const server = net.createServer((socket) => {
      sockets.add(socket);
      socket.once("close", () => sockets.delete(socket));
      socket.write("220 smtp.test ESMTP\r\n");
    });
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("SMTP fake não obteve porta");

    await expect(
      sendEmail(
        {
          host: "127.0.0.1",
          port: address.port,
          user: "maat@example.com",
          password: "not-a-real-secret",
          senderEmail: "maat@example.com",
          senderName: "MAAT",
        },
        { to: "person@example.com", subject: "Teste", html: "<p>ok</p>", text: "ok" },
        { allowPrivateHost: true, signal: AbortSignal.timeout(50) },
      ),
    ).rejects.toMatchObject({ isTransient: true });
  });

  it("aborta durante o handshake STARTTLS", async () => {
    const previousTlsSetting = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
    try {
      const server = net.createServer((socket) => {
        sockets.add(socket);
        socket.once("close", () => sockets.delete(socket));
        socket.write("220 smtp.test ESMTP\r\n");
        let buffer = "";
        let upgraded = false;
        const onPlainData = (chunk: Buffer) => {
          buffer += chunk.toString("utf8");
          for (;;) {
            const end = buffer.indexOf("\r\n");
            if (end < 0) return;
            const line = buffer.slice(0, end);
            buffer = buffer.slice(end + 2);
            if (line.startsWith("EHLO ")) {
              socket.write("250-smtp.test\r\n250-STARTTLS\r\n250 AUTH PLAIN\r\n");
            } else if (line === "STARTTLS") {
              upgraded = true;
              socket.off("data", onPlainData);
              socket.write("220 pronto para TLS\r\n");
              // Encerra o handshake: o abort precisa interromper o upgrade.
              const secure = new tls.TLSSocket(socket, {
                isServer: true,
                secureContext: tls.createSecureContext({
                  cert: TEST_TLS_CERT,
                  key: TEST_TLS_KEY,
                }),
              });
              secure.on("error", () => {});
            }
          }
        };
        socket.on("data", onPlainData);
        void upgraded;
      });
      servers.push(server);
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("SMTP fake não obteve porta");

      const startedAt = Date.now();
      await expect(
        sendEmail(
          {
            host: "localhost",
            port: address.port,
            user: "maat@example.com",
            password: "not-a-real-secret",
            senderEmail: "maat@example.com",
            senderName: "MAAT",
          },
          { to: "person@example.com", subject: "Teste", html: "<p>ok</p>", text: "ok" },
          { allowPrivateHost: true, signal: AbortSignal.timeout(50) },
        ),
      ).rejects.toMatchObject({ isTransient: true });
      expect(Date.now() - startedAt).toBeLessThan(3000);
    } finally {
      if (previousTlsSetting === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
      else process.env.NODE_TLS_REJECT_UNAUTHORIZED = previousTlsSetting;
    }
  });

  it("autentica com AUTH LOGIN após STARTTLS", async () => {
    const commands: string[] = [];
    const previousTlsSetting = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
    try {
      const server = net.createServer((socket) => {
        sockets.add(socket);
        socket.once("close", () => sockets.delete(socket));
        socket.write("220 smtp.test ESMTP\r\n");
        let plainBuffer = "";
        let secureBuffer = "";
        let secure: tls.TLSSocket | undefined;
        let loginStep = 0;
        let inData = false;
        let dataBuffer = "";

        const onSecureData = (chunk: Buffer) => {
          if (inData) {
            dataBuffer += chunk.toString("utf8");
            if (dataBuffer.includes("\r\n.\r\n")) {
              dataBuffer = "";
              inData = false;
              secure?.write("250 accepted\r\n");
            }
            return;
          }
          secureBuffer += chunk.toString("utf8");
          for (;;) {
            const end = secureBuffer.indexOf("\r\n");
            if (end < 0) return;
            const line = secureBuffer.slice(0, end);
            secureBuffer = secureBuffer.slice(end + 2);
            commands.push(`tls:${line}`);
            if (line.startsWith("EHLO ")) {
              secure?.write("250-smtp.test\r\n250 AUTH LOGIN\r\n250 SIZE 1024\r\n");
            } else if (line === "AUTH LOGIN") {
              secure?.write("334 VXNlcm5hbWU6\r\n");
            } else if (loginStep === 1) {
              loginStep = 2;
              secure?.write("334 UGFzc3dvcmQ6\r\n");
            } else if (loginStep === 2) {
              loginStep = 3;
              secure?.write("235 OK\r\n");
            } else if (line.startsWith("MAIL FROM:") || line.startsWith("RCPT TO:")) {
              secure?.write("250 OK\r\n");
            } else if (line === "DATA") {
              inData = true;
              secure?.write("354 go\r\n");
            } else if (line === "QUIT") {
              secure?.write("221 Bye\r\n");
            }
            if (line === "AUTH LOGIN") loginStep = 1;
          }
        };

        const onPlainData = (chunk: Buffer) => {
          plainBuffer += chunk.toString("utf8");
          for (;;) {
            const end = plainBuffer.indexOf("\r\n");
            if (end < 0) return;
            const line = plainBuffer.slice(0, end);
            plainBuffer = plainBuffer.slice(end + 2);
            if (line.startsWith("EHLO ")) {
              socket.write("250-smtp.test\r\n250-STARTTLS\r\n250 SIZE 1024\r\n");
            } else if (line === "STARTTLS") {
              socket.write("220 pronto para TLS\r\n");
              socket.off("data", onPlainData);
              secure = new tls.TLSSocket(socket, {
                isServer: true,
                secureContext: tls.createSecureContext({
                  cert: TEST_TLS_CERT,
                  key: TEST_TLS_KEY,
                }),
              });
              secure.on("data", onSecureData);
              secure.on("error", () => {});
            }
          }
        };
        socket.on("data", onPlainData);
      });
      servers.push(server);
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("SMTP fake não obteve porta");

      await expect(
        sendEmail(
          {
            host: "localhost",
            port: address.port,
            user: "maat@example.com",
            password: "not-a-real-secret",
            senderEmail: "maat@example.com",
            senderName: "MAAT",
          },
          { to: "person@example.com", subject: "Teste", html: "<p>ok</p>", text: "ok" },
          { allowPrivateHost: true },
        ),
      ).resolves.toMatchObject({ providerMessageId: expect.any(String) });

      expect(commands).toContain("tls:AUTH LOGIN");
      expect(commands.some((command) => command.startsWith("plain:AUTH "))).toBe(false);
    } finally {
      if (previousTlsSetting === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
      else process.env.NODE_TLS_REJECT_UNAUTHORIZED = previousTlsSetting;
    }
  });

  it("rejeita CR/LF em remetente, destinatário, assunto e comandos", async () => {
    const settings = {
      host: "smtp.test",
      port: 587,
      user: "maat@example.com",
      password: "not-a-real-secret",
      senderEmail: "maat@example.com\r\nBcc: victim@example.com",
      senderName: "MAAT",
    };
    await expect(
      sendEmail(settings, {
        to: "person@example.com",
        subject: "Teste",
        html: "<p>teste</p>",
        text: "teste",
      }),
    ).rejects.toMatchObject({ isTransient: false });
  });
});
