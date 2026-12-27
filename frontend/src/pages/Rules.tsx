import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import type {
  Category,
  PreviousCategory,
  Rule,
  RuleStats,
  RuleTestResult,
  Suggestion,
  SuggestionAcceptResult,
} from "../lib/types";
import { bankText, dayLabel } from "../lib/format";
import { useConfirm } from "../components/Confirm";
import { useToast } from "../components/Toast";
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
  Combobox,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  ListFrame,
  Modal,
  Section,
  Select,
  Skeleton,
  useIsMobile,
  useIsWide,
} from "../components/ui";

/** A category with no colour of its own - the system's own neutral for a bucket that
 *  must not impersonate a real series. */
const NEUTRAL = "var(--chart-other)";

/**
 * A match pattern, in the mono face.
 *
 * Not a `Badge`: a badge carries a state with an icon and a word. A pattern is a
 * string a person compares character by character against what their bank writes,
 * which is exactly what the design system reserves the mono face for - the same
 * treatment an IBAN or an import filename gets.
 */
function Pattern({ value }: { value: string }) {
  return (
    <span className="mono-sm inline-block max-w-full truncate align-bottom" title={value}>
      {value}
    </span>
  );
}

const FIELDS = [
  { value: "any_text", label: "Tegenpartij + omschrijving" },
  { value: "description", label: "Omschrijving" },
  { value: "counterparty_name", label: "Naam tegenpartij" },
  { value: "counterparty_iban", label: "IBAN tegenpartij" },
  { value: "payment_method", label: "Betaalwijze" },
];

const TYPES = [
  { value: "contains", label: "bevat" },
  { value: "startswith", label: "begint met" },
  { value: "equals", label: "is gelijk aan" },
  { value: "regex", label: "regex" },
];

const DIRECTIONS = [
  { value: "both", label: "Alles" },
  { value: "debit", label: "Alleen uitgaven" },
  { value: "credit", label: "Alleen inkomsten" },
];

