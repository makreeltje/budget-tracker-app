/**
 * FastAPI already serves a full Swagger UI at /docs, generated from the same route
 * definitions the app itself runs on - nothing here duplicates that. Embedding it
 * (same origin, so the browser's existing bt_session cookie just rides along) is
 * simpler and more honest than hand-writing a second copy of the API surface that
 * would drift the moment an endpoint changes.
 */
export default function ApiDocsPage() {
  return (
    <div className="bt-stack" style={{ gap: "var(--space-6)" }}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        {/* No <h1>: the TopBar already reads "API". */}
        <div>
          <p className="max-w-2xl body-sm text-ink-muted">
            Alle endpoints, live gegenereerd uit de backend. "Try it out" gebruikt je
            huidige sessie, dus een aanroep hier doet ook echt iets - net als in de app
            zelf.
          </p>
        </div>
        <a className="bt-btn bt-btn--secondary" href="/docs" target="_blank" rel="noreferrer">
          Open in nieuw tabblad
        </a>
      </div>

      {/* Its own surface, with no padding: an iframe wants to fill the whole frame,
          and anything with padding would leave a dead margin around it. */}
      <div className="min-w-0 overflow-hidden rounded-md border border-border-default bg-surface-raised">
        <iframe
          src="/docs"
          title="API-documentatie"
          className="h-[calc(100vh-13rem)] min-h-[520px] w-full"
        />
      </div>
    </div>
  );
}
