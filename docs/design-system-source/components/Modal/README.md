A blocking overlay for a decision and, when there is one, its consequences.

`radius-lg` already named it. It is not a variant of `Sheet`, and the difference
is behavioural rather than visual:

| | `Sheet` | `Modal` |
| --- | --- | --- |
| Purpose | editing one record | a decision that blocks |
| Scrim press | closes it | does nothing unless `dismissible` |
| Escape | closes it | closes it only when `dismissible` |
| Focus | moves in | trapped, and returned on close |
| Mobile | rises from the bottom edge | stays a centred dialog |

Use a `Sheet` to edit a transaction. Use a `Modal` to confirm something
irreversible, or to show the impact preview before a bulk action — which is what
it is really for here: a table of what is about to change, where the person can
read the consequence before agreeing to it.

Focus is trapped while it is open and restored to whatever opened it on close.
`size="wide"` widens it to `size-content-max` for an impact table; the default is
`size-sheet-max`.

## You provide

`title`, the content as children, `footer` with the actions in reading order
(cancel first, confirm last), and `onClose`. `dismissible: false` makes the scrim
and Escape inert, which is correct only when there is genuinely no safe default —
otherwise let people out. `tone: "danger"` or `"info"` puts a mark beside the
title.

For a plain yes/no, use `ConfirmDialog` or `useConfirm` rather than building the
footer by hand.

## Do

- Show the consequence, not a warning. "42 transacties, € 1.357,75, drie budgetten
  veranderen" beats "Weet je het zeker?".
- Put the destructive action in `danger` on the right and the escape in
  `secondary` on the left.
- Prefer an undo `Toast` over a modal whenever the action is reversible. A modal
  spends attention; undo spends none.

## Don't

- Don't open a modal from a modal, or a modal from a `Sheet`.
- Don't use one for a message. A message with one button is a `Banner` or a
  `Toast`.
- Don't set `dismissible: false` to stop people leaving a form. That is a trap,
  not a safeguard.
