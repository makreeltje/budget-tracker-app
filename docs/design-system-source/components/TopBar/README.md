The bar at the top of a screen: where you are, how to go back, and the two or three
things you can do here.

`size-topbar` tall on `surface-raised` with a `border-default` bottom edge. Pass
`scrolled` once the page has scrolled and it picks up `shadow-sm`, which is the only
thing that should change about it — a top bar that resizes or retitles on scroll makes
a dense list feel unstable.

The title is `heading` and truncates with an ellipsis; actions keep their width.

## You provide

`title` — the name of the thing on screen, not the app. `onBack` on any screen that
was pushed. `actions` as `IconButton`s, right-aligned. `scrolled` from your own scroll
listener.

## Do

- Use the same bar on mobile and desktop. On desktop it sits to the right of
  `SideNav`; nothing about it changes.
- Keep to three actions. The fourth goes in a `Menu`, which is what keeps the bar
  one fixed width however many actions the screen grows.
- Name the screen's subject: "Albert Heijn 1234", not "Transactiedetails".

## Don't

- Don't put the primary action here if it is worded. A worded `Button` belongs in the
  content or a `Sheet` footer; the bar takes glyphs.
- Don't show a back button on a root tab. Root screens are reached by
  `BottomNav`/`SideNav` and have nowhere to go back to.
- Don't put the balance in the top bar. That is a `StatTile` in the content, where it
  can carry its label.
