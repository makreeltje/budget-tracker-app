An independent on/off choice, and the select-all control at the head of a list.

18px box, `radius-xs`, `border-strong` when unchecked, filled with `accent` and a
`on-accent` tick when checked. The whole label is the hit area, which matters more
than the box size on touch — the row is at least `size-tap-min` tall in practice
because `bt-check` sits inside list rows sized by `--row-h`.

`indeterminate` is the state a header checkbox is in when some but not all children
are selected. It is set on the DOM node, not through `checked`, so pass the prop and
let the component wire it.

## You provide

`label`, `checked` and `onChange` — or leave it uncontrolled with `defaultChecked`.
`indeterminate` for a parent row. Every native input attribute passes through.

## Do

- Write labels as statements the checked state makes true: "Ook al gecategoriseerde
  transacties", not "Gecategoriseerd?".
- Use it for bulk selection in transaction lists and for settings that apply
  immediately.

## Don't

- Don't use a checkbox for a setting that takes effect instantly on a settings
  screen — that is `Switch`.
- Don't use two checkboxes for a binary choice; that is one checkbox, or a
  `SegmentedControl` if both sides need naming.
