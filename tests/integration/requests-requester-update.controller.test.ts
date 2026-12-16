import type { Request, Response } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeRequestPayload } from "../helpers/factories.ts";

vi.mock("../../src/modules/requests/requests-requester-update.service.ts", () => ({
  updateRequesterRequest: vi.fn(),
}));

const { patchRequesterRequest } =
  await import("../../src/modules/requests/requests-requester-update.controller.ts");
const updateService =
  await import("../../src/modules/requests/requests-requester-update.service.ts");

const PROTOCOL = "MAAT-ABCD-EFGH";
const actor = { id: "7", email: "maria@neo.com" };

function request(
  body: unknown,
  contentType: string | null,
  files?: Express.Multer.File[] | Record<string, Express.Multer.File[]>,
): Request {
  return {
    params: { protocol: PROTOCOL },
    is: vi.fn().mockReturnValue(contentType === "multipart/form-data" ? contentType : false),
    body,
    files,
    user: actor,
    permissions: [],
    ip: "127.0.0.1",
  } as unknown as Request;
}

function response(): Response {
  return {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response;
}

afterEach(() => {
  vi.resetAllMocks();
});

describe("PATCH /requests/:protocol — controller", () => {
  it("mantém o payload application/json e encaminha sem anexos", async () => {
    const payload = makeRequestPayload();
    const res = response();
    vi.mocked(updateService.updateRequesterRequest).mockResolvedValue({
      protocol: PROTOCOL,
      updated: true,
    });

    await patchRequesterRequest(request(payload, "application/json"), res);

    expect(updateService.updateRequesterRequest).toHaveBeenCalledWith(
      PROTOCOL,
      expect.objectContaining({
        requester: expect.objectContaining({ area: payload.requester.area }),
      }),
      [],
      { id: 7, email: actor.email, permissions: [] },
      "127.0.0.1",
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("lê payload JSON e arquivos do multipart", async () => {
    const payload = makeRequestPayload();
    const file = {
      fieldname: "attachments",
      originalname: "novo.pdf",
      encoding: "7bit",
      mimetype: "application/pdf",
      size: 12,
      buffer: Buffer.from("pdf"),
    } as Express.Multer.File;
    const res = response();
    vi.mocked(updateService.updateRequesterRequest).mockResolvedValue({
      protocol: PROTOCOL,
      updated: true,
    });

    await patchRequesterRequest(
      request({ payload: JSON.stringify(payload) }, "multipart/form-data", {
        attachments: [file],
      }),
      res,
    );

    expect(updateService.updateRequesterRequest).toHaveBeenCalledWith(
      PROTOCOL,
      expect.objectContaining({
        schedulePreferences: payload.schedulePreferences,
      }),
      [file],
      { id: 7, email: actor.email, permissions: [] },
      "127.0.0.1",
    );
  });

  it("recusa multipart sem a parte payload", async () => {
    await expect(
      patchRequesterRequest(request({}, "multipart/form-data"), response()),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: "A parte payload é obrigatória e deve conter JSON.",
    });

    expect(updateService.updateRequesterRequest).not.toHaveBeenCalled();
  });

  it("aplica a validação de horários da criação ao payload de edição", async () => {
    const payload = makeRequestPayload();
    payload.schedulePreferences = ["2099-12-30T10:00", "2099-12-30T10:00"];

    await expect(
      patchRequesterRequest(request(payload, "application/json"), response()),
    ).rejects.toMatchObject({
      statusCode: 422,
      fields: { schedulePreferences: "Horários duplicados não são permitidos." },
    });

    expect(updateService.updateRequesterRequest).not.toHaveBeenCalled();
  });

  it("retorna mensagem amigável para formato inválido de preferência de horário", async () => {
    const payload = makeRequestPayload();
    payload.schedulePreferences = ["31/12/2099 10:00"];

    await expect(
      patchRequesterRequest(request(payload, "application/json"), response()),
    ).rejects.toMatchObject({
      statusCode: 422,
      fields: {
        "schedulePreferences.0": "Data e hora inválidas. Use o formato DD/MM/AAAA HH:MM",
      },
    });

    expect(updateService.updateRequesterRequest).not.toHaveBeenCalled();
  });
});
