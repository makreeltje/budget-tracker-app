A budget's spend against its limit, as a track plus the figures and the word for the
state it is in.

Three states, derived from the fraction unless you override them: `ontrack` fills with
`positive`, `near` (85% by default) with `warning`, `over` with `negative`. The
fill never exceeds the track — overspend is said in the caption ("€ 11,50 over het
budget") and in the badge, not by a bar running off the end, which reads as a rendering
bug.

The track is `size-meter-track` (6px) on `chart-track` with `radius-pill`. Above it
sit the spend, the limit and a `Badge` naming the state; below it, the remainder in
`caption`. Both rows can be switched off for use inside a card.

## You provide

`spent` and `limit` as numbers in major units, and `label` — the category name, which
goes into the meter's accessible label so a screen reader hears "Boodschappen: op
schema" rather than "62 percent". Optionally `nearAt` to move the warning threshold,
`marker` to draw a reference tick (last month's spend, a pro-rated pace), and
`showLegend: false` / `caption: false` when the surrounding card already says it.

## Do

- Always keep either the badge or the caption. The colour of the fill is the third
  channel, never the first.
- Use `marker` to answer "am I ahead of where I should be?" — a pace tick is worth more
  than a percentage.

## Don't

- Don't animate the fill on load. A budget is not a progress bar; the number is already
  true when the screen opens.
- Don't put a percentage in the caption instead of the remaining euros. People budget
  in money.
- Don't reuse this for a loading indicator. That is `Skeleton`.
