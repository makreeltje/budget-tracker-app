import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { BarChart, ChartLegend, DonutChart, Sparkline, foldTail } from "../components/charts";
import { api } from "../lib/api";
import type { Dashboard, FinancialPosition, TrendPoint } from "../lib/types";
import {
  accountLabel,
  bankText,
  capitalize,
  dayLabel,
  duration,
  money,
  MONTHS_LONG,
  ratio,
  toNumber,
} from "../lib/format";
import {
  Amount,
  Badge,
  Banner,
  Button,
  EmptyState,
  Explain,
  IconButton,
  ListFrame,
  Section,
  Skeleton,
  meterState,
  useIsMobile,
} from "../components/ui";
import { BudgetCard, StatTile } from "../components/cards";
import TransactionDetail from "../components/TransactionDetail";
import { TransactionRow } from "../components/TransactionRow";

/** A category with no colour of its own. `chart-other` is the design system's
 *  own neutral for exactly this - the bucket that must not impersonate a real
 *  series - and unlike the hardcoded hex it follows the theme. */
const NEUTRAL = "var(--chart-other)";

const monthKey = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;

const shift = (year: number, month: number, delta: number) => {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
};

/**
 * How a figure compares to a normal month at this same point.
 *
 * "Normal" is the median of the preceding months measured up to the same day - not
 * simply the month before. Two reasons, both learned from this dashboard being wrong:
 * a half-finished month measured against whole ones read as "62% less spent" when the
 * like-for-like figure was 95% *more*, and one previous month is a poor yardstick
 * anyway - a single holiday or tax bill and every tile is measured against an outlier.
 *
 * Returns a fraction for `StatTile`'s delta channel, or - when a percentage would
 * be meaningless - the same difference as an amount for that same channel.
 */
function comparison(
  current: number | undefined,
  reference: number | undefined,
): { delta: number; label?: string } | null {
  if (current === undefined || reference === undefined) return null;
  const difference = current - reference;
  if (Math.abs(difference) < 0.01) return { delta: 0, label: "gelijk" };
  if (reference < 50) {
    // Percentages need a positive basis to mean anything. Against a near-empty one
    // they explode - the gap between two bank exports once turned a normal month into
    // "+79584%" - and against a negative one they are simply ambiguous: net going
    // from -500 to -1000 is not "100% less" in any way a reader can act on. The
    // amount is never ambiguous, and it rides the same arrow and the same colour.
    return { delta: difference, label: money(Math.abs(difference)) };
  }
  return { delta: difference / Math.abs(reference) };
}

/**
 * One month figure as a tile.
 *
 * The comparison rides the design system's delta channel - arrow plus percentage,
 * coloured by `deltaGoodWhen` - so direction and judgement stay separate and a month
 * that spent less never reads red. The caption names *what* is being compared against,
 * which matters more here than usual: this is a month-to-date figure against a
 * median cut at the same day, and a delta on an unfinished period has to say so.
 */
/**
 * Text with its explain icon glued to the last word. As a flex item of its own the icon
 * stayed at the far right when the text wrapped, and without the glue it could still
 * land alone on a line of its own on a half-width phone tile.
 */
function withExplain(text: string, note: string) {
  const split = text.lastIndexOf(" ") + 1;
  return (
    <span>
      {text.slice(0, split)}
      <span className="whitespace-nowrap">
        {text.slice(split)}
        <Explain>{note}</Explain>
      </span>
    </span>
  );
}

