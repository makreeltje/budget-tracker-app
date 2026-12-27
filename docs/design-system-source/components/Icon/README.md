Renders one of the system's 30 line glyphs in `currentColor`, so it inherits the text
colour around it.

Line icons on a 24px grid, 1.5px stroke, round caps and joins. Pass `size` 16 inside
chips and dense table cells (`size-icon-sm`), 20 everywhere else (`size-icon-md`), 24
in `BottomNav` and `SideNav` (`size-icon-lg`). The component does not scale the stroke
— a glyph at 24px has the same weight as at 16px, which is what keeps a dense screen
looking consistent.

## You provide

`name`, and `size` when it is not 20. Colour comes from the surrounding text colour;
never set `fill` or `stroke` yourself — wrap the icon in an element that carries the
right `ink-*`, `accent` or semantic token.

## Accessibility

The icon is `aria-hidden` by default, because it almost always sits beside a text
label that already says the thing. Pass `title` only when the icon is the *only*
label, and prefer `IconButton` for that case — it wires the accessible name properly.

## Do

- Reach for an existing glyph before adding one. A near-miss glyph beside a clear
  label reads better than a second icon language.
- Keep one glyph per meaning across the whole app: `tag` is always category,
  `target` is always budget, `wallet` is always account.

## Don't

- Don't use an icon as the sole label for a destructive or irreversible action.
- Don't mix in a filled icon set. The one filled mark in the system is the active
  `BottomNav` item.
- Don't use the standalone SVGs from the **Icons** asset group in the app — those carry
  a literal ink for design files and cannot inherit colour.
