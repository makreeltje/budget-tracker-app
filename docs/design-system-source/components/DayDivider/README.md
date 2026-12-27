The date header that groups a transaction list, with the day's net movement on the
trailing edge.

Set in `overline` — 11px, 600, wide tracking, uppercased by the stylesheet rather than
by the string you pass — on `surface-sunken`, and `position: sticky` at `z-sticky` so
the date a person is scrolling through stays visible.

## You provide

`label`: "Vandaag", "Gisteren", or `d MMM` for anything older. Pass it in sentence
case; the uppercase is presentational. Optionally `total`, the day's net, which renders
with `sign="always"` in muted ink — a signed day total is how a person spots the day
they got paid without reading every row.

## Do

- Use relative labels for today and yesterday only. "3 dagen geleden" makes people
  count.
- Omit `total` on a filtered list where a partial sum would mislead.

## Don't

- Don't put a month divider and a day divider in the same list. Pick the grain the
  screen is about.
- Don't use it as a section header for anything that is not a date; card and list
  section headings are `heading`.
