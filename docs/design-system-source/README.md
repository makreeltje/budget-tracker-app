A personal-finance system for people who look at their money often. It is built for
a dense, table-shaped desktop app and a one-handed mobile app **from the same
components** — the difference between the two is a density token, not a second
design.

Three rules run through everything below.

1. **The number is the interface.** Figures get the strongest type on the screen;
   labels, chrome and decoration stay quiet.
2. **Colour never carries meaning alone.** Every amount carries its sign, every
   status carries an icon and a word. Colour is the second channel, never the only
   one.
3. **Structure comes from borders and surfaces**, not from shadows. `shadow-*` only
   ever says "this floats above the page".
4. **A screen is a stack of sections, not a grid of cards.** There is no generic
   Card in this system. See below — this is the rule people break first.

## Layout — sections, not cards

**There is no `Card` component, and that is deliberate.** Every instinct, and
every other design system, says to wrap a group of related things in a border, a
radius, a shadow and 16px of padding. In a dense financial app that spends four
pieces of visual weight saying "these belong together" — which a heading and a gap
already say for free. Six cards on a screen produce six boxes competing with the
tables and meters inside them, and the figures, the thing this app exists to show,
end up the quietest elements on the page.

A screen is a `Sections` stack at `space-6`. Each `Section` is a `heading`
(16px/600), an optional `caption` in `ink-muted`, optional `actions`, and its
content at `space-3`. Nothing has a border unless the border is doing work.

A box **is** doing work in exactly three places:

- **`ListFrame`** — a stack of rows needs a frame to clip the last row's hairline
  and to say where the list starts and stops.
- **`StatTile`, `BudgetCard`, `AccountCard`** — these tile in a grid, so each needs
  an edge to read as a separate object.
- **`Modal`, `Sheet`, `Menu`, and the other overlays** — these float above the
  page, and the border plus `shadow-*` is what says so.

If you are reaching for a border and it is not one of those three, the answer is a
heading and `space-6`.

## Content fundamentals

**Voice.** Plain, second person, present tense. The app tells you what is true, not
what it thinks about it. "Je hebt nog € 240 over deze maand" — not "Goed bezig! 🎉".
No exclamation marks, no emoji anywhere in product copy, no congratulating a person
on their own money.

**Casing.** Sentence case everywhere: buttons, labels, headings, menu items, table
columns. The only uppercase in the system is `overline`, and that is set by
`text-transform`, not typed.

**Naming money.** Say what a figure *is* before you say how big it is: "Te besteden",
"Uitgegeven", "Saldo", "Deze maand". A bare number never appears without a label in
`label` or `overline`.

**Actions are verbs.** "Categorie wijzigen", "Rekening koppelen", "Import starten".
Never "OK", never "Submit". The destructive twin of an action names the thing it
destroys: "Transactie verwijderen", not "Verwijderen".

**Errors say what to do.** "We konden de import niet lezen. Controleer of het een
CSV-export van je bank is." Never an error code alone, never "Er ging iets mis".

**Money formatting is fixed.** Dutch conventions throughout: `€ 1.234,56` — a
non-breaking space after the symbol, a period for thousands, a comma for decimals.
Negative amounts take a true minus sign (`−`, U+2212) before the symbol:
`− € 38,45`. Positive amounts show `+` **only** where both directions appear in the
same list; a screen that shows spending alone leaves it off. Never parentheses for
negatives, never a trailing minus. Format with `Intl.NumberFormat('nl-NL', { style:
'currency', currency: 'EUR' })` and let the `Amount` component apply the sign, so a
future currency change is a prop rather than a rewrite.

**Dates.** `d MMM` in lists ("22 sep"), `d MMMM yyyy` in detail views, and relative
only for today and yesterday ("Vandaag", "Gisteren"). Never a bare ISO date in the UI.

## Visual foundations

### Colour

There are three colour jobs and they never borrow from each other.

- **`accent` is interaction.** Primary buttons, links, checked controls, the active
  nav item, the selected row's tint. Teal. It never means money.
- **`positive`, `negative`, `warning`, `info` are states.** `positive` is money in and
  a budget on track; `negative` is over budget, a failed import and every destructive
  action; `warning` is approaching a limit or a stale connection; `info` is a neutral
  notice. Each one appears as a `*-subtle` background with `*-strong` text, or as a
  solid fill with `on-*` text — never as `*-subtle` with plain `ink-primary`.
- **`chart-1` … `chart-8` are identity.** They belong to chart series and nothing
  else. See Charts below.
