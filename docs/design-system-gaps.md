# Prompt for Claude Design System — Budget Tracker gaps

> Paste everything below the line into Claude Design System.

---

I have a design system export for a personal finance app called **Budget Tracker**
(31 components, `bundle.js` / `bundle.css` / `tokens.json` / per-component `README.md`).
Over the past weeks I rebuilt all 13 pages of the real app on top of it — React 19,
TypeScript, Tailwind v4, CSS-variable theming with light/dark/system.

The rebuild is done, and it surfaced a clear picture of where the system runs out.
I want you to extend the system. Below is what the app had to hand-build, what I
think is wrong with some shipped components, and what is missing from the token
layer. Everything here is measured against the real export, not guessed.

Please work through it in three parts, and for each new component ship the same
things the existing ones have: implementation in the bundle, the matching CSS, a
`README.md` with the "You provide / Do / Don't" structure, and a `preview.html`.
Keep the existing naming conventions (`bt-` prefix, BEM-ish modifiers) and the
existing token vocabulary.

## Part 1 — Components the system anticipates but does not ship

This is the strongest category, because **the system's own tokens and READMEs already
name these components**. `tokens.json` defines the z-index and radius for things that
have no implementation:

- `z-overlay: 40` — *"Sheets, modals, **menus and date pickers**"*
- `z-toast: 50` — *"**Toasts and tooltips**, above everything else"*
- `z-scrim: 30` — *"The backdrop behind a sheet **or modal**"*
- `radius-md` — *"Cards, banners, **menus, tooltips** — the default for a raised surface"*
- `radius-lg` — *"**Modals**, and the top corners of a mobile bottom sheet"*

And the READMEs point at components that aren't there:

- `TopBar/README.md`: *"Keep to three actions. The fourth goes in an **overflow menu**."*
- `Banner/README.md`: *"Don't use a banner for a transient confirmation — that is a **toast**."*
- `Sheet/README.md`: *"Don't use it for a transient message. That is a Banner in the content or a **toast**."*

So please add:

1. **`Menu` / `OverflowMenu`** — a trigger plus a list of occasional actions, keyboard
   navigable, portalled so it cannot be clipped by an overflow container, and flipping
   above the trigger when there is no room below. My version exists to keep a page
   header at one fixed small width however many occasional actions a page grows.
   Include a destructive item variant.

2. **`Toast`** — transient confirmation, the thing two READMEs already send people to.
   Mine has a per-tone colour and icon, a countdown bar that pauses on hover, a stack
   limit, and an optional action ("Undo"). The undo case matters: it is how the app
   makes a bulk destructive operation safe. Please say in the README how a toast with
   an action relates to `Banner` (persistent) and `Sheet` (blocking).

3. **`Tooltip` / `Explain` popover** — and this one has a conflict to resolve.
   `IconButton/README.md` currently tells people to use the native `title` attribute.
   I rejected `title` for the app's explanatory text for four reasons: it has no
   visible affordance, it waits ~1.5s, it does not exist on touch, and it ignores the
   theme. So I built an `Explain`: a small `(i)` trigger that reads the same next to a
   figure, a form label or a table heading, with a panel fixed to the viewport so a
   tooltip on the rightmost tile cannot run off the screen edge. Please either ship
   this and update the `IconButton` guidance, or tell me why `title` is the right call
   and what to do about touch.

4. **`Modal`** — distinct from `Sheet`. `radius-lg` already names it. `Sheet` is the
   right pattern for editing one record; a modal is what I needed for a blocking
   confirmation and for an impact preview shown before a destructive bulk action.
   Which brings me to:

5. **`ConfirmDialog`** — a promise-returning confirmation with a configurable confirm
   label and a destructive variant. Every app has these; leaving it out means every
   consumer reaches for `window.confirm()`, which ignores the theme entirely.

6. **`DatePicker`** — `z-overlay` already names it. I replaced `<input type="date">`
   because it renders wildly differently per browser, does not follow the app's
   light/dark theme, and shows the date in whatever order the OS locale picked instead
   of the `dd-mm-yyyy` this app uses everywhere. Value and onChange as plain
   `"YYYY-MM-DD"` strings. A range variant would be welcome — the app filters
   transactions by a from/to pair and currently uses two independent pickers.

## Part 2 — Components missing for reasons the system doesn't yet cover