function MonthTile({
  label,
  value,
  display,
  sign = "none",
  current,
  reference,
  periodCaption,
  referenceNote,
  projection,
  projectionNote,
  projectionTone,
  hint,
  goodWhen = "up",
  history,
  historyMonths,
}: {
  label: string;
  value?: number;
  display?: ReactNode;
  sign?: "auto" | "always" | "none";
  current?: number;
  reference?: number;
  /** What the comparison is against, e.g. "t.o.v. een normale maand t/m dag 14". */
  periodCaption?: string;
  /** The median rule spelled out, behind the caption's Explain icon. */
  referenceNote?: string;
  /** Where this figure lands by month end, for a month still being filled. */
  projection?: string;
  projectionNote?: string;
  /** Only the budget overrun gets colour; a second tinted line on every tile is noise. */
  projectionTone?: "warning";
  hint?: string;
  /** "down" on a cost tile, where spending less is the good direction. */
  goodWhen?: "up" | "down";
  /** The run this figure is the latest of, oldest first. */
  history?: number[];
  historyMonths?: number;
}) {
  const result = comparison(current, reference);
  // The caption is the same short line on every tile, so the "verwacht" line below it
  // lands at the same height across the row: measured at 1440px, a caption that also
  // carried the difference wrapped on one tile out of four and dropped that tile's
  // second line 16px lower than its neighbours'.
  const text = result ? periodCaption : hint;

  return (
    <StatTile
      label={label}
      value={value}
      display={display}
      sign={sign}
      delta={result?.delta}
      deltaLabel={result?.label}
      deltaGoodWhen={goodWhen}
      caption={text && referenceNote ? withExplain(text, referenceNote) : text}
    >
      {projection && (
        <span
          className="bt-stat__foot"
          style={projectionTone ? { color: "var(--warning)" } : undefined}
        >
          {projectionNote
            ? withExplain(`verwacht ${projection}`, projectionNote)
            : `verwacht ${projection}`}
        </span>
      )}
      {/* Slot 1 on every tile, which is what the system asks for unless the row
          already carries a category colour: "chart-1..8 are identity, they belong to
          chart series and nothing else". Painting spending red here would borrow a
          state colour that means "over budget" everywhere else. Full tile width, and
          tiles in a row are equal width, so the shapes can be compared. */}
      {history && history.length > 0 && (
        <Sparkline
          fill
          wrapClassName="mt-2"
          values={history}
          ariaLabel={`${label} over de laatste ${historyMonths} volle maanden`}
        />
      )}
    </StatTile>
  );
}

/**
 * What needs attention, as at most one banner.
 *
 * Two separate banners is what this was, and the design system is explicit that
 * banners do not stack: two problems at once means one banner naming both. Each one
 * also carries an action, because a problem you cannot act on is a caption rather
 * than a banner - and neither is dismissible, because neither is resolved by hiding it.
 */
function Attention({
  uncategorised,
  doubleCounted,
}: {
  uncategorised: number;
  doubleCounted: number;
}) {
  if (!uncategorised && !doubleCounted) return null;

  if (uncategorised && doubleCounted) {
    return (
      <Banner
        tone="warning"
        title="Twee dingen hebben aandacht nodig"
        action={
          <Link className="bt-btn bt-btn--ghost bt-btn--sm" to="/transacties?inbox=1">
            Begin bij de inbox
          </Link>
        }
      >
        {uncategorised} transacties wachten op een categorie, en {doubleCounted}{" "}
        overboekingen tussen je eigen rekeningen tellen waarschijnlijk dubbel.
      </Banner>
    );
  }

  if (uncategorised) {
    return (
      <Banner
        tone="warning"
        title="Transacties zonder categorie"
        action={
          <Link className="bt-btn bt-btn--ghost bt-btn--sm" to="/transacties?inbox=1">
            Naar de inbox
          </Link>
        }
      >
        {uncategorised} transacties wachten op een categorie. Tot die tijd tellen ze
        niet mee in je budget.
      </Banner>
    );
  }

  return (
    <Banner
      tone="negative"
      title="Overboekingen die dubbel tellen"
      action={
        <Link
          className="bt-btn bt-btn--ghost bt-btn--sm"
          to="/transacties?issue=double_counted_transfers"
        >
          Bekijk deze overboekingen
        </Link>
      }
    >
      {doubleCounted} overboekingen tussen je eigen rekeningen hebben een categorie
      terwijl de tegenrekening ook meetelt. Haal de categorie weg om de dubbeltelling
      te stoppen.
    </Banner>
  );
}

/**
 * How far into the month the figures below reach.
 *
 * Said once for the whole page rather than repeated on every tile: it is one fact
 * about the period, and four copies of it would be decoration. The rule doubles as the
 * measure - filled to the same fraction of the month that the data covers.
 */
