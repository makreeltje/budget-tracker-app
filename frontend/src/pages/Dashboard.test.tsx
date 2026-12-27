import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DashboardPage from "./Dashboard";
import { ToastProvider } from "../components/Toast";
import { api } from "../lib/api";
import type { Dashboard, FinancialPosition, TrendPoint } from "../lib/types";

vi.mock("../lib/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  withQuery: (path: string) => path,
}));

/**
 * The smallest element whose whole text matches. The last word of a line with an
 * explain icon sits in its own span (glued to the icon), so `getByText` on the full
 * sentence would find nothing.
 */
const fullText = (pattern: RegExp) => (_: string, element: Element | null) =>
  !!element &&
  pattern.test(element.textContent ?? "") &&
  ![...element.children].some((child) => pattern.test(child.textContent ?? ""));

function dashboard(overrides: Partial<Dashboard> = {}): Dashboard {
  return {
    year: 2026,
    month: 9,
    available: { first: "2025-01", last: "2026-09" },
    income: "3000.00",
    expenses: "2000.00",
    net: "1000.00",
    budget: "2500.00",
    budget_remaining: "500.00",
    previous: { year: 2026, month: 8, income: "3000.00", expenses: "2000.00", net: "1000.00" },
    period: { day: 15, days_in_month: 30, is_partial: true },
    typical: { months: 6, income: "3000.00", expenses: "1600.00", net: "1400.00" },
    projection: { months: 6, income: "3000.00", expenses: "2400.00", net: "600.00" },
    uncategorised_count: 0,
    double_counted_transfers: 0,
    top_categories: [],
    budget_progress: [],
    upcoming: [],
    recent: [],
    ...overrides,
  } as Dashboard;
}

const POSITION: FinancialPosition = {
  months: 11,
  balance: "9000.00",
  accounts_with_balance: 3,
  accounts_without_balance: 0,
  monthly_expenses: "2000.00",
  months_of_buffer: 4.5,
  savings_rate: 0.22,
};

function trendPoints(count: number): TrendPoint[] {
  // Expense climbs per month, so a dropped point is visible in the path: the last
  // whole month sets the maximum and therefore the height of the final vertex.
  return Array.from({ length: count }, (_, i) => ({
    year: 2026,
    month: i + 1,
    label: `M${i + 1}`,
    income: "3000.00",
    expense: `${1000 + i * 100}.00`,
    net: "500.00",
  }));
}

function mockApi(data: Dashboard, position: FinancialPosition | null = POSITION, trend: TrendPoint[] = []) {
  vi.mocked(api.get).mockImplementation(async (path: string) => {
    if (path.includes("/dashboard")) return data as never;
    if (path.includes("/position")) return (position ?? {}) as never;
    if (path.includes("/trend")) return trend as never;
    return [] as never;
  });
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ToastProvider>
          <DashboardPage />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(api.get).mockReset();
});

const desktopMatchMedia = window.matchMedia;
afterEach(() => {
  window.matchMedia = desktopMatchMedia;
});

