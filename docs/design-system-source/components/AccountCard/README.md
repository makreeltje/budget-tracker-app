One account: its name, its IBAN in mono, its balance, and the state of its bank
connection.

`radius-xl` — the largest radius in the system, and the only place it is used — so an
account reads as an object rather than as a row. The balance is `amount-lg` with
`sign="none"`, because a balance is a position, not a movement; a negative balance
(a credit card) takes `negative` tone.

The IBAN is `--font-mono` with the bank's own spacing kept, so a person can compare it
against a statement character by character.

## You provide

`name`, `balance`, and `iban` (or a masked card number). `initials` for the mark, or
`icon` when the account type is clearer than a monogram. `badge` for connection
state — updated, stale, failed — and `onClick` to open the account.

## Which presentation, at which width

This is the **mobile** presentation of an account. From `bp-md` up, a list of
accounts is a `DataTable` — the same rule that governs transactions. The
system's "past six accounts, this is a table" line is about the full card; it was
missing the breakpoint half, which is the half that decides.

- below `bp-md` → `AccountCard`, full, in a stack
- below `bp-md` with more than about five accounts → `AccountCard` with
  `compact`, inside a `ListFrame`: a 28px mark, no IBAN, `radius-md`
- `bp-md` and up → `DataTable` with name, IBAN, balance and connection state

`compact` exists because eight accounts as full cards is a screen of scrolling
with one number on each. It keeps the name, the balance and the badge and drops
everything else.

## Do

- Show the connection state whenever it is not "fresh". An unexplained stale balance is
  worse than a visible warning.
- Mask card numbers to the last four digits and keep them in mono like an IBAN.

## Don't

- Don't draw a bank's logo you do not have a file for; `initials` or an `icon` is the
  honest fallback.
- Don't show a sign on the balance. Use `negative` tone for a debt instead — the
  colour plus the account type is clearer than a minus in front of a credit card
  balance.
- Don't stack more than a handful of these. Past six accounts, this is a table.