function PeriodProgress({ period }: { period: Dashboard["period"] }) {
  return (
    <div className="mt-2 max-w-sm">
      <div className="h-1 overflow-hidden rounded-full bg-surface-base">
        <div
          className="h-full rounded-full bg-accent/60"
          style={{ width: `${(period.day / period.days_in_month) * 100}%` }}
        />
      </div>
      <p className="mt-1.5 caption text-ink-muted">
        Dag {period.day} van {period.days_in_month}. Alles hieronder gaat over die{" "}
        {period.day} dagen.
      </p>
    </div>
  );
}

/** The rule of thumb this bar is measured against. Stated, not enforced - the app has
 *  no business deciding what your buffer should be, only showing where you stand. */
const BUFFER_RULE_OF_THUMB_MONTHS = 3;

function bufferTone(months: number): string {
  if (months < 1) return "text-negative";
  if (months < BUFFER_RULE_OF_THUMB_MONTHS) return "text-warning";
  return "text-positive";
}

function bufferBar(months: number): string {
  if (months < 1) return "bg-negative";
  if (months < BUFFER_RULE_OF_THUMB_MONTHS) return "bg-warning";
  return "bg-positive";
}

/**
 * Two figures about your position rather than about the selected month.
 *
 * Kept out of the month tiles above on purpose: neither changes when you page through
 * months, and putting them in the same row would imply they do. The buffer is the one
 * loud thing on this page - it is the question an adviser asks first - so the savings
 * rate beside it stays a plain number.
 */
function Position({ position }: { position: FinancialPosition }) {
  const buffer = position.months_of_buffer;
  const rate = position.savings_rate;
  if (buffer === null && rate === null) return null;

  const filled =
    buffer === null ? 0 : Math.min(100, (buffer / BUFFER_RULE_OF_THUMB_MONTHS) * 100);

  return (
    // This is the one block on the page that ignores the month picker, and the badge
    // is what says so - in words, which is the only channel that always carries. It
    // used to be a `recessed` card, a second kind of box to mean the same thing.
    <Section
      title="Waar je staat"
      action={<Badge>Los van de gekozen maand</Badge>}
    >
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <p className="bt-stat__label">Buffer</p>
          {buffer === null ? (
            <p className="mt-1 body-sm text-ink-muted">
              Vul een beginstand in bij Rekeningen, dan kan dit berekend worden.
            </p>
          ) : (
            <>
              <p className={`mt-1 amount-lg ${bufferTone(buffer)}`}>{duration(buffer)}</p>
              {/* The bar is measured against the rule of thumb, so "how far along" is
                  readable without doing the division yourself. */}
              <div className="mt-2 h-1.5 max-w-xs overflow-hidden rounded-full bg-surface-base">
                <div
                  className={`h-full rounded-full ${bufferBar(buffer)}`}
                  style={{ width: `${Math.max(2, filled)}%` }}
                />
              </div>
              <p className="mt-2 caption text-ink-muted">
                {money(position.balance)} op je rekeningen, bij{" "}
                {money(position.monthly_expenses)} uitgaven per maand. Een veelgebruikte
                vuistregel is {BUFFER_RULE_OF_THUMB_MONTHS} maanden.
              </p>
              {position.accounts_without_balance > 0 && (
                <p className="mt-1 caption text-warning">
                  {position.accounts_without_balance} rekening(en) zonder bekend saldo tellen
                  niet mee, dus dit is een ondergrens.
                </p>
              )}
            </>
          )}
        </div>

        <div>
          <p className="bt-stat__label">Spaarquote</p>
          {rate === null ? (
            <p className="mt-1 body-sm text-ink-muted">Nog te weinig maanden om iets te zeggen.</p>
          ) : (
            <>
              <p className="mt-1 amount-lg">{ratio(rate)}</p>
              <p className="mt-2 caption text-ink-muted">
                Zoveel van je inkomen hield je over, als mediaan over {position.months} volle
                maanden. Overboekingen naar je eigen spaarrekening tellen niet als uitgave,
                dus dit is wat er werkelijk overblijft.
              </p>
            </>
          )}
        </div>
      </div>
    </Section>
  );
}

/** "2025-07" as "juli 2025". */
const monthName = (key: string) => {
  const [year, month] = key.split("-");
  return `${MONTHS_LONG[Number(month) - 1]} ${year}`;
};

