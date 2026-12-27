A setting that takes effect the moment it is flipped — sync on, notifications on,
a rule active.

40×24px, `radius-pill`, `surface-sunken` with a `border-strong` knob when off,
`accent` with an `on-accent` knob when on. It carries `role="switch"`, so assistive
technology announces on/off rather than checked/unchecked.

## You provide

`checked` and `onChange`. Either `label` (rendered beside the control) or an
`aria-label` when the visible text lives in a settings row beside it — which is the
usual layout: description on the left, switch on the right.

## Do

- Use it only where there is no Save button. If the change needs confirming, use
  `Checkbox` in a form.
- Keep the label a noun phrase for the thing being switched on, and put the detail in
  a `caption` line underneath.

## Don't

- Don't use a switch inside a `Sheet` that has a footer with "Opslaan" — the two
  disagree about when the change happened.
- Don't label it "Aan/Uit". The label names the setting; the control shows the state.
