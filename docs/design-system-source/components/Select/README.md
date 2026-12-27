A single choice from a list too long for `SegmentedControl` — categories, accounts,
periods, rules.

It is a real `<select>` with the system's chrome on top: `--control-h` tall,
`surface-raised`, `border-strong`, and a `chevron-down` glyph in `ink-muted` on the
trailing edge. Keeping the native element means the mobile wheel picker, keyboard
type-ahead and form autofill all keep working, which a custom listbox gives up.

## You provide

`options` as strings or `{value, label, disabled}` objects, `label`, and `help` or
`error`. `placeholder` renders a leading empty option — use it only when no choice is
a legitimate state; a field with a sensible default should just have that default
selected.

## Do

- Order options the way a person thinks about them — most-used first for categories,
  chronological for periods — not alphabetically by accident.
- Group long lists with `optgroup` by passing it through as children if you need to.

## When it stops being the answer

A native select is the right control for a **short, stable** list. Past about a
dozen options it stops being usable — the popup outgrows the screen, and its
type-ahead only matches from the start of a label, so "Zorgverzekering" cannot be
found by typing "verzek". The full ladder:

- up to 4 short options on one line → `SegmentedControl`
- 2–5 options that need a line of explanation each → `RadioGroup`
- 5 to about 12 → `Select`
- more than 12, **or any list that grows with the person's data** → `Combobox`

Categories, payees and rules grow. Make those a `Combobox` from the start, even
at six options, so the control does not change under the person at option
thirteen.

## Don't

- Don't use it for two or three options that fit on one line; that is
  `SegmentedControl`.
- Don't use it for multi-select. Filters that combine are `CategoryChip` pills.
- Don't put the current value only in the placeholder. A placeholder means "nothing
  chosen yet".
