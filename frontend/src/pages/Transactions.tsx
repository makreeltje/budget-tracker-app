import { Fragment, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, withQuery } from "../lib/api";
import type {
  Account,
  AiAcceptAllResult,
  AiGenerateResult,
  AiStatus,
  AiSuggestion,
  BulkCategoriseResult,
  Category,
  Dashboard,
  PreviousCategory,
  Suggestion,
  Transaction,
  TransactionIdList,
  TransactionPage,
  UncategorisedGroup,
} from "../lib/types";
import {
  accountLabel as nameAccount,
  bankText,
  dayLabel,
  formatDate,
  money,
  paymentKindLabel,
  shortDate,
  toNumber,
} from "../lib/format";
import TransactionDetail from "../components/TransactionDetail";
import { DataTable, type Column } from "../components/DataTable";
import { DayDivider, TransactionRow } from "../components/TransactionRow";
import { Tabs } from "../components/nav";
import { useConfirm } from "../components/Confirm";
import { useToast } from "../components/Toast";
import {
  Amount,
  Badge,
  Banner,
  Button,
  CategoryChip,
  Checkbox,
  Combobox,
  type ComboOption,
  DatePicker,
  type DateRange,
  EmptyState,
  ErrorBanner,
  Explain,
  Field,
  IconButton,
  Input,
  ListFrame,
  LoadMore,
  Menu,
  Segmented,
  Select,
  Skeleton,
  useIsMobile,
  useIsWide,
} from "../components/ui";
import type { IconName } from "../components/icons";

const PAGE_SIZE = 50;

/** Three views of the same list, not three filters you combine: everything with an
 *  open AI proposal is by definition still uncategorised. */
type View = "all" | "uncategorised" | "ai";

/** The two orderings the API can actually do. The design system's advice for a
 *  transaction table is the same shortlist: "Date, counterparty and amount are what
 *  people sort by" - counterparty has no index behind it, so it is not offered. */
type Sort = { key: "booking_date" | "amount"; dir: "asc" | "desc" };

interface Filters {
  q: string;
  account_ids: string;
  category_ids: string;
  view: View;
  date_from: string;
  date_to: string;
  direction: string;
  include_internal: boolean;
}

const EMPTY: Filters = {
  q: "",
  account_ids: "",
  category_ids: "",
  view: "all",
  date_from: "",
  date_to: "",
  direction: "",
  include_internal: false,
};

/** Anything that narrows the list beyond "this view, everything in it". Day totals
 *  are hidden while one of these is on: a day's sum of a filtered subset reads like
 *  the day's actual net movement and is not. */
const narrowing = (filters: Filters): boolean =>
  !!(filters.q || filters.account_ids || filters.category_ids || filters.direction || filters.date_from || filters.date_to);

