# Icons

The system's 30 line glyphs as standalone SVG files, for design files, email
templates, app store assets and anywhere else that cannot run the component bundle.

**In the app, use the `Icon` component instead.** These files carry a literal ink —
`#1b1815`, which is `ink-primary` in the Light theme — because an `<img>` cannot
inherit colour from the text around it. The component renders the same paths with
`currentColor`, so it works in both themes and picks up whatever `ink-*`, `accent` or
semantic token the surrounding element sets.

If you do use a file directly, recolour it at the point of use: set `stroke` on the
inlined SVG, or ship a second copy with the Dark theme's `ink-primary` (`#f4f1ea`).
Do not place the light-ink file on a dark surface.

## The drawing

Every glyph is a 24×24 viewBox, `fill="none"`, 1.5px stroke, round caps and joins, no
filled shapes. They are drawn to read at 16px and up. The stroke does not scale with
the glyph: 1.5px at 16px and 1.5px at 24px is what keeps a dense screen looking like
one system.

Sizes in the app come from tokens: `size-icon-sm` (16) in chips and dense table cells,
`size-icon-md` (20) everywhere else, `size-icon-lg` (24) in `BottomNav` and `SideNav`.

## The set

Navigation and objects: `home`, `list`, `bars`, `donut`, `wallet`, `target`, `bank`,
`tag`, `calendar`, `settings`.

Actions: `plus`, `minus`, `search`, `filter`, `refresh`, `upload`, `download`, `trash`,
`pencil`, `split`, `close`, `check`.

Direction and state: `arrow-up`, `arrow-down`, `chevron-up`, `chevron-down`,
`chevron-left`, `chevron-right`, `alert`, `info`.

One glyph per meaning, for the whole app: `tag` is always category, `target` is always
budget, `wallet` and `bank` are always accounts, `split` is always a split transaction,
`refresh` is always recurring or re-sync. Reach for a near-miss glyph beside a clear
label before adding a new one.
