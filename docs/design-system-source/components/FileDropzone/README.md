The drop target for bank exports on the import screen — drag, or click, or reach
it with the keyboard.

It is a `button` with drag handlers rather than a `div`, which is the whole
accessibility story: it is in the tab order, Enter and Space open the file dialog,
and it takes the system focus ring, all without a single `tabIndex` or
`onKeyDown`. A drop target that only accepts drops is unusable without a mouse.

The file list is part of the component, because a dropzone whose files appear
somewhere else on the page makes it impossible to tell whether the drop worked.
Each file shows a state mark, its name, its size, and a remove button; pass
`error` on a file to mark it rejected with the reason in place of the size.

## You provide

`files` as `[{name, size, error}]` — you own the list, the component only renders
it — plus `onFiles(list)` and `onRemove(file, index)`. `accept` and `multiple`
pass to the underlying input; `accept` is also shown under the hint, because a
person who does not know what the app takes will drop the wrong thing.

Validate in `onFiles` and push rejects back in with an `error` rather than
dropping them silently — a file that vanishes reads as a bug.

## Do

- Say what the app accepts, in the hint and in `accept`, before the person picks.
- Keep rejected files in the list with a reason. "Geen CSV" next to the filename
  is the fastest possible error message.
- Pair it with a `Banner` naming the banks and formats that are known to work.

## Don't

- Don't make it the only way in. Some people cannot drag; the click path is not
  optional.
- Don't start the import on drop. Dropping chooses files; a `Button` starts the
  work, so the person can remove a mistake first.
- Don't use it for a single image or avatar. That is a `TextField` with a file
  input and a preview, not a 120px drop target.
