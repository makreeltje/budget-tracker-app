import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ImportPage from "./Import";
import { ConfirmProvider } from "../components/Confirm";
import { api } from "../lib/api";
import type { ImportBatch, ImportResponse } from "../lib/types";

vi.mock("../lib/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), upload: vi.fn() },
  withQuery: (path: string) => path,
}));

const BATCH: ImportBatch = {
  id: 1,
  filename: "NL10ASNB0000000303-14-09-2026T08_34_33.csv",
  source_type: "asn_csv",
  status: "done",
  rows_total: 416,
  rows_imported: 168,
  rows_duplicate: 248,
  rows_failed: 0,
  rows_auto_categorised: 120,
  created_at: "2026-09-14T08:34:00Z",
  finished_at: "2026-09-14T08:34:02Z",
};

function response(overrides: Partial<ImportResponse> = {}): ImportResponse {
  return {
    files: [
      {
        filename: "export.csv",
        source_type: "asn_csv",
        rows_total: 10,
        imported: 8,
        duplicates: 2,
        failed: 0,
        auto_categorised: 5,
        uncategorised: 3,
        internal_transfers_flagged: 0,
        categories_adopted: 0,
        new_accounts: [],
        new_categories: [],
        warnings: [],
        errors: [],
      },
    ],
    balance_gaps: [],
    totals: {
      files: 1,
      rows_total: 10,
      imported: 8,
      duplicates: 2,
      failed: 0,
      auto_categorised: 5,
      uncategorised: 3,
      categories_adopted: 0,
    },
    ...overrides,
  } as ImportResponse;
}

