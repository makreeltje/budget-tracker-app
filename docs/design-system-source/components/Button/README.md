The system's action control, in four variants: `primary`, `secondary`, `ghost` and
`danger`.

Height comes from `--control-h`, so a button is 44px at comfortable density and 32px
at compact — you never set a size. Horizontal padding follows `--row-pad-x` the same
way.

`primary` fills with `accent` and takes `on-accent` text; there is **one** per view,
and it is the thing you expect the person to do. `secondary` is `surface-raised` with
a `border-strong` outline — the default for everything else. `ghost` is transparent
with `accent` text, for actions that sit inside a dense row or a toolbar where a
bordered button would add noise. `danger` fills with `negative` and is only ever for
an action that destroys data.

## You provide

The label as children — a verb phrase in sentence case, naming the object
("Rekening koppelen", not "OK"). Optionally `icon` or `iconEnd` (rendered at 16px),
`fullWidth`, and any native button attribute. `href` renders an anchor instead.

## Do

- Use `fullWidth` inside a `Sheet` footer on mobile; the footer right-aligns and
  un-stretches its buttons from `bp-md` up on its own.
- Put the destructive action in `danger` and its escape in `secondary`, in that
  reading order: cancel on the left, destroy on the right.

## Don't

- Don't put two `primary` buttons in one view — nothing is primary then.
- Don't use `danger` for a merely irreversible action like finishing an import; that
  is `primary` with a confirming `Sheet`.
- Don't disable a button without saying why nearby. A disabled button with no
  explanation is a dead end: `ink-placeholder` text on `surface-sunken` is
  deliberately below the text contrast floor, so it must never be the only hint.
