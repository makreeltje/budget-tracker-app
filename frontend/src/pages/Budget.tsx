import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { BudgetCategoryRow, BudgetOverview } from "../lib/types";
import { MONTHS, MONTHS_LONG, amount, money, moneyWhole, capitalize, toNumber } from "../lib/format";
import {
  Amount,
  Banner,
  Button,
  CategoryChip,
  Checkbox,
  ErrorBanner,
  Explain,
  IconButton,
  Segmented,
  Select,
  Skeleton,
} from "../components/ui";
import { DataTable, type Column } from "../components/DataTable";
import { BudgetCard, StatTile } from "../components/cards";

/** A category with no colour of its own. `chart-other` is the design system's own
 *  neutral for exactly this, and unlike a hardcoded hex it follows the theme. */
const NEUTRAL = "var(--chart-other)";

/**
 * Reads what a person typed, in either convention.
 *
 * The system asks for both: "Accept both `,` and `.` as the decimal separator and both
 * as thousands separators when parsing; display always follows the Dutch convention."
 * So "1.600,00", "1600,00", "1600.00" and "1600" all have to mean the same thing. The
 * rule that separates the two roles is position: the last separator in the string is
 * the decimal one, anything before it groups thousands.
 */
function parseAmount(input: string): number | null {
  const trimmed = input.trim();
  if (trimmed === "") return null;
  const lastSeparator = Math.max(trimmed.lastIndexOf(","), trimmed.lastIndexOf("."));
  const whole =
    lastSeparator === -1 ? trimmed : trimmed.slice(0, lastSeparator).replace(/[.,\s]/g, "");
  const fraction = lastSeparator === -1 ? "" : trimmed.slice(lastSeparator + 1);
  // A "separator" with three digits behind it was grouping, not a decimal point:
  // "1.600" is sixteen hundred, not one euro sixty.
  const number =
    lastSeparator !== -1 && /^\d{3}$/.test(fraction)
      ? Number(`${whole}${fraction}`)
      : Number(`${whole}.${fraction || "0"}`);
  return Number.isNaN(number) ? null : number;
}

/** One editable budget cell. Saves on blur, so typing never fires a request per key. */
function BudgetInput({
  value,
  align = "grid",
  onSave,
  onClear,
}: {
  value: string | null;
  /** "grid" is the bare cell in the year matrix; "right" is a field in a card, where
   *  there is room for a real outline and the amount is not one of eighty. */
  align?: "grid" | "right";
  onSave: (amount: string) => void;
  onClear: () => void;
}) {
  // Three states. At rest the cell shows whole euros - a budget is a target, not a
  // transaction, and a target doesn't need cent-level precision to read. Focused,
  // the exact figure appears, cents and the thousands dot both off: "1600,00" is
  // what a person actually types, and dropping the dot is what makes room to see
  // the whole figure while editing rather than losing its last digit. While you
  // type it shows literally what you typed, so a half-finished "12," survives.
  const [draft, setDraft] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const display =
    draft ?? (value === null ? "" : editing ? amount(value).replace(/\./g, "") : moneyWhole(value));
  useEffect(() => setDraft(null), [value]);

  const shared = {
    value: display,
    inputMode: "decimal" as const,
    placeholder: "—",
    onFocus: () => setEditing(true),
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setDraft(event.target.value),
    onBlur: () => {
      const typed = draft;
      setDraft(null);
      setEditing(false);
      if (typed === null) return;
      if (typed.trim() === "") {
        // Emptying a cell removes the budget; zero would mean "nothing may be spent".
        if (value !== null) onClear();
        return;
      }
      const parsed = parseAmount(typed);
      // Unparseable input rolls back rather than saving a guess; setDraft(null)
      // above already put the stored value back on screen.
      if (parsed === null) return;
      if (value !== null && parsed === Number(value)) return;
      onSave(String(parsed));
    },
  };

  // The focus ring is deliberately left alone: the system calls it "the one 2px
  // stroke in the system" and says never to remove it or swap it for a colour
  // change. This field used to do exactly that - `focus:outline-none` with an accent
  // border instead - and a keyboard sweep of the page found eleven cells with no
  // ring at all.
  if (align === "grid") {
    // Not `AmountInput variant="cell"` as-is: that variant inherits `bt-input`'s
    // `ink-primary`/14px, which made the budget line bigger and the same full-
    // strength colour as the actual figure above it - the opposite of what a
    // "what you're comparing against" line should be. `.bt-budget-grid
    // .bt-input--cell` in design-system.css pulls it down to the same muted
    // `.caption` treatment `CellFigures`' read-only budget line already has.
    // (A version of this once split the € into its own left-pinned span so it
    // would never drift with the digit count - measurably consistent, but next
    // to an empty cell it left a lone "€" with nothing after it, and across a
    // row of narrow columns the repeated symbol read as a picket fence rather
    // than a number. Reverted: the € stays part of one right-aligned string.)
    return <input className="bt-input bt-input--amount bt-input--cell" aria-label="Begroot bedrag" {...shared} />;
  }

  // The "right" card field keeps its own bespoke border: it has room for a real
  // outline and is not one of eighty, so the width problem "cell" solves does not
  // apply here.
  return (
    <input
      className="amount-sm w-full rounded-sm border border-border-strong bg-transparent px-2 py-1 text-right text-ink-primary hover:border-border-default focus-visible:border-accent"
      aria-label="Begroot bedrag"
      {...shared}
    />
  );
}

