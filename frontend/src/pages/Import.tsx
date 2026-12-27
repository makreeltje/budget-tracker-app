import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { ImportBatch, ImportFileReport, ImportResponse } from "../lib/types";
import { accountLabel, dayLabel, formatDateTime, money } from "../lib/format";
import { useConfirm } from "../components/Confirm";
import { DataTable, type Column } from "../components/DataTable";
import {
  Badge,
  Banner,
  Button,
  EmptyState,
  ErrorBanner,
  FileDropzone,
  ListFrame,
  Section,
  Skeleton,
  useIsMobile,
  useIsWide,
} from "../components/ui";

const SOURCE_LABELS: Record<string, string> = {
  knab_xls: "KNAB",
  asn_csv: "ASN",
  sheets_invoer_bank: "Invoer BANK",
  ics_pdf: "ICS",
  manual: "Handmatig",
};

/**
 * What one file did.
 *
 * A card because it is one *thing* - the design system's own use of `bt-card` - rather
 * than a section wrapper. The filename is mono: the system names import filenames
 * alongside IBANs as the strings a person compares character by character.
 */
function FileResult({ file }: { file: ImportFileReport }) {
  return (
    <div className="bt-card" style={{ padding: "var(--space-3) var(--space-4)" }}>
      <div className="bt-card__head" style={{ alignItems: "center" }}>
        <span className="mono-sm min-w-0 truncate">{file.filename}</span>
        <Badge tone="accent">{SOURCE_LABELS[file.source_type] ?? file.source_type}</Badge>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 body-sm text-ink-muted">
        <span>{file.rows_total} regels gelezen</span>
        <span className="text-positive">{file.imported} geïmporteerd</span>
        <span>{file.duplicates} duplicaten</span>
        {file.categories_adopted > 0 && (
          <span className="text-positive">{file.categories_adopted} categorieën overgenomen</span>
        )}
        <span>{file.auto_categorised} automatisch gecategoriseerd</span>
        <span>{file.uncategorised} te categoriseren</span>
        {file.failed > 0 && <span className="text-negative">{file.failed} mislukt</span>}
      </div>

      {file.internal_transfers_flagged > 0 && (
        <p className="mt-2 body-sm text-ink-muted">
          {file.internal_transfers_flagged} transacties zijn nu herkend als interne overboeking
          tussen je eigen rekeningen.
        </p>
      )}
      {file.new_accounts.length > 0 && (
        <p className="mt-2 body-sm">
          Nieuwe rekeningen:{" "}
          <span className="text-ink-muted">{file.new_accounts.join(", ")}</span>
        </p>
      )}
      {file.new_categories.length > 0 && (
        <p className="mt-1 body-sm">
          Nieuwe categorieën:{" "}
          <span className="text-ink-muted">{file.new_categories.join(", ")}</span>
        </p>
      )}
      {file.warnings.map((warning) => (
        <p key={warning} className="mt-2 body-sm text-warning">
          {warning}
        </p>
      ))}
      {file.errors.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer body-sm text-negative">
            {file.errors.length} regels overgeslagen
          </summary>
          <ul className="mt-2 space-y-1 caption text-ink-muted">
            {file.errors.slice(0, 20).map((error) => (
              <li key={error.row}>
                Regel {error.row}: {error.message}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export default function ImportPage() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [files, setFiles] = useState<File[]>([]);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [resultIsDryRun, setResultIsDryRun] = useState(false);
  const wide = useIsWide();
  const mobile = useIsMobile();

  const { data: batches } = useQuery({
    queryKey: ["import-batches"],
    queryFn: () => api.get<ImportBatch[]>("/api/imports", { limit: 25 }),
  });

  const upload = useMutation({
    mutationFn: (dryRun: boolean) =>
      api.upload<ImportResponse>("/api/imports/upload", files, { dry_run: dryRun }),
    onSuccess: (response, dryRun) => {
      setResult(response);
      setResultIsDryRun(dryRun);
      // A dry run keeps the file list and invalidates nothing: nothing was written, so
      // there is nothing to refetch and you may well want to run the real one next.
      // No input-value reset needed here any more - FileDropzone clears its own
      // native input after every selection, dry run or not, so picking the same
      // file again always fires a fresh change event.
      if (!dryRun) {
        setFiles([]);
        queryClient.invalidateQueries();
      }
    },
  });

  const rollback = useMutation({
    mutationFn: (batchId: number) => api.delete(`/api/imports/${batchId}`),
    onSuccess: () => queryClient.invalidateQueries(),
  });

  // Dropping adds to the list rather than replacing it, so two drags in a row do what
  // a person expects.
  const addFiles = (incoming: File[]) => {
    setFiles((current) => [...current, ...incoming]);
  };

  const rollbackButton = (batch: ImportBatch) => (
    <Button
      size="sm"
      variant="dangerGhost"
      disabled={rollback.isPending}
      onClick={async () => {
        const ok = await confirm(
          `Deze import terugdraaien? ${batch.rows_imported} transacties worden verwijderd.`,
          { confirmLabel: "Terugdraaien" },
        );
        if (ok) rollback.mutate(batch.id);
      }}
    >
      Terugdraaien
    </Button>
  );

  const batchColumns: Column<ImportBatch>[] = [
    {
      key: "filename",
      header: "Bestand",
      width: "100%",
      className: "max-w-0",
      render: (batch) => (
        <span className="mono-sm block truncate" title={batch.filename}>
          {batch.filename}
        </span>
      ),
    },
    {
      key: "source_type",
      header: "Bron",
      render: (batch) => (
        <span className="whitespace-nowrap">
          {SOURCE_LABELS[batch.source_type] ?? batch.source_type}
        </span>
      ),
    },
    {
      key: "created_at",
      header: "Wanneer",
      render: (batch) => (
        <span className="whitespace-nowrap text-ink-secondary">
          {formatDateTime(batch.created_at)}
        </span>
      ),
    },
    { key: "rows_imported", header: "Geïmporteerd", numeric: true },
    { key: "rows_duplicate", header: "Duplicaten", numeric: true },
    ...(wide
      ? ([{ key: "rows_failed", header: "Mislukt", numeric: true }] as Column<ImportBatch>[])
      : []),
    {
      key: "actions",
      header: "",
      render: (batch) => (
        <span className="flex justify-end" onClick={(event) => event.stopPropagation()}>
          {rollbackButton(batch)}
        </span>
      ),
    },
  ];

  return (
    // `space-6` between whole sections; no box around each one.
    <div className="bt-stack" style={{ gap: "var(--space-6)" }}>
      {/* No <h1>: the TopBar already reads "Importeren". */}
      <p className="max-w-2xl body-sm text-ink-muted">
        KNAB (.xls), ASN (.csv of .zip met meerdere rekeningen), een ICS-creditcardafschrift
        (.pdf) en een export van het tabblad "Invoer BANK". Het formaat wordt herkend aan de
        inhoud, niet aan de bestandsnaam.
      </p>

      {/* v9's `FileDropzone` - the design system had none when this page was first
          built, but ships one now. Multiple files accumulate across drags, same as
          before: `addFiles` appends rather than replaces. */}
      <FileDropzone
        title="Sleep bestanden hierheen"
        hint="of klik om te kiezen"
        accept=".xls,.xlsx,.csv,.zip,.pdf"
        multiple
        onFiles={addFiles}
      />

      <ErrorBanner error={upload.error} />

      {files.length > 0 && (
        <Section
          title={files.length === 1 ? "1 bestand klaar" : `${files.length} bestanden klaar`}
          note="Proefdraaien verwerkt alles en toont het resultaat zonder iets op te slaan."
          action={
            <span className="flex flex-wrap gap-2">
              <Button onClick={() => upload.mutate(true)} disabled={upload.isPending}>
                Proefdraaien
              </Button>
              <Button
                variant="primary"
                onClick={() => upload.mutate(false)}
                disabled={upload.isPending}
              >
                {upload.isPending ? "Bezig…" : "Importeren"}
              </Button>
            </span>
          }
        >
          <ListFrame>
            <ul>
              {files.map((file, index) => (
                <li key={`${file.name}-${index}`} className="bt-txrow bt-txrow--static last:border-0">
                  <span className="bt-txrow__body">
                    <span className="bt-txrow__title mono-sm">{file.name}</span>
                    <span className="bt-txrow__meta">{Math.ceil(file.size / 1024)} kB</span>
                  </span>
                  <span className="bt-txrow__end">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
                    >
                      Verwijderen
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          </ListFrame>
        </Section>
      )}

      {/* One banner naming every gap, not one per account: the system is explicit that
          banners do not stack. */}
      {result && result.balance_gaps.length > 0 && (
        <Banner
          tone="warning"
          title={
            result.balance_gaps.length === 1
              ? "Mogelijk een periode niet geïmporteerd"
              : `Mogelijk een periode niet geïmporteerd op ${result.balance_gaps.length} rekeningen`
          }
        >
          <span className="bt-stack" style={{ gap: "var(--space-1)" }}>
            {result.balance_gaps.map((gap) => (
              <span key={`${gap.account_id}-${gap.after_date}`}>
                <strong>{accountLabel(gap.bank, gap.account_name)}</strong>: na {dayLabel(gap.after_date)} werd{" "}
                {money(gap.expected_balance)} verwacht, maar de eerstvolgende boeking op{" "}
                {dayLabel(gap.before_date)} begint bij {money(gap.actual_balance)} — een
                verschil van {money(gap.difference)}. Importeer die periode alsnog voor een
                sluitende historie.
              </span>
            ))}
          </span>
        </Banner>
      )}

      {result && (
        <Section
          title="Resultaat"
          note={
            `${result.totals.imported} geïmporteerd, ` +
            `${result.totals.duplicates} duplicaten overgeslagen` +
            (result.totals.categories_adopted > 0
              ? `, ${result.totals.categories_adopted} categorieën overgenomen`
              : "")
          }
          action={
            <span className="flex flex-wrap gap-2">
              {/* No count on it: the import's "te categoriseren" includes rows that turn
                  out to be internal transfers, and the inbox also holds older ones, so
                  any number here would disagree with the one the inbox shows. */}
              {!resultIsDryRun && result.totals.uncategorised > 0 && (
                <Link className="bt-btn bt-btn--primary bt-btn--sm" to="/transacties?inbox=1">
                  Naar de inbox
                </Link>
              )}
              <Button size="sm" variant="ghost" onClick={() => setResult(null)}>
                Sluiten
              </Button>
            </span>
          }
        >
          <div className="bt-stack" style={{ gap: "var(--space-3)" }}>
            {result.files.map((file) => (
              <FileResult key={file.filename} file={file} />
            ))}
          </div>
        </Section>
      )}

      <Section title="Eerdere imports">
        {!batches ? (
          <Skeleton width="100%" height={200} />
        ) : batches.length === 0 ? (
          <EmptyState
            icon="upload"
            title="Nog niets geïmporteerd"
            hint="Sleep hierboven een bankexport naar binnen, of kies er een uit je bestanden."
          />
        ) : mobile ? (
          // Rows, not the table: below bp-md the file name - the column that absorbs
          // what is left - shrank to "Be" and no name was readable. The design system
          // turns a table into rows there.
          <ListFrame flush>
            {batches.map((batch) => (
              <div
                key={batch.id}
                className="flex items-center gap-3 border-b border-border-subtle px-4 py-3 last:border-0"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="mono-sm truncate">{batch.filename}</span>
                  <span className="caption text-ink-muted">
                    {[
                      SOURCE_LABELS[batch.source_type] ?? batch.source_type,
                      formatDateTime(batch.created_at),
                      `${batch.rows_imported} geïmporteerd`,
                      batch.rows_duplicate > 0 && `${batch.rows_duplicate} dubbel`,
                      batch.rows_failed > 0 && `${batch.rows_failed} mislukt`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                {rollbackButton(batch)}
              </div>
            ))}
          </ListFrame>
        ) : (
          <DataTable caption="Eerdere imports" columns={batchColumns} rows={batches} />
        )}
      </Section>
    </div>
  );
}
