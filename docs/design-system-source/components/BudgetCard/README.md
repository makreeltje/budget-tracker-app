One category's budget for the period: the category chip, what is left, and the meter
underneath.

The big figure is what **remains**, not what was spent — that is the number a person
makes decisions with. It turns `negative` once the budget is exceeded, and the meter
below carries the state word, so being over budget is said twice and coloured once.

Padding is tighter than the default `bt-card` (`space-3` / `space-4`) because these
tile in a grid: one column on mobile, two from `bp-lg`, three on a wide desktop.

## You provide

`category`, `color` (the category's chart slot, so it matches the breakdown chart),
`spent` and `limit`. Optionally `nearAt` to move the warning threshold for a budget
that runs close on purpose.

## Do

- Order the grid by how close each budget is to its limit, so the ones that need
  attention are first — but keep each category's colour fixed regardless of position.
- Make the card tappable to the category's transaction list, filtered.

## Don't

- Don't show the spent figure as the headline. "€ 267,60 over" beats "€ 182,40
  besteed" for every decision a person is about to make.
- Don't put a chart in the card. The meter is the chart.
- Don't hide the limit; `ProgressMeter` says "van € 450" for a reason.