function setMobile() {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes("max-width: 767px"),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

describe("de maandtegels", () => {
  it("zet de vergelijking in het delta-kanaal, niet in gekleurde tekst", async () => {
    mockApi(dashboard());
    renderPage();
    // 2000 tegen een mediaan van 1600 is 25% meer.
    const tile = (await screen.findByText("Uitgaven")).closest(".bt-stat") as HTMLElement;
    expect(within(tile).getByText("25%")).toBeInTheDocument();
    // Meer uitgeven is de verkeerde kant op, dus het percentage kleurt negatief -
    // terwijl de pijl gewoon omhoog wijst. Richting en oordeel zijn twee kanalen.
    expect(within(tile).getByText("25%")).toHaveStyle({ color: "var(--negative)" });
  });

  it("kleurt een daling in uitgaven niet rood", async () => {
    // Regression op deltaGoodWhen: zonder dat zou minder uitgeven negatief kleuren.
    mockApi(
      dashboard({
        expenses: "1200.00",
        typical: { months: 6, income: "3000.00", expenses: "1600.00", net: "1400.00" },
      }),
    );
    renderPage();
    const tile = (await screen.findByText("Uitgaven")).closest(".bt-stat") as HTMLElement;
    expect(within(tile).getByText("25%")).toHaveStyle({ color: "var(--positive)" });
  });

  it("noemt altijd waartegen vergeleken wordt", async () => {
    // Een lopende maand tegen een mediaan t/m dezelfde dag is een vergelijking die
    // de tegel moet benoemen, anders leest het als deze maand tegen hele maanden.
    mockApi(dashboard());
    renderPage();
    expect(await screen.findAllByText(fullText(/t.o.v. normaal t\/m dag 15/))).not.toHaveLength(0);
  });

  it("noemt een bedrag in plaats van een percentage bij een bijna lege basis", async () => {
    // Regression: tegen een mediaan onder de 50 euro exploderen percentages - het gat
    // tussen twee bankexports maakte van een gewone maand ooit "+79584%".
    mockApi(
      dashboard({
        expenses: "500.00",
        typical: { months: 6, income: "3000.00", expenses: "10.00", net: "2990.00" },
      }),
    );
    renderPage();
    const tile = (await screen.findByText("Uitgaven")).closest(".bt-stat") as HTMLElement;
    // Het bedrag rijdt mee in hetzelfde delta-kanaal: zelfde pijl, zelfde kleur.
    expect(within(tile).getByText(/€\s?490,00/)).toHaveStyle({ color: "var(--negative)" });
    expect(screen.queryByText(/4900%/)).toBeNull();
  });

  it("zegt het in woorden als het verschil verwaarloosbaar is", async () => {
    mockApi(
      dashboard({
        expenses: "1600.00",
        typical: { months: 6, income: "3000.00", expenses: "1600.00", net: "1400.00" },
      }),
    );
    renderPage();
    expect(await screen.findAllByText("gelijk")).not.toHaveLength(0);
  });

  it("toont een streepje en niet € 0,00 als er geen budget staat", async () => {
    mockApi(dashboard({ budget: "0.00", budget_remaining: "0.00" }));
    renderPage();
    const tile = (await screen.findByText("Budget over")).closest(".bt-stat") as HTMLElement;
    expect(within(tile).getByText("—")).toBeInTheDocument();
    expect(within(tile).getByText("Nog geen budget ingesteld")).toBeInTheDocument();
  });

  it("zet een minteken voor het bedrag als het budget op is", async () => {
    // Regressie: "Budget over" toonde bij een overschrijding "€ 181,87" zonder teken -
    // alleen de regel eronder zei "over budget", dus het grote getal las als nog over.
    mockApi(dashboard({ budget: "2390.00", budget_remaining: "-181.87" }));
    renderPage();
    const tile = (await screen.findByText("Budget over")).closest(".bt-stat") as HTMLElement;
    const amount = tile.querySelector(".bt-amount") as HTMLElement;
    expect(amount.querySelector(".bt-amount__sign")?.textContent).toBe("−");
    expect(amount).toHaveTextContent(/181,87/);
  });

  it("laat het teken weg zolang er budget over is", async () => {
    mockApi(dashboard({ budget: "2390.00", budget_remaining: "58.47" }));
    renderPage();
    const tile = (await screen.findByText("Budget over")).closest(".bt-stat") as HTMLElement;
    expect(tile.querySelector(".bt-amount__sign")).toBeNull();
  });

  it("noemt een negatieve projectie een tekort", async () => {
    // budget 2500, verwachte uitgaven 2900 -> 400 te kort, niet "-400 over".
    mockApi(
      dashboard({
        projection: { months: 6, income: "3000.00", expenses: "2900.00", net: "100.00" },
      }),
    );
    renderPage();
    expect(await screen.findByText(fullText(/€\s?400,00 te kort/))).toBeInTheDocument();
  });

  it("houdt het uitleg-icoon vast aan het laatste woord", async () => {
    // Regressie: het icoon was een los flex-item naast de tekst. Liep "verwacht
    // € 210,40 te kort" over twee regels, dan bleef het icoon 86 px rechts van "te
    // kort" hangen (gemeten op 390 px); zonder koppeling kon het ook alleen op een
    // nieuwe regel belanden.
    mockApi(
      dashboard({
        projection: { months: 6, income: "3000.00", expenses: "2900.00", net: "100.00" },
      }),
    );
    renderPage();
    const line = await screen.findByText(fullText(/€\s?400,00 te kort/));
    const icon = within(line).getByRole("button");
    expect(icon.closest(".whitespace-nowrap")).toHaveTextContent(/^kort$/);
  });
});

describe("de meldingen", () => {
  it("wijst naar de inbox zodra er iets te categoriseren is", async () => {
    mockApi(dashboard({ uncategorised_count: 12 }));
    renderPage();
    const banner = (await screen.findByText(/12 transacties wachten/)).closest(
      ".bt-banner",
    ) as HTMLElement;
    expect(banner).toHaveClass("bt-banner--warning");
    expect(within(banner).getByRole("link", { name: "Naar de inbox" })).toHaveAttribute(
      "href",
      "/transacties?inbox=1",
    );
  });

  it("stapelt geen twee banners als er twee problemen zijn", async () => {
    // Het design system is hier expliciet: twee problemen tegelijk is één banner die
    // ze allebei noemt. Twee gestapelde banners duwen de pagina bovendien omlaag.
    mockApi(dashboard({ uncategorised_count: 12, double_counted_transfers: 3 }));
    const { container } = renderPage();
    await screen.findByText(/12 transacties wachten op een categorie/);
    expect(container.querySelectorAll(".bt-banner")).toHaveLength(1);
    expect(screen.getByText(/3 overboekingen/)).toBeInTheDocument();
  });

  it("meldt overboekingen die dubbel tellen, en zwijgt erover als er geen zijn", async () => {
    mockApi(dashboard({ double_counted_transfers: 3 }));
    const { unmount } = renderPage();
    const banner = (await screen.findByText(/3 overboekingen/)).closest(
      ".bt-banner",
    ) as HTMLElement;
    expect(banner).toHaveClass("bt-banner--negative");
    unmount();

    mockApi(dashboard());
    renderPage();
    expect(await screen.findByText("Budget over")).toBeInTheDocument();
    expect(screen.queryByText(/overboekingen/)).toBeNull();
  });
});

describe("waar je staat", () => {
  it("legt uit wat er ontbreekt als de buffer niet te berekenen is", async () => {
    mockApi(dashboard(), { ...POSITION, months_of_buffer: null, balance: null });
    renderPage();
    expect(
      await screen.findByText(/Vul een beginstand in bij Rekeningen/),
    ).toBeInTheDocument();
  });

  it("zegt erbij dat de buffer een ondergrens is bij rekeningen zonder saldo", async () => {
    mockApi(dashboard(), { ...POSITION, accounts_without_balance: 2 });
    renderPage();
    expect(await screen.findByText(/dit is een ondergrens/)).toBeInTheDocument();
  });
});

describe("de maandkiezer", () => {
  it("schakelt de pijl naar de toekomst uit op de laatste maand", async () => {
    mockApi(dashboard());
    renderPage();
    expect(await screen.findByRole("button", { name: "Volgende maand" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Vorige maand" })).not.toBeDisabled();
  });
});

describe("de sparkline op de maandtegels", () => {
  it("laat de lopende maand weg zolang die nog niet vol is", async () => {
    // Regression: een maand-tot-nu naast elf hele maanden tekent een dip die er niet
    // is. Dezelfde reden waarom de tegels hun delta al tegen "t/m dag 14" zetten.
    mockApi(dashboard(), POSITION, trendPoints(12));
    renderPage();
    const spark = await screen.findByRole("img", { name: /Uitgaven over de laatste/ });
    expect(spark).toHaveAccessibleName("Uitgaven over de laatste 11 volle maanden");
  });

  it("telt de lopende maand wel mee als die vol is", async () => {
    mockApi(
      dashboard({ period: { day: 30, days_in_month: 30, is_partial: false } }),
      POSITION,
      trendPoints(12),
    );
    renderPage();
    expect(
      await screen.findByRole("img", { name: "Uitgaven over de laatste 12 volle maanden" }),
    ).toBeInTheDocument();
  });

  it("tekent niets bij te weinig historie voor een vorm", async () => {
    // Twee punten zijn een lijn tussen twee stippen, geen trend.
    mockApi(dashboard(), POSITION, trendPoints(3));
    renderPage();
    await screen.findByText("Uitgaven");
    expect(screen.queryByRole("img", { name: /over de laatste/ })).not.toBeInTheDocument();
  });

  it("laat de sparkline de hele tegel vullen, niet 120px met leegte ernaast", async () => {
    // Regressie: de vaste 120px uit het design system liet op 1280 ~110px leeg aan de
    // rechterkant van de tegel. De tegels in een rij zijn even breed, dus de vormen
    // blijven naast elkaar vergelijkbaar. De breedte zelf meet de browser (jsdom kent
    // geen ResizeObserver); hier staat vast dat hij de tegelbreedte volgt.
    mockApi(dashboard(), POSITION, trendPoints(12));
    renderPage();
    const sparks = await screen.findAllByRole("img", { name: /over de laatste/ });
    expect(sparks).toHaveLength(3);
    for (const spark of sparks) expect(spark.parentElement).toHaveClass("bt-sparkline-fill");
  });

  it("houdt de stip aan het eind binnen de sparkline", async () => {
    // Regressie: de laatste stip (r=3 met een ring van 2px) stond precies op de rand
    // van de SVG en werd half afgesneden.
    mockApi(dashboard(), POSITION, trendPoints(12));
    renderPage();
    const [spark] = await screen.findAllByRole("img", { name: /over de laatste/ });
    const dot = spark.querySelector("circle")!;
    const width = Number(spark.getAttribute("width"));
    expect(Number(dot.getAttribute("cx")) + 5).toBeLessThanOrEqual(width);
    expect(Number(dot.getAttribute("cy")) - 5).toBeGreaterThanOrEqual(0);
    expect(Number(dot.getAttribute("cy")) + 5).toBeLessThanOrEqual(32);
  });
});

describe("de kop", () => {
  it("laat de maandkiezer de titel zijn, niet een tweede keer dezelfde maand", async () => {
    // Regressie: op de laptop stond "September 2026" als kop én in de maandkiezer.
    mockApi(dashboard());
    renderPage();
    const heading = await screen.findByRole("heading", { level: 1, name: "September 2026" });
    expect(heading).toHaveClass("sr-only");
    expect(screen.getAllByText("September 2026")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Vorige maand" })).toBeInTheDocument();
  });

  it("doet op de telefoon hetzelfde", async () => {
    setMobile();
    mockApi(dashboard());
    renderPage();
    const heading = await screen.findByRole("heading", { level: 1, name: "September 2026" });
    expect(heading).toHaveClass("sr-only");
  });

  it("houdt geen lege plek vrij voor 'Naar laatste' op de laatste maand", async () => {
    mockApi(dashboard());
    renderPage();
    await screen.findByRole("button", { name: "Vorige maand" });
    expect(screen.queryByText(/Naar laatste/)).toBeNull();
  });

  it("biedt 'Naar laatste' aan zodra je terug bent gestapt", async () => {
    mockApi(dashboard({ month: 7 }));
    renderPage();
    expect(await screen.findByRole("button", { name: "Naar laatste" })).toBeVisible();
  });
});

describe("de kop", () => {
  it("noemt de historie in maanden, niet als 2025-01", async () => {
    mockApi(dashboard());
    renderPage();
    expect(
      await screen.findByText("Je historie loopt van januari 2025 t/m september 2026."),
    ).toBeInTheDocument();
  });
});

describe("de tegels op de telefoon", () => {
  it("zet ze twee naast elkaar, zoals het design system voor mobiel voorschrijft", async () => {
    setMobile();
    mockApi(dashboard());
    renderPage();
    const tile = (await screen.findByText("Uitgaven")).closest(".bt-stat") as HTMLElement;
    expect(tile.parentElement).toHaveClass("grid-cols-2");
  });

  it("houdt het bijschrift kort genoeg voor een halve breedte", async () => {
    // "t/m dag 15" staat al in de regel boven de tegels en achter de uitleg.
    setMobile();
    mockApi(dashboard());
    renderPage();
    const tile = (await screen.findByText("Uitgaven")).closest(".bt-stat") as HTMLElement;
    expect(within(tile).getByText(fullText(/^t\.o\.v\. normaal$/))).toBeInTheDocument();
    expect(within(tile).queryByText(/t\/m dag/)).toBeNull();
  });
});

describe("budget deze maand", () => {
  const row = (id: number, name: string, actual: string, budget: string | null) => ({
    category_id: id,
    name,
    color: null,
    actual,
    budget,
    percentage: budget === null ? null : (Number(actual) / Number(budget)) * 100,
  });

  it("toont alleen de budgetten die op of bijna op zijn, met hun limiet", async () => {
    mockApi(
      dashboard({
        budget_progress: [
          row(1, "Reiskosten", "488.15", "450.00"),
          row(2, "Rekeningen", "420.44", "450.00"),
          row(3, "Uitjes", "0.00", "60.00"),
          row(4, "Cadeaus", "35.00", null),
        ],
      } as Partial<Dashboard>),
    );
    renderPage();
    expect(await screen.findByText("2 van de 3 budgetten zijn op of bijna op.")).toBeInTheDocument();
    expect(screen.getByText("Reiskosten")).toBeInTheDocument();
    expect(screen.getByText("Rekeningen")).toBeInTheDocument();
    expect(screen.queryByText("Uitjes")).toBeNull();
    expect(screen.queryByText("Cadeaus")).toBeNull();
    expect(screen.getByText(/^€\s?38,15 over het budget van €\s?450,00$/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Alle 3 budgetten" })).toHaveAttribute("href", "/budget");
  });

  it("zegt het in één zin als alles op schema ligt", async () => {
    mockApi(dashboard({ budget_progress: [row(3, "Uitjes", "0.00", "60.00")] } as Partial<Dashboard>));
    renderPage();
    expect(await screen.findByText("Alle 1 budgetten liggen op schema.")).toBeInTheDocument();
    expect(screen.queryByText("Uitjes")).toBeNull();
  });
});

describe("laatste transacties", () => {
  const recent = [
    { id: 5, booking_date: "2026-09-14", description: "Dierentuin", amount: "-52.41", account_name: "Betaalrekening", bank: "ASN", category_name: null },
    { id: 6, booking_date: "2026-09-13", description: "Versmarkt", amount: "-34.10", account_name: "Betaalrekening", bank: "ASN", category_name: "Boodschappen" },
  ];

  it("markeert wat nog een categorie nodig heeft met hetzelfde label als Transacties", async () => {
    mockApi(dashboard({ recent }));
    renderPage();
    const row = (await screen.findByText("Dierentuin")).closest(".bt-txrow") as HTMLElement;
    expect(within(row).getByText("Te categoriseren").closest(".bt-badge")).toHaveClass("bt-badge--warning");
    const other = screen.getByText("Versmarkt").closest(".bt-txrow") as HTMLElement;
    expect(within(other).queryByText("Te categoriseren")).toBeNull();
  });

  it("laat op de telefoon de rekening weg, zodat de categorie niet wordt afgekapt", async () => {
    setMobile();
    mockApi(dashboard({ recent }));
    renderPage();
    const row = (await screen.findByText("Versmarkt")).closest(".bt-txrow") as HTMLElement;
    expect(within(row).getByText(/Boodschappen/).textContent).not.toMatch(/Betaalrekening/);
  });

  it("toont een ASN-omschrijving zonder de aanhalingstekens uit het bestand", async () => {
    // Regressie: de titel las "'Tankstation Dorpstad>Dorpstad … BEBELGIE'", met quotes.
    const quoted = "'Tankstation Dorpstad>Dorpstad 01.09.2026 10U00 Apple Pay betaling BEBELGIE'";
    mockApi(dashboard({ recent: [{ ...recent[1], id: 9, description: quoted }] }));
    renderPage();
    expect(
      await screen.findByText("Tankstation Dorpstad>Dorpstad 01.09.2026 10U00 Apple Pay betaling BEBELGIE"),
    ).toBeInTheDocument();
  });

  it("noemt op de laptop de rekening met de bank ervoor", async () => {
    mockApi(dashboard({ recent }));
    renderPage();
    const row = (await screen.findByText("Versmarkt")).closest(".bt-txrow") as HTMLElement;
    expect(within(row).getByText(/ASN · Betaalrekening/)).toBeInTheDocument();
  });

  it("opent het detailvenster bij een tik op een rij", async () => {
    mockApi(dashboard({ recent }));
    renderPage();
    fireEvent.click(await screen.findByText("Dierentuin"));
    expect(api.get).toHaveBeenCalledWith("/api/transactions/5");
  });
});

describe("grootste uitgaven", () => {
  it("vouwt de staart in Overig, net als Rapportage", async () => {
    const names = ["Woning", "Snacks", "Boodschappen", "Rekeningen", "Reiskosten", "Random dingen", "Abonnementen", "Takeout"];
    mockApi(
      dashboard({
        top_categories: names.map((name, i) => ({
          category_id: i + 1,
          name,
          color: null,
          total: String(800 - i * 90),
          expense: String(800 - i * 90),
        })),
      } as Partial<Dashboard>),
    );
    renderPage();
    // Het laadskelet heeft een sectie met dezelfde titel; wacht op de data zelf.
    await screen.findByText("Woning");
    const card = screen.getByText("Grootste uitgaven deze maand").closest("section") as HTMLElement;
    expect(within(card).getByText("Overig (3)")).toBeInTheDocument();
    expect(card.querySelectorAll(".bt-legend__item")).toHaveLength(6);
    expect(within(card).queryByText("Takeout")).toBeNull();
  });
});

describe("de ring op het overzicht", () => {
  it("zet 'Uitgegeven' in het midden, net als Rapportage, gemeten op uitgaven", async () => {
    // Regressie: de ring telde netto per categorie (uitgaven min terugbetalingen) en had
    // geen bedrag in het midden. Met een terugbetaling van 20 bij Boodschappen zou een
    // netto-som 280 zeggen, terwijl de tegel Uitgaven 300 zegt.
    mockApi(
      dashboard({
        expenses: "300.00",
        top_categories: [
          { category_id: 1, name: "Boodschappen", kind: "expense", color: null, total: "80.00", income: "20.00", expense: "100.00", count: 3 },
          { category_id: 2, name: "Hypotheek", kind: "expense", color: null, total: "200.00", income: "0.00", expense: "200.00", count: 1 },
        ],
      } as Partial<Dashboard>),
    );
    renderPage();
    await screen.findByText("Hypotheek");
    const card = screen.getByText("Grootste uitgaven deze maand").closest("section") as HTMLElement;
    expect(within(card).getByText("Uitgegeven")).toBeInTheDocument();
    expect(within(card).getByText(/€\s?300$/)).toBeInTheDocument();
    // Grootste eerst, op uitgaven: Hypotheek vóór Boodschappen.
    const legend = [...card.querySelectorAll(".bt-legend__item")].map((i) => i.textContent);
    expect(legend[0]).toMatch(/^Hypotheek/);
    expect(legend[1]).toMatch(/^Boodschappen.*100,00/);
  });
});