- **`chart-seq-1` … `chart-seq-5` are magnitude.** One teal hue, light to dark,
  for an ordered quantity rather than an identity: a spending heat map, a calendar
  of busy days, an age-of-data ramp. The ramp flips its anchor in the dark theme.
  Use `.bt-seq-1` … `.bt-seq-5` for a background, `.bt-seq-fill-*` for an SVG
  fill. Never use a `chart-*` slot for a quantity, and never use the ramp for
  identity.
- **`way-1`, `way-2`, `way-3` are wayfinding.** Meaning-free signposting — a help
  section, a docs category, an onboarding step — for cases where you need to tell
  parts of a screen apart and none of them is a status. They carry no meaning at
  all, which is the point: reaching for `positive` or `info` to colour a help
  section teaches people that green means something here when it does not.

  **There is no `way-4`, and there cannot be one.** Once red, amber, green and the
  teal accent are reserved, the hues left over sit in too narrow an arc to stay
  separable: the best four-hue set that clears the contrast floor collapses to
  ΔE 1.6 under deuteranopia and fails the normal-vision floor as well — the two
  middle hues are not reliably distinguishable even with full colour vision.
  Three clear every gate with room to spare. A fourth category needs a second
  channel: an icon, a numeral, or position — not another hue.

Set page backgrounds in `surface-base` and lift cards, sheets and menus onto
`surface-raised`. `surface-sunken` recedes: table header rows, input fills, meter
tracks. `surface-hover` is pointer-only and never a resting state.

Body copy is `ink-primary`; the second line of a row is `ink-secondary`; labels,
column headers and timestamps are `ink-muted`. `ink-placeholder` is for placeholders
and disabled text only — it is deliberately below the 4.5:1 floor, so nothing a
person must read may wear it.

Borders: `border-subtle` for hairlines inside a list, `border-default` to outline a
card, `border-strong` for anything that carries meaning — input, select and checkbox
outlines. A control is never defined by `border-subtle` alone.

Every text pair named in a token's usage note holds 4.5:1 in both themes, and every
meaningful border, focus ring and chart mark holds 3:1. Dark is its own set of
values, not a filter: `accent`, `positive`, `negative`, `warning` and `info` all
lighten there, which is why they carry `on-*` tokens that go dark rather than white.

### Typography

One family, `IBM Plex Sans`, plus `IBM Plex Mono` for strings a person compares
character by character — IBANs, payment references, import filenames.

`body` at 14px is the default on both mobile and desktop; the mobile app does not get
a bigger base size, it gets more padding. `body-lg` is only for running prose a person
actually reads: onboarding, empty states, help text.

Figures use the `Numeric` group, which turns on `tabular-nums` so a column of amounts
aligns on the decimal comma. Never set an amount in `body` — a proportional comma in a
column of figures is the single most common way this kind of app looks broken.

One `display-lg` per screen, at most. Card titles are `display-sm`, section headings
inside a card are `heading`.

### Spacing and layout

A 4px grid. Dense screens live on `space-2`, `space-3` and `space-4`; `space-6` and
above separate whole sections. The mobile gutter is `space-4`; the desktop gutter is
`space-8` with the column capped at `size-content-max`.

Radii stay small on purpose — `radius-sm` for controls, `radius-md` for cards. Only
`radius-pill` goes round, and only for chips, filter pills and meter tracks.

Hairlines are always `size-hairline`. The focus ring is the one 2px stroke in the
system: `focus-ring`, solid, with a 2px gap painted in `focus-ring-offset` so the
ring stays visible on a filled button. The gap is a `box-shadow` rather than bare
`outline-offset`, because `outline-offset` leaves the gap transparent — the
surface behind shows through, and on an `accent` button that meant the ring had no
separation at all.

**The focus rule is the one place in this stylesheet that uses `!important`.** A
focus ring a consumer can delete is the most common accessibility regression there
is, and `focus:outline-none` plus a coloured border is not a substitute: a border
change moves nothing and is invisible to anyone who needs the ring. Any element
that should take the ring and is not already covered can opt in with
`.bt-focusable`. Never remove it; never replace it with a colour change.

### Density — the mobile/desktop switch

Set `data-density="comfortable"` or `"compact"` on a container and every control,
row and cell inside it resizes. `comfortable` (44px controls, 60px rows) is the
default below `bp-md` and on any coarse pointer; `compact` (32px controls, 40px rows)
is the default from `bp-md` up. `bundle.css` forces comfortable under
`(pointer: coarse)` regardless of the attribute, so a touchscreen laptop never gets
32px tap targets.