export default function RulesPage() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const wide = useIsWide();
  const mobile = useIsMobile();
  const { notify } = useToast();
  const [creating, setCreating] = useState(false);
  const [previewing, setPreviewing] = useState<Suggestion | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [suggestionSearch, setSuggestionSearch] = useState("");
  const [suggestionCategoryFilter, setSuggestionCategoryFilter] = useState("");
  const [suggestionLimit, setSuggestionLimit] = useState(20);
  const [suggestionView, setSuggestionView] = useState<"pending" | "rejected">("pending");

  const { data: rules, isLoading } = useQuery({
    queryKey: ["rules"],
    queryFn: () => api.get<Rule[]>("/api/rules"),
  });
  // Two separate lists, not one filtered client-side: rejected suggestions were never
  // fetched at all before, so there was nowhere to see them once decided. No
  // "accepted" list - an accepted suggestion and the rule it became are the same
  // decision; showing both is the duplication the Regels table's "Afgeleid" label
  // already covers, and the stats bar below counts them instead. Both queryKeys
  // share the ["suggestions", ...] prefix, so the existing
  // `invalidateQueries({ queryKey: ["suggestions"] })` calls below already refresh
  // both without needing to change.
  const { data: pendingSuggestions } = useQuery({
    queryKey: ["suggestions", "pending"],
    queryFn: () => api.get<Suggestion[]>("/api/rules/suggestions", { status: "pending" }),
  });
  const { data: rejectedSuggestions } = useQuery({
    queryKey: ["suggestions", "rejected"],
    queryFn: () => api.get<Suggestion[]>("/api/rules/suggestions", { status: "rejected" }),
  });
  const suggestions = { pending: pendingSuggestions, rejected: rejectedSuggestions }[suggestionView];
  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.get<Category[]>("/api/categories"),
  });
  // ["rules", "stats"] sits under the same prefix as the plain rules list, so the
  // existing invalidateQueries({ queryKey: ["rules"] }) calls (toggle/remove) already
  // refresh it too; reject/reconsider/derive get an explicit extra invalidation below
  // since they only otherwise touch the ["suggestions", ...] prefix.
  const { data: stats } = useQuery({
    queryKey: ["rules", "stats"],
    queryFn: () => api.get<RuleStats>("/api/rules/stats"),
  });

  const restore = useMutation({
    mutationFn: (items: PreviousCategory[]) => api.post("/api/transactions/bulk-restore", { items }),
    onSuccess: () => {
      queryClient.invalidateQueries();
      notify("Ongedaan gemaakt.");
    },
  });

  const reject = useMutation({
    mutationFn: (id: number) => api.post(`/api/rules/suggestions/${id}/reject`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["suggestions"] });
      queryClient.invalidateQueries({ queryKey: ["rules", "stats"] });
      // The count next to Regels in the nav comes from the dashboard query.
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      notify("Voorstel afgewezen.");
    },
    onError: (error) => notify(String(error), { tone: "negative" }),
  });
  const reconsider = useMutation({
    mutationFn: (id: number) => api.post(`/api/rules/suggestions/${id}/reconsider`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["suggestions"] });
      queryClient.invalidateQueries({ queryKey: ["rules", "stats"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      notify("Voorstel staat weer open.");
    },
    onError: (error) => notify(String(error), { tone: "negative" }),
  });
  const derive = useMutation({
    mutationFn: () => api.post<Suggestion[]>("/api/rules/suggestions/derive", {}),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["suggestions"] });
      queryClient.invalidateQueries({ queryKey: ["rules", "stats"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      notify(
        created.length > 0
          ? `${created.length} nieuw(e) voorstel(len) afgeleid.`
          : "Geen nieuwe voorstellen - niets haalde de drempel voor genoeg en betrouwbare treffers.",
      );
    },
    onError: (error) => notify(String(error), { tone: "negative" }),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/api/rules/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["rules"] }),
  });
  const toggle = useMutation({
    mutationFn: (rule: Rule) => api.patch(`/api/rules/${rule.id}`, { is_active: !rule.is_active }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["rules"] }),
    onError: (error) => notify(String(error), { tone: "negative" }),
  });
  const recategorise = useMutation({
    mutationFn: () => api.post<{ updated: number }>("/api/rules/recategorise"),
    onSuccess: (result) => {
      queryClient.invalidateQueries();
      notify(`${result.updated} transacties opnieuw gecategoriseerd.`);
    },
    onError: (error) => notify(String(error), { tone: "negative" }),
  });

  const filteredRules = useMemo(() => {
    if (!rules) return rules;
    const needle = search.trim().toLowerCase();
    return rules.filter((rule) => {
      if (categoryFilter && String(rule.category_id) !== categoryFilter) return false;
      if (!needle) return true;
      return rule.name.toLowerCase().includes(needle) || rule.pattern.toLowerCase().includes(needle);
    });
  }, [rules, search, categoryFilter]);

  const filteredSuggestions = useMemo(() => {
    if (!suggestions) return suggestions;
    const needle = suggestionSearch.trim().toLowerCase();
    return suggestions.filter((suggestion) => {
      if (suggestionCategoryFilter && String(suggestion.category_id) !== suggestionCategoryFilter) return false;
      if (!needle) return true;
      return (
        suggestion.pattern.toLowerCase().includes(needle) ||
        (suggestion.category_name ?? "").toLowerCase().includes(needle)
      );
    });
  }, [suggestions, suggestionSearch, suggestionCategoryFilter]);

  // The pattern, category and impact already say what a row is about - a colour dot
  // per row's own category is a free, functional scan aid (same idiom Categories.tsx
  // uses), not decoration: it lets you visually cluster "all my Boodschappen rows"
  // while scanning down a list, the way the rest of the app already colours by
  // category.
  const colorByCategory = useMemo(() => {
    const map = new Map<number, string>();
    for (const category of categories ?? []) map.set(category.id, category.effective_color);
    return map;
  }, [categories]);

  const overlappingRuleIds = useMemo(
    () => new Set(stats?.overlapping_rule_ids ?? []),
    [stats?.overlapping_rule_ids],
  );

  const suggestionColumns: Column<Suggestion & { id: number }>[] = [
    {
      key: "pattern",
      header: "Patroon",
      // Absorbs whatever the fixed columns leave over and truncates; only
      // `max-width: 0` on the cell makes a table cell shrink below its content.
      width: "100%",
      className: "max-w-0",
      render: (suggestion) => (
        <span title={suggestion.reason ?? undefined}>
          <Pattern value={suggestion.pattern} />
        </span>
      ),
    },
    {
      key: "category",
      header: "Categorie",
      render: (suggestion) => (
        <CategoryChip
          label={suggestion.category_name}
          color={colorByCategory.get(suggestion.category_id) ?? NEUTRAL}
        />
      ),
    },
    {
      key: "purity",
      header: "Zuiver",
      numeric: true,
      render: (suggestion) =>
        suggestion.purity < 1 ? (
          <Badge tone={suggestion.purity < 0.85 ? "warning" : "neutral"}>
            {Math.round(suggestion.purity * 100)}%
          </Badge>
        ) : (
          // 100% is the unremarkable case; a badge on every row would make the ones
          // that need a second look invisible.
          <span className="text-ink-muted">100%</span>
        ),
    },
    {
      key: "occurrences",
      header: "Raakt",
      numeric: true,
      render: (suggestion) => (
        <span className="whitespace-nowrap tabular-nums">{suggestion.occurrences}×</span>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (suggestion) => (
        <span className="flex justify-end gap-1" onClick={(event) => event.stopPropagation()}>
          {suggestionView === "pending" ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => setPreviewing(suggestion)}>
                Bekijken
              </Button>
              <Button size="sm" variant="ghost" onClick={() => reject.mutate(suggestion.id)}>
                Afwijzen
              </Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => reconsider.mutate(suggestion.id)}>
              Heroverwegen
            </Button>
          )}
        </span>
      ),
    },
  ];

  const ruleColumns: Column<Rule & { id: number }>[] = [
    {
      key: "name",
      header: "Regel",
      // Two columns share what the fixed ones leave over. They are different facts -
      // what the rule is called, and what it actually matches on - and folding them
      // into one column crammed five things onto two lines.
      width: "40%",
      className: "max-w-0",
      render: (rule) => (
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate" title={rule.name}>
            {rule.name}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {!rule.is_active && <Badge tone="neutral">Uit</Badge>}
            {rule.origin === "derived" && <Badge>Afgeleid</Badge>}
            {overlappingRuleIds.has(rule.id) && <Badge tone="warning">Overlapt</Badge>}
          </span>
        </span>
      ),
    },
    {
      key: "condition",
      header: "Voorwaarde",
      width: "60%",
      className: "max-w-0",
      // Read top to bottom it is one sentence: "Omschrijving begint met" → the
      // pattern. The other way round the pattern arrived before what it applies to.
      render: (rule) => (
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="caption flex items-center gap-1.5 text-ink-muted">
            <span className="truncate">
              {FIELDS.find((f) => f.value === rule.match_field)?.label}{" "}
              {TYPES.find((t) => t.value === rule.match_type)?.label}
            </span>
            {rule.direction !== "both" && (
              <Badge>{rule.direction === "debit" ? "Uitgaven" : "Inkomsten"}</Badge>
            )}
          </span>
          <Pattern value={rule.pattern} />
        </span>
      ),
    },
    {
      key: "category",
      header: "Categorie",
      render: (rule) => (
        <CategoryChip
          label={rule.category_name}
          color={colorByCategory.get(rule.category_id) ?? NEUTRAL}
        />
      ),
    },
    ...(wide
      ? ([{ key: "priority", header: "Prioriteit", numeric: true }] as Column<
          Rule & { id: number }
        >[])
      : []),
    {
      key: "times_applied",
      header: "Toegepast",
      numeric: true,
      render: (rule) =>
        rule.times_applied === 0 && rule.is_active ? (
          // A rule that never fires is the one thing worth flagging in this column.
          <Badge tone="warning">Nooit</Badge>
        ) : (
          <span className="tabular-nums text-ink-muted">{rule.times_applied}</span>
        ),
    },
    {
      key: "actions",
      header: "",
      render: (rule) => (
        <span className="flex justify-end gap-1" onClick={(event) => event.stopPropagation()}>
          <Button size="sm" variant="ghost" onClick={() => toggle.mutate(rule)}>
            {rule.is_active ? "Uitzetten" : "Aanzetten"}
          </Button>
          <Button
            size="sm"
            variant="dangerGhost"
            onClick={async () => {
              const ok = await confirm(`Regel "${rule.name}" verwijderen?`, {
                confirmLabel: "Verwijderen",
              });
              if (ok) remove.mutate(rule.id);
            }}
          >
            Verwijderen
          </Button>
        </span>
      ),
    },
  ];

  // Below bp-md both tables collapsed ("Re Vo", buttons off-screen); the design system
  // turns a table into rows there. The rows reuse the columns' own cells, so a phone
  // and a laptop never show a rule differently.
  const cell = <T,>(columns: Column<T & { id: number }>[], key: string, row: T & { id: number }) => {
    const column = columns.find((c) => c.key === key)!;
    return column.render ? column.render(row) : String(row[key as keyof T] ?? "");
  };

  if (isLoading) return <Skeleton width="100%" height={400} />;

  return (
    // `space-6` between whole sections; no box around each one.
    <div className="bt-stack" style={{ gap: "var(--space-6)" }}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        {/* No <h1>: the TopBar already reads "Regels". */}
        <p className="max-w-2xl body-sm text-ink-muted">
          Regels worden bij import toegepast, van hoogste naar laagste prioriteit; de eerste
          die past wint.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => derive.mutate()} disabled={derive.isPending}>
            Voorstellen afleiden
          </Button>
          <Button onClick={() => recategorise.mutate()} disabled={recategorise.isPending}>
            Regels opnieuw toepassen
          </Button>
          <Button variant="primary" onClick={() => setCreating(true)}>
            Nieuwe regel
          </Button>
        </div>
      </div>

      {/* A slim status line, not KPI tiles like Overzicht - this page is a review
          queue, not a dashboard. What it needs is orientation, not a hero number:
          four small facts that tie the two lists together into "the state of my rule
          set". Absence of the last one is itself the signal. */}
      {stats && (
        <div className="flex flex-wrap gap-x-5 gap-y-1 body-sm text-ink-muted">
          <span>
            <span className="font-medium text-ink-primary">{stats.active_rules}</span> actieve
            regels
          </span>
          <span>
            <span className="font-medium text-ink-primary">
              {stats.categorised_total > 0
                ? Math.round((stats.rule_categorised / stats.categorised_total) * 100)
                : 0}
              %
            </span>{" "}
            automatisch gecategoriseerd
          </span>
          <span>
            <span className="font-medium text-ink-primary">{stats.pending_suggestions}</span>{" "}
            openstaande voorstellen
          </span>
          {stats.overlapping_rule_ids.length > 0 && (
            <span className="text-warning">
              <span className="font-medium">{stats.overlapping_rule_ids.length}</span> met
              mogelijke overlap
            </span>
          )}
        </div>
      )}

      <ErrorBanner error={derive.error ?? remove.error} />

      <Section
        title="Voorstellen"
        note={
          suggestionView === "pending"
            ? "Gesorteerd op impact. Niets wordt automatisch toegepast."
            : "Eerder afgewezen. Heroverwegen zet een voorstel terug bij Openstaand."
        }
        action={
          <Tabs
            label="Welke voorstellen"
            value={suggestionView}
            onChange={(next) => {
              setSuggestionView(next as "pending" | "rejected");
              setSuggestionLimit(20);
            }}
            items={[
              { value: "pending", label: "Openstaand", count: pendingSuggestions?.length },
              { value: "rejected", label: "Afgewezen", count: rejectedSuggestions?.length },
            ]}
          />
        }
      >
        {suggestions && suggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {/* A width class on Input itself loses to the `w-full` already baked into
                its own template - the container gets the width, the input fills it. */}
            <div className="w-48">
              <Input
                value={suggestionSearch}
                onChange={(event) => {
                  setSuggestionSearch(event.target.value);
                  setSuggestionLimit(20);
                }}
                placeholder="Zoek op patroon of categorie"
              />
            </div>
            {/* Width on a wrapper: `.bt-combo { width: 100% }` is unlayered and beats a
                Tailwind width on the Combobox itself. */}
            <div className="w-full sm:w-44">
              <Combobox
                aria-label="Filter voorstellen op categorie"
                value={suggestionCategoryFilter}
                onChange={(next) => {
                  setSuggestionCategoryFilter(next);
                  setSuggestionLimit(20);
                }}
                placeholder="Alle categorieën"
                options={(categories ?? []).map((category) => ({
                  value: String(category.id),
                  label: category.name,
                  color: category.effective_color,
                }))}
              />
            </div>
          </div>
        )}

        {!suggestions || suggestions.length === 0 ? (
          <EmptyState
            icon="sparkle"
            title={
              suggestionView === "pending"
                ? "Geen openstaande voorstellen"
                : "Nog niets afgewezen"
            }
            hint={
              suggestionView === "pending"
                ? "Voorstellen verschijnen pas als ze aantoonbaar kloppen. Gebruik 'Voorstellen afleiden' na het migreren van je historie."
                : "Voorstellen die je afwijst blijven hier terug te vinden."
            }
          />
        ) : filteredSuggestions && filteredSuggestions.length === 0 ? (
          <EmptyState
            icon="search"
            title="Niets gevonden"
            hint="Pas de zoekterm of het categoriefilter aan."
          />
        ) : (
          <>
            {mobile ? (
              <ListFrame flush>
                {(filteredSuggestions ?? []).slice(0, suggestionLimit).map((suggestion) => (
                  <div key={suggestion.id} className="border-b border-border-subtle px-4 py-3 last:border-0">
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate">{cell(suggestionColumns, "pattern", suggestion)}</span>
                      {cell(suggestionColumns, "category", suggestion)}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 caption text-ink-muted">
                        {cell(suggestionColumns, "purity", suggestion)} zuiver · raakt{" "}
                        {cell(suggestionColumns, "occurrences", suggestion)}
                      </span>
                      {cell(suggestionColumns, "actions", suggestion)}
                    </div>
                  </div>
                ))}
              </ListFrame>
            ) : (
              <DataTable
                caption={`Voorstellen: ${suggestionView}`}
                columns={suggestionColumns}
                rows={(filteredSuggestions ?? []).slice(0, suggestionLimit)}
              />
            )}
            {filteredSuggestions && filteredSuggestions.length > suggestionLimit && (
              <div className="text-center">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSuggestionLimit((n) => n + 20)}
                >
                  Toon meer ({filteredSuggestions.length - suggestionLimit} resterend)
                </Button>
              </div>
            )}
          </>
        )}
      </Section>

      <Section title="Regels">
        {/* In the body, as under Voorstellen: as the section's action the filters were
            353px that never shrank, so on a phone they squeezed the title "Regels" to
            0px wide and pushed the page sideways at 320 and 360. */}
        {rules && rules.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-48">
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Zoek op naam of patroon"
              />
            </div>
            <div className="w-full sm:w-44">
              <Combobox
                aria-label="Filter regels op categorie"
                value={categoryFilter}
                onChange={setCategoryFilter}
                placeholder="Alle categorieën"
                options={(categories ?? []).map((category) => ({
                  value: String(category.id),
                  label: category.name,
                  color: category.effective_color,
                }))}
              />
            </div>
          </div>
        )}
        {!rules || rules.length === 0 ? (
          <EmptyState
            icon="filter"
            title="Nog geen regels"
            hint="Maak er een aan of neem een voorstel over."
            action={
              <Button size="sm" variant="primary" onClick={() => setCreating(true)}>
                Nieuwe regel
              </Button>
            }
          />
        ) : filteredRules && filteredRules.length === 0 ? (
          <EmptyState
            icon="search"
            title="Niets gevonden"
            hint="Pas de zoekterm of het categoriefilter aan."
          />
        ) : (
          mobile ? (
            <ListFrame flush>
              {(filteredRules ?? []).map((rule) => (
                <div key={rule.id} className="border-b border-border-subtle px-4 py-3 last:border-0">
                  {cell(ruleColumns, "name", rule)}
                  <div className="mt-1">{cell(ruleColumns, "condition", rule)}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {cell(ruleColumns, "category", rule)}
                    {rule.times_applied === 0 && rule.is_active ? (
                      <Badge tone="warning">Nooit</Badge>
                    ) : (
                      <span className="caption text-ink-muted">{rule.times_applied}× toegepast</span>
                    )}
                  </div>
                  {/* Always a row of their own: sharing one with the labels, they sat
                      beside them on one rule and under them on the next, depending on
                      how long the category name was. */}
                  <div className="mt-1">{cell(ruleColumns, "actions", rule)}</div>
                </div>
              ))}
            </ListFrame>
          ) : (
            <DataTable caption="Categorisatieregels" columns={ruleColumns} rows={filteredRules ?? []} />
          )
        )}
      </Section>

      {creating && <RuleForm onClose={() => setCreating(false)} />}
      {previewing && (
        <SuggestionPreview
          suggestion={previewing}
          onClose={() => setPreviewing(null)}
          onAccepted={(result) => {
            setPreviewing(null);
            queryClient.invalidateQueries();
            notify(
              result.updated > 0
                ? `Regel aangemaakt, ${result.updated} transactie(s) gecategoriseerd.`
                : "Regel aangemaakt.",
              {
                tone: "positive",
                action:
                  result.previous.length > 0
                    ? { label: "Ongedaan maken", onClick: () => restore.mutate(result.previous) }
                    : undefined,
              },
            );
          }}
        />
      )}
    </div>
  );
}