function renderPage(batches: ImportBatch[] = [BATCH]) {
  vi.mocked(api.get).mockImplementation(async () => batches as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ConfirmProvider>
          <ImportPage />
        </ConfirmProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Drops files on the dropzone, the way a person does. */
function drop(container: HTMLElement, ...names: string[]) {
  const zone = container.querySelector(".bt-drop") as HTMLElement;
  fireEvent.drop(zone, {
    dataTransfer: { files: names.map((name) => new File(["x"], name)) },
  });
}

beforeEach(() => {
  vi.mocked(api.get).mockReset();
  vi.mocked(api.upload).mockReset().mockResolvedValue(response() as never);
  vi.mocked(api.delete).mockReset().mockResolvedValue({} as never);
});

describe("bestanden kiezen", () => {
  it("voegt een tweede sleep toe in plaats van de eerste te vervangen", async () => {
    const { container } = renderPage();
    drop(container, "een.csv");
    drop(container, "twee.csv");
    expect(await screen.findByText("2 bestanden klaar")).toBeInTheDocument();
    expect(screen.getByText("een.csv")).toBeInTheDocument();
    expect(screen.getByText("twee.csv")).toBeInTheDocument();
  });
});

describe("proefdraaien versus importeren", () => {
  it("houdt de bestandslijst na een proefdraai", async () => {
    // Er is niets weggeschreven, dus er valt niets te verversen en je wilt de echte
    // import waarschijnlijk meteen daarna draaien.
    const { container } = renderPage();
    drop(container, "een.csv");
    fireEvent.click(await screen.findByRole("button", { name: "Proefdraaien" }));
    await waitFor(() => expect(api.upload).toHaveBeenCalled());
    expect(vi.mocked(api.upload).mock.calls[0][2]).toMatchObject({ dry_run: true });
    expect(screen.getByText("een.csv")).toBeInTheDocument();
  });

  it("wist de lijst na een echte import", async () => {
    const { container } = renderPage();
    drop(container, "een.csv");
    fireEvent.click(await screen.findByRole("button", { name: "Importeren" }));
    await waitFor(() => expect(screen.queryByText("een.csv")).toBeNull());
    expect(vi.mocked(api.upload).mock.calls[0][2]).toMatchObject({ dry_run: false });
  });
});

describe("door naar de inbox", () => {
  // Gemeten op 390px: het resultaat noemde "N te categoriseren", maar de enige weg
  // daarheen was zelf via de onderbalk naar Transacties en daar de inbox zoeken.
  it("biedt na een echte import met te categoriseren regels een link naar de inbox", async () => {
    const { container } = renderPage();
    drop(container, "een.csv");
    fireEvent.click(await screen.findByRole("button", { name: "Importeren" }));
    const link = await screen.findByRole("link", { name: "Naar de inbox" });
    expect(link).toHaveAttribute("href", "/transacties?inbox=1");
  });

  it("biedt die link niet na een proefdraai, want er is niets weggeschreven", async () => {
    const { container } = renderPage();
    drop(container, "een.csv");
    fireEvent.click(await screen.findByRole("button", { name: "Proefdraaien" }));
    await screen.findByText("Resultaat");
    expect(screen.queryByRole("link", { name: "Naar de inbox" })).toBeNull();
  });

  it("biedt die link niet als alles al een categorie kreeg", async () => {
    const all = response();
    all.files[0].uncategorised = 0;
    all.totals.uncategorised = 0;
    vi.mocked(api.upload).mockResolvedValue(all as never);
    const { container } = renderPage();
    drop(container, "een.csv");
    fireEvent.click(await screen.findByRole("button", { name: "Importeren" }));
    await screen.findByText("Resultaat");
    expect(screen.queryByRole("link", { name: "Naar de inbox" })).toBeNull();
  });
});

describe("het saldo-gat", () => {
  it("noemt elk gat in één banner, niet één banner per rekening", async () => {
    // Het design system: banners stapelen niet.
    vi.mocked(api.upload).mockResolvedValue(
      response({
        balance_gaps: [
          {
            account_id: 1,
            account_name: "Betaal",
            bank: "ASN",
            after_date: "2026-03-01",
            before_date: "2026-05-01",
            expected_balance: "100.00",
            actual_balance: "40.00",
            difference: "-60.00",
          },
          {
            account_id: 2,
            account_name: "Betaal",
            bank: "KNAB",
            after_date: "2026-04-01",
            before_date: "2026-06-01",
            expected_balance: "50.00",
            actual_balance: "20.00",
            difference: "-30.00",
          },
        ],
      }) as never,
    );
    const { container } = renderPage();
    drop(container, "een.csv");
    fireEvent.click(await screen.findByRole("button", { name: "Proefdraaien" }));
    const banner = (await screen.findByText(/2 rekeningen/)).closest(".bt-banner") as HTMLElement;
    expect(container.querySelectorAll(".bt-banner")).toHaveLength(1);
    expect(within(banner).getByText("ASN · Betaal")).toBeInTheDocument();
    expect(within(banner).getByText("KNAB · Betaal")).toBeInTheDocument();
  });
});

describe("eerdere imports", () => {
  it("zet een bestandsnaam in de mono-letter", async () => {
    // Het systeem noemt importbestandsnamen naast IBANs als de strings die je teken
    // voor teken vergelijkt.
    renderPage();
    const name = await screen.findByTitle(BATCH.filename);
    expect(name.className).toContain("mono");
  });

  it("vraagt hoeveel transacties verdwijnen voor het terugdraait", async () => {
    renderPage();
    const row = (await screen.findByTitle(BATCH.filename)).closest("tr")!;
    fireEvent.click(within(row).getByRole("button", { name: "Terugdraaien" }));
    expect(await screen.findByRole("dialog", { name: "Bevestigen" })).toHaveTextContent(
      /168 transacties worden verwijderd/,
    );
  });

  it("heeft een lege staat die zegt wat je kunt doen", async () => {
    renderPage([]);
    expect(await screen.findByText("Nog niets geïmporteerd")).toBeInTheDocument();
    expect(screen.getByText(/Sleep hierboven een bankexport/)).toBeInTheDocument();
  });
});

describe("eerdere imports op de telefoon", () => {
  afterEach(() => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
  });

  it("toont de bestandsnaam in een rij, niet in een ingeklapte tabelkolom", async () => {
    // Regressie: de kolom "Bestand" kromp op 390 px tot "Be".
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("max-width: 767px"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    const { container } = renderPage();
    expect(await screen.findByText(BATCH.filename)).toBeVisible();
    expect(container.querySelector("table")).toBeNull();
    expect(screen.getByText(/168 geïmporteerd · 248 dubbel/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Terugdraaien" }));
    expect(await screen.findByRole("dialog", { name: "Bevestigen" })).toHaveTextContent(
      /168 transacties worden verwijderd/,
    );
  });
});
