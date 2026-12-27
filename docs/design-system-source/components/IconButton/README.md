A square button carrying a glyph instead of a label, for toolbar and row-level actions
where a worded button would crowd the layout.

Its side is `--control-h`, which makes it a 44px touch target at comfortable density
automatically. Plain by default (transparent, `ink-secondary`), `bordered` when it
needs to read as a control on its own rather than as part of a bar.

## You provide

`icon` and `label`. `label` is required and becomes both `aria-label` and the
native `title` — an unnamed icon button is unusable with a screen reader and
guessable at best with a mouse.

**`title` here is a redundant name, not content.** It repeats what `aria-label`
already says, so a person who never sees it loses nothing. That is the only use
of `title` the system allows. For anything a person actually needs to read —
what a figure means, how a setting behaves — use `Explain`: `title` has no
visible affordance, waits about a second and a half, does not exist on touch, and
is drawn by the browser in OS chrome that ignores the theme.

## Do

- Use it for reversible, self-evident actions: search, filter, refresh, close, expand.
- Keep it to the top bar, a table header, a card corner or a row's trailing edge.

## Don't

- Don't use it for delete, disconnect or anything else you cannot undo — those get a
  worded `Button` with `variant="danger"`.
- Don't shrink it below `size-tap-min` on a touch surface. Let density do the sizing;
  if the glyph must look smaller, pass `size` and leave the button alone.
