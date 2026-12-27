import { act, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ACCENT_DEFAULTS, ThemeProvider, useTheme } from "./Theme";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Read from disk: Vitest hands CSS imports back empty, `?raw` included. Tests run
// with the frontend folder as working directory.
const css = readFileSync(resolve("src/index.css"), "utf8");

/** A controllable stand-in for the OS light/dark preference. */
function mockMatchMedia(initialDark: boolean) {
  let dark = initialDark;
  const listeners = new Set<() => void>();
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      get matches() {
        return dark;
      },
      media: query,
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    })),
  );
  return {
    setDark: (value: boolean) => {
      dark = value;
      listeners.forEach((listener) => listener());
    },
  };
}

type ThemeApi = ReturnType<typeof useTheme>;

function Harness({ capture }: { capture: (theme: ThemeApi) => void }) {
  capture(useTheme());
  return null;
}

function renderTheme() {
  let theme!: ThemeApi;
  render(
    <ThemeProvider>
      <Harness capture={(value) => (theme = value)} />
    </ThemeProvider>,
  );
  return () => theme;
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.style.cssText = "";
});

describe("ThemeProvider", () => {
  it("defaults to system, following the OS preference", () => {
    mockMatchMedia(true);
    const getTheme = renderTheme();
    expect(getTheme().mode).toBe("system");
    expect(getTheme().resolved).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBeNull();
  });

  it("switches the resolved theme when the OS preference changes, while on system", () => {
    const media = mockMatchMedia(false);
    const getTheme = renderTheme();
    expect(getTheme().resolved).toBe("light");

    act(() => media.setDark(true));
    expect(getTheme().resolved).toBe("dark");
  });

  it("an explicit choice overrides the OS preference and sets data-theme", () => {
    mockMatchMedia(true); // OS says dark
    const getTheme = renderTheme();

    act(() => getTheme().setMode("light"));
    expect(getTheme().resolved).toBe("light");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });

  it("persists the mode across a remount", () => {
    mockMatchMedia(false);
    const getTheme = renderTheme();
    act(() => getTheme().setMode("dark"));

    const getTheme2 = renderTheme();
    expect(getTheme2().mode).toBe("dark");
  });

  it("applies a custom accent to the tokens the app actually reads, and clears it on reset", () => {
    // Regression: the picker set `--color-brand`, which nothing reads since the design
    // system moved to `--accent`, so "Hoofdaccent" changed nothing at all. The other
    // three set `--color-positive` etc., which only Tailwind utilities follow - the
    // 25 places in design-system.css that read `--positive` kept the old colour.
    mockMatchMedia(false);
    const getTheme = renderTheme();
    const style = document.documentElement.style;

    act(() => getTheme().setAccent("brand", "#ff00aa"));
    expect(style.getPropertyValue("--accent")).toBe("#ff00aa");
    // The tints derived from it follow, mixed against the theme's own surface and
    // ink so one custom colour works in light and in dark.
    for (const token of ["--accent-hover", "--accent-active", "--accent-subtle", "--accent-strong", "--accent-border"]) {
      expect(style.getPropertyValue(token)).toContain("#ff00aa");
    }
    expect(getTheme().accents.brand).toBe("#ff00aa");

    act(() => getTheme().setAccent("positive", "#00aa55"));
    expect(style.getPropertyValue("--positive")).toBe("#00aa55");
    expect(style.getPropertyValue("--positive-subtle")).toContain("#00aa55");

    act(() => getTheme().resetAccent("brand"));
    expect(style.getPropertyValue("--accent")).toBe("");
    expect(style.getPropertyValue("--accent-subtle")).toBe("");
    expect(getTheme().accents.brand).toBeUndefined();
    expect(style.getPropertyValue("--positive")).toBe("#00aa55");
  });

  it("shows the defaults the stylesheet really uses", () => {
    // Regression: Weergave said "Standaard: #1f6feb" (blue) while the app is #0d6259
    // (teal) - values left over from before the design system.
    const block = (start: number) => css.slice(start, css.indexOf("}", start));
    const light = block(css.indexOf(":root,\n[data-theme=\"light\"] {"));
    const dark = block(css.indexOf("@media (prefers-color-scheme: dark)"));
    const token = (text: string, name: string) =>
      new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(text)?.[1]?.toLowerCase();
    const names = { brand: "accent", positive: "positive", negative: "negative", warning: "warning" } as const;
    for (const [key, name] of Object.entries(names)) {
      expect(ACCENT_DEFAULTS.light[key as keyof typeof names]).toBe(token(light, name));
      expect(ACCENT_DEFAULTS.dark[key as keyof typeof names]).toBe(token(dark, name));
    }
  });

  it("a custom accent survives a remount (localStorage)", () => {
    mockMatchMedia(false);
    const getTheme = renderTheme();
    act(() => getTheme().setAccent("warning", "#112233"));

    const getTheme2 = renderTheme();
    expect(getTheme2().accents.warning).toBe("#112233");
  });
});

describe("useTheme", () => {
  it("throws when used outside a ThemeProvider", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    function Bare() {
      useTheme();
      return null;
    }
    expect(() => render(<Bare />)).toThrow(/ThemeProvider/);
    consoleError.mockRestore();
  });
});
