import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RecurringPage from "./Recurring";
import { api } from "../lib/api";
import type { RecurringSeries } from "../lib/types";

vi.mock("../lib/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  withQuery: (path: string) => path,
}));

function series(overrides: Partial<RecurringSeries> = {}): RecurringSeries {
  return {
    id: 1,
    label: "Voorbeeldbank GmbH",
    account_id: 1,
    account_name: "Rekeningen",
    bank: "ASN",
    category_id: 3,
    category_name: "Rekeningen",
    counterparty_name: "Voorbeeldbank",
    counterparty_iban: "NL00TEST0000000009",
    occurrences: 13,
    average_amount: "900.40",
    min_amount: "900.40",
    max_amount: "900.40",
    median_interval_days: 30,
    cadence: "maandelijks",
    direction: "debit",
    confidence: 0.95,
    first_seen: "2025-09-27",
    last_seen: "2026-08-28",
    next_expected: "2026-09-27",
    expected_on: "2026-09-27",
    is_stopped: false,
    days_silent: null,
    is_confirmed: true,
    is_dismissed: false,
    ...overrides,
  };
}

/** Everything reports "does not match", so the page lands on the wide layout. */
function setViewport(kind: "wide" | "narrow" | "mobile") {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches:
      kind === "wide"
        ? query.includes("min-width: 1024px")
        : kind === "mobile"
          ? query.includes("max-width: 767px")
          : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

function mockApi(rows: RecurringSeries[]) {
  vi.mocked(api.get).mockImplementation(async (path: string) => {
    if (path.includes("/categories")) {
      return [{ id: 3, name: "Rekeningen", effective_color: "#cc3399" }] as never;
    }
    if (path.includes("/transactions")) return [] as never;
    return rows as never;
  });
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <RecurringPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, client };
}

beforeEach(() => {
  setViewport("wide");
  vi.mocked(api.get).mockReset();
  vi.mocked(api.patch).mockReset().mockResolvedValue({} as never);
});
afterEach(() => vi.unstubAllGlobals());

describe("het maandtotaal", () => {
  it("telt alleen maandelijkse, lopende uitgaven", async () => {
    // Regression: een gestopte reeks is geen maandlast meer, hoe maandelijks hij ooit
    // was - meetellen liet dit totaal de rekeningen stilletjes overdrijven. En een
    // salaris erin zou de rekeningen juist wegstrepen.
    mockApi([
      series({ id: 1, average_amount: "100.00" }),
      series({ id: 2, average_amount: "500.00", is_stopped: true }),
      series({ id: 3, average_amount: "900.00", is_dismissed: true }),
      series({ id: 4, average_amount: "300.00", cadence: "jaarlijks" }),
      series({ id: 5, average_amount: "2000.00", direction: "credit" }),
    ]);
    renderPage();
    const tile = (await screen.findByText("Maandelijks terugkerend")).closest(".bt-stat")!;
    expect(within(tile as HTMLElement).getByText(/€\s?100,00/)).toBeInTheDocument();
  });

  it("blijft weg als er niets maandelijks is", async () => {
    mockApi([series({ cadence: "jaarlijks" })]);
    renderPage();
    await screen.findByText("Reeksen");
    expect(screen.queryByText("Maandelijks terugkerend")).toBeNull();
  });
});

