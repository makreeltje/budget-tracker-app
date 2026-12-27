import { ACCENT_DEFAULTS, ACCENT_LABELS, type AccentKey, useTheme } from "../components/Theme";
import { Badge, Button, Section, Segmented } from "../components/ui";

const MODES = [
  { value: "light" as const, label: "Licht" },
  { value: "dark" as const, label: "Donker" },
  { value: "system" as const, label: "Systeem" },
];

export default function AppearancePage() {
  const { mode, resolved, setMode, accents, setAccent, resetAccent } = useTheme();

  return (
    <div className="bt-stack max-w-2xl" style={{ gap: "var(--space-6)" }}>
      {/* No <h1>: the TopBar already reads "Weergave". */}
      <p className="body-sm text-ink-muted">
        Alleen in deze browser opgeslagen — op een ander apparaat stel je dit apart in.
      </p>

      <Section
        title="Thema"
        note={`"Systeem" volgt de licht/donker-instelling van dit apparaat en schakelt vanzelf mee. Nu actief: ${resolved === "dark" ? "donker" : "licht"}.`}
      >
        {/* A `Segmented`, which is what the system has for a parameter the whole screen
            depends on - and it already existed in this app. These were three hand-built
            buttons with their own active styling. */}
        {/* self-start: `bt-seg` is an inline-flex control, and a stack stretches its
            children by default - which pulled the three options across the page. */}
        <Segmented className="self-start" value={mode} onChange={setMode} options={MODES} />
      </Section>

      <Section
        title="Accentkleuren"
        note="Gebruikt voor knoppen, badges en bedragen door de hele app. Een aangepaste kleur geldt voor licht én donker, dus kies er een die op beide achtergronden leesbaar blijft."
      >
        <div className="space-y-3">
          {(Object.keys(ACCENT_LABELS) as AccentKey[]).map((key) => {
            const current = accents[key] ?? ACCENT_DEFAULTS[resolved][key];
            const overridden = Boolean(accents[key]);
            return (
              <div key={key} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={current}
                    onChange={(event) => setAccent(key, event.target.value)}
                    className="h-9 w-9 shrink-0 cursor-pointer rounded-md border border-border-default p-0.5"
                    aria-label={ACCENT_LABELS[key]}
                  />
                  <div>
                    <p className="subheading">{ACCENT_LABELS[key]}</p>
                    <p className="mono-sm text-ink-muted">
                      {overridden ? current : `Standaard: ${current}`}
                    </p>
                  </div>
                </div>
                {overridden && (
                  <Button variant="ghost" size="sm" onClick={() => resetAccent(key)}>
                    Standaard
                  </Button>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border-default pt-4">
          <Badge tone="accent">Hoofdaccent</Badge>
          <Badge tone="positive">Positief</Badge>
          <Badge tone="negative">Negatief</Badge>
          <Badge tone="warning">Waarschuwing</Badge>
          <Button variant="primary" size="sm">
            Knop
          </Button>
        </div>
      </Section>
    </div>
  );
}
