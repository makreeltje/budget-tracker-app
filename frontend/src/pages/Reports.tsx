import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart,
  ChartLegend,
  DonutChart,
  LineChart,
  foldTail,
  type ChartSlot,
} from "../components/charts";
import { api } from "../lib/api";
import type {
  AccountComparison,
  BalanceHistory,
  CategoryBreakdownRow,
  FixedVariable,
  TrendPoint,
} from "../lib/types";
import { MONTHS, accountLabel, dayLabel, money, toNumber } from "../lib/format";
import {
  Amount,
  Banner,
  Button,
  CategoryChip,
  DatePicker,
  type DateRange,
  EmptyState,
  Explain,
  Field,
  ListFrame,
  Section,
  Segmented,
  Skeleton,
  useIsMobile,
} from "../components/ui";
import { DataTable, type Column } from "../components/DataTable";
import { StatTile } from "../components/cards";

/**
 * The tail bucket. `chart-other` is the system's own neutral for exactly this: the
 * slice that must not impersonate a real series. Unlike a hex it follows the theme.
 */
const OTHER = "var(--chart-other)";


/** `toISOString` converts to UTC first, which in the Netherlands lands on the day
 *  before all evening. */
function localIso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

const today = new Date();
const isoToday = localIso(today);

type Period = { from: string; to: string };

/** The quick periods. Anything else puts the strip on "Aangepast". */
const PERIODS = {
  year: {
    label: "Dit jaar",
    range: (): Period => ({ from: `${today.getFullYear()}-01-01`, to: isoToday }),
  },
  quarter: {
    label: "Dit kwartaal",
    range: (): Period => ({
      from: localIso(new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1)),
      to: isoToday,
    }),
  },
  month: {
    label: "Deze maand",
    range: (): Period => ({
      from: localIso(new Date(today.getFullYear(), today.getMonth(), 1)),
      to: isoToday,
    }),
  },
} as const;

type Quick = keyof typeof PERIODS | "custom";

