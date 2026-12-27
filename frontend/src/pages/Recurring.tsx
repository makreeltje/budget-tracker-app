import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { Category, RecurringSeries, Transaction } from "../lib/types";
import { accountLabel, bankText, capitalize, dayLabel, money, toNumber } from "../lib/format";
import TransactionDetailModal from "../components/TransactionDetail";
import { Sheet } from "../components/Sheet";
import { Tabs } from "../components/nav";
import { DataTable, type Column } from "../components/DataTable";
import { StatTile } from "../components/cards";
import {
  Amount,
  Badge,
  Banner,
  Button,
  CategoryChip,
  EmptyState,
  ErrorBanner,
  Explain,
  ListFrame,
  Section,
  Skeleton,
  useIsMobile,
  useIsWide,
} from "../components/ui";

const dayCount = (from: string, to: string): number =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** Three states a series can be in, and they need different handling: an active one you
 *  may want to confirm, a stopped one you probably want gone, a dismissed one you
 *  already dealt with. */
type View = "active" | "stopped" | "dismissed";

/**
 * The badges a series carries, in the order they matter.
 *
 * "Gestopt" outranks the rest: whether this still happens at all matters more than how
 * sure the detector is about it.
 */
function SeriesBadges({ series }: { series: RecurringSeries }) {
  return (
    <>
      {series.is_stopped && <Badge tone="negative">Gestopt</Badge>}
      {series.direction === "credit" && <Badge tone="accent">Inkomsten</Badge>}
      {series.is_confirmed && <Badge tone="positive">Bevestigd</Badge>}
      {!series.is_stopped && series.confidence < 0.7 && <Badge tone="warning">Onzeker</Badge>}
    </>
  );
}

/**
 * One series, opened: what it costs, how regular it is, and every occurrence.
 *
 * A sheet rather than an expanding row, for the reason the design system gives a sheet:
 * one focused task. Judging whether the detector is right needs the spread and the
 * intervals side by side, and that never fitted in a table row.
 */
