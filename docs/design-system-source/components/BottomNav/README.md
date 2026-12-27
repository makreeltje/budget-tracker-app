The mobile root navigation: four or five top-level destinations, fixed to the bottom
edge where a thumb reaches.

`size-bottom-nav` tall on `surface-raised` with a `border-default` top edge, plus
`env(safe-area-inset-bottom)` padding so it clears a home indicator. Each item is a
24px glyph over an 11px label, at least `size-tap-min` tall. The active item takes
`accent`; every item keeps its label, so the current destination is never signalled by
colour alone.

## You provide

`items` as `[{value, label, icon, dot}]`, the current `value`, and `onChange`. `dot`
draws a `negative` marker for something needing attention — uncategorised transactions,
a failed import. It is a dot, not a count: an exact number on a nav item invites
counting rather than tapping.

## Do

- Keep it to five items. A sixth means the information architecture needs work, not a
  "More" tab.
- Use one-word labels. "Inzicht", not "Inzicht en rapporten".
- Replace it with `SideNav` from `bp-md` up; never show both.

## Don't

- Don't put actions here. A floating "add" button belongs in the content area; this bar
  is destinations only.
- Don't hide it on scroll. It is the only way back to the other four screens.
- Don't drop the labels for a glyph-only bar. Icon-only navigation is guesswork.
