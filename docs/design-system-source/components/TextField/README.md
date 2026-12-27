The single-line text input, with its label, helper text, error state and optional
start/end affixes.

The input is `--control-h` tall on `surface-raised` with a `border-strong` outline —
a control is never defined by `border-subtle` alone. Labels are `label` in
`ink-muted`; helper text is `caption`; the error line is `caption` in `negative` with
an `alert` icon, and it replaces the helper rather than stacking under it.

Passing `error` does three things at once: it swaps the text, borders in
`negative-border` over a `negative-subtle` fill, and sets `aria-invalid` plus
`aria-describedby`. Never style an invalid field by hand.

## You provide

`label`, and either `help` or `error`. `prefix`/`suffix` take a node — an `Icon`, a
unit, a counter — and are decorative (`pointer-events: none`), so never put a control
in one. `mono` switches to `--font-mono` for IBANs, references and filenames. Every
native input attribute passes through.

## Do

- Label every field. Placeholder text is not a label: it is `ink-placeholder`, which
  sits below the contrast floor by design and vanishes on first keystroke.
- Say what good input looks like in `help` *before* the person gets it wrong.
- Use `mono` for anything a person compares character by character.

## Don't

- Don't use it for money — that is `AmountInput`, which brings tabular numerals,
  right alignment and the sign switch.
- Don't put the currency symbol in a `prefix` and call it done; the alignment and
  numerals still matter.
- Don't dim a whole field group with opacity to show disabled state. Disable the
  inputs and let the component's own disabled tokens do it.