export default function ReportsPage() {
  const [period, setPeriod] = useState<Period>(PERIODS.year.range);
  const [quick, setQuick] = useState<Quick>("year");
  const [breakdown, setBreakdown] = useState<"ring" | "table">("ring");
  const mobile = useIsMobile();

  const query = { date_from: period.from, date_to: period.to };

  const { data: categories, isLoading } = useQuery({
    queryKey: ["report-categories", query],
    queryFn: () => api.get<CategoryBreakdownRow[]>("/api/reports/categories", query),
  });
  // Deliberately not tied to the period above: a trend is only a trend over a fixed,
  // long run, so this one is always the last 24 months.
  const { data: trend } = useQuery({
    queryKey: ["report-trend"],
    queryFn: () => api.get<TrendPoint[]>("/api/reports/trend", { months: 24 }),
  });
  const { data: accounts } = useQuery({
    queryKey: ["report-accounts", query],
    queryFn: () => api.get<AccountComparison>("/api/reports/accounts", query),
  });
  const { data: split } = useQuery({
    queryKey: ["report-fixed-variable", query],
    queryFn: () => api.get<FixedVariable>("/api/reports/fixed-variable", query),
  });
  const { data: balances } = useQuery({
    queryKey: ["balance-history"],
    queryFn: () => api.get<BalanceHistory>("/api/reports/balance-history"),
  });

  function pickQuick(next: Quick) {
    setQuick(next);
    if (next !== "custom") setPeriod(PERIODS[next].range());
  }

  function setRange(next: DateRange) {
    // "Wissen" on a required report period has no empty state to fall back to, so
    // it resets to the same default a fresh page load starts on rather than
    // leaving the queries below with nothing to ask for.
    if (!next.from || !next.to) {
      setQuick("year");
      setPeriod(PERIODS.year.range());
      return;
    }
    setQuick("custom");
    setPeriod({ from: next.from, to: next.to });
  }

  // The API orders by the net amount, but this page shows what left the account. Those
  // differ wherever money came back (savings, refunds), so ordering on the displayed
  // figure keeps the list and its numbers in step.
  const expenses = (categories ?? [])
    .filter((row) => row.kind !== "income")
    .slice()
    .sort((a, b) => toNumber(b.expense) - toNumber(a.expense));
  const totalExpense = expenses.reduce((sum, row) => sum + toNumber(row.expense), 0);
  const totalIncome = (categories ?? []).reduce((sum, row) => sum + toNumber(row.income), 0);

  const uncategorised = expenses.find((row) => row.category_id === null);
  const uncategorisedShare =
    uncategorised && totalExpense > 0 ? toNumber(uncategorised.expense) / totalExpense : 0;

  const ringData = foldTail(
    expenses.map((row) => ({
      label: row.name,
      value: toNumber(row.expense),
      color: row.color ?? OTHER,
    })),
  );

  // The API pads the window to a full 24 months, so months from before your history
  // starts come back as zeroes. Drawn, those read as "earned and spent nothing that
  // month" instead of "no data yet" - so the run-up of empty months is dropped.
  const trendPoints = (() => {
    if (!trend) return [];
    const first = trend.findIndex(
      (point) => toNumber(point.income) !== 0 || toNumber(point.expense) !== 0,
    );
    return first <= 0 ? trend : trend.slice(first);
  })();

  // End-of-month balance, to draw the actual stand alongside the monthly flows. Built
  // from the same daily series the wealth chart uses, deliberately unfiltered. The
  // points are date-ascending, so the last write for a month is that month's end.
  const balanceByMonth = new Map<string, number>();
  for (const point of balances?.total ?? []) {
    balanceByMonth.set(point.date.slice(0, 7), toNumber(point.balance));
  }

  // By id, not by name: two accounts can share a name, and a shared key made them
  // overwrite each other's balance and gave the tooltip duplicate React keys - rows
  // piled up while hovering and only cleared when the tooltip was opened again.
  const balanceKey = (accountId: number) => `account-${accountId}`;
  const balanceRows = (() => {
    if (!balances) return [];
    const dates = [...new Set(balances.accounts.flatMap((a) => a.points.map((p) => p.date)))]
      .filter((date) => date >= period.from && date <= period.to)
      .sort();
    return dates.map((date) => {
      const row: Record<string, string | number> = { date };
      for (const account of balances.accounts) {
        const point = account.points.find((p) => p.date === date);
        // Only present from the date its own history starts: nothing is invented
        // before that, so the line simply has not begun yet.
        if (point) row[balanceKey(account.account_id)] = toNumber(point.balance);
      }
      const total = balances.total.find((p) => p.date === date);
      if (total) row["Totaal"] = toNumber(total.balance);
      return row;
    });
  })();

  const periodCaption = quick === "custom" ? "in de gekozen periode" : PERIODS[quick].label.toLowerCase();

  return (
    // `space-6` between whole sections, which is what the system separates them with.
    // There is no box around each one: `bt-card` exists once in the bundle, inside
    // `BudgetCard`, for one budget that tiles in a grid - not as a page wrapper.
    <div className="bt-stack" style={{ gap: "var(--space-6)" }}>
      {/* A toolbar: it acts on everything below it rather than being one of the
          things below it. */}
      <div className="flex flex-wrap items-end gap-3">
        <Segmented
          value={quick}
          onChange={pickQuick}
          options={[
            ...Object.entries(PERIODS).map(([value, entry]) => ({
              value: value as Quick,
              label: entry.label,
            })),
            { value: "custom" as Quick, label: "Aangepast" },
          ]}
        />
        <Field label="Periode">
          <DatePicker range value={{ from: period.from, to: period.to }} onChange={(value) => setRange(value as DateRange)} />
        </Field>
      </div>

      {uncategorisedShare > 0.15 && (
        <Banner
          tone="warning"
          title="Een groot deel heeft nog geen categorie"
          action={
            <Link className="bt-btn bt-btn--ghost bt-btn--sm" to="/transacties?inbox=1">
              Werk je inbox weg
            </Link>
          }
        >
          {Math.round(uncategorisedShare * 100)}% van je uitgaven staat op Te categoriseren.
          Zolang dat zo is zegt de verdeling hieronder weinig.
        </Banner>
      )}

      {/* The period in four figures, before any chart: the number is the interface. */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Uitgegeven" value={totalExpense} caption={periodCaption} />
        <StatTile label="Ontvangen" value={totalIncome} caption={periodCaption} />
        <StatTile
          label="Netto"
          value={totalIncome - totalExpense}
          // The one figure here that lands either side of zero, so the only one that
          // carries a sign.
          sign="always"
          tone={totalIncome - totalExpense < 0 ? "negative" : "positive"}
          caption="ontvangen min uitgegeven"
        />
        <StatTile
          label={
            <>
              Vaste lasten
              <Explain>
                Uitgaven die bij een herkende terugkerende reeks horen. Een vaste
                last die de app nog niet als reeks herkent telt als variabel, dus dit
                is een ondergrens — het beweert nooit dat je meer vastzit dan je
                doet.
              </Explain>
            </>
          }
          value={split ? toNumber(split.median_fixed) : 0}
          caption="mediaan per maand"
        />
      </div>

      <Section
        title="Waar het geld heen ging"
        note={periodCaption}
        action={
          expenses.length > 0 && (
            // Every chart ships a table view; a ring cannot show a long tail and this
            // one holds every category.
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setBreakdown(breakdown === "ring" ? "table" : "ring")}
            >
              {breakdown === "ring" ? "Toon als tabel" : "Toon als ring"}
            </Button>
          )
        }
      >
        {isLoading ? (
          <Skeleton width="100%" height={200} />
        ) : expenses.length === 0 ? (
          <EmptyState
            icon="donut"
            title="Geen uitgaven in deze periode"
            hint="Kies een andere periode hierboven, of importeer eerst een bankexport."
          />
        ) : breakdown === "ring" ? (
          /* The ring answers "on what"; the legend beside it carries the amounts,
             because an arc cannot show a value and reading its angle is harder than
             reading a number. */
          <DonutChart
            data={ringData}
            size={232}
            centerLabel="Uitgegeven"
            centerValue={totalExpense}
            ariaLabel="Uitgaven per categorie"
          />
        ) : (
          <DataTable
            caption="Uitgaven per categorie"
            columns={breakdownColumns(totalExpense)}
            rows={expenses.map((row) => ({ ...row, id: row.name }))}
          />
        )}
      </Section>

      {split && split.months.length > 0 && (
        <Section
          title="Vast en variabel"
          note="Vaste lasten horen bij een herkende terugkerende reeks; de rest is variabel"
          explain={
            <Explain>
              Het verschil zegt hoeveel je eigenlijk kúnt bijsturen — je vaste
              lasten staan grotendeels vast, je variabele uitgaven niet. Een vaste
              last die de app nog niet als reeks herkent telt als variabel, dus
              het vaste deel is een ondergrens.
            </Explain>
          }
          action={
            split.series.confirmed < split.series.total && (
              <Link className="caption text-accent" to="/terugkerend">
                {split.series.total - split.series.confirmed} reeksen te bevestigen
              </Link>
            )
          }
        >
          {/* Stacked, not side by side: the fixed part is a floor the variable part
              sits on top of, and the floor barely moves while the top does. Two
              separate bars would hide exactly that. The legend carries both medians,
              which is where a stack's figures belong. */}
          <BarChart
            data={split.months.map((row) => ({
              label: `${MONTHS[row.month - 1]} ${String(row.year).slice(2)}`,
              segments: [
                { key: "Vast", value: toNumber(row.fixed), color: "var(--accent)" },
                { key: "Variabel", value: toNumber(row.variable), color: "var(--warning)" },
              ],
            }))}
            height={256}
            ariaLabel="Vaste en variabele lasten per maand"
            legend={
              <ChartLegend
                items={[
                  { label: "Vast", color: "var(--accent)", value: money(split.median_fixed) },
                  { label: "Variabel", color: "var(--warning)", value: money(split.median_variable) },
                ]}
              />
            }
          />
        </Section>
      )}

      <Section
        title="Trend"
        note="Altijd de laatste 24 maanden, los van de periode hierboven"
        explain={
          <Explain>
            Een trend is pas een trend over een vaste, lange reeks. Netto is wat
            die maand zelf overhield (inkomsten min uitgaven); Saldo is wat er aan
            het eind van die maand op je rekeningen stond. Een negatieve
            nettomaand die het saldo nauwelijks raakt heb je uit je buffer
            betaald; zakt het saldo mee, dan teerde je echt in.
          </Explain>
        }
      >
        {!trend ? (
          <Skeleton width="100%" height={320} />
        ) : (
          <LineChart
            height={320}
            ariaLabel="Inkomsten, uitgaven, netto en saldo over 24 maanden"
            xKey="label"
            rows={trendPoints.map((point) => {
              const month = `${point.year}-${String(point.month).padStart(2, "0")}`;
              return {
                label: `${MONTHS[point.month - 1]} ${String(point.year).slice(2)}`,
                Inkomsten: toNumber(point.income),
                Uitgaven: toNumber(point.expense),
                // "Netto" is what the month itself netted; "Saldo" is what was actually
                // there. Keeping the two names apart is the whole point of this chart.
                Netto: toNumber(point.net),
                // Missing rather than 0 where no balance is known, so the line simply
                // does not start yet instead of dropping to the floor.
                Saldo: balanceByMonth.get(month) ?? null,
              };
            })}
            series={[
              { key: "Inkomsten", color: "var(--positive)" },
              { key: "Uitgaven", color: "var(--negative)" },
              { key: "Netto", color: "var(--accent)" },
              // Same weight and colour as "Totaal" in the wealth chart, so the two
              // charts read as showing the same thing.
              { key: "Saldo", color: "var(--ink-primary)", width: 2.5, connectNulls: true },
            ]}
          />
        )}
      </Section>

      <Section
        title="Vermogen"
        note="Saldo per rekening en gecombineerd"
        explain={
          <Explain>
            Voor ASN komt het saldo uit wat de bank bij elke transactie
            meestuurt. Voor een bank die dat niet doet (KNAB) wordt het berekend
            uit de beginstand die je bij Rekeningen invult, plus alle transacties
            daarna — een rekening zonder beginstand staat hier dus niet in.
          </Explain>
        }
      >
        {!balances ? (
          <Skeleton width="100%" height={320} />
        ) : balances.accounts.length === 0 ? (
          <EmptyState
            icon="bank"
            title="Nog geen saldogegevens"
            hint="Vul bij Rekeningen een beginstand in, dan rekent de app het saldo uit."
            action={
              <Link className="bt-btn bt-btn--primary bt-btn--sm" to="/rekeningen">
                Naar Rekeningen
              </Link>
            }
          />
        ) : (
          <LineChart
            height={320}
            ariaLabel="Saldo per rekening en gecombineerd"
            xKey="date"
            rows={balanceRows}
            // "1 sep" rather than "01-09-2026": the system asks for `d MMM` in a list,
            // and a narrower label also means more of them fit on the axis.
            formatX={dayLabel}
            series={[
              ...balances.accounts.map((account, index) => ({
                key: balanceKey(account.account_id),
                label: accountLabel(account.bank, account.account_name),
                // The eight slots in order, a ninth account folding into chart-other.
                // They were chosen against lightness, chroma, CVD-separation and
                // contrast checks in both themes *in this order*, which is exactly the
                // guarantee eight lines on one chart need.
                slot: (index < 8 ? index + 1 : 0) as ChartSlot,
                width: 1.5,
                // A balance only moves when a transaction lands, so it is held until
                // the next point rather than sloped towards it.
                curve: "stepAfter" as const,
                connectNulls: true,
              })),
              {
                key: "Totaal",
                color: "var(--ink-primary)",
                width: 2.5,
                curve: "stepAfter" as const,
                connectNulls: true,
              },
            ]}
          />
        )}
      </Section>

      <Section
        title="Per rekening"
        note="Binnen de gekozen periode"
        explain={
          <Explain>
            Netto is inkomsten min uitgaven binnen de periode, exclusief
            overboekingen tussen je eigen rekeningen — dat is dus geen
            rekeningsaldo. Een rekening die vooral via zo'n overboeking wordt
            gevuld kan daardoor sterk negatief lijken terwijl het werkelijke
            saldo stabiel blijft. Huidig saldo is het echte saldo.
          </Explain>
        }
      >
        {!accounts ? (
          <Skeleton width="100%" height={200} />
        ) : accounts.accounts.length === 0 ? (
          <EmptyState
            icon="transactions"
            title="Geen transacties in deze periode"
            hint="Kies een andere periode hierboven."
          />
        ) : (
          // Two tables, each its own surface - they answer different questions and a
          // shared frame would read as one table with a stray header row in it.
          mobile ? (
            // Rows on a phone: the six columns scrolled sideways inside their frame, with
            // Netto and Huidig saldo out of view and nothing hinting there was more.
            <div className="bt-stack" style={{ gap: "var(--space-4)" }}>
              {[
                accounts.banks.map((bank) => ({ key: bank.bank, title: bank.bank, sub: null, ...bank })),
                accounts.accounts.map((a) => ({
                  key: String(a.account_id),
                  title: accountLabel(a.bank, a.name),
                  sub: a.iban,
                  ...a,
                })),
              ].map((rows, list) => (
                <ListFrame key={list} flush>
                  {rows.map((row) => (
                    <div
                      key={row.key}
                      className="flex items-start gap-3 border-b border-border-subtle px-4 py-3 last:border-0"
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className={list === 0 ? "subheading" : "body-sm"}>{row.title}</span>
                        {row.sub && <span className="mono-sm truncate text-ink-muted">{row.sub}</span>}
                        <span className="caption text-ink-muted">
                          in {money(row.income)} · uit {money(row.expense)} · {row.count} transacties
                        </span>
                      </span>
                      <span className="flex flex-col items-end gap-0.5">
                        <Amount value={row.net} sign="always" />
                        <span className="caption whitespace-nowrap text-ink-muted">
                          {row.current_balance === null ? (
                            "saldo onbekend"
                          ) : (
                            <>
                              saldo <Amount value={row.current_balance} sign="none" size="sm" />
                            </>
                          )}
                        </span>
                      </span>
                    </div>
                  ))}
                </ListFrame>
              ))}
            </div>
          ) : (
          <div className="bt-stack" style={{ gap: "var(--space-4)" }}>
            <DataTable
              caption="Totalen per bank"
              columns={bankColumns}
              rows={accounts.banks.map((bank) => ({ ...bank, id: bank.bank }))}
            />
            <DataTable
              caption="Totalen per rekening"
              columns={accountColumns}
              rows={accounts.accounts.map((a) => ({ ...a, id: a.account_id }))}
            />
          </div>
          )
        )}
      </Section>
    </div>
  );
}

