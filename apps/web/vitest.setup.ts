import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// @testing-library/react only auto-cleans when test globals exist.
afterEach(() => {
  cleanup();
});
