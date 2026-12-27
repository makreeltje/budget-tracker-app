import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { Category, Suggestion, Transaction, TransactionDetailResponse } from "../lib/types";
import { accountLabel, bankText, dateLong, money } from "../lib/format";
import { Sheet } from "./Sheet";
import { Amount, Badge, Banner, Button, Combobox, Field, Skeleton, Table, useIsMobile } from "./ui";
import { useToast } from "./Toast";

const SOURCE_LABELS: Record<string, string> = {
  knab_xls: "KNAB-export",
  asn_csv: "ASN-export",
  sheets_invoer_bank: "Google Sheets (Invoer BANK)",
  ics_pdf: "ICS-afschrift",
  manual: "Handmatig",
};

const CATEGORY_SOURCE: Record<string, string> = {
  none: "nog geen categorie",
  rule: "door een regel",
  manual: "handmatig gekozen",
  migrated: "overgenomen uit de spreadsheet",
  ai: "overgenomen van een AI-voorstel",
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  if (children === null || children === undefined || children === "") return null;
  return (
    <div className="flex gap-3 py-1.5">
      <dt className="w-40 shrink-0 caption text-ink-muted">{label}</dt>
      <dd className="min-w-0 flex-1 break-words body-sm">{children}</dd>
    </div>
  );
}

function MiniRow({ transaction }: { transaction: Transaction }) {
  return (
    <tr>
      <td className="whitespace-nowrap py-1.5 pr-3 text-ink-muted">
        {dateLong(transaction.booking_date)}
      </td>
      <td className="py-1.5 pr-3">
        <span className="block max-w-xs truncate">
          {bankText(transaction.counterparty_name || transaction.description) || "—"}
        </span>
      </td>
      <td className="py-1.5 text-right">
        <Amount value={transaction.amount} />
      </td>
    </tr>
  );
}

/**
 * One transaction, in the system's one overlay: a bottom sheet below `bp-md`, the
 * same content as a centred dialog above it.
 *
 * This is also where a single transaction's category is changed. The list itself
 * shows the category as a `CategoryChip` - a label, not a control - so the row stays
 * readable and the colour matches the charts; the two ways to change many at once are
 * the grouped inbox and the selection bar, and this is the way to change exactly one.
 */
