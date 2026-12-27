import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";
export type AccentKey = "brand" | "positive" | "negative" | "warning";

const MODE_KEY = "bt-theme-mode";
const ACCENT_KEY = "bt-theme-accents";

// Mirrors the light/dark values in index.css - kept here too so the accent colour
// pickers know what "default" means without reading computed styles off the DOM.
// Theme.test.tsx compares the two, because these once drifted: the page offered
// "#1f6feb" (blue) as the default of a teal app.
export const ACCENT_DEFAULTS: Record<ResolvedTheme, Record<AccentKey, string>> = {
  light: { brand: "#0d6259", positive: "#226e3c", negative: "#a5352a", warning: "#8a5605" },
  dark: { brand: "#3dbfb0", positive: "#6cc189", negative: "#f08379", warning: "#dfa63f" },
};

/** The design-system token each picker drives. */
const ACCENT_TOKEN: Record<AccentKey, string> = {
  brand: "accent",
  positive: "positive",
  negative: "negative",
  warning: "warning",
};

/**
 * The tints the stylesheet derives from each colour, rebuilt from a custom one.
 *
 * Mixed against the theme's own surface and ink rather than fixed: a custom colour
 * applies to light and dark alike, and "subtle" has to stay a pale tint on a light
 * surface and a dark one on a dark surface. Only `--accent` has hover/active.
 */
function derivedTints(token: string, hex: string): Record<string, string> {
  const toward = (other: string, share: number) =>
    `color-mix(in srgb, ${hex} ${share}%, var(${other}))`;
  return {
    [`--${token}-subtle`]: toward("--surface-raised", 16),
    [`--${token}-border`]: toward("--surface-raised", 50),
    [`--${token}-strong`]: toward("--ink-primary", 80),
    ...(token === "accent"
      ? { "--accent-hover": toward("--ink-primary", 85), "--accent-active": toward("--ink-primary", 70) }
      : {}),
  };
}

export const ACCENT_LABELS: Record<AccentKey, string> = {
  brand: "Hoofdaccent",
  positive: "Positief",
  negative: "Negatief",
  warning: "Waarschuwing",
};

type Accents = Partial<Record<AccentKey, string>>;

function systemPrefersDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function readMode(): ThemeMode {
  const stored = localStorage.getItem(MODE_KEY);
  return stored === "light" || stored === "dark" || stored === "system" ? stored : "system";
}

function readAccents(): Accents {
  try {
    const raw = localStorage.getItem(ACCENT_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

type ThemeContextValue = {
  mode: ThemeMode;
  /** What is actually showing right now - "system" resolved against the OS preference. */
  resolved: ResolvedTheme;
  setMode: (mode: ThemeMode) => void;
  /** Only the accents the user overrode; anything absent falls back to the theme default. */
  accents: Accents;
  setAccent: (key: AccentKey, hex: string) => void;
  resetAccent: (key: AccentKey) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(readMode);
  const [systemDark, setSystemDark] = useState(systemPrefersDark);
  const [accents, setAccents] = useState<Accents>(readAccents);

  const resolved: ResolvedTheme = mode === "system" ? (systemDark ? "dark" : "light") : mode;

  // Only matters while mode is "system" - the media query in index.css reacts to the
  // OS preference regardless, but `resolved` is what the JS side branches on.
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystemDark(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (mode === "system") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", mode);
  }, [mode]);

  // A custom accent applies regardless of light/dark - it is inline style on <html>,
  // which beats both the light rule and the dark-mode override in index.css no matter
  // which is in effect. It sets the design-system token itself (`--accent`, not
  // `--color-accent`): design-system.css reads those, and Tailwind's `--color-*`
  // already point at them.
  useEffect(() => {
    const root = document.documentElement;
    (Object.keys(ACCENT_LABELS) as AccentKey[]).forEach((key) => {
      const token = ACCENT_TOKEN[key];
      const value = accents[key];
      const tints = derivedTints(token, value ?? "");
      if (value) {
        root.style.setProperty(`--${token}`, value);
        for (const [name, mix] of Object.entries(tints)) root.style.setProperty(name, mix);
      } else {
        root.style.removeProperty(`--${token}`);
        for (const name of Object.keys(tints)) root.style.removeProperty(name);
      }
    });
  }, [accents]);

  const setMode = (next: ThemeMode) => {
    setModeState(next);
    localStorage.setItem(MODE_KEY, next);
  };

  const setAccent = (key: AccentKey, hex: string) => {
    setAccents((current) => {
      const next = { ...current, [key]: hex };
      localStorage.setItem(ACCENT_KEY, JSON.stringify(next));
      return next;
    });
  };

  const resetAccent = (key: AccentKey) => {
    setAccents((current) => {
      const next = { ...current };
      delete next[key];
      localStorage.setItem(ACCENT_KEY, JSON.stringify(next));
      return next;
    });
  };

  const value = useMemo(
    () => ({ mode, resolved, setMode, accents, setAccent, resetAccent }),
    [mode, resolved, accents],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within a ThemeProvider");
  return ctx;
}
