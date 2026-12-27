The money input: an unsigned figure in tabular numerals, right-aligned behind a
currency symbol, with the direction as a separate control.

Splitting the sign out of the text is the point. A person typing `38,45` should not
have to know whether this screen wants `-38,45`; they pick "Uit" or "In" and the app
composes the signed value. That also means a typed minus can never silently flip an
income row into an expense.

The field uses the `amount` style (`tabular-nums`, 500 weight) and
`text-align: right`, so a column of these lines up on the decimal comma.
`inputMode="decimal"` gets the numeric keypad on mobile without blocking the comma.

## You provide

`value` (a string, as typed — keep the raw text in state so a half-typed "12," is not
destroyed), `onChange`, and, when both directions are possible, `direction` and
`onDirectionChange`. Omit `direction` on a screen where only one sign makes sense,
such as a budget limit. Compose the signed number yourself at submit time.

## Where it fits, and where it does not

This is the **form** amount field: a sheet, a dialog, a settings screen. It is
deliberately wide — the direction switch and the currency affix both take room —
and it does not belong in a grid cell, where that chrome would push the figure out
of alignment with the column above it.

For editing amounts **inside a table** — a budget grid of categories down and
months across — use `variant="cell"`: no border, no affix, no direction switch,
`--row-h` tall, right-aligned and tabular so it lines up with the `Amount`
values around it. It shows its border only on focus. Pass `label` for the
accessible name, since a grid cell has no visible label of its own.

## Do

- Parse on submit, not on every keystroke.
- Accept both `,` and `.` as the decimal separator and both as thousands separators
  when parsing; display always follows the Dutch convention.
- Show the composed, signed result nearby when the direction control is present, so
  the person can confirm it before saving.

## Don't

- Don't render the sign inside the input.
- Don't store the value as a string or as cents-in-a-float. Parse to a number in major
  units once, at the boundary.
- Don't use `type="number"`; it fights the comma and the thousands separator.