Density changes size and padding. It never changes type size, colour or border
weight — a compact table and a comfortable one are the same design at two scales.

### Layout across breakpoints

Below `bp-md`: one column, a `TopBar` at the top, a `BottomNav` fixed at the bottom,
lists of `TransactionRow` and `BudgetCard`, and sheets that rise from the bottom edge.

From `bp-md`: `SideNav` replaces `BottomNav`, `Sheet` becomes a centred dialog capped
at `size-sheet-max`, density flips to compact, and card lists become `DataTable`.
From `bp-lg` the table gains its category and account columns and budgets go to two
columns.

The same component renders both — `TransactionRow` is not a mobile component and
`DataTable` is not a desktop one. Choose by available width, never by user agent.

### States

Every interactive element has five: rest, hover (pointer only), focus-visible,
active, disabled. Disabled means `ink-placeholder` text, `border-subtle`, no
`surface-hover`, and `cursor: not-allowed` — never opacity on a whole subtree, which
drags amounts below the contrast floor.

Loading is `Skeleton` blocks at the size of the content they replace, never a
centred spinner over a populated screen. A list that is empty because of a filter
shows `EmptyState` with the filter named and a way to clear it.

### Telling someone something

Four surfaces, and the question that picks one is how much of the person's
attention the message is entitled to.

| | Blocks | Persists | For |
| --- | --- | --- | --- |
| `Toast` | no | no, it expires | something succeeded, plus undo |
| `Banner` | no | yes | a condition that is still true |
| `Modal` | yes | yes | a decision, or the impact of one |
| `Sheet` | no | yes | editing one record |

A toast for something that **happened**, a banner for something that is
**wrong**, a modal for something that must be **decided**, a sheet for something
being **edited**. A toast never carries information a person would be harmed by
missing — it disappears, and on a phone it may disappear behind a keyboard.

**Prefer undo over confirmation.** A bulk destructive action with an undo `Toast`
is both safer and faster than a `ConfirmDialog`: the person sees the actual
consequence instead of predicting it, and reversing costs one click. Confirmation
is the fallback for things that genuinely cannot be undone. Never
`window.confirm()` — it ignores the theme, speaks the browser's language rather
than the app's, and on some platforms offers to suppress the site's future
dialogs.

### Motion

Three durations and three curves, and nothing in the system uses a value that is
not one of them. `duration-fast` (120ms) is for something already on screen
changing appearance — hover, press, focus. `duration-base` (180ms) is for
something small arriving or leaving — a menu, a tooltip, a toast. `duration-slow`
(260ms) is for something large moving — a sheet rising, a modal and its scrim.

Pair them with the curves: `ease-out` for anything entering, `ease-in` for
anything leaving (dismissal should feel quicker than arrival), `ease-standard` for
a thing that stays on screen and moves or resizes.

`bundle.css` carries **one** `prefers-reduced-motion` block, which collapses every
animation and transition inside the system to `duration-none`. Do not write a
second one per component, and do not write a bare `200ms` — a literal duration is
how an app's motion and the system's drift apart on the first day.

### Charts

The chart rules are stricter than the rest of the system, because a chart is read
rather than looked at.

- Assign `chart-1` … `chart-8` **in order**, one per series, and never cycle. A ninth
  category folds into `chart-other` as an "Overig" bucket.
- Colour follows the entity, not its rank. Changing a filter must not repaint the
  series that survive it.
- A single-series chart uses `chart-1` and no legend — the title names the series.
- Two or more series always get a legend; four or fewer also get direct labels, so
  identity never rests on colour.
- Magnitude uses the `chart-seq-*` ramp, one hue, light to dark. Polarity — a cash
  flow that crosses zero — uses `positive` and `negative` around a `chart-baseline`
  zero line.
- Never two y-axes. Two measures of different scale are two charts.
- Gridlines are `chart-grid` and recessive; axis text is `chart-axis`; values, labels
  and legend text stay in `ink-*` and never take the series colour.
- Bars are separated by a 2px `surface-base` gap, including stacked segments, and
  carry `radius-xs` on the data end only.
- Every chart ships a hover tooltip and a table view behind "Toon als tabel".

`chart-1`…`chart-8` and the `chart-seq-*` ramp were chosen against the lightness,
chroma, CVD-separation, normal-vision and contrast checks in both themes, in this
slot order. Re-ordering the slots or substituting a hue invalidates that — re-run the
checks if you change them.

## Iconography

