Renders a money value in the Dutch convention — `€ 1.234,56` — with the sign as its
own element and tabular numerals so columns align on the decimal comma.

Four sizes map onto the `Numeric` type group: `hero` for the one headline figure on a
screen, `lg` for stat tiles and cards, `md` for list rows and table cells, `sm` for a
secondary figure such as a running balance.

Three sign modes, and choosing the right one is most of using this component:

- `auto` (default) shows a true minus on negatives and nothing on positives. For lists
  that are all spending.
- `always` shows `+` and `−`. For any list where both directions appear — a mixed
  transaction list, a day total, a cash-flow figure.
- `none` drops the sign entirely. For balances, budget limits and totals, where the
  number is a magnitude rather than a movement.

Tone follows the sign unless you override it: negatives take `negative`, and positives
take `positive` only in `always` mode, because a screen of expenses does not need every
figure coloured. `tone="plain"` keeps `ink-primary`, `tone="muted"` gives
`ink-muted`.

## You provide

`value` as a plain number in major units — euros, not cents, never a string. Optionally
`size`, `sign`, `tone`, and `locale`/`currency` to move off `nl-NL`/`EUR`. The
static `Amount.format(value, opts)` is the same formatter for places you need a bare
string, such as a chart tick.

## Accessibility

The sign glyph is `aria-hidden` and the component adds "min" or "plus" as screen-reader
text in its place, so "− € 38,45" is announced as "min €38,45" rather than as a dash.

## Do

- Use `sign="always"` the moment a list can contain both directions. That sign, not
  the colour, is what tells a colour-blind person which way the money went.
- Keep every figure in a column at the same size and sign mode.

## Don't

- Don't render money with `body`; a proportional comma in a column of figures is the
  fastest way to make this app look broken.
- Don't colour a whole row by its sign. Colour the amount, leave the title in
  `ink-primary`.
- Don't pass a pre-formatted string. This component owns formatting so a currency or
  locale change stays a prop.
