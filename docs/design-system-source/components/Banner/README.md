An inline message about the state of something on the screen — an import that failed, a
connection going stale, a summary of what just happened.

One tone per meaning, each as `*-subtle` background, `*-border` outline and
`*-strong` text, with the matching icon supplied automatically: `negative` gets
`alert`, `warning` gets `alert`, `positive` gets `check`, `info` gets `info`. A
`negative` banner carries `role="alert"`; the rest carry `role="status"`.

## You provide

`tone`, the body as children, and usually a `title`. `action` takes a `Button` —
`variant="ghost"` so it sits inside the tinted block without a second border.
`onDismiss` adds a close button, and is for informational banners only.

Write the body as what to do, not what went wrong: "Controleer of het een CSV-export van
je bank is", not "Parse error at line 1".

## Do

- Put the banner directly above the thing it is about — the import panel, the account
  card, the budget list. A banner at the top of the page about something below it makes
  people hunt.
- Give `negative` and `warning` banners an action. A problem you cannot act on is a
  `caption`, not a banner.

## Don't

- Don't make `negative` or `warning` dismissible. Unresolved problems should not be
  closable.
- Don't stack banners. Two problems at once means one banner naming both, or a list.
- Don't use a banner for a transient confirmation — that is a `Toast`. A banner
  is for a condition that is still true; a toast is for something that happened.
