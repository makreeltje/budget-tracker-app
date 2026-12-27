import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { Category } from "../lib/types";
import { useConfirm } from "../components/Confirm";
import { useToast } from "../components/Toast";
import { ACCENT_DEFAULTS } from "../components/Theme";
import {
  Amount,
  Badge,
  Banner,
  Button,
  CategoryChip,
  Checkbox,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  ListFrame,
  Radio,
  Select,
  Skeleton,
  useIsMobile,
} from "../components/ui";
import { Sheet } from "../components/Sheet";
import { DataTable, type Column } from "../components/DataTable";

const KINDS = [
  { value: "expense", label: "Uitgave" },
  { value: "income", label: "Inkomen" },
  { value: "savings", label: "Sparen/beleggen" },
];

export default function CategoriesPage() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { notify } = useToast();
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const mobile = useIsMobile();

  const { data, isLoading } = useQuery({
    queryKey: ["categories", showArchived],
    queryFn: () => api.get<Category[]>("/api/categories", { include_archived: showArchived }),
  });

  const save = useMutation({
    mutationFn: (payload: Partial<Category> & { id?: number }) =>
      payload.id
        ? api.patch(`/api/categories/${payload.id}`, payload)
        : api.post("/api/categories", payload),
    onSuccess: () => {
      setEditing(null);
      queryClient.invalidateQueries();
    },
  });

  const toggleArchive = useMutation({
    mutationFn: ({ id, archived }: { id: number; archived: boolean }) =>
      api.patch(`/api/categories/${id}`, { is_archived: archived }),
    onSuccess: (_response, variables) => {
      queryClient.invalidateQueries();
      const name = data?.find((c) => c.id === variables.id)?.name ?? "Categorie";
      notify(
        variables.archived ? `"${name}" gearchiveerd.` : `"${name}" hersteld uit archief.`,
        {
          tone: "positive",
          action: {
            label: "Ongedaan maken",
            onClick: () =>
              toggleArchive.mutate({ id: variables.id, archived: !variables.archived }),
          },
        },
      );
    },
  });

  const remove = useMutation({
    mutationFn: ({ id, reassignTo }: { id: number; reassignTo?: number }) =>
      api.delete<{ deleted: number; transactions_moved: number; moved_to: number | null }>(
        `/api/categories/${id}`,
        reassignTo ? { reassign_to: reassignTo } : undefined,
      ),
    onSuccess: (response, variables) => {
      queryClient.invalidateQueries();
      const name = data?.find((c) => c.id === variables.id)?.name ?? "Categorie";
      const detail =
        response.transactions_moved > 0
          ? ` ${response.transactions_moved} transactie(s) staan weer als "Te categoriseren".`
          : "";
      notify(`"${name}" verwijderd.${detail}`, { tone: "warning", duration: 8000 });
    },
  });

  if (isLoading || !data) return <Skeleton width="100%" height={400} />;

  // Automatic colours are distinct by construction, but two colours picked by hand can
  // still collide - and then two lines in a chart look like one category.
  const timesUsed = new Map<string, number>();
  for (const category of data) {
    timesUsed.set(category.effective_color, (timesUsed.get(category.effective_color) ?? 0) + 1);
  }
  const duplicates = data.filter(
    (category) => category.color !== null && (timesUsed.get(category.effective_color) ?? 0) > 1,
  );

  const kindLabel = (category: Category) =>
    KINDS.find((kind) => kind.value === category.kind)?.label ?? category.kind;
  // No "Auto" badge: an automatic colour is the norm, and a badge on nearly every row
  // said nothing. The intro explains it once; only the exceptions get a badge.
  const badges = (category: Category) => (
    <>
      {category.color !== null && (timesUsed.get(category.effective_color) ?? 0) > 1 && (
        <Badge tone="warning">Dubbele kleur</Badge>
      )}
      {category.is_archived && <Badge tone="neutral">Gearchiveerd</Badge>}
    </>
  );
  const archive = (category: Category) =>
    toggleArchive.mutate({ id: category.id, archived: !category.is_archived });
  const askRemove = async (category: Category) => {
    // Rules and budgets go with the category (ondelete=CASCADE); saying only
    // "transactions come back" once let five rules disappear unannounced.
    const { transaction_count: txs, rule_count: rules, budget_count: months } = category;
    const lost = [
      rules > 0 && `${rules} ${rules === 1 ? "regel" : "regels"}`,
      months > 0 && `de begrote bedragen van ${months} ${months === 1 ? "maand" : "maanden"}`,
    ].filter(Boolean);
    const question = [
      `"${category.name}" verwijderen?`,
      txs > 0 && `${txs} transacties komen terug in "te categoriseren".`,
      lost.length > 0 &&
        `Ook ${lost.join(" en ")} ${rules === 1 && months === 0 ? "wordt" : "worden"} verwijderd.`,
      (txs > 0 || lost.length > 0) && "Archiveren behoudt alles.",
    ]
      .filter(Boolean)
      .join(" ");
    const ok = await confirm(question, { confirmLabel: "Verwijderen" });
    if (ok) remove.mutate({ id: category.id });
    return ok;
  };

  const columns: Column<Category & { id: number }>[] = [
    {
      key: "name",
      header: "Naam",
      width: "100%",
      className: "max-w-0",
      render: (category) => (
        <span className="flex min-w-0 items-center gap-2">
          <CategoryChip label={category.name} color={category.effective_color} />
          <span className="flex shrink-0 items-center gap-1">{badges(category)}</span>
        </span>
      ),
    },
    {
      key: "kind",
      header: "Soort",
      render: (category) => (
        <span className="whitespace-nowrap text-ink-secondary">{kindLabel(category)}</span>
      ),
    },
    {
      key: "default_monthly_budget",
      header: "Standaardbudget",
      numeric: true,
      render: (category) =>
        category.default_monthly_budget ? (
          <Amount value={category.default_monthly_budget} sign="none" />
        ) : (
          <span className="text-ink-muted">—</span>
        ),
    },
    { key: "transaction_count", header: "Transacties", numeric: true },
    {
      key: "actions",
      header: "",
      render: (category) => (
        <span className="flex justify-end gap-1" onClick={(event) => event.stopPropagation()}>
          <Button size="sm" variant="ghost" onClick={() => setEditing(category)}>
            Bewerken
          </Button>
          <Button size="sm" variant="ghost" onClick={() => archive(category)}>
            {category.is_archived ? "Herstellen" : "Archiveren"}
          </Button>
          <Button size="sm" variant="dangerGhost" onClick={() => askRemove(category)}>
            Verwijderen
          </Button>
        </span>
      ),
    },
  ];

  return (
    // `space-6` between whole sections; no box around each one.
    <div className="bt-stack" style={{ gap: "var(--space-6)" }}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        {/* No <h1>: the TopBar already reads "Categorieën". */}
        <p className="max-w-2xl body-sm text-ink-muted">
          Categorieën groeperen je transacties in budget en rapportage. Kleuren kiest de
          app zelf, zodat geen twee categorieën op elkaar lijken; een eigen kleur zet je
          bij Bewerken.
        </p>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 body-sm text-ink-muted">
            <Checkbox
              checked={showArchived}
              onChange={(event) => setShowArchived(event.target.checked)}
            />
            Gearchiveerde tonen
          </label>
          <Button variant="primary" onClick={() => setEditing("new")}>
            Nieuwe categorie
          </Button>
        </div>
      </div>

      <ErrorBanner error={remove.error} />

      {duplicates.length > 0 && (
        <Banner tone="warning" title="Twee categorieën delen een kleur">
          {duplicates.map((category) => category.name).join(", ")}{" "}
          {duplicates.length === 1 ? "heeft" : "hebben"} dezelfde kleur als een andere
          categorie — in een grafiek zijn ze dan niet uit elkaar te houden. Zet de kleur op
          Automatisch om dat op te lossen.
        </Banner>
      )}

      {data.length === 0 ? (
        <EmptyState
          icon="tag"
          title="Nog geen categorieën"
          hint="Maak er een aan, of importeer een bankexport — de standaardlijst wordt dan ingeladen."
          action={
            <Button size="sm" variant="primary" onClick={() => setEditing("new")}>
              Nieuwe categorie
            </Button>
          }
        />
      ) : mobile ? (
        // Below bp-md the table's name column collapsed to nothing and the chip ran over
        // "Uitgave". The design system turns a table into rows there; the row opens the
        // sheet, which also carries archive and delete on a phone.
        <ListFrame flush>
          {data.map((category) => (
            <button
              key={category.id}
              type="button"
              className="flex w-full items-center gap-3 border-b border-border-subtle px-4 py-3 text-left last:border-0"
              onClick={() => setEditing(category)}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-1">
                  <CategoryChip label={category.name} color={category.effective_color} />
                  {badges(category)}
                </span>
                <span className="caption text-ink-muted">
                  {kindLabel(category)} · {category.transaction_count} transacties
                </span>
              </span>
              {category.default_monthly_budget ? (
                <Amount value={category.default_monthly_budget} sign="none" />
              ) : (
                <span className="text-ink-muted">—</span>
              )}
            </button>
          ))}
        </ListFrame>
      ) : (
        <DataTable caption="Categorieën" columns={columns} rows={data} />
      )}

      {editing && (
        <CategoryForm
          category={editing === "new" ? null : editing}
          actions={
            mobile && editing !== "new" ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    archive(editing);
                    setEditing(null);
                  }}
                >
                  {editing.is_archived ? "Herstellen" : "Archiveren"}
                </Button>
                <Button
                  type="button"
                  variant="dangerGhost"
                  onClick={async () => {
                    if (await askRemove(editing)) setEditing(null);
                  }}
                >
                  Verwijderen
                </Button>
              </>
            ) : undefined
          }
          onClose={() => setEditing(null)}
          onSave={(payload) => save.mutate(payload)}
          error={save.error}
          pending={save.isPending}
        />
      )}
    </div>
  );
}

