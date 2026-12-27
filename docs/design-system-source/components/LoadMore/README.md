The end of a long list: how many are loaded, how many there are, and a button to
get the next page.

An explicit button rather than infinite scroll, for three reasons that all matter
in a transaction list. Infinite scroll makes the footer unreachable. It breaks the
browser's back button — return to a list and you are at the top with 250 of 4.812
rows again. And it hides the size of the set, when "4.812 transacties" is itself
information a person wants.

The count is the second half of the component, not decoration: "250 van 4.812"
tells someone whether to keep pressing or to go and filter instead.

## You provide

`loaded`, `total`, `onLoad`, and `loading` while the next page is in flight.
`noun` is what is being counted ("transacties"), used in the end state. When
`loaded >= total` it switches to "Alle 4.812 transacties geladen" and the button
goes away — a long list should say it has ended rather than just stopping.

The count carries `aria-live="polite"`, so a screen-reader user hears the new
total after each page instead of having to go looking for it.

## Do

- Show it even when everything fits: the end state is the useful half.
- Load a page big enough that pressing it is rare — 250 rows, not 20.
- Keep scroll position when the next page arrives. Appending must not move what
  the person is reading.

## Don't

- Don't use infinite scroll for transactions.
- Don't paginate with numbered pages. People scan a ledger by date; page
  boundaries cut days in half.
- Don't put a spinner in place of the button. Disable it and change its label —
  the layout must not move.
