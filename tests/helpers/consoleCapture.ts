import { inspect } from "node:util";
import { vi } from "vitest";

/** Espiona `console.error`/`console.warn` e serializa as chamadas para asserções. */
export function captureConsole() {
  const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

  function readLoggedText(): string {
    return [...errorSpy.mock.calls, ...warnSpy.mock.calls]
      .map((args) => inspect(args, { depth: 6 }))
      .join("\n");
  }

  return { errorSpy, warnSpy, readLoggedText };
}
