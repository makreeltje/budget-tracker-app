A placeholder block the size and shape of the content that is about to land there.

`surface-sunken` with `radius-xs` (or `radius-pill` with `circle`), pulsing to
`surface-hover` — and the pulse stops entirely under
`prefers-reduced-motion: reduce`. It is `aria-hidden`, so a screen reader hears the
real content when it arrives rather than a wall of nothing.

The value of a skeleton is that the layout does not move when data arrives. That means
matching the real thing's dimensions: a 32px circle for a row's mark, 14px bars for a
title, 12px for a meta line, and the actual row height around them.

## You provide

`width` and `height` — numbers in px or any CSS length — and `circle` for round
marks. Compose several inside the real container, at the real spacing.

## Do

- Show as many skeleton rows as the viewport will hold, not three.
- Keep the container, its border and its padding real. Only the content is a skeleton.
- Use skeletons on first load. On a refresh of data already on screen, leave the old
  values and show the refresh state on the control instead — replacing figures a person
  is reading with grey bars is worse than a slightly stale number.

## Don't

- Don't use a centred spinner over a populated screen.
- Don't animate a skeleton for longer than a couple of seconds without saying something
  — past that, a `Banner` explaining the delay is more use than a pulse.
- Don't skeleton a chart's plot area into a grey rectangle. Skeleton its title and
  legend, and leave the plot empty with its axes.
