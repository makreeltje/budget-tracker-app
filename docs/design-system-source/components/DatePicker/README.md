A date field that looks the same in every browser, follows the app's theme, and
always reads dd-mm-jjjj.

`z-overlay` already named it. It exists because `<input type="date">` cannot be
made to behave: every browser renders a different control, none of them follow the
app's light and dark themes, and the field shows the date in whatever order the
**OS locale** picked — so a person on a US-configured laptop sees 09-22-2026 in a
Dutch app. The order is a property of the app, not of the machine.

Value and `onChange` are plain `"YYYY-MM-DD"` strings — sortable, comparable,
JSON-safe, and free of timezone surprises. Display is dd-mm-jjjj. The two are
never the same string, and the component owns the conversion.

The range variant takes and returns `{from, to}`. It is one field with two clicks
— first the start, then the end, with the days between filling in — which replaces
the pair of independent pickers a from/to filter otherwise needs, and makes it
impossible to choose an end date before the start.

The calendar is portalled and fixed, Monday-first, with month names from `Intl`
for the configured locale.

## You provide

`value` as `"YYYY-MM-DD"` (or `{from, to}` with `range`), `onChange`, and
usually a `Field` around it for the label and helper text. `min` and `max` as the
same string form bound the selectable days. `locale` overrides `nl-NL` for the
month and weekday names; the dd-mm-jjjj display order does not change.

## Do

- Wrap it in `Field` and pass `f.id` and `f.describedBy` through — the trigger is
  a button, so the label needs the explicit association.
- Use `range` for any from/to filter.
- Bound it with `max` = today for anything historical. A budgeting app has no
  transactions next week.

## Don't

- Don't use `<input type="date">` anywhere in the app.
- Don't store or emit the display string. dd-mm-jjjj is for reading; the value is
  ISO.
- Don't use it for a month or year choice — that is a `SegmentedControl` or a
  `Select`, and a calendar grid for picking "september" is a needless click.
