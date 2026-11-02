// Import this first in every component test file: it registers RTL cleanup (vitest globals are off).
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
  cleanup();
});