/**
 * Colour for an amount measured against its budget.
 *
 * Spending more than budgeted is bad; earning more than budgeted is good, so income
 * categories read the other way round.
 */
function tone(row: BudgetCategoryRow, budget: string | null, actual: string): string {
  // Nothing happened, or nothing to measure against: stay quiet rather than colour
  // the whole grid for its own sake.
  if (toNumber(actual) === 0) return "text-ink-muted";
  if (budget === null) return "text-ink-primary";
  const difference = toNumber(budget) - toNumber(actual);
  const favourable = row.kind === "income" ? difference <= 0 : difference >= 0;
  return favourable ? "text-positive" : "text-negative";
}

/**
 * One cell: the big figure is what actually happened, the small one under it what was
 * budgeted. Both right-aligned on tabular numerals so a row of twelve lines up on the
 * decimal comma - the system's "never set an amount in body" rule, applied to a grid.
 */
function CellFigures({
  actual,
  budget,
  tone = "",
}: {
  actual: number | string;
  budget: number | string | null;
  tone?: string;
}) {
  return (
    <>
      <div className={`amount-sm ${tone}`}>{toNumber(actual) === 0 ? "—" : money(actual)}</div>
      <div className="caption text-ink-muted">{budget === null ? "—" : moneyWhole(budget)}</div>
    </>
  );
}

/**
 * One month, as a card per category.
 *
 * Why this exists next to the year matrix, measured on the real data rather than
 * assumed: of 27 categories, 10 carry a standard monthly budget and exactly *one*
 * cell in all of 2026 departs from it. The matrix of 288 cells is there for an
 * exception that happens about once a year; this is the view for the other 364 days.
 */