/** Impact preview before accepting a suggestion - the same `/api/rules/preview`
 * mechanism `RuleForm`'s "Testen" already uses, called with the suggestion's own
 * fields. Opening this dialog is what "Overnemen" used to be: a bare `primary` button
 * inside a table row, which skipped straight to creating a rule with no idea what it
 * would touch (see docs/roadmap.md, the "echt" incident - 159 matches, 110 wrong).
 * "Overnemen" belonging in a dialog rather than a row is also what the button-variant
 * convention in ui.tsx already asks for: primary is for the one main action of a
 * dialog, not a row.
 *
 * `Modal`, not `Sheet`: there is nothing here to edit, only a decision to make and
 * its impact to see first - exactly the row v9's own four-surface table draws
 * between the two ("a modal for something that must be decided" vs "a sheet for
 * something being edited"). `RuleForm` below, which *is* a form, stays a `Sheet`.
 * `size="wide"` for the three-tile stat grid and the sample list. */
function SuggestionPreview({
  suggestion,
  onClose,
  onAccepted,
}: {
  suggestion: Suggestion;
  onClose: () => void;
  onAccepted: (result: SuggestionAcceptResult) => void;
}) {
  const { notify } = useToast();
  const confirm = useConfirm();
  const { data, isLoading, error } = useQuery({
    queryKey: ["rules", "preview", "suggestion", suggestion.id],
    queryFn: () =>
      api.post<RuleTestResult>("/api/rules/preview", {
        name: suggestion.pattern,
        category_id: suggestion.category_id,
        match_field: suggestion.match_field,
        match_type: suggestion.match_type,
        pattern: suggestion.pattern,
        direction: "both",
        priority: 100,
      }),
  });

  const accept = useMutation({
    mutationFn: () => api.post<SuggestionAcceptResult>(`/api/rules/suggestions/${suggestion.id}/accept`, {}),
    onSuccess: onAccepted,
    onError: (err) => notify(String(err), { tone: "negative" }),
  });

  const confirmAndAccept = async () => {
    if (data && data.conflicting_rules.length > 0) {
      const names = data.conflicting_rules.map((rule) => `"${rule.name}"`).join(", ");
      const ok = await confirm(
        `Dit patroon overlapt met ${data.conflicting_rules.length === 1 ? "een bestaande regel" : "bestaande regels"} (${names}). Beide regels blijven bestaan; alleen de hoogste prioriteit vuurt echt. Toch aanmaken?`,
        { confirmLabel: "Toch aanmaken", danger: false },
      );
      if (!ok) return;
    }
    accept.mutate();
  };

  return (
    <Modal
      size="wide"
      title="Voorstel bekijken"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuleren
          </Button>
          <Button
            variant="primary"
            disabled={!data || accept.isPending}
            onClick={confirmAndAccept}
          >
            Regel aanmaken en toepassen
          </Button>
        </>
      }
    >
      <div className="bt-stack" style={{ gap: "var(--space-4)" }}>
        <p className="flex flex-wrap items-center gap-2 body-sm">
          <Pattern value={suggestion.pattern} />
          <span aria-hidden>→</span>
          <CategoryChip label={suggestion.category_name} />
        </p>

        <ErrorBanner error={error} />

        {isLoading || !data ? (
          <Skeleton width="100%" height={180} />
        ) : (
          <>
            {/* The whole reason this dialog exists: what accepting would actually do.
                See the "echt" incident in this roadmap - 159 matches, 110 wrong. */}
            <div className="grid gap-3 sm:grid-cols-3">
              <StatTile
                label="Past op"
                value={data.matches}
                size="md"
                display={<span className="amount-md">{data.matches}</span>}
                caption="transacties"
              />
              <StatTile
                label="Wordt gevuld"
                value={data.would_fill}
                size="md"
                display={<span className="amount-md">{data.would_fill}</span>}
                caption="nog zonder categorie"
              />
              {/* Not "Overschreven": accepting only fills transactions without a category
                  (only_uncategorised), so these keep theirs. */}
              <StatTile
                label="Blijft staan"
                value={data.would_recategorise}
                size="md"
                display={<span className="amount-md">{data.would_recategorise}</span>}
                caption="hebben al een categorie, die houden ze"
              />
            </div>

            {data.conflicting_rules.length > 0 && (
              <Banner tone="warning" title="Overlapt met bestaande regels">
                {data.conflicting_rules.map((rule) => `"${rule.name}"`).join(", ")} — beide
                blijven bestaan, alleen de hoogste prioriteit vuurt echt.
              </Banner>
            )}

            {data.sample.length > 0 && (
              <div className="bt-stack" style={{ gap: "var(--space-2)" }}>
                <h3 className="subheading">Voorbeelden</h3>
                <ListFrame>
                  <ul>
                    {data.sample.slice(0, 8).map((transaction) => (
                      <li key={transaction.id} className="bt-txrow bt-txrow--static last:border-0">
                        <span className="bt-txrow__body">
                          <span className="bt-txrow__title">
                            {bankText(transaction.counterparty_name || transaction.description)}
                          </span>
                          <span className="bt-txrow__meta">
                            {dayLabel(transaction.booking_date)}
                          </span>
                        </span>
                        <span className="bt-txrow__end">
                          <Amount value={transaction.amount} sign="always" />
                        </span>
                      </li>
                    ))}
                  </ul>
                </ListFrame>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

function RuleForm({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const mobile = useIsMobile();
  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.get<Category[]>("/api/categories"),
  });

  const [form, setForm] = useState({
    name: "",
    pattern: "",
    category_id: "",
    match_field: "any_text",
    match_type: "contains",
    direction: "both",
    priority: 100,
  });

  const payload = () => ({
    ...form,
    name: form.name || `${form.pattern} → ${categories?.find((c) => String(c.id) === form.category_id)?.name ?? ""}`,
    category_id: Number(form.category_id),
    priority: Number(form.priority),
  });

  const preview = useMutation({
    mutationFn: () => api.post<RuleTestResult>("/api/rules/preview", payload()),
  });

  const create = useMutation({
    mutationFn: () => api.post("/api/rules", payload()),
    onSuccess: () => {
      queryClient.invalidateQueries();
      onClose();
    },
  });

  const ready = form.pattern.trim() !== "" && form.category_id !== "";

  return (
    <Sheet
      variant={mobile ? "bottom" : "dialog"}
      title="Nieuwe regel"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuleren
          </Button>
          <Button disabled={!ready || preview.isPending} onClick={() => preview.mutate()}>
            Testen
          </Button>
          <Button
            variant="primary"
            disabled={!ready || create.isPending}
            onClick={() => create.mutate()}
          >
            Opslaan en toepassen
          </Button>
        </>
      }
    >
      <div className="bt-stack" style={{ gap: "var(--space-4)" }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Zoek in">
            <Select
              value={form.match_field}
              onChange={(next) => setForm({ ...form, match_field: next })}
              options={FIELDS}
            />
          </Field>
          <Field label="Vergelijking">
            <Select
              value={form.match_type}
              onChange={(next) => setForm({ ...form, match_type: next })}
              options={TYPES}
            />
          </Field>
          <Field label="Patroon">
            <Input
              value={form.pattern}
              placeholder="Bijvoorbeeld ALDI"
              onChange={(event) => setForm({ ...form, pattern: event.target.value })}
            />
          </Field>
          <Field label="Categorie">
            <Combobox
              value={form.category_id}
              onChange={(next) => setForm({ ...form, category_id: next })}
              placeholder="Kies een categorie"
              options={(categories ?? []).map((category) => ({
                value: String(category.id),
                label: category.name,
                color: category.effective_color,
              }))}
            />
          </Field>
          <Field label="Richting">
            <Select
              value={form.direction}
              onChange={(next) => setForm({ ...form, direction: next })}
              options={DIRECTIONS}
            />
          </Field>
          <Field label="Prioriteit (hoger wint)">
            <Input
              type="number"
              value={form.priority}
              onChange={(event) => setForm({ ...form, priority: Number(event.target.value) })}
            />
          </Field>
        </div>

        <ErrorBanner error={preview.error ?? create.error} />

        {preview.data && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <StatTile
                label="Past op"
                value={preview.data.matches}
                size="md"
                display={<span className="amount-md">{preview.data.matches}</span>}
                caption="transacties"
              />
              {/* Saving applies to transactions without a category only, as above. */}
              <StatTile
                label="Blijft staan"
                value={preview.data.would_recategorise}
                size="md"
                display={<span className="amount-md">{preview.data.would_recategorise}</span>}
                caption="hebben al een categorie, die houden ze"
              />
            </div>

            {preview.data.conflicting_rules.length > 0 && (
              <Banner tone="warning" title="Overlapt met bestaande regels">
                {preview.data.conflicting_rules.map((rule) => `"${rule.name}"`).join(", ")}.
              </Banner>
            )}

            {preview.data.sample.length > 0 && (
              <ListFrame>
                <ul>
                  {preview.data.sample.map((transaction) => (
                    <li key={transaction.id} className="bt-txrow bt-txrow--static last:border-0">
                      <span className="bt-txrow__body">
                        <span className="bt-txrow__title">
                          {bankText(transaction.counterparty_name || transaction.description)}
                        </span>
                        <span className="bt-txrow__meta">
                          {dayLabel(transaction.booking_date)}
                        </span>
                      </span>
                      <span className="bt-txrow__end">
                        <Amount value={transaction.amount} sign="always" />
                      </span>
                    </li>
                  ))}
                </ul>
              </ListFrame>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
