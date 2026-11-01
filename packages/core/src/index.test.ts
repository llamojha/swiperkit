import { describe, expect, it } from "vitest";
import { CORE_SCHEMA_VERSION } from "./index.js";

describe("@swiperkit/core", () => {
  it("is wired to the schema package", () => {
    expect(CORE_SCHEMA_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