function MonthView({
  rows,
  month,
  onMonth,
  onSave,
  onClear,
}: {
  rows: BudgetCategoryRow[];
  month: number;
  onMonth: (month: number) => void;
  onSave: (categoryId: number, month: number, amount: string) => void;
  onClear: (categoryId: number, month: number) => void;
}) {
  // Budgeted first and closest to its limit at the top, so what needs attention is
  // what you see; categories without a budget sit underneath in their own order.
  const ordered = [...rows].sort((a, b) => {
    const cell = (row: BudgetCategoryRow) => row.months[month - 1];
    const aHas = cell(a).budget !== null;
    const bHas = cell(b).budget !== null;
    if (aHas !== bHas) return aHas ? -1 : 1;
    if (!aHas) return toNumber(cell(b).actual) - toNumber(cell(a).actual);
    const share = (row: BudgetCategoryRow) => {
      const c = cell(row);
      const limit = toNumber(c.budget);
      return limit > 0 ? toNumber(c.actual) / limit : 0;
    };
    return share(b) - share(a);
  });

  return (
    <div className="space-y-4">
      {/* Framed like the month picker on Overzicht; the year is left out because the
          year selector on the page's own header row already carries it. */}
      <div className="flex w-fit items-center gap-1 rounded-md border border-border-default px-1">
        <IconButton
          icon="chevron-left"
          label="Vorige maand"
          disabled={month === 1}
          onClick={() => onMonth(month - 1)}
        />
        <span className="min-w-[8rem] px-1 text-center subheading">
          {capitalize(MONTHS_LONG[month - 1])}
        </span>
        <IconButton
          icon="chevron-right"
          label="Volgende maand"
          disabled={month === 12}
          onClick={() => onMonth(month + 1)}
        />
      </div>

      {/* One column on mobile, two from bp-lg, three on a wide desktop - the grid the
          design system specifies for these cards. */}
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {ordered.map((row) => {
          const cell = row.months[month - 1];
          const field = (
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
              <span className="caption text-ink-muted">Budget deze maand</span>
              <span className="w-28">
                <BudgetInput
                  value={cell.budget}
                  align="right"
                  onSave={(value) => onSave(row.category_id, cell.month, value)}
                  onClear={() => onClear(row.category_id, cell.month)}
                />
              </span>
            </div>
          );

          // No budget is not a budget of zero, and `BudgetCard` cannot say the
          // difference: every state `ProgressMeter` knows assumes a limit exists, so a
          // category without one reported "€ 640,50 over het budget" while also
          // showing that same figure as if it were still available. Without a limit
          // the only honest figure is what was spent.
          if (cell.budget === null) {
            // Money on an income category is received, not spent; savings are set aside
            // (the same word the Sparen tile uses).
            const verb =
              row.kind === "income" ? "ontvangen" : row.kind === "savings" ? "opzijgezet" : "uitgegeven";
            return (
              <div
                key={row.category_id}
                className="bt-card"
                style={{ padding: "var(--space-3) var(--space-4)" }}
              >
                <div
                  className="bt-card__head"
                  style={{ alignItems: "center", marginBottom: "var(--space-2)" }}
                >
                  <CategoryChip label={row.name} color={row.color ?? NEUTRAL} />
                  <Amount value={toNumber(cell.actual)} sign="none" size="lg" tone="muted" />
                </div>
                <p className="caption text-ink-muted">
                  {toNumber(cell.actual) === 0 ? `Niets ${verb}` : verb} · nog geen budget
                </p>
                {field}
              </div>
            );
          }

          return (
            <BudgetCard
              key={row.category_id}
              category={row.name}
              color={row.color ?? NEUTRAL}
              spent={toNumber(cell.actual)}
              limit={toNumber(cell.budget)}
            >
              {field}
            </BudgetCard>
          );
        })}
      </div>
    </div>
  );
}

/** Placeholders at the size of what they replace, never a spinner over an empty page. */
function BudgetSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Budget laden">
      <Skeleton width={220} height={24} />
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="bt-stat">
            <Skeleton width="45%" height={12} />
            <Skeleton width="70%" height={24} />
            <Skeleton width="55%" height={12} />
          </div>
        ))}
      </div>
      <Skeleton width="100%" height={420} />
    </div>
  );
}

