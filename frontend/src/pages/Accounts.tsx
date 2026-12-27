import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { Account } from "../lib/types";
import { accountLabel, dayLabel } from "../lib/format";
import { Sheet } from "../components/Sheet";
import { DataTable, type Column } from "../components/DataTable";
import { AccountCard } from "../components/cards";
import {
  Amount,
  AmountInput,
  Banner,
  Button,
  EmptyState,
  Explain,
  Field,
  Input,
  Section,
  Skeleton,
  ListFrame,
  Switch,
  useIsMobile,
  useIsWide,
} from "../components/ui";

/**
 * One account's text fields.
 *
 * Only the fields that need typing live here. The two settings stayed in the row as
 * switches, because a switch is for "a setting that takes effect the moment it is
 * flipped" and the system warns against putting one in a sheet with a footer - the
 * two then disagree about when the change happened. What did not belong in a table
 * cell is a name field, an amount field and their explanations; the original page
 * had all five controls in its last column.
 *
 * Everything saves on blur, so there is no save button and no draft to lose -
 * closing this is not a cancel.
 */
function AccountSheet({
  account,
  others,
  onClose,
  onPatch,
}: {
  account: Account;
  /** Every other account, to warn about a name that is already taken at this bank. */
  others: Account[];
  onClose: () => void;
  onPatch: (patch: Partial<Account>) => void;
}) {
  const mobile = useIsMobile();
  const [name, setName] = useState(account.name);
  // A warning, not a block: the app always shows the bank in front of the name, so only
  // the same name at the same bank is ambiguous - and even then it is your call.
  const taken = others.some(
    (other) =>
      other.bank === account.bank &&
      other.name.trim().toLowerCase() === name.trim().toLowerCase(),
  );
  const needsOpeningBalance = account.balance_is_derived || account.current_balance === null;
  const opening = account.opening_balance;
  const [amount, setAmount] = useState(opening ?? "");

  const saveOpening = (raw: string) => {
    const cleaned = raw.replace(",", ".").trim();
    if (cleaned === "") {
      if (opening !== null) onPatch({ opening_balance: null });
      return;
    }
    // Unreadable input rolls back rather than saving a guess.
    if (Number.isNaN(Number(cleaned))) {
      setAmount(opening ?? "");
      return;
    }
    if (cleaned !== opening) onPatch({ opening_balance: cleaned });
  };

  return (
    <Sheet
      variant={mobile ? "bottom" : "dialog"}
      title={account.name}
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          Klaar
        </Button>
      }
    >
      <div className="bt-stack" style={{ gap: "var(--space-4)" }}>
        <p className="mono-sm text-ink-muted">{account.iban}</p>

        <Field
          label="Naam"
          help={
            taken ? (
              <span className="text-warning">
                Je hebt al een rekening met deze naam bij {account.bank}. In lijsten en
                grafieken zijn ze dan niet uit elkaar te houden.
              </span>
            ) : (
              `Overal in de app staat de bank ervoor: ${accountLabel(account.bank, name || "…")}.`
            )
          }
        >
          <Input
            defaultValue={account.name}
            onChange={(event) => setName(event.target.value)}
            onBlur={(event) => {
              if (event.target.value !== account.name) onPatch({ name: event.target.value });
            }}
          />
        </Field>

        {/* Only worth filling in for a bank that reports no balance itself; for ASN it
            would be ignored anyway, so it is not offered. */}
        {needsOpeningBalance ? (
          <AmountInput
            label="Beginstand"
            help="Saldo vlak vóór de eerste geïmporteerde transactie. Nodig voor banken die zelf geen saldo meesturen. Een schuld, zoals bij een creditcard, typ je met een minteken ervoor."
            placeholder="—"
            // Not "decimal": the iOS decimal keypad has no minus key. A "− Uit / + In"
            // switch was tried instead, but read as money going out or coming in, and
            // an opening balance is a position, not a movement.
            inputMode="text"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            onBlur={() => saveOpening(amount)}
          />
        ) : (
          <p className="body-sm text-ink-muted">
            Deze bank stuurt zelf een saldo mee, dus een beginstand is niet nodig.
          </p>
        )}

        {!account.include_in_budget && account.transaction_count > 0 && (
          <Banner tone="warning" title="Deze rekening telt niet mee">
            {account.transaction_count} transacties blijven buiten je budget en rapportage.
            De schakelaar staat in de lijst.
          </Banner>
        )}
      </div>
    </Sheet>
  );
}

