A single choice from a long list, with a search field, keyboard navigation and a
no-results state.

**The threshold.** The system already says when a `SegmentedControl` becomes a
`Select` — past four options — and when `AccountCard` becomes a `DataTable` — past
six accounts. This is the rule it was missing:

- **up to 4 options** → `SegmentedControl`, if they fit on one line
- **5 to about 12** → `Select`. Native, so it keeps the mobile wheel picker,
  type-ahead and form autofill, and those are worth more than a search field.
- **more than about 12, or any list that grows with the person's data** →
  `Combobox`

Categories, payees and rules all grow. They are comboboxes from day one, even when
the person only has six categories, because the control should not change under
them at option thirteen.

The search matches **anywhere in the label**, which is the substantive difference
from a native select: its type-ahead only matches from the start, so
"Zorgverzekering" is unreachable by typing "verzek". The panel is portalled and
fixed, so a combobox in a table cell or a `Sheet` is not clipped.

## You provide

`options` as `[{value, label, hint, color, disabled}]`, `value`, `onChange`, and a
`Field` around it for the label. `color` draws the category dot, so a category
reads the same here as in a `CategoryChip` and in the charts. `emptyLabel`
defaults to "Geen resultaten".

The trigger is a button, so pass `f.id` and `f.describedBy` from `Field` through
to it.

## Do

- Order options the way people think, not alphabetically — most-used categories
  first, then the long tail.
- Use `hint` for the number of transactions in a category, or a budget's limit.
  It is right-aligned and tabular.
- Keep the same `value` type as your data. The combobox does not coerce.

## Don't

- Don't use it for four options. A search field over four items is a joke at the
  person's expense.
- Don't use it for multi-select. Filters that combine are `CategoryChip` pills
  with `pressed`.
- Don't put it in a `Menu`. A menu carries actions, not values.
