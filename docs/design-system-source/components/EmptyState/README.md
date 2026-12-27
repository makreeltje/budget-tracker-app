What a list shows when it has nothing in it — and the two reasons for that are different
screens.

**Nothing yet** is an invitation: name what the person gets and give them the primary
action that creates the first one. **Nothing matching** is a dead end they created:
name the filter that is excluding everything and give them a way to clear it.

Centred, `space-12` of vertical padding, a 32px glyph in `ink-muted`, the title in
`heading`, and the body in `body-lg` capped at 42 characters per line — this is prose
a person actually reads, so it gets the reading size rather than the dense one.

## You provide

`title`, the explanation as children, `icon`, and `action` — a `primary` `Button` for
the first-run case, `secondary` for clearing a filter.

## Do

- Say the filter values back to the person: "Geen transacties in Vervoer tussen 1 en 22
  september". A generic "Geen resultaten" leaves them guessing what is on.
- Put the empty state inside the container the list would have filled, so the page does
  not reflow when data arrives.

## Don't

- Don't show an empty state while data is loading. That is `Skeleton`; an empty state
  that turns into a list flashes a lie.
- Don't use an illustration. A single glyph and one clear sentence is the house style.
- Don't apologise. State the situation and offer the action.
