A small pill naming a category, with its colour as a dot — and, with `onClick` and
`pressed`, the filter control built from the same shape.

24px tall, `radius-pill`, `surface-sunken` with a `border-subtle` outline. Pressed
pills switch to `accent-subtle` / `accent-border` / `accent-strong`, so an active
filter reads as interaction rather than as a category colour — the dot keeps carrying
the category.

## You provide

`label`, and `color` as a token reference. A category's colour is usually its chart
slot (`var(--chart-3)`), so the same category is the same colour in the list and in
the breakdown — that consistency is the whole point of the dot. Pass `icon` instead of
`color` for a property rather than a category: recurring, split, uncategorised.

For a filter, add `onClick` and `pressed`; the component then renders a `button` with
`aria-pressed` so the state is announced.

## Do

- Keep one colour per category for the life of the app, assigned in chart-slot order
  as categories are created. Colour follows the entity, never its current rank.
- Fold categories past slot 8 into "Overig" with `chart-other`.
- Let filter pills wrap onto a second line on mobile rather than scrolling
  horizontally; a hidden filter is a filter people forget is on.

## Don't

- Don't use a chip to show a state — over budget, failed import. That is `Badge`,
  which carries an icon and a word.
- Don't put a chip in the amount column of a row; the trailing edge belongs to the
  figure.
- Don't rely on the dot alone anywhere the label is truncated away.
