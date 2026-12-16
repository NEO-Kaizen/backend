import { describe, expect, it } from "vitest";
import { resolveSessionIdleConfig } from "../../src/configs.ts";

describe("resolveSessionIdleConfig", () => {
  it("usa os defaults de 30 minutos e 60 segundos de aviso", () => {
    expect(resolveSessionIdleConfig({})).toEqual({
      idleTimeoutSeconds: 1800,
      warningBeforeSeconds: 60,
    });
  });

  it("lê inteiros positivos do ambiente", () => {
    expect(
      resolveSessionIdleConfig({
        SESSION_IDLE_TIMEOUT_SECONDS: " 900 ",
        SESSION_WARNING_BEFORE_SECONDS: "30",
      }),
    ).toEqual({ idleTimeoutSeconds: 900, warningBeforeSeconds: 30 });
  });

  it.each([
    ["SESSION_IDLE_TIMEOUT_SECONDS", "0"],
    ["SESSION_IDLE_TIMEOUT_SECONDS", "-1"],
    ["SESSION_IDLE_TIMEOUT_SECONDS", "1.5"],
    ["SESSION_IDLE_TIMEOUT_SECONDS", "abc"],
    ["SESSION_WARNING_BEFORE_SECONDS", "0"],
    ["SESSION_WARNING_BEFORE_SECONDS", "1.2"],
  ])("rejeita %s=%s", (name, value) => {
    expect(() => resolveSessionIdleConfig({ [name]: value })).toThrow(/inteiro positivo/);
  });

  it("rejeita aviso maior ou igual ao timeout", () => {
    expect(() =>
      resolveSessionIdleConfig({
        SESSION_IDLE_TIMEOUT_SECONDS: "300",
        SESSION_WARNING_BEFORE_SECONDS: "300",
      }),
    ).toThrow(/deve ser menor/);

    expect(() =>
      resolveSessionIdleConfig({
        SESSION_IDLE_TIMEOUT_SECONDS: "300",
        SESSION_WARNING_BEFORE_SECONDS: "301",
      }),
    ).toThrow(/deve ser menor/);
  });
});
