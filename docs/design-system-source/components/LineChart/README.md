A continuous series over time — balance per account, net worth, a running total.
The chart kit had bars, a ring and a sparkline, and nothing for this.

Two options carry the weight, and both exist because a balance is not a
measurement.

**`curve="stepAfter"`.** A balance is a step function: it changes on the day of a
transaction and is flat until the next one. Drawing it as a sloped line implies
money moved on every day in between, which is false, and on a monthly series it
puts the crossing of an axis on a day nothing happened. Use `stepAfter` for
balances and any other stock quantity. Use the default linear interpolation for
genuine flows — spend per month, income per month — where the value really is
sampled per period.

**`connectNulls`.** An account with no data in a month is a hole, and by default
it stays a hole: the line stops and restarts. Setting `connectNulls` draws
straight through, and that is only honest when missing means "unchanged" rather
than "unknown". A closed account and a failed import are both "unknown" — leave
the gap.

Same conventions as the rest of the kit: `chart-grid` behind, `chart-axis` for
ticks and labels, numbered slots in fixed order, a crosshair and a tooltip on
hover. The tooltip carries swatches, so it sits on `surface-raised` rather than
`surface-inverse` — a light swatch on a light inverse surface is unreadable in the
dark theme, and that is why `bt-tooltip--rows` exists.

## You provide

`labels` as the x axis, and `series` as `[{key, slot, values}]` where `values` is
one number — or `null` for a gap — per label. `curve`, `connectNulls`, `height`,
`ariaLabel`, and a `ChartLegend` for two or more series, which is required as it
is everywhere in the kit.

Slots are fixed per entity for the life of the app. Filtering to two accounts must
not repaint them.

## Do

- `stepAfter` for balances, linear for flows. Getting this wrong is the difference
  between a chart that is true and one that merely looks right.
- Leave gaps as gaps unless missing genuinely means unchanged.
- Keep the y axis at zero for a balance that can reach it, and let it float only
  for a series that never approaches zero — say so in the caption when you do.

## Don't

- Don't add a second y axis to put income and balance on one chart. Two charts.
- Don't smooth with a spline. A curve through monthly points invents values that
  were never measured.
- Don't use it for fewer than four points. Three points are a `StatTile` with a
  delta.
