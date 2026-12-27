A small `(i)` that opens a short explanation, next to a figure, a form label or a
table heading.

**This replaces the native `title` attribute for explanatory text, and
`IconButton`'s guidance has been corrected to match.** `title` fails four ways at
once: it has no visible affordance so nobody knows it is there, it waits about a
second and a half, it does not exist on touch at all, and the browser draws it in
the OS chrome so it ignores the theme entirely. None of those is fixable.

The distinction that survives: `title` is still right as a **redundant accessible
name** on an icon-only control — that is what `IconButton` uses it for, alongside
`aria-label`, and a person who never sees it loses nothing. `title` is wrong for
**content**, because content nobody can reach is not shipped.

The panel is portalled and fixed to the viewport, so an `(i)` on the rightmost
stat tile or the last table column opens inside the screen instead of off the
edge. It opens on click, on focus, and on hover after 120ms; it closes on Escape,
on blur, and on a press outside.

## You provide

The explanation as children, and optionally a `title` for a bolded first line.
`align` is `"center"` by default; pass `"start"` or `"end"` near a screen edge.
Several components take it as a prop and place it correctly: `StatTile`'s
`explain`, `Field`'s `explain`, `Section`'s `explain`.

## Do

- Explain the *definition*, not the interface: "inkomen min vaste lasten min
  variabele budgetten", not "klik om te bewerken".
- Keep it to two sentences. Anything longer belongs on a help screen that a link
  in the panel can point at.
- Put it on derived figures. Anything the app computed rather than read from a
  bank needs to say how.

## Don't

- Don't hide anything required in one. If a person needs it to fill in a field, it
  is `help` text on the `Field`.
- Don't put an `Explain` on every label. If three fields in a form need one, the
  form needs an intro paragraph instead.
- Don't use `title` for explanatory text anywhere in the app.
