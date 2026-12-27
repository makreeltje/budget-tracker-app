import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// jsdom has no matchMedia at all, and components that pick a layout from the
// available width (useMediaQuery in components/ui.tsx) call it while rendering.
// Everything reports "does not match", which lands the tests on the desktop
// layout - the one with the most controls, so the most worth asserting on. A test
// that needs the mobile layout overrides this for itself.
window.matchMedia ??= vi.fn().mockImplementation((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(),
}));

// Without vitest's `globals` mode, testing-library can't auto-detect a global
// afterEach to hook its cleanup into, so each test would leak the previous test's
// rendered DOM (e.g. a leftover toast) into the next one.
afterEach(() => {
  cleanup();
  // A closed Sheet leaves a fly-out copy behind until its transition ends, and jsdom
  // runs no transitions: without this the next test finds that copy's text twice.
  document.querySelectorAll(".bt-sheet-layer--leaving").forEach((el) => el.remove());
});
