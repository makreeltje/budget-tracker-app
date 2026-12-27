One transaction as a tappable row: a category mark, the counterparty, a meta line, and
the amount on the trailing edge.

Row height is `--row-h` — 60px comfortable, 40px compact — and at compact density the
meta line and the smaller mark drop out, so the same component becomes a one-line
desktop row without a second implementation. The title truncates with an ellipsis; the
amount never does.

It renders a `button`, because tapping a transaction opens it. Selected rows take
`surface-selected`; hover takes `surface-hover` and is pointer-only.

## You provide

`title` (the counterparty as the bank gives it), `meta` (date · account · category,
separated by middots), `amount` as a signed number, and `icon`. Optionally `balance`
for a running balance under the amount, `badge` for a state such as
"Ongecategoriseerd", `selected`, and an `onClick`.

Pass `sign="always"` in any list that can hold both income and spending — which is
most of them.

## Do

- Group rows under `DayDivider` and give the divider the day's signed total.
- Keep `meta` to three facts. A fourth one is what the detail sheet is for.
- Put a state `badge` before the amount, never after it.

## Don't

- Don't use this inside a `DataTable`. Above `bp-lg` a list of rows becomes a real
  table with sortable columns — the same data, a different component.
- Don't colour the whole row by sign; only the amount takes `positive`/`negative`.
- Don't hide the amount behind a swipe. Swipe actions may reveal edit and delete, but
  the figure is always visible.
