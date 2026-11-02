import { describe, expect, it } from "vitest";
import { err, ok } from "./index.js";
import type { EngineError, Result } from "./index.js";

describe("Result helpers (Req 15.1, 15.3)", () => {
  it("ok wraps a value", () => {
    expect(ok(3)).toEqual({ ok: true, value: 3 });
  });

  it("err wraps a typed engine error", () => {
    const error: EngineError = { code: "wrong-phase", message: "no", path: ["a", 0], details: { x: 1 } };
    const r: Result<number> = err(error);
    expect(r).toEqual({ ok: false, error });
  });

  it("narrows on the ok flag", () => {
    const pick = (r: Result<string>) => (r.ok ? r.value : r.error.code);
    expect(pick(ok("v"))).toBe("v");
    expect(pick(err({ code: "wrong-phase", message: "no" }))).toBe("wrong-phase");
  });
});