describe("de lijst", () => {
  it("toont de datum waarop iets werkelijk verwacht wordt", async () => {
    // Regression: `next_expected` is de momentopname van de laatste detectieronde.
    // Die hier tonen was precies wat deze pagina en het dashboard over een gestopte
    // reeks van elkaar liet verschillen.
    // Klok vast: `dayLabel` maakt van vandaag/gisteren "Vandaag"/"Gisteren", dus met de
    // echte klok faalde deze test op precies 27 en 28 september 2026. Alleen `Date`
    // nep, zodat `findByText` zijn echte timers houdt.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-01T12:00:00"));
    try {
      mockApi([series({ expected_on: "2026-09-27", next_expected: "2026-01-01" })]);
      renderPage();
      expect(await screen.findByText("27 sep")).toBeInTheDocument();
      expect(screen.queryByText("1 jan")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("laat Gestopt voorgaan op Onzeker", async () => {
    // Of dit überhaupt nog gebeurt weegt zwaarder dan hoe zeker de detector is.
    mockApi([series({ is_stopped: true, confidence: 0.2, is_confirmed: false })]);
    renderPage();
    // Een gestopte reeks staat niet onder Actief.
    fireEvent.click(await screen.findByRole("tab", { name: /Gestopt/ }));
    const row = (await screen.findByText("Voorbeeldbank GmbH")).closest("tr")!;
    expect(within(row).getByText("Gestopt")).toBeInTheDocument();
    expect(within(row).queryByText("Onzeker")).toBeNull();
  });

  it("dimt een gestopte rij niet met opacity", async () => {
    // Het design system: "never opacity on a whole subtree, which drags amounts below
    // the contrast floor". De badge en het woord "niet meer" dragen de staat.
    mockApi([series({ is_stopped: true })]);
    const { container } = renderPage();
    fireEvent.click(await screen.findByRole("tab", { name: /Gestopt/ }));
    await screen.findByText("Voorbeeldbank GmbH");
    const rows = [...container.querySelectorAll("tbody tr")];
    expect(rows.length).toBeGreaterThan(0);
    // De hele subtree, niet alleen de rij: de dimming zat eerder op de <tr>, maar een
    // cel of een span erbinnen doet precies hetzelfde met de bedragen.
    for (const row of rows) {
      for (const el of [row, ...row.querySelectorAll("*")]) {
        expect(String((el as HTMLElement).className)).not.toMatch(/opacity-\d/);
      }
    }
    expect(screen.getByText("niet meer")).toBeInTheDocument();
  });

  it("laat de rekening- en categoriekolom vallen onder bp-lg", async () => {
    // Wat het systeem van een tabel vraagt die een smal scherm moet overleven.
    mockApi([series()]);
    const wide = renderPage();
    await screen.findByText("Voorbeeldbank GmbH");
    expect(wide.container.querySelectorAll("thead th")).toHaveLength(7);
    wide.unmount();

    setViewport("narrow");
    mockApi([series()]);
    const narrow = renderPage();
    await screen.findByText("Voorbeeldbank GmbH");
    expect(narrow.container.querySelectorAll("thead th")).toHaveLength(5);
  });
});

describe("de weergaven", () => {
  it("verdeelt de reeksen over drie tabs met hun aantallen", async () => {
    mockApi([
      series({ id: 1 }),
      series({ id: 2, is_stopped: true }),
      series({ id: 3, is_dismissed: true }),
      series({ id: 4, is_dismissed: true }),
    ]);
    const { container } = renderPage();
    // Wacht tot de data er is: de tabs tellen nul tot dan.
    await screen.findByText("Voorbeeldbank GmbH");
    const tabs = [...container.querySelectorAll('[role="tab"]')].map((t) => t.textContent);
    expect(tabs).toEqual(["Actief1", "Gestopt1", "Genegeerd2"]);
  });

  it("legt bij Gestopt uit wat dat betekent", async () => {
    mockApi([series({ is_stopped: true })]);
    renderPage();
    await screen.findByText("Reeksen");
    fireEvent.click(screen.getByRole("tab", { name: /Gestopt/ }));
    const banner = (await screen.findByText(/tellen nergens meer mee/)).closest(
      ".bt-banner",
    ) as HTMLElement;
    expect(banner).toHaveClass("bt-banner--info");
  });
});

describe("een reeks openen", () => {
  it("opent een sheet in plaats van de rij uit te klappen", async () => {
    mockApi([series()]);
    const { container } = renderPage();
    fireEvent.click(await screen.findByText("Voorbeeldbank GmbH"));
    const sheet = await screen.findByRole("dialog");
    expect(sheet).toHaveAttribute("aria-label", "Voorbeeldbank GmbH");
    // De tabel houdt precies evenveel rijen: er is niets uitgeklapt.
    expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
  });

  it("ververst de teller in de navigatie na bevestigen", async () => {
    // Regressie: de teller naast Terugkerend komt uit de dashboard-query, en bevestigen
    // ververste alleen ["recurring"] - de stip bleef staan tot de volgende paginalading.
    mockApi([series({ is_confirmed: false })]);
    const { client } = renderPage();
    client.setQueryData(["dashboard"], { recurring_to_review: 1 });
    fireEvent.click(await screen.findByText("Voorbeeldbank GmbH"));
    const sheet = await screen.findByRole("dialog");
    fireEvent.click(within(sheet).getByRole("button", { name: "Bevestigen" }));
    await waitFor(() => expect(client.getQueryState(["dashboard"])?.isInvalidated).toBe(true));
  });

  it("bevestigt en negeert vanuit de sheet", async () => {
    mockApi([series({ is_confirmed: false })]);
    renderPage();
    fireEvent.click(await screen.findByText("Voorbeeldbank GmbH"));
    const sheet = await screen.findByRole("dialog");

    fireEvent.click(within(sheet).getByRole("button", { name: "Bevestigen" }));
    await waitFor(() => expect(api.patch).toHaveBeenCalled());
    expect(vi.mocked(api.patch).mock.calls[0][1]).toMatchObject({ is_confirmed: true });

    fireEvent.click(within(sheet).getByRole("button", { name: "Negeren" }));
    await waitFor(() => expect(vi.mocked(api.patch).mock.calls.length).toBe(2));
    expect(vi.mocked(api.patch).mock.calls[1][1]).toMatchObject({ is_dismissed: true });
  });
});

describe("op de telefoon", () => {
  it("toont rijen met de naam, niet een tabel met een ingeklapte naamkolom", async () => {
    // Regressie: onder bp-md namen de vaste kolommen alle breedte en krimpte de
    // naamkolom (die de rest opvangt) tot zijn opvulling. Geen naam was leesbaar en
    // het label "Inkomsten" stond over "Maandelijks" heen.
    setViewport("mobile");
    mockApi([series({ label: "Werkgever B.V.", direction: "credit", cadence: "maandelijks" })]);
    const { container } = renderPage();
    expect(await screen.findByText("Werkgever B.V.")).toBeVisible();
    expect(container.querySelector("table")).toBeNull();
    expect(screen.getByText(/^Maandelijks/)).toBeInTheDocument();
  });

  it("opent de reeks bij een tik op de rij", async () => {
    setViewport("mobile");
    mockApi([series({ label: "Sportschool" })]);
    renderPage();
    fireEvent.click(await screen.findByText("Sportschool"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});
