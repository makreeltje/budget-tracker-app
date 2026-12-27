A compact state marker: over budget, import failed, connection stale, categorised.

20px tall, `radius-xs`, and one tone per meaning — `*-subtle` background, `*-border`
outline, `*-strong` text, which is the only combination in the system that keeps a
tinted badge above 4.5:1 in both themes.

The tones are reserved, not decorative. `positive` is on track or done, `warning` is
approaching a limit or going stale, `negative` is over budget or failed, `info` is a
neutral fact such as a scheduled transaction, `accent` is new or unread, `neutral` is
a count or a draft.

## You provide

The text as children and a `tone` — one of `neutral`, `accent`, `positive`,
`negative`, `warning`, `info`. An unrecognised tone falls back to `neutral` and
logs a warning naming the allowed values; it used to write a class the stylesheet
does not define, which rendered as no colour at all and was invisible in review.
The same guard is on `Button`'s `variant`, `Banner`'s `tone` and `Amount`'s
`size` and `sign`. **Pass an `icon` whenever the badge carries a state** — that is what keeps the meaning off the colour channel alone. A `neutral`
badge holding a count is the one case that needs no icon, because the number is the
content.

## Do

- Write one or two words, sentence case: "Over budget", "Bijna op", "Import mislukt".
- Put the badge before the amount in a row, so the figure keeps the trailing edge.

## Don't

- Don't use a badge as a button. If it filters or navigates, it is a
  `CategoryChip` with `pressed` or a `Button`.
- Don't stack more than two badges on one row; pick the one the person needs to act on.
- Don't invent tones. A new meaning maps onto an existing tone or it is not a badge.
