A two-to-four-way exclusive choice shown all at once — the period switch above a chart,
the in/out direction on an amount, a list's view mode.

Built as a `radiogroup`: the selected item lifts onto `surface-raised` with
`shadow-sm` inside a `surface-sunken` track. Item height is `--control-h` minus the
track's 4px padding, so it shrinks with density like everything else.

## You provide

`options` (values, or `{value, label}` objects), the current `value`, an `onChange`,
and a `label` that names the group for screen readers. It is uncontrolled-hostile on
purpose: hold the value in your own state.

## Do

- Use it when every option fits on one line and the person benefits from seeing them
  all — periods, directions, two or three view modes.
- Keep labels to one word where you can. "Maand", not "Deze maand".

## Don't

- Don't go past four options; that is a `Select`.
- Don't use it for filters that can combine — those are `CategoryChip` pills with
  `pressed`.
- Don't use it as a tab bar. Tabs switch a panel of content and belong to `Tabs`;
  this switches a parameter.
