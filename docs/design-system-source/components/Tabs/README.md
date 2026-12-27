Switches between views of the same subject inside one screen — all transactions,
uncategorised, recurring, split.

A `tablist` of 14px labels with a 2px `accent` underline on the selected tab, over a
`border-default` rule. Counts sit beside labels in `ink-muted` with tabular numerals.
Each tab is at least `size-tap-min` tall, which is why the row is taller than the text
needs.

Tabs are not navigation. They do not change what screen you are on; `BottomNav` and
`SideNav` do that.

## You provide

`items` as `[{value, label, count}]`, the current `value`, `onChange`, and a `label`
naming the tablist. Render your panel with `role="tabpanel"` beside it.

## Do

- Put a `count` on tabs where the size of the set is the reason to switch —
  "Ongecategoriseerd 42" is a to-do list.
- Keep to four or five tabs, and let them scroll horizontally on mobile rather than
  wrapping to a second row.
- Keep the first tab the unfiltered whole.

## Don't

- Don't use tabs for a parameter the whole screen depends on, like the period. That is
  `SegmentedControl`.
- Don't hide a destructive or rarely-used view behind a tab people will not look for.
- Don't change the tab set based on the data. A tab that appears and disappears cannot
  be learned.