function SeriesSheet({
  series,
  onClose,
  onOpenTransaction,
  onUpdate,
  busy,
}: {
  series: RecurringSeries;
  onClose: () => void;
  onOpenTransaction: (id: number) => void;
  onUpdate: (patch: Partial<RecurringSeries>) => void;
  busy: boolean;
}) {
  const mobile = useIsMobile();
  const { data, isLoading } = useQuery({
    queryKey: ["recurring-transactions", series.id],
    queryFn: () => api.get<Transaction[]>(`/api/recurring/${series.id}/transactions`),
  });

  const average = toNumber(series.average_amount);
  // Oldest first to measure the gaps, then shown newest first like every other list.
  const oldestFirst = [...(data ?? [])].sort((a, b) =>
    a.booking_date.localeCompare(b.booking_date),
  );
  const gaps = new Map<number, number>();
  oldestFirst.forEach((transaction, index) => {
    if (index === 0) return;
    gaps.set(
      transaction.id,
      dayCount(oldestFirst[index - 1].booking_date, transaction.booking_date),
    );
  });
  const rows = [...oldestFirst].reverse();

  return (
    <Sheet
      variant={mobile ? "bottom" : "dialog"}
      title={bankText(series.label)}
      onClose={onClose}
      footer={
        <>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => onUpdate({ is_dismissed: !series.is_dismissed })}
          >
            {series.is_dismissed ? "Terughalen" : "Negeren"}
          </Button>
          <Button
            variant="primary"
            disabled={busy}
            onClick={() => onUpdate({ is_confirmed: !series.is_confirmed })}
          >
            {series.is_confirmed ? "Ontbevestigen" : "Bevestigen"}
          </Button>
        </>
      }
    >
      <div className="bt-stack" style={{ gap: "var(--space-4)" }}>
        <span className="flex flex-wrap items-center gap-1">
          <SeriesBadges series={series} />
        </span>

        {/* The three figures that decide whether a detected series is trustworthy:
            what it costs, how much it varies, and how evenly it lands. */}
        <div className="grid gap-3 sm:grid-cols-3">
          <StatTile
            label="Gemiddeld"
            value={series.direction === "credit" ? average : -average}
            sign="always"
            size="md"
            caption={`${series.occurrences}×`}
          />
          <StatTile
            label="Spreiding"
            value={toNumber(series.max_amount) - toNumber(series.min_amount)}
            size="md"
            sign="none"
            caption={`${money(series.min_amount)} – ${money(series.max_amount)}`}
          />
          <StatTile
            label="Interval"
            value={series.median_interval_days}
            size="md"
            sign="none"
            display={
              <span className="amount-md">{series.median_interval_days} dagen</span>
            }
            caption={capitalize(series.cadence)}
          />
        </div>

        {series.is_stopped && series.days_silent !== null && (
          <Banner tone="warning" title="Deze reeks lijkt gestopt">
            {series.days_silent} dagen stil. Hij telt nergens meer mee — niet in Binnenkort
            verwacht en niet in het maandtotaal.
          </Banner>
        )}

        <div className="bt-stack" style={{ gap: "var(--space-2)" }}>
          <h3 className="subheading">Transacties</h3>
          {isLoading ? (
            <Skeleton width="100%" height={180} />
          ) : rows.length === 0 ? (
            <EmptyState icon="transactions" title="Geen transacties gevonden" />
          ) : (
            <ListFrame>
              <ul>
                {rows.map((transaction) => {
                  const gap = gaps.get(transaction.id);
                  // How far off the series average this one is - a run of near-zero
                  // deviations is what makes a detected series trustworthy.
                  const deviation =
                    Math.abs(toNumber(transaction.amount)) - Math.abs(average);
                  return (
                    <li key={transaction.id}>
                      <button
                        type="button"
                        className="bt-txrow"
                        onClick={() => onOpenTransaction(transaction.id)}
                      >
                        <span className="bt-txrow__body">
                          <span className="bt-txrow__title">{bankText(transaction.description)}</span>
                          <span className="bt-txrow__meta">
                            {dayLabel(transaction.booking_date)}
                            {gap !== undefined && ` · ${gap} dagen later`}
                          </span>
                        </span>
                        <span className="bt-txrow__end">
                          <Amount value={transaction.amount} sign="always" />
                          {Math.abs(deviation) >= 0.01 && (
                            <span className="caption text-ink-muted">
                              {deviation > 0 ? "+" : "−"}
                              {money(Math.abs(deviation)).replace("−", "")} t.o.v. gemiddeld
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </ListFrame>
          )}
        </div>
      </div>
    </Sheet>
  );
}

export default function RecurringPage() {
  const queryClient = useQueryClient();
  const [openId, setOpenId] = useState<number | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [view, setView] = useState<View>("active");
  const wide = useIsWide();
  const mobile = useIsMobile();

  // Dismissed rows come along so the "Genegeerd" view has something to show; which of
  // the three you are looking at is decided below, not by the server.
  const { data, isLoading, error } = useQuery({
    queryKey: ["recurring", "all"],
    queryFn: () => api.get<RecurringSeries[]>("/api/recurring", { include_dismissed: true }),
  });

  // Just for the chip colours: a category is the same colour here as in the
  // breakdown chart, and a row of identical grey dots is worse than no dots at all.
  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.get<Category[]>("/api/categories"),
  });
  const colourOf = new Map((categories ?? []).map((c) => [c.id, c.effective_color]));

  // ["dashboard"] too: it carries the count next to Terugkerend in the nav, which
  // otherwise kept its old number until the next page load.
  const refreshCounts = () => {
    queryClient.invalidateQueries({ queryKey: ["recurring"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const refresh = useMutation({
    mutationFn: () => api.post("/api/recurring/refresh"),
    onSuccess: refreshCounts,
  });

  const update = useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: Partial<RecurringSeries> }) =>
      api.patch(`/api/recurring/${id}`, patch),
    onSuccess: refreshCounts,
  });

  const all = data ?? [];
  const buckets = {
    active: all.filter((series) => !series.is_dismissed && !series.is_stopped),
    stopped: all.filter((series) => !series.is_dismissed && series.is_stopped),
    dismissed: all.filter((series) => series.is_dismissed),
  };
  const shown = buckets[view];
  const open = all.find((series) => series.id === openId) ?? null;

  // Only recurring *costs*; a salary in this total would cancel out the bills.
  const monthlyTotal = all
    .filter(
      (series) =>
        series.cadence === "maandelijks" &&
        !series.is_dismissed &&
        // A series that has stopped is not a monthly cost any more, however monthly it
        // once was. Leaving it in made this total quietly overstate the bills.
        !series.is_stopped &&
        series.direction === "debit",
    )
    .reduce((total, series) => total + toNumber(series.average_amount), 0);

  const columns: Column<RecurringSeries & { id: number }>[] = [
    {
      key: "label",
      header: "Omschrijving",
      // This column absorbs whatever the fixed ones leave over and truncates; only
      // `max-width: 0` on the cell makes that possible, and no render can reach the td.
      width: "100%",
      className: "max-w-0",
      render: (series) => (
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate">{bankText(series.label)}</span>
            <span className="flex shrink-0 items-center gap-1">
              <SeriesBadges series={series} />
            </span>
          </span>
          {series.counterparty_iban && (
            <span className="mono-sm truncate text-ink-muted">{series.counterparty_iban}</span>
          )}
        </span>
      ),
    },
    {
      key: "cadence",
      header: "Ritme",
      render: (series) => (
        <span className="whitespace-nowrap">
          {capitalize(series.cadence)}
          <Explain>{`Mediaan interval: ${series.median_interval_days} dagen`}</Explain>
        </span>
      ),
    },
    // Below bp-lg the account and category columns drop, which is what the system
    // asks of a table that has to survive a narrow screen.
    ...(wide
      ? ([
          {
            key: "account",
            header: "Rekening",
            render: (series: RecurringSeries) => (
              <span className="whitespace-nowrap text-ink-secondary">
                {accountLabel(series.bank, series.account_name) || "—"}
              </span>
            ),
          },
          {
            key: "category",
            header: "Categorie",
            render: (series: RecurringSeries) =>
              series.category_name ? (
                <CategoryChip
                  label={series.category_name}
                  color={
                    (series.category_id !== null ? colourOf.get(series.category_id) : null) ??
                    "var(--chart-other)"
                  }
                />
              ) : (
                <span className="text-ink-muted">—</span>
              ),
          },
        ] as Column<RecurringSeries & { id: number }>[])
      : []),
    {
      key: "average",
      header: "Gemiddeld",
      numeric: true,
      render: (series) => (
        <Amount
          value={
            series.direction === "credit" ? series.average_amount : `-${series.average_amount}`
          }
          sign="always"
        />
      ),
    },
    { key: "occurrences", header: "Keer", numeric: true },
    {
      key: "expected_on",
      header: "Verwacht",
      render: (series) =>
        series.is_stopped ? (
          // Not a colour on its own: the word says it, and the "Gestopt" badge in the
          // first column says it again.
          <span className="whitespace-nowrap text-ink-muted">niet meer</span>
        ) : (
          <span className="whitespace-nowrap">
            {series.expected_on ? dayLabel(series.expected_on) : "—"}
          </span>
        ),
    },
  ];

  return (
    // `space-6` between whole sections; no box around each one.
    <div className="bt-stack" style={{ gap: "var(--space-6)" }}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        {/* No <h1>: the TopBar already reads "Terugkerend". */}
        <p className="max-w-2xl body-sm text-ink-muted">
          Automatisch herkend aan dezelfde tegenpartij, een vergelijkbaar bedrag en een
          regelmatig interval.
        </p>
        <Button onClick={() => refresh.mutate()} disabled={refresh.isPending}>
          {refresh.isPending ? "Analyseren…" : "Opnieuw analyseren"}
        </Button>
      </div>

      <ErrorBanner error={error ?? refresh.error} />

      {monthlyTotal > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile
            label="Maandelijks terugkerend"
            value={monthlyTotal}
            sign="none"
            caption="alle maandelijkse reeksen die je niet hebt weggezet"
          />
        </div>
      )}

      <Section
        title="Reeksen"
        action={
          <Tabs
            label="Welke reeksen"
            value={view}
            onChange={(next) => setView(next as View)}
            items={[
              { value: "active", label: "Actief", count: buckets.active.length },
              { value: "stopped", label: "Gestopt", count: buckets.stopped.length },
              { value: "dismissed", label: "Genegeerd", count: buckets.dismissed.length },
            ]}
          />
        }
      >
        {view === "stopped" && buckets.stopped.length > 0 && (
          <Banner tone="info" title="Gestopte reeksen tellen nergens meer mee">
            Niet in Binnenkort verwacht en niet in het maandtotaal. Je hoeft er niets mee te
            doen; Negeren haalt ze ook uit deze lijst.
            <Explain>
              Een reeks geldt als gestopt zodra hij drie keer op rij zijn eigen
              interval heeft gemist. Komt hij toch weer langs, dan staat hij vanzelf
              weer onder Actief.
            </Explain>
          </Banner>
        )}

        {isLoading || !data ? (
          <Skeleton width="100%" height={280} />
        ) : shown.length === 0 ? (
          <EmptyState
            icon="refresh"
            title={
              view === "active"
                ? "Nog niets herkend"
                : view === "stopped"
                  ? "Niets gestopt"
                  : "Niets genegeerd"
            }
            hint={
              view === "active"
                ? "Er zijn minimaal drie herhalingen nodig. Analyseer opnieuw na een import."
                : "Alles wat de app herkent komt nog steeds langs."
            }
            action={
              view === "active" ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => refresh.mutate()}
                  disabled={refresh.isPending}
                >
                  Opnieuw analyseren
                </Button>
              ) : undefined
            }
          />
        ) : mobile ? (
          // Rows, not the table: below bp-md the fixed columns took the whole width and
          // the name column - the one that absorbs what is left - shrank to its padding,
          // with the "Inkomsten" badge printed over the rhythm. The design system turns a
          // table into rows there, as Categorieën and Regels already do.
          <ListFrame flush>
            {shown.map((series) => (
              <button
                key={series.id}
                type="button"
                className="flex w-full items-center gap-3 border-b border-border-subtle px-4 py-3 text-left last:border-0"
                onClick={() => setOpenId(series.id)}
              >
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex min-w-0 flex-wrap items-center gap-1">
                    <span className="subheading truncate">{bankText(series.label)}</span>
                    <SeriesBadges series={series} />
                  </span>
                  <span className="caption text-ink-muted">
                    {[
                      capitalize(series.cadence),
                      series.is_stopped
                        ? "niet meer"
                        : series.expected_on && `verwacht ${dayLabel(series.expected_on)}`,
                      series.category_name,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <Amount
                  value={
                    series.direction === "credit" ? series.average_amount : `-${series.average_amount}`
                  }
                  sign="always"
                />
              </button>
            ))}
          </ListFrame>
        ) : (
          <DataTable
            caption={`Terugkerende reeksen: ${view}`}
            columns={columns}
            rows={shown}
            selectedId={openId ?? undefined}
            onRowClick={(series) => setOpenId(series.id)}
          />
        )}
      </Section>

      {open && (
        <SeriesSheet
          series={open}
          busy={update.isPending}
          onClose={() => setOpenId(null)}
          onOpenTransaction={setDetailId}
          onUpdate={(patch) => update.mutate({ id: open.id, patch })}
        />
      )}

      {detailId !== null && (
        <TransactionDetailModal transactionId={detailId} onClose={() => setDetailId(null)} />
      )}
    </div>
  );
}
