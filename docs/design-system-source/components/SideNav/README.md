The desktop navigation: the same destinations as `BottomNav`, plus the accounts and
management sections that do not fit on a phone.

`size-sidenav` wide (248px) on `surface-raised` with a `border-default` right edge,
or `size-sidenav-collapsed` (64px) with `collapsed`, where labels become `title`
tooltips and visually-hidden text. Items are 36px with `radius-sm`; the active one
takes `accent-subtle` with `accent-strong` text. Group labels are `overline` in
`ink-muted`.

## You provide

`groups` as `[{label, items}]` — the first group usually has no label — the current
`value`, and `onChange`. `count` on an item renders a tabular figure on the trailing
edge, for things worth knowing the size of: transactions, rules.

## Do

- Mirror `BottomNav`'s first group exactly, in the same order. The same app should not
  reorder itself between widths.
- Group by noun: destinations, then accounts, then management.
- Persist the collapsed state per person, and keep it collapsed on narrow desktop
  widths where the table needs the room.

## Don't

- Don't show `SideNav` and `BottomNav` at the same time.
- Don't put counts on everything. A number next to every item is noise; a number next
  to one item is information.
- Don't nest a third level. Deeper structure belongs in `Tabs` inside the screen.