export default function TransactionsPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const confirm = useConfirm();
  const mobile = useIsMobile();
  const wide = useIsWide();

  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState<Filters>({
    ...EMPTY,
    view: searchParams.get("inbox") === "1" ? "uncategorised" : "all",
  });
  const issue = searchParams.get("issue");
  const [sort, setSort] = useState<Sort>({ key: "booking_date", dir: "desc" });
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  // Only meaningful on the "Te categoriseren" tab - a second lens on the same set, not
  // a fourth view: 136 rows are often really 18 merchants (docs/roadmap.md, "Inbox
  // groeperen op tegenpartij"). Grouped is the better starting point almost every
  // time, with "Lijst" as the escape hatch for one-offs.
  const [grouped, setGrouped] = useState(true);
  const [moreFilters, setMoreFilters] = useState(false);

  // The dashboard links here with ?inbox=1; consume it once so a later change sticks.
  useEffect(() => {
    if (searchParams.get("inbox")) setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.get<Category[]>("/api/categories"),
  });
  const { data: accounts } = useQuery({
    queryKey: ["accounts"],
    queryFn: () => api.get<Account[]>("/api/accounts"),
  });
  // Same query key as the navigation badge, so this is served from cache.
  const { data: dashboard } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.get<Dashboard>("/api/reports/dashboard"),
  });

  const categoryOptions: ComboOption[] = useMemo(
    () => (categories ?? []).map((c) => ({ value: String(c.id), label: c.name, color: c.effective_color })),
    [categories],
  );

  /** A category keeps one colour for the life of the app, so the dot in a row is the
   *  same colour as its slice in the breakdown - that consistency is the whole point
   *  of the dot. */
  const categoryColor = useMemo(() => {
    const map = new Map<number, string>();
    for (const category of categories ?? []) map.set(category.id, category.effective_color);
    return map;
  }, [categories]);

  // Which accounts count in the budget, so a transfer between two of them can be
  // spotted: that is the case where categorising books the same money twice.
  const budgeted = useMemo(() => {
    const byIban = new Set<string>();
    const byId = new Set<number>();
    for (const account of accounts ?? []) {
      if (account.include_in_budget) {
        byIban.add(account.iban);
        byId.add(account.id);
      }
    }
    return { byIban, byId };
  }, [accounts]);

  const doubleCounts = (transaction: Transaction) =>
    transaction.is_internal_transfer &&
    budgeted.byId.has(transaction.account_id) &&
    !!transaction.counterparty_iban &&
    budgeted.byIban.has(transaction.counterparty_iban);

  const filterParams = useMemo(
    () => ({
      q: filters.q || undefined,
      account_ids: filters.account_ids ? [Number(filters.account_ids)] : undefined,
      category_ids: filters.category_ids ? [Number(filters.category_ids)] : undefined,
      // "ai" needs no uncategorised flag of its own - the backend's still_open()
      // already restricts open proposals to transactions without a category.
      uncategorised: filters.view === "uncategorised" || undefined,
      has_ai_suggestion: filters.view === "ai" || undefined,
      date_from: filters.date_from || undefined,
      date_to: filters.date_to || undefined,
      direction: filters.direction || undefined,
      include_internal: filters.include_internal || undefined,
      issue: issue || undefined,
    }),
    [filters, issue],
  );

  const listParams = useMemo(
    () => ({ ...filterParams, sort: `${sort.key === "amount" ? "amount" : "date"}_${sort.dir}` }),
    [filterParams, sort],
  );

  // A selection belongs to the filter it was made under: acting on rows you can no
  // longer see is never what you meant. Loading another page keeps it.
  const filterKey = JSON.stringify(listParams);
  useEffect(() => {
    setSelected(new Set());
  }, [filterKey]);

  /**
   * Pages accumulate instead of replacing each other. The design system is blunt
   * about why - "don't paginate a transaction list if you can help it: people scan by
   * date, and page boundaries cut days in half" - and a day divider whose rows
   * continue on page 3 is exactly that.
   */
  const { data, isLoading, error, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery({
      queryKey: ["transactions", listParams],
      queryFn: ({ pageParam }) =>
        api.get<TransactionPage>("/api/transactions", {
          ...listParams,
          limit: PAGE_SIZE,
          offset: pageParam,
        }),
      initialPageParam: 0,
      getNextPageParam: (last) => {
        const loaded = last.offset + last.items.length;
        return loaded < last.total ? loaded : undefined;
      },
    });

  const transactions = useMemo(() => data?.pages.flatMap((page) => page.items) ?? [], [data]);
  const total = data?.pages[0]?.total ?? 0;
  const sumAmount = data?.pages[0]?.sum_amount ?? "0";

  const { data: groups, isLoading: groupsLoading } = useQuery({
    queryKey: ["transactions", "uncategorised-groups", filterParams],
    queryFn: () =>
      api.get<UncategorisedGroup[]>("/api/transactions/uncategorised-groups", filterParams),
    enabled: filters.view === "uncategorised" && grouped,
  });

  const { data: aiStatus } = useQuery({
    queryKey: ["ai-suggestions", "status"],
    queryFn: () => api.get<AiStatus>("/api/ai-suggestions/status"),
  });
  const { data: aiSuggestions } = useQuery({
    queryKey: ["ai-suggestions", "pending"],
    queryFn: () => api.get<AiSuggestion[]>("/api/ai-suggestions"),
    enabled: !!aiStatus?.configured,
  });
  const aiByTransaction = useMemo(() => {
    const map = new Map<number, AiSuggestion>();
    for (const item of aiSuggestions ?? []) map.set(item.transaction_id, item);
    return map;
  }, [aiSuggestions]);

  const bulkRestore = useMutation({
    mutationFn: (previous: PreviousCategory[]) =>
      api.post("/api/transactions/bulk-restore", { items: previous }),
    onSuccess: () => queryClient.invalidateQueries(),
  });

  // Takes an explicit id list rather than always reading `selected`, so the same
  // mutation - and its undo toast - serves both the selection bar and a single
  // merchant group's "Toepassen".
  const bulk = useMutation({
    mutationFn: ({ ids, categoryId }: { ids: number[]; categoryId: number | null }) =>
      api.post<BulkCategoriseResult>("/api/transactions/bulk-categorise", {
        transaction_ids: ids,
        category_id: categoryId,
        suggest_rule: false,
      }),
    onSuccess: (result, { categoryId }) => {
      setSelected(new Set());
      queryClient.invalidateQueries();
      const name =
        categoryId === null
          ? "Te categoriseren"
          : (categories?.find((c) => c.id === categoryId)?.name ?? "onbekend");
      notify(`Categorie gewijzigd naar "${name}" voor ${result.updated} transactie(s).`, {
        tone: "positive",
        duration: 6000,
        action: { label: "Ongedaan maken", onClick: () => bulkRestore.mutate(result.previous) },
      });
    },
  });

  const acceptSuggestion = useMutation({
    mutationFn: (id: number) => api.post(`/api/rules/suggestions/${id}/accept`, {}),
    onSuccess: () => {
      setSuggestion(null);
      queryClient.invalidateQueries();
    },
  });

  const generateAiSuggestions = useMutation({
    mutationFn: (transactionIds?: number[]) =>
      api.post<AiGenerateResult>("/api/ai-suggestions/generate", { transaction_ids: transactionIds }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["ai-suggestions"] });
      const parts: string[] = [];
      if (result.created > 0) parts.push(`${result.created} AI-suggestie(s) toegevoegd.`);
      if (result.failed_batches > 0) {
        parts.push(
          `Gemini was tijdelijk niet bereikbaar voor ${result.failed_batches} groep(en) ` +
            "transacties - probeer het later opnieuw voor de rest.",
        );
      }
      if (parts.length === 0) {
        parts.push("Geen nieuwe AI-suggesties - alles is al beoordeeld of niets stond nog open.");
      }
      const tone =
        result.failed_batches > 0
          ? result.created > 0
            ? "warning"
            : "negative"
          : result.created > 0
            ? "positive"
            : "info";
      notify(parts.join("\n"), { tone });
    },
  });

  const acceptAiSuggestion = useMutation({
    mutationFn: (id: number) => api.post(`/api/ai-suggestions/${id}/accept`, {}),
    onSuccess: () => queryClient.invalidateQueries(),
  });

  const rejectAiSuggestion = useMutation({
    mutationFn: (id: number) => api.post(`/api/ai-suggestions/${id}/reject`, {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ai-suggestions"] }),
  });

  const acceptAllAiSuggestions = useMutation({
    mutationFn: () => api.post<AiAcceptAllResult>("/api/ai-suggestions/accept-all", {}),
    onSuccess: (result) => {
      queryClient.invalidateQueries();
      notify(`${result.accepted} AI-suggestie(s) geaccepteerd.`, { tone: "positive" });
    },
  });

  const acceptAllSuggestions = async () => {
    const count = aiStatus?.pending_count ?? 0;
    if (count === 0) return;
    const ok = await confirm(
      `Weet je zeker dat je alle ${count} openstaande AI-suggesties in één keer wilt accepteren? ` +
        "Elke suggestie krijgt zijn eigen voorgestelde categorie, zonder ze één voor één te bekijken.",
      { confirmLabel: "Alles accepteren", danger: false },
    );
    if (ok) acceptAllAiSuggestions.mutate();
  };

  const selectAll = useMutation({
    mutationFn: () => api.get<TransactionIdList>("/api/transactions/ids", filterParams),
    onSuccess: (result) => {
      setSelected(new Set(result.ids));
      if (result.truncated) {
        notify(
          `Er zijn ${result.total} transacties, maar er kunnen er ${result.ids.length} tegelijk ` +
            "geselecteerd worden. Verfijn je filter om de rest te doen.",
          { tone: "warning" },
        );
      }
    },
  });

  const update = (patch: Partial<Filters>) => setFilters((current) => ({ ...current, ...patch }));

  const toggle = (id: number) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const loadedIds = transactions.map((transaction) => transaction.id);
  const loadedSelected = loadedIds.filter((id) => selected.has(id)).length;
  const allLoadedSelected = loadedIds.length > 0 && loadedSelected === loadedIds.length;

  const toggleAllLoaded = () =>
    setSelected((current) => {
      const next = new Set(current);
      for (const id of loadedIds) {
        if (allLoadedSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });

  const applyToSelection = async (categoryId: number | null) => {
    const count = selected.size;
    const label = categoryId === null ? "de categorie wissen van" : "een categorie toekennen aan";
    if (count > PAGE_SIZE) {
      const ok = await confirm(`Weet je zeker dat je ${label} ${count} transacties wilt?`, {
        confirmLabel: "Doorgaan",
        danger: false,
      });
      if (!ok) return;
    }
    bulk.mutate({ ids: [...selected], categoryId });
  };

  /** The row's leading mark. A property, not a category: the colour lives in the
   *  chip, so the glyph is free to say what *kind* of movement this is. */
  const rowIcon = (transaction: Transaction): IconName => {
    if (transaction.is_internal_transfer) return "split";
    return toNumber(transaction.amount) > 0 ? "arrow-down" : "tag";
  };

  /** One badge per row at most, picked by what needs acting on first. A phone row also
   *  says "Te categoriseren" here; a laptop has a category column for that. */
  const rowBadge = (transaction: Transaction, { uncategorised = false } = {}) => {
    if (doubleCounts(transaction) && transaction.category_id !== null) {
      return (
        <Badge tone="negative" icon="alert">
          Telt dubbel
        </Badge>
      );
    }
    if (transaction.is_internal_transfer) {
      return (
        <Badge tone="info" icon="split">
          Intern
        </Badge>
      );
    }
    if (uncategorised && transaction.category_id === null) {
      return (
        <Badge tone="warning" icon="alert">
          Te categoriseren
        </Badge>
      );
    }
    if (transaction.notes) {
      return (
        <Badge tone="neutral" icon="note">
          Notitie
        </Badge>
      );
    }
    return null;
  };

  // No category is a state to act on, not a category: the design system's warning
  // badge, where it used to be a chip that looked like one more category. An internal
  // transfer without one is not a to-do - its "Intern" badge sits by the name.
  const categoryChip = (transaction: Transaction) =>
    transaction.category_id === null ? (
      transaction.is_internal_transfer ? (
        <span className="text-ink-muted">—</span>
      ) : (
        <Badge tone="warning" icon="alert">
          Te categoriseren
        </Badge>
      )
    ) : (
      <CategoryChip
        label={transaction.category_name ?? "Onbekend"}
        color={categoryColor.get(transaction.category_id) ?? "var(--chart-other)"}
      />
    );

  const accountLabel = (transaction: Transaction) =>
    nameAccount(transaction.bank, transaction.account_name);

  const title = (transaction: Transaction) =>
    bankText(transaction.counterparty_name || transaction.description) || "—";

  const activeFilters = useMemo(() => {
    const parts: string[] = [];
    if (filters.q) parts.push(`zoekterm "${filters.q}"`);
    if (filters.account_ids) {
      const account = accounts?.find((a) => String(a.id) === filters.account_ids);
      if (account) parts.push(`rekening ${nameAccount(account.bank, account.name)}`);
    }
    if (filters.category_ids) {
      const category = categories?.find((c) => String(c.id) === filters.category_ids);
      if (category) parts.push(`categorie ${category.name}`);
    }
    if (filters.direction) {
      parts.push(filters.direction === "debit" ? "alleen uitgaven" : "alleen inkomsten");
    }
    if (filters.date_from) parts.push(`vanaf ${formatDate(filters.date_from)}`);
    if (filters.date_to) parts.push(`tot en met ${formatDate(filters.date_to)}`);
    return parts;
  }, [filters, accounts, categories]);

  /** Day totals are only shown where they are the real thing: no narrowing filter,
   *  and never on a day the list has not finished loading. */
  const showDayTotals = !narrowing(filters) && filters.view === "all";
  const days = useMemo(() => {
    const out: { date: string; items: Transaction[]; total: number }[] = [];
    for (const transaction of transactions) {
      const date = transaction.booking_date.slice(0, 10);
      const last = out[out.length - 1];
      if (last && last.date === date) {
        last.items.push(transaction);
        last.total += toNumber(transaction.amount);
      } else {
        out.push({ date, items: [transaction], total: toNumber(transaction.amount) });
      }
    }
    return out;
  }, [transactions]);

  const columns: Column<Transaction>[] = [
    {
      key: "select",
      width: "44px",
      header: (
        <Checkbox
          aria-label="Alle geladen transacties selecteren"
          checked={allLoadedSelected}
          ref={(element) => {
            if (element) element.indeterminate = loadedSelected > 0 && !allLoadedSelected;
          }}
          onChange={toggleAllLoaded}
        />
      ),
      render: (row) => (
        // The row itself opens the transaction; the checkbox must not.
        <span className="flex" onClick={(event) => event.stopPropagation()}>
          <Checkbox
            aria-label={`${title(row)} selecteren`}
            checked={selected.has(row.id)}
            onChange={() => toggle(row.id)}
          />
        </span>
      ),
    },
    {
      key: "booking_date",
      header: "Datum",
      sortable: true,
      width: "112px",
      render: (row) => <span className="whitespace-nowrap text-ink-muted">{shortDate(row.booking_date)}</span>,
    },
    {
      key: "who",
      header: "Tegenpartij",
      // width:100% + max-width:0 is the one combination that makes a table cell
      // take everything the fixed columns left over *and* shrink below its own
      // content, so long bank descriptions truncate instead of pushing the amount
      // column off the right edge (measured at 900px, where they did exactly that).
      width: "100%",
      className: "max-w-0",
      render: (row) => {
        const meta = [
          row.payment_kind ? paymentKindLabel(row.payment_kind) : null,
          row.counterparty_name ? bankText(row.description) : null,
        ]
          .filter(Boolean)
          .join(" · ");
        const badge = rowBadge(row);
        return (
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate subheading">{title(row)}</span>
              {badge}
            </div>
            {meta && <p className="truncate caption text-ink-muted">{meta}</p>}
          </div>
        );
      },
    },
    // The design system drops *both* the category and the account below `bp-lg`.
    // Only the account is dropped here: that guidance assumes a 248px side nav
    // eating the width, and this app's navigation is a top bar, so the table has
    // ~250px more to spend. Measured at 900px the category chip still fits with
    // room to spare - and on a page whose entire purpose is categorising, a band
    // of 256px where the category is invisible is the wrong thing to save.
    {
      key: "category",
      header: "Categorie",
      width: "200px",
      render: (row: Transaction) => categoryChip(row),
    },
    ...(wide
      ? [
          {
            key: "account",
            header: "Rekening",
            width: "160px",
            render: (row: Transaction) => (
              <span className="block truncate text-ink-secondary" title={row.account_iban ?? ""}>
                {accountLabel(row)}
              </span>
            ),
          },
        ]
      : []),
    {
      key: "amount",
      header: "Bedrag",
      numeric: true,
      sortable: true,
      width: "140px",
      render: (row) => <Amount value={row.amount} sign="always" />,
    },
    ...(filters.view === "ai"
      ? [
          {
            key: "ai",
            header: "AI-voorstel",
            width: "230px",
            render: (row: Transaction) => {
              const ai = aiByTransaction.get(row.id);
              return ai ? aiChoice(ai) : null;
            },
          },
        ]
      : []),
  ];

  // Take or reject one AI suggestion: a table column on a laptop, a line under the row
  // on a phone. Only the table had it once, so a phone could not act on a suggestion.
  const aiChoice = (ai: AiSuggestion) => {
    const percent = ai.confidence === null ? null : Math.round(ai.confidence * 100);
    return (
      <span className="flex items-center gap-1" onClick={(event) => event.stopPropagation()}>
        <Button
          size="sm"
          variant="ghost"
          icon="check"
          disabled={acceptAiSuggestion.isPending}
          title={
            [ai.reasoning, percent === null ? null : `Zekerheid: ${percent}%`]
              .filter(Boolean)
              .join(" — ") || undefined
          }
          onClick={() => acceptAiSuggestion.mutate(ai.id)}
        >
          {ai.category_name}
          {percent !== null && ` (${percent}%)`}
        </Button>
        <IconButton
          icon="close"
          label="Voorstel afwijzen"
          disabled={rejectAiSuggestion.isPending}
          onClick={() => rejectAiSuggestion.mutate(ai.id)}
        />
      </span>
    );
  };

  const showGrouped = filters.view === "uncategorised" && grouped;
  const listEmpty = !isLoading && transactions.length === 0;
  const showAllFilters = !mobile || moreFilters;

  return (
    <div className="space-y-4">
      {/* The tab set never changes shape: a tab that appears and disappears cannot be
          learned, so "Met AI-voorstel" is there whenever the feature is configured,
          count and all - it just reads 0 when there is nothing waiting. */}
      <Tabs
        label="Transactieweergave"
        value={filters.view}
        onChange={(view) => update({ view: view as View })}
        items={[
          { value: "all", label: "Alles" },
          {
            // Not aiStatus.uncategorised_count - that one excludes internal transfers
            // and anything with a proposal, so it is smaller than this view shows.
            value: "uncategorised",
            label: "Te categoriseren",
            count: dashboard?.uncategorised_count,
          },
          ...(aiStatus?.configured
            ? [{ value: "ai", label: "Met AI-voorstel", count: aiStatus.pending_count }]
            : []),
        ]}
      />

      <div role="tabpanel" className="space-y-4">
        {/* One row from bp-xl: the filters used to take two rows plus a line, and the
            first transaction started at 417 of 800 px. Periode gets the most room of
            the selects - a date range does not fit a narrow column. */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1.5fr)]">
          {mobile ? (
            // Six fields fill a phone screen entirely, so below bp-md everything but
            // the search box folds away behind one button beside it. Its count is what
            // keeps this honest: a filter you forgot is on is worse than one you have
            // to tap to reach. No "Zoeken" label above the box - the placeholder says
            // what it searches, and the line it took pushed the list further down.
            <div data-searchbar className="flex items-center gap-2">
              <Input
                aria-label="Zoeken"
                className="min-w-0 flex-1"
                value={filters.q}
                placeholder="Omschrijving, tegenpartij, bedrag"
                onChange={(event) => update({ q: event.target.value })}
              />
              <Button
                variant="secondary"
                icon="filter"
                aria-expanded={moreFilters}
                aria-label={activeFilters.length > 0 ? `Meer filters (${activeFilters.length} actief)` : "Meer filters"}
                onClick={() => setMoreFilters((open) => !open)}
              >
                {activeFilters.length > 0 ? activeFilters.length : null}
              </Button>
            </div>
          ) : (
            <Field label="Zoeken">
              <Input
                value={filters.q}
                placeholder="Omschrijving, tegenpartij, bedrag"
                onChange={(event) => update({ q: event.target.value })}
              />
            </Field>
          )}
          {showAllFilters && (
            <>
          <Field label="Rekening">
            <Select
              value={filters.account_ids}
              onChange={(next) => update({ account_ids: next })}
              options={[
                { value: "", label: "Alle rekeningen" },
                ...(accounts ?? []).map((account) => ({
                  value: String(account.id),
                  label: nameAccount(account.bank, account.name),
                })),
              ]}
            />
          </Field>
          <Field label="Categorie">
            <Combobox
              value={filters.category_ids}
              disabled={filters.view !== "all"}
              onChange={(next) => update({ category_ids: next })}
              options={[{ value: "", label: "Alle categorieën" }, ...categoryOptions]}
            />
          </Field>
          <Field label="Richting">
            <Select
              value={filters.direction}
              onChange={(next) => update({ direction: next })}
              options={[
                { value: "", label: "Alles" },
                { value: "debit", label: "Alleen uitgaven" },
                { value: "credit", label: "Alleen inkomsten" },
              ]}
            />
          </Field>
          <Field label="Periode">
            <DatePicker
              range
              value={{ from: filters.date_from || null, to: filters.date_to || null }}
              onChange={(value) => {
                const next = value as DateRange;
                update({ date_from: next.from ?? "", date_to: next.to ?? "" });
              }}
            />
          </Field>
            </>
          )}
        </div>

        {/* A toggle and a reset are not filter fields, so they sit under the grid
            rather than in a column as if they were one. */}
        <div
          className={`flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3 ${
            showAllFilters ? "flex" : "hidden"
          }`}
        >
          <label className="flex items-center gap-2 body-sm">
            <Checkbox
              checked={filters.include_internal}
              onChange={(event) => update({ include_internal: event.target.checked })}
            />
            <span>
              Ook interne overboekingen zonder categorie tonen
              <Explain>
                Overboekingen tussen je eigen rekeningen die je (nog) geen categorie
                hebt gegeven. Gecategoriseerde overboekingen staan altijd in de
                lijst.
              </Explain>
            </span>
          </label>
          {/* Keeps the view: the tabs are a different axis from the fields, so
              emptying the fields should not throw you back to "Alles". */}
          <Button
            variant="ghost"
            disabled={activeFilters.length === 0 && !filters.include_internal}
            onClick={() => update({ ...EMPTY, view: filters.view })}
          >
            Filters wissen
          </Button>
        </div>

        <ErrorBanner error={error} />

        {issue === "double_counted_transfers" && (
          <Banner
            tone="negative"
            title="Deze overboekingen tellen waarschijnlijk dubbel"
            action={
              <Button size="sm" onClick={() => setSearchParams({}, { replace: true })}>
                Filter opheffen
              </Button>
            }
          >
            Het zijn overboekingen tussen twee rekeningen die allebei meetellen in je budget, en ze
            hebben een categorie. De echte uitgave wordt nog een keer geboekt zodra het geld van de
            ontvangende rekening af gaat. Selecteer ze en kies <em>Categorie wissen</em>.
          </Banner>
        )}

        {suggestion && (
          <Banner
            tone="info"
            title="Hier zit een regel in"
            onDismiss={() => setSuggestion(null)}
            action={
              <Button size="sm" variant="primary" onClick={() => acceptSuggestion.mutate(suggestion.id)}>
                Regel aanmaken
              </Button>
            }
          >
            Alles met <strong>{suggestion.pattern}</strong> voortaan in{" "}
            <strong>{suggestion.category_name}</strong>?
          </Banner>
        )}

        {/* The working toolbar: how this list is shown, and what the AI can do to it. */}
        {(filters.view === "uncategorised" || filters.view === "ai") && (
          <div className="flex flex-wrap items-center gap-3">
            {filters.view === "uncategorised" && (
              <Segmented
                value={grouped ? "grouped" : "list"}
                onChange={(next) => setGrouped(next === "grouped")}
                options={[
                  { value: "grouped", label: "Gegroepeerd" },
                  { value: "list", label: "Lijst" },
                ]}
              />
            )}
            {aiStatus?.configured && filters.view === "uncategorised" && (
              // Secondary: AI is opt-in, and this page's one main action is
              // categorising, not asking a model.
              <Button
                variant="secondary"
                onClick={() => generateAiSuggestions.mutate()}
                disabled={generateAiSuggestions.isPending || aiStatus.uncategorised_count === 0}
                title={
                  aiStatus.uncategorised_count === 0
                    ? "Niets te categoriseren"
                    : `Vraagt het model (${aiStatus.model}) om een voorstel voor ${aiStatus.uncategorised_count} transactie(s)`
                }
              >
                {/* Shorter on a phone, where the full label pushed it onto a line of its own. */}
                {generateAiSuggestions.isPending ? "Bezig…" : mobile ? "AI-suggesties" : "AI-suggesties genereren"}
              </Button>
            )}
            {aiStatus?.configured && filters.view === "ai" && aiStatus.pending_count > 0 && (
              <Button
                variant="primary"
                onClick={acceptAllSuggestions}
                disabled={acceptAllAiSuggestions.isPending}
                title={`Accepteert alle ${aiStatus.pending_count} openstaande AI-suggesties in één keer, elk met zijn eigen voorgestelde categorie`}
              >
                {acceptAllAiSuggestions.isPending
                  ? "Bezig…"
                  : `Alles accepteren (${aiStatus.pending_count})`}
              </Button>
            )}
            {aiStatus?.configured && (
              <span className="hidden caption text-ink-muted sm:inline">
                {aiStatus.generations_last_30_days} AI-generatie(s) in 30 dagen
              </span>
            )}
          </div>
        )}

        {selected.size > 0 && (
          // A named toolbar, not an anonymous strip: it appears out of nowhere when
          // you tick a box, so it needs to announce what it is and what it acts on.
          <div
            role="toolbar"
            aria-label={`Acties voor ${selected.size} geselecteerde transacties`}
            className="flex flex-wrap items-center gap-3 rounded-md border border-accent-border bg-accent-subtle px-4 py-3 body-sm"
          >
            <span>
              <strong>{selected.size}</strong> geselecteerd
              {selected.size < total && <span className="text-ink-muted"> van {total}</span>}
            </span>
            {allLoadedSelected && selected.size < total && (
              <Button size="sm" onClick={() => selectAll.mutate()} disabled={selectAll.isPending}>
                {selectAll.isPending ? "Bezig…" : `Alle ${total} in dit filter selecteren`}
              </Button>
            )}
            {aiStatus?.configured && (
              <Button
                size="sm"
                onClick={() => generateAiSuggestions.mutate([...selected])}
                disabled={generateAiSuggestions.isPending}
                title="Vraagt alleen voor de geselecteerde transacties een AI-suggestie"
              >
                {generateAiSuggestions.isPending ? "Bezig…" : `AI-suggesties voor selectie (${selected.size})`}
              </Button>
            )}
            {/* Stays on the placeholder: this is an action, not a setting, so there is
                no "current value" for it to show afterwards. */}
            {/* Width on a wrapper: `.bt-combo { width: 100% }` beats a `w-56` on the
                Combobox itself, so the toolbar's picker ran the full width. */}
            <div className="w-56">
              <Combobox
                aria-label="Categorie toekennen aan geselecteerde transacties"
                value=""
                placeholder="Categorie toekennen…"
                onChange={(next) => next && applyToSelection(next === "clear" ? null : Number(next))}
                options={[...categoryOptions, { value: "clear", label: "— Categorie wissen —" }]}
              />
            </div>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Selectie wissen
            </Button>
          </div>
        )}

        {/* What is in the current filter, as the caption of the list it describes -
            under the tabs and filters that decide it, not above them. */}
        <div className="flex items-center justify-between gap-3">
          <p className="body-sm text-ink-secondary">
            {isLoading ? "Laden…" : `${total} transacties, samen ${money(sumAmount)}`}
          </p>
          {/* One fixed-width control, however many occasional actions this page grows. */}
        <Menu
          items={[
            {
              value: "export",
              label: "Exporteren (CSV)",
              hint: "Huidige filter",
              onSelect: () => window.location.assign(withQuery("/api/transactions/export.csv", filterParams)),
            },
          ]}
        />
        </div>

        {showGrouped ? (
          groupsLoading || !groups ? (
            <ListFrame>
              <SkeletonRows />
            </ListFrame>
          ) : groups.length === 0 ? (
            <EmptyState
              icon="check"
              title="Niets te categoriseren"
              hint="De inbox is leeg. Nieuwe rijen verschijnen hier vanzelf na de volgende import."
            />
          ) : (
            <ListFrame>
              {groups.map((group) => (
                <GroupRow
                  key={group.key}
                  group={group}
                  mobile={mobile}
                  categories={categories ?? []}
                  categoryOptions={categoryOptions}
                  applying={bulk.isPending}
                  onApply={(categoryId) => bulk.mutate({ ids: group.transaction_ids, categoryId })}
                  onView={() => {
                    update({ q: group.label });
                    setGrouped(false);
                  }}
                />
              ))}
            </ListFrame>
          )
        ) : isLoading ? (
          <ListFrame>
            <SkeletonRows />
          </ListFrame>
        ) : listEmpty ? (
          activeFilters.length > 0 ? (
            <EmptyState
              icon="search"
              title="Geen transacties gevonden"
              hint={`Niets met ${activeFilters.join(", ")}.`}
              action={
                <Button onClick={() => update({ ...EMPTY, view: filters.view })}>Filters wissen</Button>
              }
            />
          ) : filters.view === "uncategorised" ? (
            <EmptyState
              icon="check"
              title="Niets te categoriseren"
              hint="De inbox is leeg. Nieuwe rijen verschijnen hier vanzelf na de volgende import."
            />
          ) : filters.view === "ai" ? (
            <EmptyState
              icon="sparkle"
              title="Geen openstaande AI-voorstellen"
              hint="Genereer ze op het tabblad Te categoriseren; voorstellen die je accepteert of afwijst verdwijnen hier."
            />
          ) : (
            <EmptyState
              icon="download"
              title="Nog geen transacties"
              hint="Importeer een bankexport om te beginnen."
              action={
                <Button variant="primary" onClick={() => window.location.assign("/importeren")}>
                  Importeren
                </Button>
              }
            />
          )
        ) : mobile ? (
          // Below bp-md the table becomes a list of rows under day headings - the
          // same data, the component built for one hand.
          <ListFrame>
            {days.map((day, index) => (
              <div key={day.date}>
                <DayDivider
                  label={dayLabel(day.date)}
                  // A day that may still be continuing on the next page has no total
                  // worth showing yet.
                  total={showDayTotals && !(hasNextPage && index === days.length - 1) ? day.total : undefined}
                />
                {day.items.map((transaction) => {
                  const ai = filters.view === "ai" ? aiByTransaction.get(transaction.id) : undefined;
                  return (
                    <Fragment key={transaction.id}>
                      <TransactionRow
                        title={title(transaction)}
                        // Category first on a phone: "ASN · Betaalrekening" in front of
                        // it cut the category off in most rows at 390px, and the
                        // category is what a row is scanned for. Whatever still does
                        // not fit is now the end of the account name.
                        meta={[transaction.category_name, accountLabel(transaction)]
                          .filter(Boolean)
                          .join(" · ")}
                        amount={toNumber(transaction.amount)}
                        sign="always"
                        icon={rowIcon(transaction)}
                        badge={rowBadge(transaction, { uncategorised: true })}
                        selected={selected.has(transaction.id)}
                        onClick={() => setDetailId(transaction.id)}
                      />
                      {ai && (
                        <div className="flex justify-end border-b border-border-subtle px-3 pb-2">
                          {aiChoice(ai)}
                        </div>
                      )}
                    </Fragment>
                  );
                })}
              </div>
            ))}
          </ListFrame>
        ) : (
          <DataTable
            caption={`Transacties, ${total} in dit filter`}
            columns={columns}
            rows={transactions}
            sort={sort}
            selectedId={detailId ?? undefined}
            onSort={(key) =>
              setSort((current) =>
                current.key === key
                  ? { key: current.key, dir: current.dir === "desc" ? "asc" : "desc" }
                  : { key: key as Sort["key"], dir: "desc" },
              )
            }
            onRowClick={(row) => setDetailId(row.id)}
          />
        )}

        {/* No `hasNextPage` gate here: `LoadMore` renders its own quiet "Alle …
            geladen" line once everything is in, rather than just disappearing. */}
        {!showGrouped && total > 0 && (
          <LoadMore
            loaded={transactions.length}
            total={total}
            onLoad={() => fetchNextPage()}
            loading={isFetchingNextPage}
          />
        )}
      </div>

      {detailId !== null && (
        <TransactionDetail
          transactionId={detailId}
          onClose={() => setDetailId(null)}
          onSuggestion={setSuggestion}
        />
      )}
    </div>
  );
}

/** Placeholders at the size of the rows they stand in for - never an empty state
 *  while loading, which would flash a lie before the data lands. */
function SkeletonRows() {
  return (
    <div className="divide-y divide-border-subtle">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="flex items-center gap-3 px-4 py-3">
          <Skeleton circle width={32} height={32} />
          <div className="flex-1 space-y-1.5">
            <Skeleton width="40%" height={14} />
            <Skeleton width="25%" height={12} />
          </div>
          <Skeleton width={88} height={14} />
        </div>
      ))}
    </div>
  );
}

