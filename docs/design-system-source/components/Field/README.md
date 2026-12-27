The label, helper text and error line that `TextField`, `Select` and
`AmountInput` already have, for a control the system does not own — a combobox, a
date picker, a colour swatch row, anything bespoke.

**Children are a function, and that is deliberate.** The obvious API is to clone
the child and attach `id` and `aria-describedby` to it. That silently does nothing
whenever the child is a wrapper rather than the input itself — which is most of
the time, because real controls are a `<span>` around an `<input>`, or a button
that opens a panel. The attributes land on the wrapper, the browser ignores them,
and nothing warns you: a page can ship with four fields where none of the helper
text is announced, and look completely correct.

So the field hands you the ids and you put them where they belong, because only
you know where the focusable element is:

```jsx
<Field label="Startdatum" help="…">
  {(f) => <DatePicker id={f.id} aria-describedby={f.describedBy} />}
</Field>
```

The callback gets `{id, describedBy, invalid}`, plus `aria-describedby` under its
own name so it can be spread.

## You provide

`label`, and either `help` or `error` — `error` replaces `help` rather than
stacking under it, and switches the message to `negative` with an `alert` icon.
`explain` takes an `Explain` and places it beside the label. The function child
gets the ids; a plain element child still works for a simple case, but then the
wiring is yours.

## Do

- Put `f.id` on the element that takes focus, and `f.describedBy` on the same one.
- Use `error` for the message and let it drive the control's invalid styling —
  pass `f.invalid` down rather than tracking it twice.
- Reach for `TextField`, `Select` or `AmountInput` first. They are this component
  with the wiring already done.

## Don't

- Don't use a plain element child and assume the aria wiring happened. It did not.
- Don't put two controls in one field unless they are one value — a date range is
  one, a date and a category are two.
- Don't write the label as a question or end it with a colon.
