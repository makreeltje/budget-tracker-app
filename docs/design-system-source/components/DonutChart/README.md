A period's spending split across categories, as a ring with the total in the middle and
a legend that carries the figures.

The ring is `chart-track` underneath, so a partial total still reads as a whole; arcs
take `chart-1`…`chart-8` in slot order with a hairline gap between them. The centre
holds an `overline` label and the total without cents. Every arc has a hover tooltip
with the category, the amount and its share.

The legend is not optional and not decorative: it is where the amounts live. A ring
shows proportion; it cannot show values, and reading an arc's angle is harder than
reading a number.

## You provide

`data` as `[{label, value, slot}]`, sorted largest first, with each category's slot
fixed for the life of the app. `centerLabel` and `centerValue` for the total.
`ariaLabel` describes the chart. The legend is rendered for you from `data`.

## Do

- Keep it to five or six arcs. Past that, fold the tail into "Overig" on
  `chart-other` — a ring of twelve slivers is a colour-matching exercise.
- Pair it with a `BarChart` over time. A ring answers "on what", a bar answers
  "and is that normal".

## Don't

- Don't use it for a measure that is not a part of a whole. A ring of monthly totals is
  meaningless.
- Don't explode, tilt or animate the arcs.
- Don't rely on hover for the values on mobile. The legend figures are the mobile
  answer.
