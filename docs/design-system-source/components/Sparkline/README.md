A tiny line showing the shape of a series, with a dot on the last value. No axes,
no gridlines, no labels.

2px stroke in the series colour, with the final point marked by a dot ringed in
`surface-raised` so it stays visible over a busy row. 120×32 by default, which
is the size that fits the trailing edge of a list row.

It carries `bt-chart--fixed` and sets its size inline, and both are load-bearing.
`.bt-chart` sets `width: 100%` for the charts that should fill their container,
and a class always beats a `width` presentation attribute — so without the
modifier every sparkline silently stretched to whatever column it landed in, and
the same series rendered at a different width on every breakpoint.

## `fill`, for a container that has a width of its own

A fixed 120px is right in a list row and wrong in a `StatTile`, where it leaves
the right of the tile empty at a wide viewport and overflows the tile at a narrow
one. `fill` measures the container and **redraws the path at that width**. It
does not stretch: the stroke stays 2px and the dot stays 3px at every size, which
scaling the svg would not give you.

The rule that every sparkline in a list has the same width still holds, because
tiles in one row share a width — `fill` makes them agree with the tile instead of
with each other by accident. Use it whenever the parent has a width; leave it off
in a row where the sparkline sits beside text.

## Geometry

The drawing is inset by 5px on the right, top and bottom, and 1px on the left.
The dot is r=3 with a 2px ring centred on its edge, so its outer edge sits 4px
from its centre; the extra pixel is slack, and deriving the inset from the two
constants keeps it right if the ring ever gets thicker. The left only has to clear
half the line stroke.

Without that inset the last point was drawn at exactly `x = width`, so half the
dot fell outside the viewBox at every size — and when the last value was the
series maximum or minimum, it was clipped top or bottom as well.

## You provide

`values` as a plain array of numbers, oldest first, and the `Amount` beside it.
Optionally `fill`, `slot`, `width` (ignored when `fill` is set), `height`, and
`ariaLabel`. The component scales to the series' own min and max, which is the
point: it shows shape, not magnitude.

## Do

- Use `fill` inside a `StatTile`, a card, or anything else with its own width.
- Keep every sparkline in a list the same width, whether that is a fixed 120 or a
  shared tile width.
- Use `slot: 1` unless the row already has a category colour to match.
- Put the current value on the trailing side, in `amount-sm`.

## Don't

- Don't use it where the person needs to read a value — that is a `BarChart`.
- Don't use `fill` in a flex row that sizes itself to its content; there is no
  width to measure and you will get the fallback.
- Don't put a sparkline of a different period next to one of this period. The
  shapes will be compared whether you like it or not.
- Don't add a baseline, axis or tooltip. If it needs those it is not a sparkline.
