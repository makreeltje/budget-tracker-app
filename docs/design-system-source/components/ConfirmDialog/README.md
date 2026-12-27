A confirmation you can `await`, so confirming something reads like a normal branch
instead of a state machine.

Without this, every consumer reaches for `window.confirm()` — which is
synchronous, unstyleable, ignores the theme completely, says "OK" and "Cancel" in
the browser's language rather than the app's, and on some platforms offers to
suppress further dialogs from the site. It is the one piece of native UI the
system cannot live with.

`useConfirm()` returns `{confirm, dialog, pending}`. Render `dialog` anywhere in
the tree; call `confirm(opts)` and await the boolean. It is built on `Modal`, so
it traps focus and restores it, and the destructive variant carries an `alert`
mark and a `danger` confirm button.

## You provide

`title` as a question, `body` (or children) as the consequence, `confirmLabel`
as the **verb**, and `tone: "danger"` when the action destroys something.
`cancelLabel` defaults to "Annuleren".

```js
const ok = await confirm({
  title: "Rekening ontkoppelen?",
  tone: "danger",
  confirmLabel: "Ontkoppelen",
  body: "De 1.284 transacties blijven bewaard."
});
```

## Do

- Label the confirm button with the verb — "Ontkoppelen", "Verwijderen",
  "Archiveren". A button that says "OK" makes people re-read the title to work out
  what OK means.
- Say what survives as well as what goes. "De transacties blijven bewaard" is
  often the sentence that makes the decision easy.
- Reach for an undo `Toast` first. Confirmation is the fallback for actions that
  genuinely cannot be reversed.

## Don't

- Don't confirm reversible actions. A dialog on every delete trains people to
  dismiss dialogs.
- Don't use `window.confirm`, `alert` or `prompt` anywhere in the app.
- Don't put a form in one. Two or more decisions is a `Modal` or a `Sheet`.
