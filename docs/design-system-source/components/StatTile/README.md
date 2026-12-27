A labelled headline figure, optionally with a period-over-period change and a
sparkline.

The label is `overline` in `ink-muted`, the figure is `Amount` at `lg` (or `hero`
for the one tile a screen leads with), and the foot line carries the change and a
caption in `caption`.

`deltaGoodWhen` is the prop that makes this component honest. Spending going *down* is
good; income going down is not. Pass `deltaGoodWhen="down"` on any cost tile and the
arrow keeps pointing down while the number turns `positive` — direction and judgement
are separate channels, so the tile never colours a 12% drop in spending red.

## You provide

`label`, `value`, and **`sign`, which is required**. Optionally `delta` as a
signed fraction (`-0.12`, not `-12`), `deltaGoodWhen`, `caption` naming the
comparison ("t.o.v. augustus" — a delta with no baseline is noise), `projection`
for an expected end-of-period figure on a second line, `explain` for an
`Explain` beside the label, `size`, and children for a `Sparkline`.

**Why `sign` is required.** A tile showing a net result can land either side of
zero, and the old default of `auto` meant a forgotten prop silently rendered a
loss as though it were a gain — the worst bug this system can produce, because
nothing about the output looks wrong. There is no safe default, so there is no
default: pass `"always"` for a net figure, `"none"` for a balance, a total or a
limit, and `"auto"` for a cost that is only ever negative. TypeScript will not
compile without it; at runtime it falls back to `auto` and warns, because showing
an unexpected minus is recoverable and hiding one is not.

## Do

- Put the comparison period in the caption, always.
- Use `projection` for the end-of-period estimate rather than inventing a second
  caption. It is the line that answers "am I going to make it", and it belongs
  under the delta, not beside it.
- Use `sign="always"` on a net figure that can go either way, and `sign="none"` on
  totals and balances.
- Keep a row of tiles to the same `size`, and to four at most on desktop, two on
  mobile.

## Don't

- Don't show a delta for a period that has not finished unless you say so — a
  month-to-date figure against a full month is a false comparison.
- Don't put a chart axis in a tile. If it needs axes it is a `BarChart`.
- Don't colour the figure itself by the delta; the arrow and the delta carry the change.