/**
 * One merchant's worth of "te categoriseren" rows, collapsed into a single decision.
 *
 * This is the page's bulk categorisation surface, which is why it keeps a dropdown
 * while the list rows show a chip: the count, the total and the picker together are
 * the whole point - one choice instead of N. No confirm dialog before applying:
 * every transaction here is, by construction, still uncategorised, so there is no
 * existing category this could silently overwrite, and it carries the same undo as
 * every other categorise action on this page.
 */
function GroupRow({
  group,
  mobile,
  categories,
  categoryOptions,
  applying,
  onApply,
  onView,
}: {
  group: UncategorisedGroup;
  mobile: boolean;
  categories: Category[];
  categoryOptions: ComboOption[];
  applying: boolean;
  onApply: (categoryId: number) => void;
  onView: () => void;
}) {
  const [categoryId, setCategoryId] = useState(
    group.suggested_category_id ? String(group.suggested_category_id) : "",
  );
  const [otherOpen, setOtherOpen] = useState(false);

  // The likely choices as buttons that apply on one tap or click (the undo toast covers
  // a slip): the suggestion first, then the most used categories in this direction.
  // Savings count both ways: money set aside is a debit, money taken back a credit.
  // The full list stays behind "Andere…" - on a phone its search field would open the
  // keyboard over the whole list.
  const kinds = Number(group.total_amount) < 0 ? ["expense", "savings"] : ["income", "savings"];
  const suggested = categories.find((c) => c.id === group.suggested_category_id);
  const quick = [
    ...(suggested ? [suggested] : []),
    ...categories
      .filter((c) => kinds.includes(c.kind) && c.id !== suggested?.id)
      .sort((a, b) => b.transaction_count - a.transaction_count),
  ].slice(0, 4);

  return (
    <div data-group-row className="border-b border-border-subtle px-4 py-3 last:border-0">
      {/* One line on a laptop, two on a phone. Measured before: 125 px a group on a
          laptop (a full-width dropdown, because `w-44` lost to `.bt-combo { width:
          100% }`) and 201 px on a phone (a 2x2 grid plus a line for Andere…). */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-0 basis-full items-center gap-3 md:min-w-[16rem] md:flex-1 md:basis-0">
          <p className="min-w-0 flex-1 truncate subheading">{bankText(group.label)}</p>
          <span className="shrink-0 amount-sm text-ink-secondary">{group.count}×</span>
          <span className="shrink-0">
            <Amount value={group.total_amount} sign="always" />
          </span>
          <Button size={mobile ? undefined : "sm"} variant="ghost" onClick={onView}>
            Bekijken
          </Button>
        </div>
        {/* A phone scrolls this row sideways rather than stacking it: one line, and the
            chip cut off at the edge says there is more. */}
        <div
          className={`flex items-center gap-2 ${
            // A fixed width on a laptop, so the choices start at the same x in every row
            // instead of wherever the row's own buttons happened to push them.
            mobile ? "no-scrollbar -mx-4 overflow-x-auto px-4" : "flex-wrap md:w-[36rem]"
          }`}
        >
          {quick.map((category) => (
            <Button
              key={category.id}
              size={mobile ? undefined : "sm"}
              variant="ghost"
              className="shrink-0"
              icon={category.id === suggested?.id ? "check" : undefined}
              disabled={applying}
              onClick={() => onApply(category.id)}
            >
              {category.id !== suggested?.id && (
                <span className="bt-chip__dot" style={{ background: category.effective_color }} />
              )}
              {category.name}
            </Button>
          ))}
          <Button
            size={mobile ? undefined : "sm"}
            variant="ghost"
            className="shrink-0"
            aria-expanded={otherOpen}
            onClick={() => setOtherOpen((open) => !open)}
          >
            Andere…
          </Button>
        </div>
      </div>
      {otherOpen && (
        <div className="mt-2 flex gap-2">
          {/* The width on a wrapper: `.bt-combo` sets its own `width: 100%`, unlayered,
              which beats a Tailwind width class on the Combobox itself. */}
          <div className="min-w-0 flex-1 md:w-64 md:flex-none">
            <Combobox
              aria-label={`Categorie voor ${group.label}`}
              value={categoryId}
              onChange={setCategoryId}
              placeholder="Categorie…"
              options={categoryOptions}
            />
          </div>
          <Button
            size={mobile ? undefined : "sm"}
            variant="ghost"
            disabled={!categoryId || applying}
            onClick={() => onApply(Number(categoryId))}
          >
            Toepassen
          </Button>
        </div>
      )}
    </div>
  );
}
