Vertical bars for a measure over time: spending per month, per category as a stack, or
cash flow crossing zero.

Three modes. A **single series** takes `chart-1` for every bar and no legend, because
the title already names it — colouring nominal bars by their value would spend the
identity channel on something bar length already shows. A **stack** takes one slot per
series in fixed order, with a 2px gap between segments and `radius-xs` on the topmost
one only, so the data end is rounded and the joins are not. **Polarity**
(`tone="polarity"`) paints by sign, `positive` above and `negative` below a
`chart-baseline` zero line.

Gridlines are `chart-grid` behind the bars; ticks and category labels are
`chart-axis`, formatted without cents. Every bar has a hover tooltip on
`surface-inverse` giving the label and the exact amount.

## You provide

`data` as `[{label, value}]` or `[{label, segments: [{key, value, slot}]}]`. Slots are
yours to assign and must stay stable per category for the life of the app — colour
follows the entity, never its rank, so a filter that removes a series must not repaint
the rest. `ariaLabel` describes the chart. `legend` is **required** for two or more
series; pass a `ChartLegend`.

## Do

- Fold categories past slot 8 into an "Overig" segment on `chart-other`.
- Offer the same numbers as a `DataTable` behind "Toon als tabel". A chart is never the
  only way to read the data.
- Keep the y axis starting at zero.

## Don't

- Don't add a second y axis. Two measures of different scale are two charts, or one
  indexed to a common base.
- Don't label every bar. The axis and the tooltip carry the values; direct labels are
  for the two or three bars that make the point.
- Don't use the `chart-*` slots for anything that is not a series, and don't use
  `positive`/`negative` for series identity — those mean good and bad.