/** The breakdown as a table - the "Toon als tabel" view of the ring. Unlike the ring
 *  it holds every category, so the tail is readable rather than folded. */
function breakdownColumns(total: number): Column<CategoryBreakdownRow & { id: string }>[] {
  return [
    {
      key: "name",
      header: "Categorie",
      render: (row) => <CategoryChip label={row.name} color={row.color ?? OTHER} />,
    },
    {
      key: "expense",
      header: "Uitgegeven",
      numeric: true,
      render: (row) => <Amount value={row.expense} sign="none" />,
    },
    {
      key: "share",
      header: "Aandeel",
      numeric: true,
      render: (row) =>
        total === 0 ? "—" : `${Math.round((toNumber(row.expense) / total) * 100)}%`,
    },
    { key: "count", header: "Transacties", numeric: true },
  ];
}

/** The five columns both account tables share; only the leading cell differs. */
function moneyColumns<
  R extends {
    income: string;
    expense: string;
    net: string;
    current_balance: string | null;
    count: number;
  },
>(explainMissingBalance: boolean): Column<R>[] {
  return [
    {
      key: "income",
      header: "Inkomsten",
      numeric: true,
      // Fixed widths on every money column: the bank and account tables share these
      // columns but not their first one, and on auto widths their columns landed
      // 150px apart. The first column of each absorbs what is left.
      width: MONEY_COLUMN,
      render: (r) => <Amount value={r.income} sign="none" />,
    },
    {
      key: "expense",
      header: "Uitgaven",
      numeric: true,
      width: MONEY_COLUMN,
      render: (r) => <Amount value={r.expense} sign="none" />,
    },
    {
      key: "net",
      header: "Netto",
      numeric: true,
      width: MONEY_COLUMN,
      // The one column that lands either side of zero, so the only one that carries a
      // sign - a column must not mix sign modes.
      render: (r) => <Amount value={r.net} sign="always" />,
    },
    {
      key: "current_balance",
      header: "Huidig saldo",
      numeric: true,
      width: MONEY_COLUMN,
      render: (r) =>
        r.current_balance === null ? (
          <span className="text-ink-muted">
            —
            {explainMissingBalance && (
              <Explain>
                Deze bank stuurt geen saldo per transactie mee. Vul bij Rekeningen
                een beginstand in, dan rekent de app het saldo uit.
              </Explain>
            )}
          </span>
        ) : (
          <Amount value={r.current_balance} sign="none" />
        ),
    },
    { key: "count", header: "Transacties", numeric: true, width: "7rem" },
  ];
}

const MONEY_COLUMN = "9.5rem";

const bankColumns: Column<AccountComparison["banks"][number] & { id: string }>[] = [
  {
    key: "bank",
    header: "Bank",
    width: "100%",
    render: (row) => <span className="subheading">{row.bank}</span>,
  },
  ...moneyColumns<AccountComparison["banks"][number] & { id: string }>(false),
];

const accountColumns: Column<AccountComparison["accounts"][number] & { id: number }>[] = [
  {
    key: "name",
    header: "Rekening",
    width: "100%",
    render: (row) => (
      <span className="flex flex-col">
        <span>{accountLabel(row.bank, row.name)}</span>
        {/* Mono, because an IBAN is a string a person compares character by character -
            that is what the system reserves the mono face for. */}
        <span className="mono-sm text-ink-muted">{row.iban}</span>
      </span>
    ),
  },
  ...moneyColumns<AccountComparison["accounts"][number] & { id: number }>(true),
];
