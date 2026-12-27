A transient confirmation that something happened, with an optional action to undo
it. This is the component `Banner` and `Sheet` both already pointed at.

Three feedback surfaces, and the difference between them is how much of the
person's attention the message is entitled to:

| | Blocks the screen | Stays until dealt with | Use for |
| --- | --- | --- | --- |
| `Toast` | no | no — it expires | "that worked", plus undo |
| `Banner` | no | yes | a condition that is still true: a stale connection, a failed import |
| `Modal` | yes | yes | a decision that must be made before anything else |

So: a toast for something that **succeeded**, a banner for something that is
**wrong**, a modal for something that must be **decided**. A toast never carries a
message a person would be harmed by missing — it disappears, and on a phone it may
disappear behind a keyboard.

**The undo case is the point.** A bulk destructive action with an undo toast is
safer *and* faster than a confirmation dialog: the person does not have to predict
the consequence, they see it and can reverse it. Delete forty transactions, show
"40 transacties verwijderd · Ongedaan maken", and only actually commit when the
toast expires. Prefer that over `ConfirmDialog` whenever the action is reversible.

The countdown bar pauses on hover and on focus, so a toast cannot expire while
someone is reaching for its undo button. Stack limit is three; the oldest falls
off, because four stacked toasts are a wall, not a notification.

## You provide

Usually `useToasts({limit, duration})` for the queue and `ToastHost` to render
it: `push({tone, title, body, actionLabel, onAction, duration})` returns an id,
`dismiss(id)` removes one. `Toast` on its own is there for a single controlled
instance and for this preview.

`tone` is `info`, `positive`, `warning` or `negative`, each with its icon
supplied. Use `negative` for a destructive action that succeeded — the tone
describes what happened, not whether it failed.

## Do

- Give any destructive bulk action an `actionLabel` of "Ongedaan maken" and a
  longer `duration` — 8 seconds rather than 5.
- Write the title as what happened, with the count: "42 transacties
  gecategoriseerd".
- Put the host at `bottom` on desktop. On mobile, `top` avoids the `BottomNav`.

## Don't

- Don't use a toast for an error the person has to fix. That is a `Banner`, next
  to the thing that is broken.
- Don't put the only copy of information in one.
- Don't stack more than three, and don't set a duration under 4 seconds — that is
  not long enough to read a sentence and reach the undo.
