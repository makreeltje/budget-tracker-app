The frame around a stack of rows: one border, `radius-md`, and
`overflow: hidden` so the last row's hairline is clipped rather than drawing a
line across the bottom edge.

This existed only inside the `TransactionRow` preview, which meant every consumer
reverse-engineered it — and most of them got the `overflow: hidden` wrong, which
is the part that matters. Rows draw their own `border-bottom`; without the clip
you get a doubled line where the frame's border meets the last row's.

It is one of the three places a box is allowed in this system — see `Section` for
the other two and for why there is no generic Card. A frame around rows is doing
work: it says where the list begins and ends.

## You provide

The rows as children. `header` and `footer` take content for the `surface-sunken`
bars at the top and bottom — a column label, a running total, a day total.
`flush` drops the side borders and the radius, which is what you want below
`bp-md` where the list runs edge to edge.

## Do

- Use it for `TransactionRow`, `AccountCard` in compact mode, and any other row
  stack.
- Put a day or account total in the `footer` rather than as an extra row — a total
  that looks like a row gets read as one.
- Go `flush` on mobile. A 16px gutter on both sides of a dense list wastes the
  narrowest screen you have.

## Don't

- Don't use it as a card around arbitrary content. Rows, or nothing.
- Don't nest frames.
- Don't put padding on it. Rows own their own padding, and `--row-pad-x` keeps
  them aligned with the header and footer.
