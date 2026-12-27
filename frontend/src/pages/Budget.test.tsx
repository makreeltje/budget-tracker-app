import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BudgetPage from "./Budget";
import { api } from "../lib/api";
import type { BudgetCategoryRow, BudgetOverview, MonthCell } from "../lib/types";
// `moneyWhole()` itself, not a hardcoded "€ 1.600": Intl puts a non-breaking
// space (U+00A0) between the symbol and the figure, not the space a literal
// string in this file would type - a mismatch `toHaveValue` fails on silently.
import { moneyWhole } from "../lib/format";

vi.mock("../lib/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  withQuery: (path: string) => path,
}));

const months = (overrides: Partial<Record<number, Partial<MonthCell>>> = {}): MonthCell[] =>
  Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    budget: null,
    actual: "0.00",
    difference: null,
    percentage: null,
    ...(overrides[index + 1] ?? {}),
  }));

function category(overrides: Partial<BudgetCategoryRow> = {}): BudgetCategoryRow {
  return {
    category_id: 1,
    name: "Boodschappen",
    kind: "expense",
    color: "#aa0000",
    months: months({ 1: { budget: "350.00", actual: "342.60" } }),
    total_budget: "350.00",
    total_actual: "342.60",
    difference: "7.40",
    percentage: 99,
    ...overrides,
  };
}

function overview(overrides: Partial<BudgetOverview> = {}): BudgetOverview {
  return {
    year: 2026,
    categories: [category()],
    uncategorised: {
      months: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, income: "0.00", expense: "0.00" })),
      total_expense: "0.00",
      total_income: "0.00",
    },
    totals: {
      expense_budget: "350.00",
      expense_actual: "342.60",
      expense_difference: "7.40",
      savings_budget: "0.00",
      savings_actual: "-500.25",
      income_budget: "0.00",
      income_actual: "30125.50",
    },
    ...overrides,
  } as BudgetOverview;
}

function mockApi(data: BudgetOverview = overview()) {
  vi.mocked(api.get).mockImplementation(async (path: string) => {
    if (path.includes("/years")) return [2026, 2025] as never;
    return data as never;
  });
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <BudgetPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** The page opens on the month view; the matrix tests need the other one. */
async function showYear() {
  fireEvent.click(await screen.findByText("Heel jaar"));
  return (await screen.findAllByLabelText("Begroot bedrag"))[0];
}

/** The january cell of the first category row, in the year matrix. */
async function januaryInput() {
  return showYear();
}

/** The card for one category in the month view. */
async function card(name: string) {
  return (await screen.findByText(name)).closest(".bt-card") as HTMLElement;
}

beforeEach(() => {
  // The page opens on the current month and year; the data below sits in September 2026.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-09-15T12:00:00"));
  vi.mocked(api.get).mockReset();
  vi.mocked(api.put).mockReset().mockResolvedValue({} as never);
  vi.mocked(api.delete).mockReset().mockResolvedValue({} as never);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("een budgetcel invullen", () => {
  it("toont hele euro's in rust, en de exacte centen zodra je het bewerkt", async () => {
    // Ooit toonde dit veld de ruwe API-waarde ("1600.00", de enige notatie die deze
    // app nergens schrijft). Een budget is een streefbedrag, geen transactie - het
    // hoeft niet op de cent precies te lezen, dus in rust staan er geen centen (het
    // euroteken blijft wel gewoon bij het cijfer, als één rechts uitgelijnde
    // string). Focus toont wel de exacte waarde, want dat is wat je corrigeert.
    mockApi(
      overview({
        categories: [category({ months: months({ 1: { budget: "1600.00", actual: "0.00" } }) })],
      }),
    );
    renderPage();
    const input = await januaryInput();
    expect(input).toHaveValue(moneyWhole("1600.00"));

    // Bewerken mag nooit blind: hier staan de centen er wél, en zonder het
    // euroteken en de duizendtalpunten, want dat is ook wat je typt.
    fireEvent.focus(input);
    expect(input).toHaveValue("1600,00");

    fireEvent.blur(input);
    await waitFor(() => expect(input).toHaveValue(moneyWhole("1600.00")));
  });

  it("leest zowel komma als punt, en punten als duizendtalscheiding", async () => {
    mockApi();
    renderPage();
    const input = await januaryInput();

    for (const [typed, expected] of [
      ["1.600,50", "1600.5"],
      ["1600,50", "1600.5"],
      ["1600.50", "1600.5"],
      ["1.600", "1600"],
      ["275", "275"],
    ] as const) {
      vi.mocked(api.put).mockClear();
      fireEvent.change(input, { target: { value: typed } });
      fireEvent.blur(input);
      await waitFor(() => expect(api.put).toHaveBeenCalled());
      expect(vi.mocked(api.put).mock.calls[0][1]).toMatchObject({ amount: expected });
    }
  });

  it("leeg maken wist het budget; 0 slaat een nul op", async () => {
    // De hele reden dat dit veld geen number-input is: leeg betekent "geen budget"
    // en telt niet mee, 0 betekent "hier mag niets heen" en telt wel mee.
    mockApi();
    renderPage();
    const input = await januaryInput();

    fireEvent.change(input, { target: { value: "" } });
    fireEvent.blur(input);
    await waitFor(() => expect(api.delete).toHaveBeenCalled());
    expect(api.put).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "0" } });
    fireEvent.blur(input);
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    expect(vi.mocked(api.put).mock.calls[0][1]).toMatchObject({ amount: "0" });
  });

  it("rolt onleesbare invoer terug in plaats van een gok op te slaan", async () => {
    mockApi();
    renderPage();
    const input = await januaryInput();

    fireEvent.change(input, { target: { value: "driehonderd" } });
    fireEvent.blur(input);
    await waitFor(() => expect(input).toHaveValue(moneyWhole("350.00")));
    expect(api.put).not.toHaveBeenCalled();
    expect(api.delete).not.toHaveBeenCalled();
  });

  it("slaat niets op als het bedrag niet veranderd is", async () => {
    mockApi();
    renderPage();
    const input = await januaryInput();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "350,00" } });
    fireEvent.blur(input);
    await waitFor(() => expect(input).toHaveValue(moneyWhole("350.00")));
    expect(api.put).not.toHaveBeenCalled();
  });
});

