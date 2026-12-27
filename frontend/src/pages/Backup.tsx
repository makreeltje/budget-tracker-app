import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import {
  Badge,
  Banner,
  Button,
  ErrorBanner,
  FileDropzone,
  Section,
  TextField,
} from "../components/ui";

interface ImportSummary {
  restored: Record<string, number>;
}

const TABLE_LABELS: Record<string, string> = {
  categories: "Categorieën",
  accounts: "Rekeningen",
  import_batches: "Imports",
  category_rules: "Regels",
  transactions: "Transacties",
  rule_suggestions: "Regelvoorstellen",
  recurring_series: "Terugkerende reeksen",
  budgets: "Budgetten",
};

const CONFIRM_TEXT = "VERVANGEN";

export default function BackupPage() {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [result, setResult] = useState<ImportSummary | null>(null);

  const exporting = useMutation({
    mutationFn: async () => {
      // A plain navigation, not fetch(): the browser handles the
      // Content-Disposition download itself and reuses the session cookie.
      window.location.assign("/api/backup/export");
    },
  });

  const importing = useMutation({
    mutationFn: () =>
      api.upload<ImportSummary>(
        "/api/backup/import",
        [file!],
        { confirm: true },
        "file",
      ),
    onSuccess: (response) => {
      setResult(response);
      setFile(null);
      setConfirmText("");
      queryClient.invalidateQueries();
    },
  });

  const ready = file !== null && confirmText === CONFIRM_TEXT;

  return (
    <div className="bt-stack max-w-2xl" style={{ gap: "var(--space-6)" }}>
      {/* No <h1>: the TopBar already reads "Back-up". */}
      <p className="body-sm text-ink-muted">
        Een volledige momentopname van je financiële data, om te bewaren of om over te
        zetten naar een andere installatie.
      </p>

      <Section
        title="Exporteren"
        note="Alle rekeningen, categorieën, transacties, regels, budgetten en terugkerende reeksen als één JSON-bestand."
      >
        <Banner tone="info" title="Je inlogaccount gaat niet mee">
          Een back-up bevat nooit wachtwoorden of een gekoppelde Authentik-identiteit.
        </Banner>
        {/* self-start: a section body stretches its children, which made this the one
            full-width button in the app. */}
        <Button variant="primary" className="mt-3 self-start" onClick={() => exporting.mutate()}>
          Back-up downloaden
        </Button>
      </Section>

      <Section title="Importeren">
        {/* `negative` and not dismissible: an unresolved consequence should not be
            closable, and this one wipes the installation. */}
        <Banner tone="negative" title="Dit vervangt alle data in déze installatie">
          Elke transactie, categorie, regel, budget en terugkerende reeks die nu in deze
          omgeving staat wordt verwijderd en vervangen door de inhoud van het bestand. Er
          wordt niets samengevoegd. Je logt daarna gewoon in met het lokale account van
          déze installatie — dat verandert niet mee.
        </Banner>

        <div className="mt-3 space-y-3">
          {/* The same dropzone as Importeren. The browser's own file input said "Choose
              File / No file chosen" in whatever language the browser happened to be,
              and looked like nothing else in the app. */}
          <FileDropzone
            title="Sleep je back-up hierheen"
            hint="of klik om het bestand te kiezen"
            accept=".json"
            files={file ? [{ name: file.name, size: file.size }] : []}
            onFiles={(files) => setFile(files[0] ?? null)}
            onRemove={() => {
              setFile(null);
              setConfirmText("");
            }}
          />

          {file && (
            <TextField
              label={`Typ ${CONFIRM_TEXT} om te bevestigen`}
              help="Zonder deze bevestiging blijft de knop uitgeschakeld."
              value={confirmText}
              onChange={(event) => setConfirmText(event.target.value)}
              placeholder={CONFIRM_TEXT}
              mono
            />
          )}

          <ErrorBanner error={importing.error} />

          <Button
            variant="danger"
            disabled={!ready || importing.isPending}
            onClick={() => importing.mutate()}
          >
            {importing.isPending ? "Bezig met importeren…" : "Data vervangen door deze back-up"}
          </Button>
        </div>

        {result && (
          <Banner tone="positive" title="Back-up hersteld" className="mt-4">
            <span className="mt-1 flex flex-wrap gap-2">
              {Object.entries(result.restored).map(([table, count]) => (
                <Badge key={table} tone="positive">
                  {TABLE_LABELS[table] ?? table}: {count}
                </Badge>
              ))}
            </span>
          </Banner>
        )}
      </Section>

      <p className="caption text-ink-muted">
        Bewaar een back-up ergens buiten deze server — eentje die op dezelfde schijf staat
        helpt niet bij schijfverlies.
      </p>
    </div>
  );
}