function CategoryForm({
  category,
  actions,
  onClose,
  onSave,
  error,
  pending,
}: {
  category: Category | null;
  /** Archive and delete, for a phone where the list row has no room for them. */
  actions?: React.ReactNode;
  onClose: () => void;
  onSave: (payload: Partial<Category> & { id?: number }) => void;
  error: unknown;
  pending: boolean;
}) {
  const [name, setName] = useState(category?.name ?? "");
  const [kind, setKind] = useState(category?.kind ?? "expense");
  // A new category starts on automatic; editing keeps whatever it had.
  const [autoColor, setAutoColor] = useState(category ? category.color === null : true);
  // Where the picker starts once "Automatisch" is switched off: the app's own accent,
  // not the blue that was the accent before the design system.
  const [color, setColor] = useState(
    category?.color ?? category?.effective_color ?? ACCENT_DEFAULTS.light.brand,
  );
  const [budget, setBudget] = useState(category?.default_monthly_budget ?? "");
  const mobile = useIsMobile();

  return (
    <Sheet
      title={category ? "Categorie bewerken" : "Nieuwe categorie"}
      onClose={onClose}
      variant={mobile ? "bottom" : "dialog"}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Annuleren
          </Button>
          <Button type="submit" form="category-form" variant="primary" disabled={pending}>
            Opslaan
          </Button>
        </>
      }
    >
      <form
        id="category-form"
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          onSave({
            id: category?.id,
            name,
            kind,
            color: autoColor ? null : color,
            default_monthly_budget: budget === "" ? null : String(budget).replace(",", "."),
          });
        }}
      >
        <Field label="Naam">
          <Input value={name} onChange={(event) => setName(event.target.value)} required />
        </Field>
        <Field label="Soort">
          <Select value={kind} onChange={setKind} options={KINDS} />
        </Field>
        <Field label="Kleur">
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <Radio checked={autoColor} onChange={() => setAutoColor(true)} />
              Automatisch
              <span
                className="h-4 w-4 rounded-full border border-border-default"
                style={{ background: category?.effective_color ?? "#94a3b8" }}
              />
              <span className="text-xs text-ink-muted">altijd anders dan je andere categorieën</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Radio checked={!autoColor} onChange={() => setAutoColor(false)} />
              Zelf kiezen
              <input
                type="color"
                className="h-8 w-16 rounded border border-border-default"
                value={color}
                disabled={autoColor}
                onChange={(event) => {
                  setColor(event.target.value);
                  setAutoColor(false);
                }}
              />
            </label>
          </div>
        </Field>
        <Field label="Standaard maandbudget (optioneel)">
          <Input
            value={budget ?? ""}
            inputMode="decimal"
            placeholder="Bijvoorbeeld 400"
            onChange={(event) => setBudget(event.target.value)}
          />
        </Field>
        <p className="text-xs text-ink-muted">
          Het standaardbudget geldt voor elke maand waarvoor je geen apart bedrag invult.
        </p>
        <ErrorBanner error={error} />
        {actions && (
          <div className="flex flex-wrap gap-2 border-t border-border-subtle pt-3">{actions}</div>
        )}
      </form>
    </Sheet>
  );
}
