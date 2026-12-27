# Budget Tracker — design system export

The complete contents of the Budget Tracker design system artifact, as a plain
folder. Start with `README.md` — it is the brand book and the usage rules.

**Read these two first**, because they are the rules people break:

- `README.md` → **"Layout — sections, not cards"**. There is no `Card` component,
  deliberately. A screen is a stack of `Section`s at `space-6`; a box is allowed in
  exactly three places, listed there.
- `README.md` → **"Which file owns which tokens"**. `tokens.css` is the full
  realisation of `tokens.json`; `bundle.css` deliberately consumes only a subset.

## What is here

| Path | What |
| --- | --- |
| `README.md` | The brand book: layout, content fundamentals, visual foundations, density, feedback surfaces, motion, charts, iconography, and how to consume it (including the Tailwind v4 `@theme` block). |
| `tokens.json` | All 126 tokens with a usage note on each: colour (Light + Dark), typography, spacing, radius, shadow, size, density, breakpoint, duration, easing, z. The source of truth. |
| `tokens.css` | **Generated** from `tokens.json` by `tools/check-system.mjs` — the same compile the artifact page performs. Every token is here as a custom property. Regenerate it rather than editing it. |
| `fonts/` | IBM Plex Sans 400/500/600 and IBM Plex Mono 400/500, latin subset, woff2. |
| `components/bundle.js` | All 46 components as one classic script defining `window.BudgetTracker`. Reads `window.React` / `window.ReactDOM` (18). |
| `components/bundle.css` | The component stylesheet. Every value is a token. Also holds the `[data-density]` mapping and the single `prefers-reduced-motion` guard. |
| `components/index.d.ts` | The typed API surface, with prop-level guidance. |
| `components/<Name>/README.md` | Guidelines per component: what it is, what you provide, do and don't. |
| `components/<Name>/preview.html` | The live preview. These are **fragments**, not standalone pages: the design-system frame supplies the doctype, `tokens.css`, `bundle.css`, React 18, `bundle.js` and `data-theme`. |
| `components/Cover/preview.html` | The cover. Its derivation is a comment at the top. |
| `assets/Icons/*.svg` | The 30 glyphs as standalone files with a literal `#1b1815` ink. In the app use the `Icon` component, which uses `currentColor`. |
| `tools/check-system.mjs` | The system self-check. See below. |

## Running it

```html
<link rel="stylesheet" href="tokens.css">
<link rel="stylesheet" href="components/bundle.css">
<script src="https://cdn.jsdelivr.net/npm/react@18/umd/react.production.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/react-dom@18/umd/react-dom.production.min.js"></script>
<script src="components/bundle.js"></script>
```

Then set `data-theme="light" | "dark"` and `data-density="comfortable" | "compact"`
on `<html>` or any container, and read components off `window.BudgetTracker`.

`tokens.css` references the fonts at `fonts/…`, so keep the folder structure or
adjust the `@font-face` `src` paths.

## Checking your work

```
npm i -D playwright
node tools/check-system.mjs          # --keep leaves the built pages in .check/
```

It renders every component preview in both themes and asserts three things that
are otherwise completely silent:

1. **Every `bt-*` class in the DOM resolves to a real rule in `bundle.css`.** A
   component that writes an undefined class renders with no styling at all — a
   badge with no colour, a selected row that looks unselected — and neither a type
   check nor a screenshot review catches it. This check found three such bugs in
   the system's own components.
2. Every `var(--…)` in `bundle.css` resolves to a declared property. This found a
   fourth.
3. No preview throws, and no card renders blank.

Run it in CI. It also exports `compileTokens()`, which is how `tokens.css` is
regenerated when `tokens.json` changes.

## Notes on the values

The eight categorical chart slots and the `chart-seq-*` magnitude ramp were chosen
against lightness-band, chroma-floor, CVD-separation, normal-vision and contrast
checks, in Light and in Dark, **in this slot order**. Re-ordering the slots or
substituting a hue invalidates that.

The wayfinding set has **three** hues and cannot have four: once red, amber, green
and the teal accent are reserved, the remaining arc is too narrow for four
mutually distinguishable hues — the best four-hue set collapses to ΔE 1.6 under
deuteranopia and fails the normal-vision floor as well. A fourth category needs a
second channel, not another hue.

Every text/ground pair named in a token's usage note holds at least 4.5:1 in both
themes, and every meaningful border, focus ring and chart mark holds at least
3:1 — 200 pairs, checked. `ink-placeholder` is the one deliberate exception, and
it is for placeholder and disabled text only.

`Sparkline` geometry is derived rather than hard-coded: the drawing is inset by
the dot's radius plus its ring on the right, top and bottom, and by half the line
stroke on the left. See its README — without that inset the final dot was drawn at
exactly `x = width` and half of it fell outside the viewBox at every size.