export default function BudgetPage() {
  const queryClient = useQueryClient();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [hideEmpty, setHideEmpty] = useState(false);
  // Per maand is de standaard, omdat dat het werk is dat er werkelijk gebeurt: van de
  // 27 categorieën dragen er 10 een standaard maandbudget en wijkt precies één cel in
  // heel 2026 daarvan af. Het jaar is er om te overzien, niet om in te typen.
  const [view, setView] = useState<"month" | "year">("month");
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);

  // Which years to offer comes from the data, not from a window around today: a
  // hardcoded list stops offering the current year the moment the app outlives it.
  const { data: years } = useQuery({
    queryKey: ["report-years"],
    queryFn: () => api.get<number[]>("/api/reports/years"),
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ["budget-overview", year],
    queryFn: () => api.get<BudgetOverview>("/api/reports/budget-overview", { year }),
  });

  // Next year is always offered on top, so you can budget ahead before a single
  // transaction has been booked in it. The year being viewed is kept in the list too,
  // so a deep-linked year never shows an empty selector.
  const yearOptions = [...new Set([currentYear + 1, year, ...(years ?? [currentYear])])].sort(
    (a, b) => b - a,
  );

  const save = useMutation({
    mutationFn: (payload: { category_id: number; month: number; amount: string }) =>
      api.put("/api/budgets", { ...payload, year }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["budget-overview"] }),
  });

  const clear = useMutation({
    mutationFn: (cell: { category_id: number; month: number }) =>
      api.delete("/api/budgets/cell", { ...cell, year }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["budget-overview"] }),
  });

  const copyYear = useMutation({
    mutationFn: () => api.post("/api/budgets/copy-year", { from_year: year - 1, to_year: year }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["budget-overview"] }),
  });

  const rows = useMemo(() => {
    if (!data) return [];
    const visible = hideEmpty
      ? data.categories.filter(
          (row) => toNumber(row.total_actual) !== 0 || toNumber(row.total_budget) !== 0,
        )
      : data.categories;
    // `id` is what DataTable keys on; the category id is the stable one.
    return visible.map((row) => ({ ...row, id: row.category_id }));
  }, [data, hideEmpty]);

  // Column totals across the categories on screen, so the footer matches the table.
  const monthTotals = useMemo(() => {
    return Array.from({ length: 12 }, (_, index) => {
      let budget = 0;
      let actual = 0;
      for (const row of rows) {
        // Expenses only. This row is headed "Totaal uitgaven", and summing savings into
        // it made the footer disagree with its own label - and with the tile above.
        if (row.kind !== "expense") continue;
        const cell = row.months[index];
        if (cell.budget !== null) budget += toNumber(cell.budget);
        actual += toNumber(cell.actual);
      }
      return { budget, actual };
    });
  }, [rows]);

  // Two synthetic rows for the footer, shaped as real `BudgetCategoryRow`s (not
  // markup) so the same `Column[]` describes body and footer, per v9's own
  // `footer: R[]` + `Column.footer(row)` API - "a footer row is a real R". The
  // fields the footer cells actually use (`months[].budget/actual`,
  // `total_actual`, `total_budget`) are populated for real; everything else is a
  // sentinel `category_id` the column footers below switch on, since neither row
  // is a category with a `kind` or a `color`.
  const TOTALS_ROW_ID = -1;
  const UNCATEGORISED_ROW_ID = -2;
  const footerRows: (BudgetCategoryRow & { id: number })[] = data
    ? [
        {
          id: TOTALS_ROW_ID,
          category_id: TOTALS_ROW_ID,
          name: "Totaal uitgaven",
          kind: "expense",
          color: null,
          months: monthTotals.map((total, index) => ({
            month: index + 1,
            budget: total.budget === 0 ? null : String(total.budget),
            actual: String(total.actual),
            difference: null,
            percentage: null,
          })),
          total_budget: data.totals.expense_budget,
          total_actual: data.totals.expense_actual,
          difference: data.totals.expense_difference,
          percentage: null,
        },
        {
          id: UNCATEGORISED_ROW_ID,
          category_id: UNCATEGORISED_ROW_ID,
          name: "Te categoriseren",
          kind: "expense",
          color: null,
          months: data.uncategorised.months.map((cell) => ({
            month: cell.month,
            budget: null,
            actual: cell.expense,
            difference: null,
            percentage: null,
          })),
          total_budget: "0",
          total_actual: data.uncategorised.total_expense,
          difference: "0",
          percentage: null,
        },
      ]
    : [];

  // Built here rather than inline in the JSX: twelve of the fourteen are the same
  // column with a different index, and writing them out would hide that.
  const columns: Column<BudgetCategoryRow>[] = data
    ? [
        {
          key: "name",
          header: "Categorie",
          render: (row) => <CategoryChip label={row.name} color={row.color ?? NEUTRAL} />,
          footer: (row) =>
            row.category_id === UNCATEGORISED_ROW_ID ? (
              <span className="text-ink-muted">
                {row.name}
                <Explain>
                  Transacties op een budgetrekening die nog geen categorie hebben.
                  Interne overboekingen tellen hier niet mee, en alles op een rekening
                  die je als spaarrekening hebt gemarkeerd ook niet — dat staat al
                  onder Sparen.
                </Explain>
              </span>
            ) : (
              row.name
            ),
        },
        ...MONTHS.map((month, index) => ({
          key: `m${index}`,
          header: month,
          numeric: true,
          render: (row: BudgetCategoryRow) => {
            const cell = row.months[index];
            return (
              <>
                <div className={`amount-sm ${tone(row, cell.budget, cell.actual)}`}>
                  {toNumber(cell.actual) === 0 ? "—" : money(cell.actual)}
                </div>
                <BudgetInput
                  value={cell.budget}
                  onSave={(value) =>
                    save.mutate({ category_id: row.category_id, month: cell.month, amount: value })
                  }
                  onClear={() => clear.mutate({ category_id: row.category_id, month: cell.month })}
                />
              </>
            );
          },
          footer: (row: BudgetCategoryRow) => {
            const cell = row.months[index];
            if (row.category_id === UNCATEGORISED_ROW_ID) {
              return (
                <span className="text-ink-muted">
                  {toNumber(cell.actual) === 0 ? "—" : money(cell.actual)}
                </span>
              );
            }
            const budget = toNumber(cell.budget);
            const actual = toNumber(cell.actual);
            return (
              <CellFigures
                actual={cell.actual}
                budget={cell.budget}
                tone={budget === 0 || actual === 0 ? "" : actual > budget ? "text-negative" : "text-positive"}
              />
            );
          },
        })),
        {
          key: "total",
          header: "Totaal",
          numeric: true,
          render: (row) => (
            <CellFigures
              actual={row.total_actual}
              budget={toNumber(row.total_budget) === 0 ? null : row.total_budget}
              tone={tone(row, toNumber(row.total_budget) === 0 ? null : row.total_budget, row.total_actual)}
            />
          ),
          footer: (row) =>
            row.category_id === UNCATEGORISED_ROW_ID ? (
              <span className="text-ink-muted">{money(row.total_actual)}</span>
            ) : (
              <CellFigures actual={row.total_actual} budget={row.total_budget} />
            ),
        },
      ]
    : [];

  if (isLoading || !data) return <BudgetSkeleton />;

  return (
    <div className="space-y-6">
      {/* The description is capped: left to grow it eats the whole row, which pushed
          the controls onto their own line and then wrapped them one per line. */}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        {/* No <h1> here: the TopBar is the page heading, and "Budget 2026" above a
            topbar already reading "Budget" said it twice. The year it added is in the
            year picker on this same row. */}
        <div className="max-w-xl">
          <p className="body-sm text-ink-muted">
            {view === "month"
              ? "Eén kaart per categorie, met wat er deze maand nog over is. Vul een bedrag in bij Budget deze maand; leegmaken haalt het budget weg."
              : "Per maand het werkelijke bedrag, met daaronder wat je had begroot. Klik op het kleine getal om het aan te passen; leegmaken haalt het budget weg."}
          </p>
        </div>
        {/* Wraps instead of holding its width: three controls side by side need more
            room than a phone has, and shrink-0 made them push the page instead. */}
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: "month", label: "Per maand" },
              { value: "year", label: "Heel jaar" },
            ]}
          />
          <label className="flex items-center gap-2 whitespace-nowrap body-sm text-ink-muted">
            <Checkbox checked={hideEmpty} onChange={(event) => setHideEmpty(event.target.checked)} />
            Lege categorieën verbergen
          </label>
          <Select
            className="w-28"
            ariaLabel="Jaar"
            value={year}
            onChange={(next) => setYear(Number(next))}
            options={yearOptions.map((option) => ({ value: String(option), label: String(option) }))}
          />
          <Button onClick={() => copyYear.mutate()} disabled={copyYear.isPending}>
            Kopieer {year - 1}
          </Button>
          <Explain>{`Neemt de budgetten van ${year - 1} over naar ${year}. Wat je hier al had ingevuld blijft staan — alleen lege maanden worden aangevuld, dus je kunt dit veilig nog eens doen.`}</Explain>
        </div>
      </div>

      <ErrorBanner error={error ?? save.error ?? clear.error ?? copyYear.error} />

      {toNumber(data.totals.expense_budget) === 0 && (
        // `info`, not `warning`: nothing is wrong, there is just nothing here yet. An
        // informational banner is the one kind the system allows an action on without
        // demanding one, and the action is the fastest way out of the empty state.
        <Banner
          tone="info"
          title={`Voor ${year} is nog niets begroot`}
          action={
            <Button
              size="sm"
              variant="ghost"
              onClick={() => copyYear.mutate()}
              disabled={copyYear.isPending}
            >
              Neem {year - 1} over
            </Button>
          }
        >
          Klik op het kleine getal onder een bedrag om een maandbudget in te vullen. Een
          categorie die elke maand hetzelfde mag kosten geef je bij Categorieën een standaard
          maandbudget, dan vult hij zichzelf.
        </Banner>
      )}

      {/* Five across from bp-xl, which is one past the four the design system asks
          for. A deliberate exception, and measured rather than assumed: the widest
          figure these tiles carry is 118px, so a tile needs 150px with its padding and
          five of them plus the gaps need 814px - against 1142px available. They fit
          without crowding, and wrapping them to a second row read as a mistake rather
          than as a grouping. Below bp-xl they wrap, three and then two - also on a phone,
          where the design system puts tiles two to a row. */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        <StatTile
          label={
            <>
              Begroot
              <Explain>
                Per maand telt het bedrag in de cel, en staat die leeg dan het
                standaard maandbudget van de categorie. Een lege cel betekent 'geen
                budget' en telt niet mee; een cel met 0 betekent 'hier mag niets
                heen' en telt wel mee.
              </Explain>
            </>
          }
          value={toNumber(data.totals.expense_budget)}
          caption={`uitgaven in ${year}`}
        />
        <StatTile
          label="Werkelijk"
          value={toNumber(data.totals.expense_actual)}
          caption={`uitgaven in ${year}`}
        />
        <StatTile
          label="Verschil"
          value={toNumber(data.totals.expense_difference)}
          // Either side of zero is a real outcome here, so the figure carries its sign.
          sign="always"
          tone={toNumber(data.totals.expense_difference) < 0 ? "negative" : "positive"}
          caption={
            `${toNumber(data.totals.expense_difference) < 0 ? "over" : "onder"} budget in ${year}`
          }
        />
        <StatTile
          label={
            <>
              Sparen
              <Explain>
                Categorieën van het soort sparen of beleggen, plus alles op een
                rekening die je als spaarrekening hebt gemarkeerd. Positief is
                opzijgezet, negatief is opgenomen. Dit telt bewust niet mee in je
                uitgaven — anders zou geld opzijzetten eruitzien als geld uitgeven.
              </Explain>
            </>
          }
          value={toNumber(data.totals.savings_actual)}
          sign="always"
          caption={`${toNumber(data.totals.savings_actual) < 0 ? "opgenomen" : "opzijgezet"} in ${year}`}
        />
        <StatTile
          label="Inkomsten"
          value={toNumber(data.totals.income_actual)}
          caption={`ontvangen in ${year}`}
        />
      </div>

      {view === "month" ? (
        <MonthView
          rows={rows}
          month={month}
          onMonth={setMonth}
          onSave={(category_id, m, value) =>
            save.mutate({ category_id, month: m, amount: value })
          }
          onClear={(category_id, m) => clear.mutate({ category_id, month: m })}
        />
      ) : (
        <>
        {/* No Card around it: `bt-table-wrap` already is the surface, the border and the
            radius, and nesting it inside a card draws two rules around the same thing.
            The design system says the table is the one element allowed to run past the
            content width, scrolling inside its own wrapper. */}
        <DataTable
          stickyFirst
          caption={`Budget per categorie en maand voor ${year}`}
          className="bt-budget-grid"
          columns={columns}
          rows={rows}
          footer={footerRows}
        />

        <p className="caption text-ink-muted">
          Groot getal is werkelijk, klein getal eronder is begroot.{" "}
          <span className="text-positive">Groen</span> betekent binnen budget gebleven,{" "}
          <span className="text-negative">rood</span> dat je eroverheen ging — bij Inkomen precies
          andersom: groen is meer binnengekregen dan begroot. Grijs betekent dat er niets te
          vergelijken valt, omdat er geen budget staat of niets is uitgegeven.
        </p>
        </>
      )}

    </div>
  );
}
