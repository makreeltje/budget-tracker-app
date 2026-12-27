A heading, an optional caption, optional actions, and content. **No box.**

This is the layout principle the system runs on, and it was previously only
implicit — which meant every instinct, and every other design system, said "put it
in a card" and was wrong.

**There is no generic Card in this system, on purpose.** A card is a border, a
radius, a shadow and 16px of padding applied to a group of things because they are
related. In a dense financial app that is four pieces of visual weight spent on
saying "these belong together", which a heading and a gap already say. Six cards
on a screen make six boxes competing with the tables and meters inside them, and
the figures — the thing the app exists to show — end up as the quietest elements
on the page.

So a screen is a **stack of sections**: `Sections` at `space-6` between them, each
section a `heading` (16px/600), an optional `caption` in `ink-muted`, and its
content at `space-3`. Nothing has a border unless the border is doing work.

The three cases where a box *is* doing work, and is therefore allowed:

- **`ListFrame`** — a stack of rows needs a frame to clip its last hairline and to
  say where the list starts and stops.
- **`StatTile`, `BudgetCard`, `AccountCard`** — these tile in a grid, so each one
  needs an edge to be a separate object.
- **`Modal`, `Sheet`, `Menu`** — these float above the page, and the border plus
  shadow is what says so.

Everything else is a section. If you are reaching for a border and it is not one
of those three, the answer is a heading and `space-6`.

## You provide

`title`, the content as children, and optionally `caption` (a period, a scope, a
count), `actions` (a period switch, a "see all" link), and `explain` for an
`Explain` beside the title. Wrap several in `Sections` for the `space-6` rhythm;
that component is a flex column and nothing else.

The section is a real `<section>` with `aria-labelledby` pointing at its heading,
so the page has a navigable outline.

## Do

- One `display-lg` page title, then sections with `heading` titles. Two levels is
  enough for every screen in this app.
- Put the scope in the caption: "1 t/m 22 september", "8 rekeningen".
- Put per-section controls in `actions`, not floating above the content.

## Don't

- Don't wrap a section in a border to group it. The heading is the grouping.
- Don't nest sections. If content needs its own headings, it is `Tabs` or another
  screen.
- Don't build a generic Card. If one appears, it will be used for everything and
  the density goes with it.