/** The page title: left-aligned, the month it shows is the month the page is about. */
function MonthPicker({
  data,
  onChange,
}: {
  data: Dashboard;
  onChange: (y: number, m: number) => void;
}) {
  const current = monthKey(data.year, data.month);
  const previous = shift(data.year, data.month, -1);
  const next = shift(data.year, data.month, 1);
  const canGoBack = !data.available || monthKey(previous.year, previous.month) >= data.available.first;
  const canGoForward = !data.available || monthKey(next.year, next.month) <= data.available.last;
  const isLatest = !data.available || current === data.available.last;

  const toLatest = () => {
    if (!data.available) return;
    const [year, month] = data.available.last.split("-");
    onChange(Number(year), Number(month));
  };

  const picker = (
    <div className="flex items-center gap-1 rounded-md border border-border-default px-1">
      <IconButton
        icon="chevron-left"
        label="Vorige maand"
        disabled={!canGoBack}
        onClick={() => onChange(previous.year, previous.month)}
      />
      <span className="min-w-[11rem] px-1 text-center heading">
        {capitalize(MONTHS_LONG[data.month - 1])} {data.year}
      </span>
      <IconButton
        icon="chevron-right"
        label="Volgende maand"
        disabled={!canGoForward}
        onClick={() => onChange(next.year, next.month)}
      />
    </div>
  );

  // Left-aligned and first in its row, so the button wrapping in under it moves
  // nothing. Without the wrap it pushed the page 35px wide at 320.
  return (
    <div className="flex flex-wrap items-center gap-2">
      {picker}
      {!isLatest && data.available && (
        <Button size="sm" variant="ghost" onClick={toLatest}>
          Naar laatste
        </Button>
      )}
    </div>
  );
}


/**
 * Placeholders in the shape of the page, not a spinner.
 *
 * The design system's reason, and it holds here: this page is four tiles and two
 * charts every time, so showing that shape while the numbers land keeps the layout
 * from jumping once they do - and a spinner in the middle of an empty page says
 * nothing about what is coming.
 */