7. **`Combobox` / searchable `Select`** — the shipped `Select` is a native `<select>`,
   and its README says *"Don't use it for multi-select"* and *"Group long lists with
   `optgroup`"*. But this app has ~40 categories and a category picker in four places.
   A native select with 40 options is not usable, and type-ahead only matches the
   start of a label. I built a portalled combobox with a search field, keyboard
   navigation and a "Geen resultaten" state. The system should either ship this or
   state the threshold at which a `Select` stops being the answer — the way it already
   does for `SegmentedControl` → `Select`, and for `AccountCard` → `DataTable` at six
   accounts. That threshold guidance is one of the best things about this system and
   it is missing exactly here.

8. **`Radio` / `RadioGroup`** — the system ships `Checkbox`, `Switch` and
   `SegmentedControl` but no radio. `SegmentedControl` is built *as* a `radiogroup`,
   so the semantics exist; what's missing is the vertical, labelled, one-of-many form
   control for options that do not fit on one line.

9. **`LineChart`** — the chart kit has `BarChart`, `DonutChart` and `Sparkline`, but
   nothing for a continuous series over time. I needed one for balance-over-time per
   account, which means it must handle `connectNulls` (an account with no data in a
   month) and a `stepAfter` interpolation (a balance is a step function, not a slope —
   drawing it as a slope implies movement on days nothing happened). Same conventions
   as the rest of the kit: `chart-grid`, `chart-axis`, numbered slots, tooltip on
   `surface-inverse`.

10. **`BarChart` grouped mode** — the kit covers single, stacked and polarity. I needed
    two bars side by side per period (income vs expenses per month), which is probably
    the single most common chart in any budgeting app. I extended it locally; it
    belongs in the system.

11. **`Field`** — the CSS already has `bt-field`, `bt-field__label`, `bt-field__help`,
    `bt-field__error`, `bt-field__wrap` and `bt-field__affix`, but the only component
    that uses them is `TextField`. There is no standalone `Field` for wrapping a
    control the system doesn't own — a combobox, a date picker, a colour input. Please
    export one. **Watch the `aria-describedby` wiring**: my first version cloned its
    child to attach the id, which silently did nothing when the child was a wrapper
    rather than the input itself — 0 of 4 fields on one page actually had it. A
    function-as-children API (`{(id) => <Input aria-describedby={id} />}`) fixed it.

12. **`FileDropzone`** — the import screen takes bank exports by drag-and-drop. No
    equivalent in the system, so it is entirely bespoke. Drag-over state, keyboard
    accessible trigger, a file list with per-file removal.

13. **A "load more" / pagination pattern** — the transaction list is infinite-scroll
    with an explicit "Meer laden (250 van 4.812)" button. There is no guidance on how
    a long list ends.

14. **`Section`** — this one is a question rather than a request. The system has **no
    generic `Card`**: `bt-card` appears exactly once in the whole bundle, inside
    `BudgetCard`. It took me three rounds of rework to realise sections are meant to be
    a `stack(gap: space-2)` of a 16px heading plus caption plus content, separated by
    `space-6`, with no box. That is a genuinely good decision and it is the single
    most important thing the system taught me — but it is nowhere in the docs, and
    every instinct (and every other design system) says "put it in a card". Please
    either ship a `Section` component or write this up prominently as a layout
    principle. A `ListFrame` for the border-plus-radius-plus-overflow-hidden frame
    around a row stack would help too; I had to reverse-engineer it from the
    `TransactionRow` preview.

## Part 3 — Fixes and improvements to what already ships

These are bugs I hit in the real app. Each one cost me a debugging session because
nothing in the export catches them.

15. **`Sparkline` contradicts itself.** The README says *"120×32 by default, the size
    that fits inside a StatTile"* and the implementation sets `width={120}` — but it
    renders with `className="bt-chart"`, and that rule is `width: 100%`. A presentation
    attribute always loses to a class. So every sparkline stretches to its container:
    I measured the same series rendering at 240px, 286px, 324px and 414px across four
    viewports, which defeats the README's own rule that *"every sparkline in a list
    [has] the same width, so the shapes are comparable"*. Either give `bt-chart` a
    sparkline modifier, or set the size inline in the component.

16. **`SegmentedControl` selection was invisible.** The CSS keys the selected state on
    `aria-checked`, the component writes `aria-selected`. Selected and unselected
    rendered with identical background, colour and weight. This is the kind of drift
    that a screenshot review never catches — I only found it by reading computed styles
    in a real browser.

17. **`Badge` tone naming drift.** The component accepts `tone="brand"` and writes
    `bt-badge--brand`; the stylesheet only defines `bt-badge--accent`. The badge
    rendered with no colour at all.

18. **A general request from 15–17: ship a class-contract check.** Three separate
    silent failures where a component wrote a class the stylesheet does not define. I
    ended up writing a script that walks every rendered page, collects every `bt-*`
    class in the DOM, and asserts each one resolves to a real rule — it found all
    three and now guards 339 classes. Something like this belongs in the export.