describe("de tabel", () => {
  it("bevriest de categoriekolom en zet de totalen in een voet", async () => {
    mockApi();
    const { container } = renderPage();
    await januaryInput();
    expect(container.querySelector(".bt-table--sticky-first")).not.toBeNull();
    const foot = container.querySelector("tfoot")!;
    expect(within(foot).getByText("Totaal uitgaven")).toBeInTheDocument();
    expect(within(foot).getByText(/Te categoriseren/)).toBeInTheDocument();
  });

  it("telt alleen uitgaven in 'Totaal uitgaven'", async () => {
    // Regression: sparen meetellen liet de voet met zijn eigen kop en met de tegel
    // erboven ruziën.
    mockApi(
      overview({
        categories: [
          category({ months: months({ 1: { budget: "100.00", actual: "100.00" } }) }),
          category({
            category_id: 2,
            name: "Sparen",
            kind: "savings",
            months: months({ 1: { budget: "500.00", actual: "500.00" } }),
            total_budget: "500.00",
            total_actual: "500.00",
          }),
        ],
      }),
    );
    const { container } = renderPage();
    await januaryInput();
    const footCells = [...container.querySelectorAll("tfoot tr")[0].querySelectorAll("td")];
    // Kolom 1 is het label, kolom 2 is januari.
    expect(footCells[1].textContent).toContain("100");
    expect(footCells[1].textContent).not.toContain("600");
  });

  it("verbergt lege categorieën alleen als je erom vraagt", async () => {
    mockApi(
      overview({
        categories: [
          category(),
          category({
            category_id: 2,
            name: "Vakantie",
            months: months(),
            total_budget: "0.00",
            total_actual: "0.00",
          }),
        ],
      }),
    );
    renderPage();
    expect(await screen.findByText("Vakantie")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox"));
    await waitFor(() => expect(screen.queryByText("Vakantie")).toBeNull());
    expect(screen.getByText("Boodschappen")).toBeInTheDocument();
  });
});

describe("de tegels", () => {
  it("zet de vijf cijfers in één raster van hoogstens drie kolommen", async () => {
    // Het design system begrenst een tegelrij op vier op desktop; dit waren er vijf op
    // één rij. Twee losse rasters maakten de tweede rij breder dan de eerste, dus het
    // is nu één raster dat op drie kolommen naar 3 + 2 wikkelt.
    mockApi();
    const { container } = renderPage();
    await januaryInput();
    const tiles = [...container.querySelectorAll(".bt-stat")];
    expect(tiles).toHaveLength(5);
    const grids = new Set(tiles.map((tile) => tile.parentElement));
    expect(grids.size).toBe(1);
    expect([...grids][0]!.className).toContain("lg:grid-cols-3");
  });

  it("zet een uitleg-icoon naast het label, niet op een eigen regel eronder", async () => {
    // Regression: als `children` doorgegeven landde de Explain onder het bedrag, op
    // een losse regel, wat de tegels ongelijk hoog maakte.
    mockApi();
    const { container } = renderPage();
    await januaryInput();
    const tile = (await screen.findByText("Begroot")).closest(".bt-stat") as HTMLElement;
    const label = tile.querySelector(".bt-stat__label")!;
    expect(label.querySelector('button[aria-label="Uitleg"]')).not.toBeNull();
    expect(
      container.querySelectorAll('.bt-stat .bt-stat__foot [aria-label="Uitleg"]'),
    ).toHaveLength(0);
  });

  it("geeft het verschil een teken, want het kan beide kanten op", async () => {
    mockApi(
      overview({
        totals: { ...overview().totals, expense_difference: "-1500.40" },
      }),
    );
    renderPage();
    const tile = (await screen.findByText("Verschil")).closest(".bt-stat") as HTMLElement;
    // `Amount` draws the sign as its own glyph, so the minus is a separate node from
    // the figure - which is exactly the bit `sign="always"` is responsible for.
    expect(tile.querySelector(".bt-amount__sign")).toHaveTextContent("−");
    expect(within(tile).getByText(/€\s?1\.500,40/)).toBeInTheDocument();
    expect(within(tile).getByText("over budget in 2026")).toBeInTheDocument();
  });
});

describe("nog niets begroot", () => {
  it("biedt de weg naar buiten aan in plaats van alleen te melden", async () => {
    mockApi(overview({ totals: { ...overview().totals, expense_budget: "0.00" } }));
    renderPage();
    const banner = (await screen.findByText(/Voor 2026 is nog niets begroot/)).closest(
      ".bt-banner",
    ) as HTMLElement;
    expect(banner).toHaveClass("bt-banner--info");
    expect(within(banner).getByRole("button", { name: /Neem 2025 over/ })).toBeInTheDocument();
  });
});

describe("de maandweergave", () => {
  it("opent op de maand, niet op de jaarmatrix", async () => {
    // Gemeten op de echte data: van 27 categorieën dragen er 10 een standaard
    // maandbudget en wijkt precies één cel in heel 2026 daarvan af. De matrix van 288
    // cellen is er voor die ene uitzondering; dit is het scherm voor de rest van het
    // jaar, dus het is wat je als eerste ziet.
    mockApi();
    const { container } = renderPage();
    await screen.findByText("Boodschappen");
    expect(container.querySelector("table")).toBeNull();
    expect(container.querySelectorAll(".bt-card").length).toBeGreaterThan(0);
  });

  it("toont wat er over is, niet wat er uitgegeven is", async () => {
    // Het design system is hier stellig: "€ 267,60 over" verslaat "€ 182,40 besteed"
    // voor elke beslissing die iemand op het punt staat te nemen.
    mockApi(
      overview({
        categories: [
          category({ months: months({ 9: { budget: "350.00", actual: "341.20" } }) }),
        ],
      }),
    );
    renderPage();
    const tile = await card("Boodschappen");
    // De kop draagt het cijfer; de meter eronder zegt het nog een keer in woorden -
    // "over budget wordt twee keer gezegd en één keer gekleurd".
    const headline = tile.querySelector(".bt-card__head .bt-amount")!;
    expect(headline).toHaveTextContent(/€\s?8,80/);
    expect(within(tile).queryByText(/€\s?341,20/)).toBeNull();
    expect(within(tile).getByText(/Nog €\s?8,80 te besteden/)).toBeInTheDocument();
  });

  it("noemt geld op een inkomen-categorie ontvangen, niet uitgegeven", async () => {
    // Regressie: de kaart zonder budget zei bij Inkomen "€ 2.866,81 uitgegeven".
    mockApi(
      overview({
        categories: [
          category({ name: "Inkomen", kind: "income", months: months({ 9: { budget: null, actual: "2866.81" } }) }),
          category({ name: "Beleggen", kind: "savings", months: months({ 9: { budget: null, actual: "0" } }) }),
        ],
      }),
    );
    renderPage();
    const income = await card("Inkomen");
    expect(within(income).getByText(/ontvangen · nog geen budget/)).toBeInTheDocument();
    expect(within(income).queryByText(/uitgegeven/)).toBeNull();
    expect(within(await card("Beleggen")).getByText(/Niets opzijgezet · nog geen budget/)).toBeInTheDocument();
  });

  it("zegt bij een categorie zonder budget wat er uitgegeven is, niet dat je erover bent", async () => {
    // Regression: zonder limiet kent ProgressMeter alleen "over budget", dus een
    // categorie zonder budget meldde "€ 640,50 over het budget" en liet datzelfde
    // bedrag tegelijk zien alsof het nog beschikbaar was.
    mockApi(
      overview({
        categories: [
          category({
            name: "Woning",
            months: months({ 9: { budget: null, actual: "640.50" } }),
          }),
        ],
      }),
    );
    renderPage();
    const tile = await card("Woning");
    expect(within(tile).getByText(/nog geen budget/)).toBeInTheDocument();
    expect(within(tile).queryByText(/over het budget/)).toBeNull();
    expect(tile.querySelector(".bt-meter")).toBeNull();
  });

  it("zet de categorie die het dichtst bij zijn limiet zit bovenaan", async () => {
    mockApi(
      overview({
        categories: [
          category({
            category_id: 1,
            name: "Ruim",
            months: months({ 9: { budget: "400.00", actual: "40.00" } }),
          }),
          category({
            category_id: 2,
            name: "Krap",
            months: months({ 9: { budget: "100.00", actual: "95.00" } }),
          }),
          category({
            category_id: 3,
            name: "Zonder",
            months: months({ 9: { budget: null, actual: "500.00" } }),
          }),
        ],
      }),
    );
    const { container } = renderPage();
    await screen.findByText("Krap");
    const names = [...container.querySelectorAll(".bt-card .bt-chip")].map((c) =>
      c.textContent?.trim(),
    );
    expect(names).toEqual(["Krap", "Ruim", "Zonder"]);
  });

  it("slaat een maandbudget op vanuit de kaart", async () => {
    mockApi();
    renderPage();
    const tile = await card("Boodschappen");
    const input = within(tile).getByLabelText("Begroot bedrag");
    fireEvent.change(input, { target: { value: "275" } });
    fireEvent.blur(input);
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    expect(vi.mocked(api.put).mock.calls[0][1]).toMatchObject({ month: 9, amount: "275" });
  });
});

describe("tegels en maandnavigatie", () => {
  it("zegt bij elke tegel over welk jaar het bedrag gaat", async () => {
    // Regressie: de tegels tonen jaarbedragen boven kaarten die over één maand gaan,
    // zonder dat er stond dat het om 2026 ging.
    mockApi();
    renderPage();
    const tile = (label: string) =>
      screen.getByText(label, { selector: ".bt-stat *" }).closest(".bt-stat") as HTMLElement;
    await screen.findByText("Werkelijk");
    expect(within(tile("Werkelijk")).getByText("uitgaven in 2026")).toBeInTheDocument();
    expect(within(tile("Verschil")).getByText("onder budget in 2026")).toBeInTheDocument();
    expect(within(tile("Inkomsten")).getByText("ontvangen in 2026")).toBeInTheDocument();
  });

  it("zet de tegels op de telefoon twee naast elkaar", async () => {
    mockApi();
    renderPage();
    const tile = (await screen.findByText("Werkelijk")).closest(".bt-stat") as HTMLElement;
    expect(tile.parentElement).toHaveClass("grid-cols-2");
  });

  it("omkadert de maandnavigatie zoals de maandkiezer op het Overzicht", async () => {
    mockApi();
    renderPage();
    const previous = await screen.findByRole("button", { name: "Vorige maand" });
    expect(previous.parentElement).toHaveClass("rounded-md", "border", "border-border-default");
  });
});
