A trigger plus a short list of occasional actions, so a header stays one fixed
small width however many actions a screen grows.

`TopBar`'s guidance already assumed this component existed — "keep to three
actions, the fourth goes in an overflow menu" — and `z-overlay` already named it.
This is that menu.

Two things make it work where a hand-rolled dropdown usually does not. The panel
is **portalled to the document and positioned fixed**, so an ancestor with
`overflow: hidden` — a `ListFrame`, a scrolling table, a `Sheet` — cannot clip
it. And it **flips above the trigger** when there is not enough room below,
clamping into the viewport on both axes, so a menu on the last row of a long list
opens upward instead of off-screen.

Keyboard: Arrow Down on the trigger opens it on the first item, arrows move,
Home and End jump, Enter chooses, Escape closes and returns focus to the trigger.

## You provide

`items` as `[{value, label, icon, hint, tone, disabled}]` and an `onSelect`, or an
`onSelect` per item. `{separator: true}` inserts a rule. `tone: "danger"` is the
destructive variant, in `negative`. `trigger` replaces the default `IconButton`
with your own element — a `Button` with a chevron, usually. `align` is `"end"` by
default, which is right for a trigger on the trailing edge of a bar.

## Do

- Put the destructive item last, after a separator. That gap is the only thing
  between a person and an irreversible click.
- Keep it under about seven items. Past that it is a screen, not a menu.
- Give the trigger a `label` — it becomes the accessible name, and "Meer acties"
  is the default.

## Don't

- Don't put the screen's primary action in here. A menu is for the occasional
  ones; the primary action is a `Button` in the content.
- Don't nest a submenu. If an action needs options, it opens a `Sheet`.
- Don't use it as a picker. Choosing a value from a list is `Select` or
  `Combobox` — those carry a selected state, and a menu does not.