Icons are 20px (`size-icon-md`), 1.5px stroke, round caps and joins, drawn on a 24px
grid and scaled — 16px (`size-icon-sm`) inside chips and dense cells, 24px
(`size-icon-lg`) in navigation. They are line icons, never filled, with one exception:
the active `BottomNav` item.

Use the `Icon` component from the bundle, which renders each glyph with
`currentColor` so it inherits the text colour around it. The same 30 glyphs are also
in the **Icons** asset group as standalone SVGs for design files and email; those
files carry a literal `#1b1815` ink (`ink-primary`, Light) because an `<img>` cannot
inherit colour — recolour them at use, or use the component.

An icon never appears alone as the only label for a destructive or irreversible
action. `IconButton` always carries an accessible name.

**The `title` attribute is for names, never for content.** `IconButton` sets it
alongside `aria-label`, where it merely repeats a name the screen reader already
has, and a person who never sees it loses nothing. Explanatory text is different:
`title` has no visible affordance so nobody knows it is there, waits about a
second and a half, does not exist on touch at all, and is painted by the browser
in OS chrome that ignores the theme. None of that is fixable. Anything a person
needs to read goes in an `Explain` — the small `(i)` that `StatTile`, `Field` and
`Section` all take as a prop.

## Consuming this system

The bundle is a classic script that defines `window.BudgetTracker`. Load, in order:
`tokens.css`, `components/bundle.css`, then `components/bundle.js`. Set
`data-theme="light"` or `"dark"` and `data-density="comfortable"` or `"compact"` on
`<html>` or any container.

In a Vite + React + TypeScript app, `components/index.d.ts` is the type surface;
point your app at it and import the components as named exports of the global.

With **Tailwind v4**, bring the tokens in as theme variables so utilities generate
from them — `@theme inline` because the values are already CSS custom properties:

```css
@import "tailwindcss";
@import "./tokens.css";

@theme inline {
  --color-surface-base: var(--surface-base);
  --color-surface-raised: var(--surface-raised);
  --color-ink-primary: var(--ink-primary);
  --color-accent: var(--accent);
  --color-positive: var(--positive);
  --color-negative: var(--negative);
  /* …one line per token you want a utility for */

  --radius-sm: var(--radius-sm);
  --radius-md: var(--radius-md);
  --spacing-3: var(--space-3);
  --spacing-4: var(--space-4);
  --spacing-6: var(--space-6);        /* the section rhythm */
  --font-sans: var(--font-sans);
  --font-mono: var(--font-mono);

  --ease-out: var(--ease-out);
  --ease-in: var(--ease-in);
}
```

That gives you `bg-surface-raised`, `text-ink-primary`, `border-border-strong` and so
on, all theme-aware, because the underlying custom property re-resolves under
`[data-theme]`. Do not copy hex values into a Tailwind config — a hard-coded colour
cannot follow the theme.

### Which file owns which tokens

`tokens.css` is the **full** realisation of `tokens.json`: every one of the 126
tokens is emitted there as a custom property, under `:root` and per `[data-theme]`.
It is generated — by the design-system page, and by `tools/check-system.mjs`,
which exports the same `compileTokens()` the page uses. Never edit it by hand and
never re-declare its variables in your app.

`bundle.css` deliberately consumes only the subset the components need. Around
two dozen tokens are referenced by nothing in it, and that is correct: `space-6`
is the section rhythm, `bp-sm`…`bp-xl` are for your media queries,
`size-content-max` is your page shell, `chart-seq-*` and `way-*` are for charts
and signposting you build. They are **application-layout tokens**, available from
`tokens.css` the moment it is loaded. If you find yourself writing
`--space-6: 24px` anywhere, `tokens.css` is not loaded.

### Checking your work

`node tools/check-system.mjs` renders every component preview in both themes and
asserts three things that are otherwise silent:

- every `bt-*` class in the DOM resolves to a real rule in `bundle.css`
- every `var(--…)` in `bundle.css` resolves to a declared property
- no preview throws, and no card renders blank

The first is the one that matters. A component that writes a class the stylesheet
does not define renders with no styling at all — a badge with no colour, a
selected row that looks unselected — and nothing in a screenshot review or a type
check catches it. This tool found three such bugs in the system's own components.
Run it in CI.

Two rules for consumers:

- **Never hard-code a colour, size, radius or duration.** If a value you need is
  not a token, the answer is a new token, not a literal.
- **Never restyle a component from the outside.** Extend it in the bundle so both
  densities and both themes stay covered.
