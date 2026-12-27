A vertical, labelled, one-of-many choice — the form control the system was
missing between `Checkbox` and `SegmentedControl`.

`SegmentedControl` is already built as a `radiogroup`, so the semantics existed;
what did not was the presentation for options that need a sentence of explanation
each, or that do not fit on one line.

Which one to reach for:

- **two to four short options, one line, a parameter** → `SegmentedControl`
- **two to five options that need explaining, in a form** → `RadioGroup`
- **more than five** → `Select` or `Combobox`
- **independent on/off choices** → `Checkbox`
- **one setting that applies immediately** → `Switch`

Each row is at least `--control-h` tall, so it is a comfortable touch target, and
the whole row is the hit area rather than the 18px dot.

## You provide

`options` as `[{value, label, help, trailing, disabled}]`, `value`, `onChange`,
and a `label` that names the group. `help` is the second line in `ink-muted` —
this is the control's main advantage over a segmented control, so use it. `name`
is generated if you do not pass one. `horizontal` lays the options in a row for
two short ones.

## Do

- Write labels as the option, and `help` as its consequence: "Per salarisperiode"
  / "Start op de dag dat je salaris binnenkomt."
- Mark the recommended option with a `trailing` `Badge` rather than pre-selecting
  it silently and hoping.
- Always have one selected. A radio group with nothing chosen has no way back to
  that state.

## Don't

- Don't use a radio group for two options where the second is just "not the
  first" — that is a `Checkbox`.
- Don't disable an option without a `help` line saying why.
- Don't nest controls inside an option. If choosing one reveals settings, put them
  after the group, not inside it.
