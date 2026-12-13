import { inspect } from "node:util";
import type { NextFunction, Request, Response } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import { errorHandler } from "../../src/shared/middleware/errorHandler.ts";

const CANARY = "segredoQA208";

function makeRes() {
  const res = {
    statusCode: undefined as number | undefined,
    body: undefined as unknown,
    status: vi.fn(),
    json: vi.fn(),
  };

  res.status.mockImplementation((statusCode: number) => {
    res.statusCode = statusCode;
    return res;
  });
  res.json.mockImplementation((body: unknown) => {
    res.body = body;
    return res;
  });

  return res;
}

function makeReq(overrides: Partial<Request> = {}): Request {
  return {
    method: "POST",
    path: "/requests/duplicates/check",
    url: `/requests/duplicates/check?termo=${CANARY}`,
    ...overrides,
  } as Request;
}

const next = vi.fn() as unknown as NextFunction;

function loggedText(
  errorSpy: { mock: { calls: unknown[][] } },
  warnSpy: { mock: { calls: unknown[][] } },
) {
  return [...errorSpy.mock.calls, ...warnSpy.mock.calls]
    .map((args) => inspect(args, { depth: 6 }))
    .join("\n");
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("errorHandler — JSON malformado", () => {
  it("responde genérico e não loga o corpo nem a query string", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const err = new SyntaxError(
      "Expected ',' or '}' after property value in JSON at position 63",
    ) as SyntaxError & { type: string; body: string; status: number };
    err.type = "entity.parse.failed";
    err.body = `{"demand":{"title":"${CANARY} conciliação"}}`;
    err.status = 400;

    const res = makeRes();
    errorHandler(err, makeReq(), res as unknown as Response, next);

    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({
      status: "error",
      statusCode: 400,
      message: "JSON inválido.",
    });
    expect(warnSpy).toHaveBeenCalledWith("[JSON inválido]", "POST", "/requests/duplicates/check");
    expect(loggedText(errorSpy, warnSpy)).not.toContain(CANARY);
  });
});

describe("errorHandler — erro genérico", () => {
  it("loga só nome, mensagem e stack, sem a propriedade body do erro", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const err = Object.assign(new Error("boom"), { body: CANARY, status: 500 });

    const res = makeRes();
    errorHandler(err, makeReq(), res as unknown as Response, next);

    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({
      status: "error",
      statusCode: 500,
      message: "Erro interno do servidor",
    });
    const logged = loggedText(errorSpy, warnSpy);
    expect(logged).not.toContain(CANARY);
    expect(logged).not.toContain("body");
    expect(logged).toContain("POST");
    expect(logged).toContain("/requests/duplicates/check");
  });
});