export default function TransactionDetail({
  transactionId,
  onClose,
  onSuggestion,
}: {
  transactionId: number;
  onClose: () => void;
  /** A category change can produce a rule proposal; the page that opened this sheet
   *  is where that banner belongs, so it is handed up rather than shown here. */
  onSuggestion?: (suggestion: Suggestion) => void;
}) {
  const queryClient = useQueryClient();
  const mobile = useIsMobile();
  const { notify } = useToast();

  const { data, isLoading } = useQuery({
    queryKey: ["transaction", transactionId],
    queryFn: () => api.get<TransactionDetailResponse>(`/api/transactions/${transactionId}`),
  });
  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.get<Category[]>("/api/categories"),
  });

  const [notes, setNotes] = useState("");
  useEffect(() => setNotes(data?.transaction.notes ?? ""), [data?.transaction.notes]);

  const saveNotes = useMutation({
    mutationFn: (value: string) =>
      api.patch(`/api/transactions/${transactionId}`, { notes: value || null, suggest_rule: false }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transaction", transactionId] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
  });

  const categorise = useMutation({
    mutationFn: ({ categoryId }: { categoryId: number | null; previousId: number | null; silent?: boolean }) =>
      api.patch<{ suggestion: Suggestion | null }>(`/api/transactions/${transactionId}`, {
        category_id: categoryId,
      }),
    onSuccess: (response, variables) => {
      queryClient.invalidateQueries();
      if (response.suggestion && onSuggestion) onSuggestion(response.suggestion);
      if (variables.silent) return;

      const name =
        variables.categoryId === null
          ? "Te categoriseren"
          : (categories?.find((c) => c.id === variables.categoryId)?.name ?? "onbekend");
      notify(`Categorie gewijzigd naar "${name}".`, {
        tone: "positive",
        duration: 6000,
        action: {
          label: "Ongedaan maken",
          onClick: () =>
            categorise.mutate({ categoryId: variables.previousId, previousId: null, silent: true }),
        },
      });
    },
  });

  const transaction = data?.transaction;

  return (
    <Sheet
      variant={mobile ? "bottom" : "dialog"}
      title="Transactiedetails"
      onClose={onClose}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Sluiten
        </Button>
      }
    >
      {isLoading || !data || !transaction ? (
        <div className="space-y-3">
          <Skeleton height={36} width="60%" />
          <Skeleton height={20} width="40%" />
          <Skeleton height={44} />
          <Skeleton height={120} />
        </div>
      ) : (
        <div className="space-y-5">
          {/* The number is the interface: the figure and who it went to lead, the
              bookkeeping that explains it follows underneath. */}
          <div>
            <p className="display-sm truncate">
              {bankText(transaction.counterparty_name || transaction.description) || "Onbekend"}
            </p>
            <p className="mt-1">
              <Amount value={transaction.amount} size="hero" />
            </p>
            <p className="mt-1 caption text-ink-muted">
              {dateLong(transaction.booking_date)} ·{" "}
              {accountLabel(transaction.bank, transaction.account_name)}
            </p>
          </div>

          <div>
            <Field label="Categorie">
              <Combobox
                value={String(transaction.category_id ?? "")}
                onChange={(next) =>
                  categorise.mutate({
                    categoryId: next ? Number(next) : null,
                    previousId: transaction.category_id,
                  })
                }
                options={[
                  { value: "", label: "Te categoriseren" },
                  ...(categories ?? []).map((category) => ({
                    value: String(category.id),
                    label: category.name,
                    color: category.effective_color,
                  })),
                ]}
              />
            </Field>
            {/* Where a category came from; without one the field already says so. */}
            {transaction.category_id !== null && (
              <p className="mt-1 caption text-ink-muted">
                {CATEGORY_SOURCE[transaction.category_source] ?? transaction.category_source}
              </p>
            )}
          </div>

          {data.covered && (
            <Banner tone="negative" icon="alert" title="Dit is waarmee het dubbel telt">
              Deze overboeking heeft een categorie. In dezelfde maand ging er van{" "}
              <strong>{accountLabel(data.covered.bank, data.covered.account_name)}</strong> voor{" "}
              <strong>{money(data.covered.total)}</strong> aan echte betalingen af (
              {data.covered.count} stuks, {dateLong(data.covered.date_from)} t/m{" "}
              {dateLong(data.covered.date_to)}). Categoriseer je die ook, dan staan dezelfde
              euro&apos;s twee keer in je overzicht. Haal de categorie van de overboeking weg en
              laat de betalingen hieronder het werk doen.
            </Banner>
          )}

          <dl className="divide-y divide-border-subtle">
            {/* The long form, like the date at the top of this sheet: one sheet, one
                way of writing a date. */}
            <Row label="Valutadatum">{dateLong(transaction.value_date)}</Row>
            <Row label="Saldo voor boeking">
              {transaction.balance_before ? money(transaction.balance_before) : null}
            </Row>
            <Row label="Rekening">
              {accountLabel(transaction.bank, transaction.account_name)}{" "}
              <span className="mono-sm text-ink-muted">{transaction.account_iban}</span>
            </Row>
            <Row label="Tegenpartij">
              {transaction.counterparty_name ?? "—"}
              {transaction.counterparty_iban && (
                <span className="ml-2 mono-sm text-ink-muted">{transaction.counterparty_iban}</span>
              )}
            </Row>
            <Row label="Omschrijving">{bankText(transaction.description) || "—"}</Row>
            <Row label="Betaalwijze">
              {transaction.payment_method}
              {transaction.payment_kind && (
                <span className="ml-2">
                  <Badge>{transaction.payment_kind}</Badge>
                </span>
              )}
            </Row>
            <Row label="Betalingskenmerk">{transaction.reference}</Row>
            <Row label="Machtigingsnummer">{transaction.mandate_id}</Row>
            <Row label="Incassant ID">{transaction.creditor_id}</Row>
            <Row label="Afschriftnummer">{transaction.statement_number}</Row>
            <Row label="Bron">
              {SOURCE_LABELS[transaction.source_type] ?? transaction.source_type}
              {transaction.source_code && (
                <span className="ml-2">
                  <Badge>{transaction.source_code}</Badge>
                </span>
              )}
              {transaction.import_batch_id && (
                <span className="ml-2 caption text-ink-muted">
                  import #{transaction.import_batch_id}
                </span>
              )}
            </Row>
            <Row label="Toegevoegd op">
              {transaction.created_at &&
                `${dateLong(transaction.created_at)}, ${new Date(transaction.created_at).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" })}`}
            </Row>
          </dl>

          {data.counterpart && (
            <section>
              <h3 className="heading">De andere kant van deze overboeking</h3>
              <p className="mt-1 body-sm text-ink-muted">
                Dezelfde overboeking zoals je andere rekening hem heeft geboekt.
              </p>
              <div className="mt-2">
                <Table head={<tr />} minWidth="min-w-0">
                  <MiniRow transaction={data.counterpart} />
                </Table>
              </div>
            </section>
          )}

          {data.covered && data.covered.items.length > 0 && (
            <section>
              <h3 className="heading">De betalingen die het echte geld zijn</h3>
              <div className="mt-2 max-h-64 overflow-y-auto">
                <Table head={<tr />} minWidth="min-w-0">
                  {data.covered.items.map((item) => (
                    <MiniRow key={item.id} transaction={item} />
                  ))}
                </Table>
              </div>
            </section>
          )}

          <section>
            <h3 className="heading">Notitie</h3>
            <p className="mt-1 body-sm text-ink-muted">
              Alleen voor jezelf zichtbaar; telt niet mee in regels of rapportage.
            </p>
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              onBlur={() => {
                if (notes !== (transaction.notes ?? "")) saveNotes.mutate(notes);
              }}
              rows={2}
              placeholder="Bijvoorbeeld: aandeel logeerpartij terugbetaald door Jan"
              className="bt-input mt-2 h-auto py-2"
            />
            {saveNotes.isPending && <p className="mt-1 caption text-ink-muted">Opslaan…</p>}
          </section>

          {transaction.raw && (
            <details className="rounded-md border border-border-default p-3">
              <summary className="cursor-pointer subheading">
                Originele regel uit het bankbestand
              </summary>
              <dl className="mt-2 divide-y divide-border-subtle">
                {Object.entries(transaction.raw).map(([key, value]) => (
                  <Row key={key} label={key}>
                    <span className="mono-sm">{value}</span>
                  </Row>
                ))}
              </dl>
            </details>
          )}
        </div>
      )}
    </Sheet>
  );
}
