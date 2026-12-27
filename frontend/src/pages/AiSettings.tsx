import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { AiSettings, AiStatus } from "../lib/types";
import { useToast } from "../components/Toast";
import { Banner, Button, Section, Skeleton, TextField } from "../components/ui";

export default function AiSettingsPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const { data: status } = useQuery({
    queryKey: ["ai-suggestions", "status"],
    queryFn: () => api.get<AiStatus>("/api/ai-suggestions/status"),
  });
  const { data: settings, isLoading } = useQuery({
    queryKey: ["ai-suggestions", "settings"],
    queryFn: () => api.get<AiSettings>("/api/ai-suggestions/settings"),
  });

  const [batchSize, setBatchSize] = useState("");
  const [model, setModel] = useState("");
  const [excludedCategories, setExcludedCategories] = useState("");
  const [confidencePercent, setConfidencePercent] = useState("");

  // Forms don't self-initialise from a query - only do it once the data actually
  // arrives, and only overwrite what the user has not started typing yet.
  useEffect(() => {
    if (!settings) return;
    setBatchSize(String(settings.batch_size));
    setModel(settings.model);
    setExcludedCategories(settings.excluded_categories);
    setConfidencePercent(String(Math.round(settings.confidence_threshold * 100)));
  }, [settings]);

  const save = useMutation({
    mutationFn: (payload: {
      batch_size?: number | null;
      model?: string;
      excluded_categories?: string;
      confidence_threshold?: number | null;
    }) => api.patch<AiSettings>("/api/ai-suggestions/settings", payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(["ai-suggestions", "settings"], updated);
      queryClient.invalidateQueries({ queryKey: ["ai-suggestions", "status"] });
      notify("Instellingen opgeslagen.", { tone: "positive" });
    },
  });

  const reset = useMutation({
    mutationFn: () =>
      api.patch<AiSettings>("/api/ai-suggestions/settings", {
        batch_size: null,
        model: "",
        excluded_categories: "",
        confidence_threshold: null,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["ai-suggestions", "settings"], updated);
      queryClient.invalidateQueries({ queryKey: ["ai-suggestions", "status"] });
      notify("Standaardwaarden hersteld.", { tone: "positive" });
    },
  });

  if (isLoading || !settings) return <Skeleton width="100%" height={420} />;

  const parsedBatchSize = Number(batchSize);
  const batchSizeValid = batchSize.trim() !== "" && Number.isInteger(parsedBatchSize) && parsedBatchSize > 0;
  const parsedConfidencePercent = Number(confidencePercent);
  const confidenceValid =
    confidencePercent.trim() !== "" && parsedConfidencePercent >= 0 && parsedConfidencePercent <= 100;

  const batchSizeError = batchSizeValid
    ? undefined
    : "Moet een geheel getal groter dan 0 zijn";
  const confidenceError = confidenceValid ? undefined : "Moet tussen 0 en 100 liggen";

  return (
    <div className="bt-stack max-w-2xl" style={{ gap: "var(--space-6)" }}>
      {/* No <h1>: the TopBar already reads "AI-instellingen". */}
      <p className="body-sm text-ink-muted">
        Aanpasbaar zonder herstart of redeploy — direct van kracht bij de volgende keer dat
        je suggesties genereert.
      </p>

      {status?.configured ? (
        <Banner tone="positive" title="AI-categorisatie is actief" />
      ) : (
        <Banner tone="info" title="AI-categorisatie staat uit">
          <code className="mono-sm">AI_CATEGORIZATION_ENABLED</code> en{" "}
          <code className="mono-sm">GEMINI_API_KEY</code> staan vast in de omgeving van de
          server en vereisen wél een herstart. De instellingen hieronder kun je nu al
          klaarzetten; ze gelden zodra dat gedaan is.
        </Banner>
      )}

      <Section title="Instellingen">
        <div className="bt-stack" style={{ gap: "var(--space-4)" }}>
          {/* The help lines used to be loose <p>s under each field, unconnected to the
              input they described. As `help` they reach it through aria-describedby,
              and an error replaces them rather than stacking underneath. */}
          <TextField
            label="Batchgrootte"
            type="number"
            min={1}
            value={batchSize}
            onChange={(event) => setBatchSize(event.target.value)}
            error={batchSizeError}
            help={`Hoeveel transacties per aanvraag naar Gemini gaan. Standaard: ${settings.default_batch_size}.`}
          />

          <TextField
            label="Model"
            value={model}
            onChange={(event) => setModel(event.target.value)}
            help={`Standaard: ${settings.default_model}.`}
          />

          <TextField
            label="Uitgesloten categorieën"
            value={excludedCategories}
            onChange={(event) => setExcludedCategories(event.target.value)}
            placeholder="Komma-gescheiden, bijv. Random dingen, Sparen"
            help={`Deze categorieën mag het model nooit kiezen — het moet dan "GEEN" teruggeven in plaats van te gokken. Standaard: ${settings.default_excluded_categories || "(geen)"}.`}
          />

          <TextField
            label="Minimale zekerheid"
            type="number"
            min={0}
            max={100}
            value={confidencePercent}
            onChange={(event) => setConfidencePercent(event.target.value)}
            // The unit as an affix rather than a span beside the input, so it sits
            // inside the control the way the system draws it.
            suffix="%"
            error={confidenceError}
            help={`Een voorstel waar het model zelf minder zeker over is dan dit wordt niet getoond. Op 0% wordt niets uitgefilterd. Standaard: ${Math.round(settings.default_confidence_threshold * 100)}%.`}
          />
        </div>

        <div className="mt-6 flex items-center justify-between gap-3">
          <Button
            variant="ghost"
            onClick={() => reset.mutate()}
            disabled={reset.isPending || save.isPending}
          >
            {reset.isPending ? "Bezig…" : "Standaardwaarden herstellen"}
          </Button>
          {/* No `title` to explain why this is disabled - a tooltip has no visible
              cue, waits 1.5s and does not exist on touch. The fields say it. */}
          <Button
            variant="primary"
            disabled={!batchSizeValid || !confidenceValid || save.isPending || reset.isPending}
            onClick={() =>
              save.mutate({
                batch_size: parsedBatchSize,
                model,
                excluded_categories: excludedCategories,
                confidence_threshold: parsedConfidencePercent / 100,
              })
            }
          >
            {save.isPending ? "Opslaan…" : "Opslaan"}
          </Button>
        </div>
      </Section>
    </div>
  );
}
