The key that maps chart colours to names, and where a chart's figures live when the
marks cannot carry them.

A 10px `radius-xs` swatch per item in its slot colour, with the label in
`ink-secondary` and an optional value in `ink-primary` with tabular numerals. Text
never takes the series colour — the swatch carries identity, the ink stays readable.

A legend is present for **every chart with two or more series**, without exception. A
single-series chart has none: its title names the series.

## You provide

`items` as `[{label, slot, value}]`, in the same order as the chart's series. `slot`
must match what the chart used. `vertical` stacks the items — the layout for a legend
beside a `DonutChart`; horizontal is the layout for one beneath a `BarChart`.
`DonutChart` builds its own legend from its data, so you rarely pass one there.

## Do

- Put the figures in the legend whenever the chart's marks cannot be labelled directly
  — a ring, or a stack with thin segments.
- Keep the order identical to the chart. A legend sorted differently from the marks is
  worse than none.

## Don't

- Don't make legend items the filter control. Filtering is `CategoryChip` pills above
  the chart, so the legend stays a key.
- Don't colour the label text to match the swatch; it drops below the contrast floor
  for the lighter slots.
