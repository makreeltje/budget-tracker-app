The desktop transaction view: a real table with sticky headers, sortable columns and
right-aligned money.

Row height is `--row-h`, so the table is genuinely dense at compact density and
becomes touch-safe at comfortable without a second layout. Headers sit on
`surface-sunken` at `z-sticky`; the body scrolls horizontally inside its own wrapper
rather than stretching the page, which is why the table is the one thing allowed past
`size-content-max`.

## You provide

`columns` and `rows`. Each column takes `key`, `header`, and optionally `numeric`
(right-aligns and applies tabular numerals — **every money column sets this**),
`width`, `sortable`, and `render` for a cell that is a component rather than a string.
Sorting is yours: the component reports `onSort(key)` and draws the indicator from the
`sort` prop, it does not reorder the data.

`caption` is required in practice — it is the table's accessible name, rendered
visually hidden.

`stickyFirst` pins the first column while the rest scrolls. A budget table is a
year of months across and categories down: it is wider than the screen by design,
and once the row label scrolls away there is nothing left saying which row you are
reading. Turn it on for any table that scrolls horizontally.

`footer` takes an array of row objects rendered through the same columns into a
real `<tfoot>`, stuck to the bottom of the scroll area. Column totals belong to
the table rather than to its data, so they do not sort, they do not scroll away,
and they are not one more row that a person has to know is special.

## Do

- Render amounts with `Amount` inside a `numeric` column, and running balances with
  `tone="muted"` so the movement reads louder than the position.
- Put the category in a `CategoryChip` so its colour matches the charts.
- Below `bp-lg`, drop the category and account columns; below `bp-md`, switch to
  `TransactionRow` entirely.

## Don't

- Don't left-align money, and don't mix `sign` modes down a column.
- Don't make every column sortable. Date, counterparty and amount are what people sort
  by.
- Don't paginate a transaction list if you can help it — people scan by date, and page
  boundaries cut days in half.