export default function AccountsPage() {
  const queryClient = useQueryClient();
  const [openId, setOpenId] = useState<number | null>(null);
  const wide = useIsWide();
  const mobile = useIsMobile();

  const { data, isLoading } = useQuery({
    queryKey: ["accounts"],
    queryFn: () => api.get<Account[]>("/api/accounts"),
  });

  const update = useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: Partial<Account> }) =>
      api.patch(`/api/accounts/${id}`, patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["accounts"] }),
  });

  if (isLoading || !data) return <Skeleton width="100%" height={360} />;

  const banks = [...new Set(data.map((account) => account.bank))];
  const open = data.find((account) => account.id === openId) ?? null;

  const columns: Column<Account>[] = [
    {
      key: "name",
      header: "Rekening",
      width: "100%",
      className: "max-w-0",
      render: (account) => (
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate">{account.name}</span>
          {/* Mono, so it can be compared against a statement character by character. */}
          <span className="mono-sm truncate text-ink-muted">{account.iban}</span>
        </span>
      ),
    },
    {
      key: "current_balance",
      header: "Saldo",
      numeric: true,
      render: (account) =>
        account.current_balance !== null ? (
          <span className="flex flex-col items-end">
            {/* A balance is a position, not a movement, so it carries no sign. */}
            <Amount
              value={account.current_balance}
              sign="none"
              tone={Number(account.current_balance) < 0 ? "negative" : "plain"}
            />
            {/* nowrap: in the KNAB column "berekend 21 apr" wrapped onto two lines
                and pushed the row taller than its neighbours. */}
            <span className="whitespace-nowrap caption text-ink-muted">
              {account.balance_is_derived ? "berekend" : "t/m"}{" "}
              {dayLabel(account.balance_as_of ?? "")}
            </span>
          </span>
        ) : (
          <span className="caption text-ink-muted">beginstand ontbreekt</span>
        ),
    },
    { key: "transaction_count", header: "Transacties", numeric: true },
    ...(wide
      ? ([
          {
            key: "period",
            header: "Periode",
            render: (account: Account) => (
              <span className="whitespace-nowrap caption text-ink-muted">
                {account.first_seen
                  ? `${dayLabel(account.first_seen)} – ${dayLabel(account.last_seen ?? "")}`
                  : "—"}
              </span>
            ),
          },
        ] as Column<Account>[])
      : []),
    // Two settings that take effect the moment they are flipped, which is exactly what
    // a Switch is for - and the system says so in reverse too: "don't use a switch
    // inside a Sheet that has a footer, the two disagree about when the change
    // happened". They belong in the row; only the text fields moved to the sheet.
    {
      key: "include_in_budget",
      header: "In budget",
      render: (account) => (
        <span className="flex justify-center" onClick={(event) => event.stopPropagation()}>
          <Switch
            checked={account.include_in_budget}
            aria-label={`${account.name} meetellen in budget en rapportage`}
            onChange={(event) =>
              update.mutate({
                id: account.id,
                patch: { include_in_budget: event.target.checked },
              })
            }
          />
        </span>
      ),
    },
    {
      key: "is_savings",
      header: (
        <span className="whitespace-nowrap">
          Sparen
          <Explain>
            Alles wat hierop binnenkomt telt als sparen; wat eraf gaat betekent dat je
            die maand minder hebt gespaard. Deze rekening telt dan niet mee in je
            inkomsten en uitgaven.
          </Explain>
        </span>
      ),
      render: (account) => (
        <span className="flex justify-center" onClick={(event) => event.stopPropagation()}>
          <Switch
            checked={account.is_savings}
            aria-label={`${account.name} is een spaarrekening`}
            onChange={(event) =>
              update.mutate({ id: account.id, patch: { is_savings: event.target.checked } })
            }
          />
        </span>
      ),
    },
  ];

  const compact = mobile && data.length > 5;
  const accountsOf = (bank: string) => data.filter((account) => account.bank === bank);
  const card = (account: Account) => (
    <AccountCard
      className="w-full text-left"
      compact={compact}
      name={account.name}
      iban={account.iban}
      initials={account.bank.slice(0, 2).toUpperCase()}
      balance={account.current_balance !== null ? Number(account.current_balance) : undefined}
      badge={
        account.current_balance !== null ? (
          <span className="whitespace-nowrap caption text-ink-muted">
            {account.balance_is_derived ? "berekend" : "t/m"} {dayLabel(account.balance_as_of ?? "")}
          </span>
        ) : (
          <span className="caption text-ink-muted">beginstand ontbreekt</span>
        )
      }
      onClick={() => setOpenId(account.id)}
    />
  );
  const switches = (account: Account) => (
    <>
      <Switch
        label="In budget"
        checked={account.include_in_budget}
        aria-label={`${account.name} meetellen in budget en rapportage`}
        onChange={(event) =>
          update.mutate({ id: account.id, patch: { include_in_budget: event.target.checked } })
        }
      />
      <Switch
        label="Sparen"
        checked={account.is_savings}
        aria-label={`${account.name} is een spaarrekening`}
        onChange={(event) =>
          update.mutate({ id: account.id, patch: { is_savings: event.target.checked } })
        }
      />
    </>
  );

  return (
    // `space-6` between whole sections; no box around each one.
    <div className="bt-stack" style={{ gap: "var(--space-6)" }}>
      {/* No <h1>: the TopBar already reads "Rekeningen". */}
      <p className="max-w-2xl body-sm text-ink-muted">
        Rekeningen worden automatisch aangemaakt bij de eerste import, op basis van het IBAN.
        Klik op een rekening om de naam, beginstand en instellingen aan te passen.
      </p>

      {data.length === 0 ? (
        <EmptyState
          icon="bank"
          title="Nog geen rekeningen"
          hint="Importeer eerst een bankexport; de rekeningen erin worden vanzelf aangemaakt."
          action={
            <a className="bt-btn bt-btn--primary bt-btn--sm" href="/importeren">
              Naar Importeren
            </a>
          }
        />
      ) : (
        banks.map((bank) => (
          <Section key={bank} title={bank}>
            {mobile ? (
              // Below `bp-md` the table scrolled sideways; the system's pattern there is
              // `AccountCard`. The two switches stay one tap away, under the card, for
              // the same reason they sit in the table row and not in the sheet. Past
              // about five accounts the full cards become a screen of scrolling with one
              // number each, so the system switches to `compact` inside a `ListFrame`.
              compact ? (
                <ListFrame flush>
                  {accountsOf(bank).map((account) => (
                    <div
                      key={account.id}
                      className="border-b border-border-subtle pb-3 last:border-0"
                    >
                      {card(account)}
                      <div className="flex flex-wrap gap-x-6 gap-y-2 px-3">{switches(account)}</div>
                    </div>
                  ))}
                </ListFrame>
              ) : (
                <div className="bt-stack" style={{ gap: "var(--space-4)" }}>
                  {accountsOf(bank).map((account) => (
                    <div key={account.id}>
                      {card(account)}
                      <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2 px-1">{switches(account)}</div>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <DataTable
                caption={`Rekeningen bij ${bank}`}
                columns={columns}
                rows={accountsOf(bank)}
                selectedId={openId ?? undefined}
                onRowClick={(account) => setOpenId(account.id)}
              />
            )}
          </Section>
        ))
      )}

      <p className="max-w-2xl caption text-ink-muted">
        Zet een spaar- of beleggingsrekening uit als je die niet wilt meetellen in je uitgaven.
        De naam die je hier geeft staat overal in de app met de bank ervoor, zoals
        &quot;ASN · Spaarrekening&quot;. Noem een rekening dus naar waar hij voor is, zonder de
        bank.
      </p>

      {open && (
        <AccountSheet
          account={open}
          others={(data ?? []).filter((account) => account.id !== open.id)}
          onClose={() => setOpenId(null)}
          onPatch={(patch) => update.mutate({ id: open.id, patch })}
        />
      )}
    </div>
  );
}