function DashboardSkeleton() {
  return (
    <div
      className="bt-stack"
      style={{ gap: "var(--space-6)" }}
      aria-busy="true"
      aria-label="Overzicht laden"
    >
      <Skeleton width={220} height={24} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="bt-stat">
            <Skeleton width="45%" height={12} />
            <Skeleton width="70%" height={24} />
            <Skeleton width="60%" height={12} />
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Inkomsten en uitgaven per maand">
          <Skeleton width="100%" height={280} />
        </Section>
        <Section title="Grootste uitgaven deze maand">
          <Skeleton width="100%" height={280} />
        </Section>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [period, setPeriod] = useState<{ year: number; month: number } | null>(null);
  const mobile = useIsMobile();
  const [detailId, setDetailId] = useState<number | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", period],
    queryFn: () => api.get<Dashboard>("/api/reports/dashboard", period ?? undefined),
  });
  // The trend ends at the month on screen, so the whole page talks about one period.
  const trendEnd = data ? { end_year: data.year, end_month: data.month } : undefined;
  // Its own query, not part of the dashboard payload: neither figure depends on the
  // month on screen, so paging through months must not refetch or recompute it.
  const { data: position } = useQuery({
    queryKey: ["position"],
    queryFn: () => api.get<FinancialPosition>("/api/reports/position"),
  });

  const { data: trend } = useQuery({
    queryKey: ["trend", 12, trendEnd],
    queryFn: () => api.get<TrendPoint[]>("/api/reports/trend", { months: 12, ...trendEnd }),
    enabled: Boolean(data),
  });

  if (isLoading || !data) return <DashboardSkeleton />;

  // Named on every tile, not only in the tooltip: a month-to-date figure measured
  // against a median cut at the same day is a comparison the reader has to be told
  // about, or the percentage reads as this month against whole months.
  // On a phone two tiles share a row and the day count wrapped the caption into a
  // column beside the percentage; the line above the tiles and the Explain behind the
  // caption both already say "t/m dag N".
  const periodCaption = data.typical
    ? mobile
      ? "t.o.v. normaal"
      : data.period.is_partial
        ? `t.o.v. normaal t/m dag ${data.period.day}`
        : "t.o.v. een normale maand"
    : undefined;

  // One sentence behind every comparison on this page, so each tile can stay short.
  const referenceNote = data.typical
    ? `Mediaan van de afgelopen ${data.typical.months} maanden` +
      (data.period.is_partial ? `, gemeten t/m dag ${data.period.day} van de maand` : "")
    : undefined;

  // Measured, not modelled: the median of what the same remaining days cost in previous
  // months. Spelled out here once and handed to every tile.
  const projectionNote = data.projection
    ? `Op basis van wat dezelfde resterende dagen in de afgelopen ${data.projection.months} maanden kostten`
    : undefined;
  const projectedRemaining = data.projection
    ? toNumber(data.budget) - toNumber(data.projection.expenses)
    : null;

  const remaining = toNumber(data.budget_remaining);
  // Grouped, not stacked: income and spending are not parts of one whole, and
  // not polarity either - that would show one net bar and hide both figures.
  /**
   * The twelve-month run behind each tile, for its sparkline.
   *
   * The running month is dropped while it is still partial: a month-to-date figure
   * beside eleven whole ones draws a dip that is not there, and the shape is the whole
   * point of a sparkline. Same reasoning the tiles already apply to their delta - "a
   * month-to-date figure against a full month is a false comparison".
   */
  const history = (() => {
    const points = trend ?? [];
    const whole = data.period.is_partial ? points.slice(0, -1) : points;
    // Below three points there is no shape to show, only a line between two dots.
    if (whole.length < 3) return null;
    return {
      expenses: whole.map((p) => toNumber(p.expense)),
      income: whole.map((p) => toNumber(p.income)),
      net: whole.map((p) => toNumber(p.net)),
      months: whole.length,
    };
  })();

  const chartData = (trend ?? []).map((point) => ({
    label: `${MONTHS_LONG[point.month - 1].slice(0, 3)} ${String(point.year).slice(2)}`,
    bars: [
      { key: "Inkomsten", value: toNumber(point.income), color: "var(--positive)" },
      { key: "Uitgaven", value: toNumber(point.expense), color: "var(--negative)" },
    ],
  }));
  // What left the account per category, largest first - the same measure as the ring
  // on Rapportage, so its centre can say "Uitgegeven" and match the Uitgaven tile.
  const spent = data.top_categories
    .filter((row) => toNumber(row.expense) > 0)
    .sort((a, b) => toNumber(b.expense) - toNumber(a.expense));
  const spentTotal = spent.reduce((sum, row) => sum + toNumber(row.expense), 0);
  // A category with spending but no budget is not "on track" or "over" - it has no
  // limit to be measured against, so it is left to the Budget page.
  const budgeted = data.budget_progress.filter((row) => row.percentage !== null);
  const attention = budgeted.filter(
    (row) => meterState(toNumber(row.actual), toNumber(row.budget)) !== "ontrack",
  );

  return (
    // `space-6` between whole sections: that is what the design system separates them
    // with, and there is no box around each one.
    <div className="bt-stack" style={{ gap: "var(--space-6)" }}>
      <div>
        {/* The picker right under it says the same month, so the heading is only there
            for screen readers - on the laptop it used to read "September 2026" twice. */}
        <h1 className="sr-only">
          {capitalize(MONTHS_LONG[data.month - 1])} {data.year}
        </h1>
        <MonthPicker data={data} onChange={(year, month) => setPeriod({ year, month })} />
        <p className="mt-2 body-sm text-ink-muted">
          {data.available
            ? `Je historie loopt van ${monthName(data.available.first)} t/m ${monthName(data.available.last)}.`
            : "Nog geen transacties — importeer eerst een bankexport."}
        </p>
        {data.period.is_partial && <PeriodProgress period={data.period} />}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {/* Spending is the one tile where down is the good direction. */}
        <MonthTile
          label="Uitgaven"
          value={toNumber(data.expenses)}
          goodWhen="down"
          current={toNumber(data.expenses)}
          reference={data.typical ? toNumber(data.typical.expenses) : undefined}
          periodCaption={periodCaption}
          referenceNote={referenceNote}
          projection={data.projection ? money(data.projection.expenses) : undefined}
          projectionNote={projectionNote}
          history={history?.expenses}
          historyMonths={history?.months}
        />
        <MonthTile
          label="Inkomsten"
          value={toNumber(data.income)}
          current={toNumber(data.income)}
          reference={data.typical ? toNumber(data.typical.income) : undefined}
          periodCaption={periodCaption}
          referenceNote={referenceNote}
          projection={data.projection ? money(data.projection.income) : undefined}
          projectionNote={projectionNote}
          history={history?.income}
          historyMonths={history?.months}
        />
        {/* "Netto", not "Saldo": this is the month's own result, not a bank balance.
            It is the one figure here that can land either side of zero, so it is also
            the one that carries its sign. */}
        <MonthTile
          label="Netto deze maand"
          value={toNumber(data.net)}
          sign="always"
          current={toNumber(data.net)}
          reference={data.typical ? toNumber(data.typical.net) : undefined}
          periodCaption={periodCaption}
          referenceNote={referenceNote}
          projection={data.projection ? money(data.projection.net) : undefined}
          projectionNote={projectionNote}
          hint={toNumber(data.net) >= 0 ? "Meer binnen dan uit" : "Meer uit dan binnen"}
          history={history?.net}
          historyMonths={history?.months}
        />
        <MonthTile
          label="Budget over"
          value={toNumber(data.budget_remaining)}
          // Past the budget the figure is an overrun: without the minus the big number
          // read as money still left, and only the small line below said otherwise.
          sign={remaining < 0 ? "auto" : "none"}
          display={
            toNumber(data.budget) === 0 ? <span className="amount-lg">—</span> : undefined
          }
          // A negative projected remainder is an overrun, and saying so beats making
          // the reader work out what a minus in front of "over" means.
          projection={
            projectedRemaining === null || toNumber(data.budget) === 0
              ? undefined
              : projectedRemaining >= 0
                ? `${money(projectedRemaining)} over`
                : `${money(Math.abs(projectedRemaining))} te kort`
          }
          projectionNote={projectionNote}
          projectionTone={
            projectedRemaining !== null && projectedRemaining < 0 ? "warning" : undefined
          }
          hint={
            toNumber(data.budget) === 0
              ? "Nog geen budget ingesteld"
              : remaining >= 0
                ? `van ${money(data.budget)} begroot`
                : `${money(Math.abs(remaining))} over budget`
          }
        />
      </div>

      <Attention
        uncategorised={data.uncategorised_count}
        doubleCounted={data.double_counted_transfers}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Inkomsten en uitgaven per maand">
          {chartData.length === 0 ? (
            <EmptyState
              icon="upload"
              title="Nog geen transacties"
              hint="Importeer eerst een bankexport, dan verschijnt hier je maandverloop."
            />
          ) : (
            <BarChart
              data={chartData}
              height={280}
              ariaLabel="Inkomsten en uitgaven per maand"
              legend={
                <ChartLegend
                  items={[
                    { label: "Inkomsten", color: "var(--positive)" },
                    { label: "Uitgaven", color: "var(--negative)" },
                  ]}
                />
              }
            />
          )}
        </Section>

        {/* The body fills the section, and the section is as tall as the bar chart
            beside it, so the ring sits centred against that chart instead of hugging
            the top with half the height empty under it. `justify-center`, not
            `items-center`: the body is already an unlayered flex column. It is
            targeted as the last child because Tailwind reads the `_` in
            `.bt-section__body` as a space. */}
        <Section
          title="Grootste uitgaven deze maand"
          className="[&>*:last-child]:flex-1 [&>*:last-child]:justify-center"
        >
          {spent.length === 0 ? (
            <EmptyState
              icon="donut"
              title={`Geen uitgaven in ${MONTHS_LONG[data.month - 1]} ${data.year}`}
              hint="Stap met de maandkiezer naar een maand met transacties."
            />
          ) : (
            <DonutChart
              data={foldTail(
                spent.map((row) => ({
                  label: row.name,
                  value: toNumber(row.expense),
                  color: row.color ?? NEUTRAL,
                })),
              )}
              size={184}
              centerLabel="Uitgegeven"
              centerValue={spentTotal}
              ariaLabel="Grootste uitgaven deze maand"
            />
          )}
        </Section>
      </div>

      {position && <Position position={position} />}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section
          title="Budget deze maand"
          action={
            <Link className="caption text-accent" to="/budget">
              {budgeted.length > 0 ? `Alle ${budgeted.length} budgetten` : "Budget bewerken"}
            </Link>
          }
        >
          {budgeted.length === 0 ? (
            <EmptyState
              icon="target"
              title="Nog geen budget ingesteld"
              hint="Vul bij Budget een bedrag in, of geef een categorie een standaard maandbudget."
              action={
                <Link className="bt-btn bt-btn--primary bt-btn--sm" to="/budget">
                  Budget instellen
                </Link>
              }
            />
          ) : attention.length === 0 ? (
            <p className="body-sm text-ink-secondary">
              Alle {budgeted.length} budgetten liggen op schema.
            </p>
          ) : (
            <>
              <p className="mb-3 body-sm text-ink-secondary">
                {attention.length} van de {budgeted.length} budgetten{" "}
                {attention.length === 1 ? "is" : "zijn"} op of bijna op.
              </p>
              {/* A grid of `BudgetCard`s, which is what the design system draws a list
                  of budgets as - one column on mobile, two from bp-lg. Only the ones
                  that need a decision: all of them was nine cards and 900px on a
                  phone, most of them saying "on track". The backend already orders by
                  how full each budget is, which is the order the system asks for. */}
              <div className="grid gap-3 xl:grid-cols-2">
                {attention.map((row) => (
                  <BudgetCard
                    key={row.category_id}
                    category={row.name}
                    color={row.color ?? NEUTRAL}
                    spent={toNumber(row.actual)}
                    limit={toNumber(row.budget)}
                    showLimit
                  />
                ))}
              </div>
            </>
          )}
        </Section>

        <Section
          title="Binnenkort verwacht"
          action={
            <Link className="caption text-accent" to="/terugkerend">
              Alle terugkerende kosten
            </Link>
          }
        >
          {data.upcoming.length === 0 ? (
            <EmptyState
              icon="calendar"
              title="Niets in de komende zes weken"
              hint="Terugkerende kosten worden herkend na een paar herhalingen."
            />
          ) : (
            <ListFrame>
              <ul>
                {data.upcoming.map((row) => (
                <li key={row.id} className="bt-txrow bt-txrow--static last:border-0">
                  <span className="bt-txrow__body">
                    <span className="bt-txrow__title">{row.label}</span>
                    <span className="bt-txrow__meta">
                      {dayLabel(row.next_expected)} · {row.cadence}
                      {row.category_name && ` · ${row.category_name}`}
                    </span>
                  </span>
                  <span className="bt-txrow__end">
                    <Amount
                      value={row.direction === "credit" ? row.amount : `-${row.amount}`}
                      sign="always"
                    />
                  </span>
                  </li>
                ))}
              </ul>
            </ListFrame>
          )}
        </Section>
      </div>

      <Section
        title="Laatste transacties"
        action={
          <Link className="caption text-accent" to="/transacties">
            Alle transacties
          </Link>
        }
      >
        {data.recent.length === 0 ? (
          <EmptyState
            icon="transactions"
            title={`Geen transacties in ${MONTHS_LONG[data.month - 1]} ${data.year}`}
            hint="Stap met de maandkiezer naar een maand met transacties."
          />
        ) : (
          // The same row as on Transacties, and it opens the same sheet: a transaction
          // seen here is usually one you want to categorise, and that used to mean
          // finding it again on the other page.
          <ListFrame>
            {data.recent.map((row) => (
              <TransactionRow
                key={row.id}
                title={bankText(row.description)}
                // On a phone the account name pushed the category out of view; the
                // sheet this row opens still names it.
                meta={[
                  dayLabel(row.booking_date),
                  !mobile && accountLabel(row.bank, row.account_name),
                  row.category_name,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                amount={toNumber(row.amount)}
                sign="always"
                icon={toNumber(row.amount) > 0 ? "arrow-down" : "tag"}
                badge={
                  row.category_name === null ? (
                    <Badge tone="warning" icon="alert">
                      Te categoriseren
                    </Badge>
                  ) : undefined
                }
                onClick={() => setDetailId(row.id)}
              />
            ))}
          </ListFrame>
        )}
      </Section>

      {detailId !== null && (
        <TransactionDetail transactionId={detailId} onClose={() => setDetailId(null)} />
      )}
    </div>
  );
}
