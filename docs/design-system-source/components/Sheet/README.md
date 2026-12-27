The one overlay in the system: a bottom sheet below `bp-md`, the same content as a
centred dialog from `bp-md` up.

Both variants are the same component and the same markup — `variant` is the only
difference. The bottom sheet is full width with `radius-lg` top corners and a grip;
the dialog is centred, capped at `size-sheet-max`, with a `border-default` outline.
Both sit on `surface-scrim` at `z-scrim` with the sheet itself at `z-overlay` and
`shadow-lg`.

The footer stretches its buttons on mobile and right-aligns them from `bp-md` up, on
its own — do not pass `fullWidth` to work around it.

## You provide

`title`, the content as children, `onClose`, and `footer` as the action buttons in
reading order: cancel first, confirm last. Choose `variant` from the available
width — a media query or a container query — never from the user agent.

## Accessibility

It renders `role="dialog"` with `aria-modal` and an `aria-label` from `title`. Focus
trapping and restoring focus to the trigger are the host app's job; wire them when you
mount it.

## Do

- Use it for a single focused task: edit a transaction, split one, connect an account,
  confirm a destructive action.
- Keep the body scrollable and the header and footer fixed, which is how it is built —
  so the confirm button is never scrolled out of reach.
- Let the scrim close a sheet whose content is a form the person has not edited; ask
  first when they have.

## Don't

- Don't open a sheet from a sheet.
- Don't put a whole screen's worth of content in one. If it needs `Tabs`, it is a
  screen.
- Don't use it for a transient message. That is a `Banner` in the content or a
  `Toast`.
- Don't use it for a blocking decision or an impact preview. A sheet is
  dismissible by design; that is `Modal` or `ConfirmDialog`.