19. **`DataTable` needs a sticky first column and a `tfoot`.** A budget table is a year
    of months across and categories down; it is wider than the screen by design, and
    the row label is the only thing telling you which row you are reading. Column
    totals belong to the table, not to its data. I extended the component locally for
    both; three of my pages needed the footer.

20. **`StatTile` needs a second line and an explanation slot.** The tile carries a
    figure and a delta, but an app like this routinely needs a projection line under
    the delta ("verwacht € 3.900,50") and an `(i)` next to the label. I initially
    invented my own `captionTone`/`note` props for this and it was wrong — the right
    answer was the existing `delta`/`deltaGoodWhen` channel — but the projection line
    genuinely has no home.

    Also: `Amount` inside a tile needs `sign="always"` on a net figure that can land
    either side of zero. Mine defaulted to `auto` and **silently hid a negative month
    result**. Consider making the sign contract harder to get wrong, or at least
    calling it out in the `StatTile` README rather than only in `Amount`'s.

21. **The chart tooltip is not styled for its own surface.** The tooltip sits on
    `surface-inverse`, but reusing `bt-legend__item` inside it brings
    `color: var(--ink-secondary)` along, which beats the inherited `ink-inverse`. I
    measured **1.75:1 contrast in light and 1.66:1 in dark** — the user reported it as
    unreadable before I found it. The legend swatches were worse, 1.02–2.53:1. Please
    ship tooltip-specific row and swatch classes.

22. **Focus rings are easy to lose.** I found 11 cells in one table with
    `focus:outline-none` plus an accent border — exactly what the system's own
    guidance forbids. A `:focus-visible` rule that is hard to override, or a documented
    `.bt-focusable`, would help.

23. **`AccountCard` and `AmountInput` ship but found no home.** After rebuilding all 13
    pages these two are still unused. `AccountCard` is aimed at the accounts screen,
    but the system's own threshold (*"past six accounts, this is a table"*) sends that
    screen to `DataTable` — I have eight accounts. The card is only right *below* the
    `bp-md` breakpoint, and the README doesn't say that. `AmountInput` is too wide for
    the budget grid's cells once you add a currency affix. Either adjust the guidance
    or adjust the components.

## Part 4 — The token layer

24. **25 of the 113 tokens in `tokens.json` are never emitted as CSS custom properties
    in `bundle.css`.** I had to re-declare all of them by hand:

    ```
    bp-sm bp-md bp-lg bp-xl
    chart-seq-1 … chart-seq-5
    focus-ring-offset
    on-info on-positive on-warning
    radius-none
    size-content-max size-icon-sm size-icon-md size-icon-lg
    space-0 space-0.5 space-5 space-6 space-10 space-16
    z-nav
    ```

    `space-6` is in that list, and it is *the* section rhythm the entire layout system
    depends on. Please make `bundle.css` the full realisation of `tokens.json`, or
    document which tokens are deliberately design-time only.

25. **There is no sequential colour ramp in CSS.** `chart-seq-1..5` exist in
    `tokens.json` but are not emitted and carry no guidance. `chart-1..8` are
    explicitly identity ("they belong to chart series and nothing else"), which is the
    right rule — but it leaves nothing for an ordered quantity (a heat scale, an
    age-of-data ramp). I needed one and had to invent it.

26. **`on-info`, `on-positive`, `on-warning` are missing from CSS** while `on-accent`
    and `on-negative` are present. So a filled status surface has no defined text
    colour for three of the five tones.

27. **There are no motion tokens at all** — no duration, no easing. Every transition in
    the bundle is a hard-coded literal, so the app's transitions and the system's drift
    apart immediately. There is exactly one `prefers-reduced-motion` block in the whole
    stylesheet. Please add a small motion scale and apply the reduced-motion guard
    systematically.

28. **A neutral wayfinding hue set.** The status colours are correctly reserved —
    red/green mean "over budget" and must not be borrowed. But the help/explainer
    screen needed four distinct hues purely as signposting, with no status meaning at
    all, and there was nothing to use. I invented four. A documented set of
    meaning-free accent hues would close this.

## What I'd like back

For each item: whether you agree it belongs in the system, and if so the component
plus its README and preview. Where you disagree, say so — several of my workarounds
may be wrong, and "you're holding it wrong" is a useful answer. I care more about the
guidance being unambiguous than about getting every component I asked for.

Priority order if you have to pick: the Part 1 items the tokens already name (Menu,
Toast, Tooltip, Modal, DatePicker), then the `Section`/no-Card layout principle
written up properly, then the Part 3 bugs, then the token layer.
