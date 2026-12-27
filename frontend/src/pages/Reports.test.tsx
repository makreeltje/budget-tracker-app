import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ReportsPage from "./Reports";
import { api } from "../lib/api";
import type {
  AccountComparison,
  BalanceHistory,
  CategoryBreakdownRow,
  FixedVariable,
  TrendPoint,
} from "../lib/types";

// Reports.tsx reads "today" once, while it is being imported, so a beforeEach would be
// too late. The default period is this year and the data below sits in 2026.
vi.hoisted(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-09-15T12:00:00"));
});

vi.mock("../lib/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  withQuery: (path: string) => path,
}));

function cat(overrides: Partial<CategoryBreakdownRow> = {}): CategoryBreakdownRow {
  return {
    category_id: 1,
    name: "Boodschappen",
    kind: "expense",
    color: "#aa0000",
    total: "-2980.40",
    income: "0.00",
    expense: "2980.40",
    count: 92,
    ...overrides,
  };
}

const ACCOUNTS: AccountComparison = {
  accounts: [
    {
      account_id: 1,
      iban: "NL10ASNB0000000303",
      name: "ASN Betaal",
      bank: "ASN",
      income: "18250.40",
      expense: "15100.15",
      net: "3150.25",
      count: 324,
      current_balance: "84.30",
      balance_as_of: "2026-09-23",
    },
    {
      account_id: 2,
      iban: "NL43KNAB0000000101",
      name: "KNAB Rekeningen",
      bank: "KNAB",
      income: "0.00",
      expense: "4820.35",
      net: "-4820.35",
      count: 38,
      current_balance: null,
      balance_as_of: null,
    },
  ],
  banks: [
    { bank: "ASN", income: "31200.50", expense: "30150.25", net: "1050.25", count: 415, current_balance: "1890.75" },
    { bank: "KNAB", income: "12100.30", expense: "15400.80", net: "-3300.50", count: 246, current_balance: null },
  ],
} as AccountComparison;

const TREND: TrendPoint[] = [
  { year: 2026, month: 8, label: "aug", income: "3000.00", expense: "2000.00", net: "1000.00" },
  { year: 2026, month: 9, label: "sep", income: "3100.00", expense: "2200.00", net: "900.00" },
] as TrendPoint[];

const SPLIT: FixedVariable = {
  months: [{ year: 2026, month: 9, fixed: "1700.40", variable: "1950.30" }],
  median_fixed: "1700.40",
  median_variable: "1950.30",
  fixed_share: 0.47,
  series: { total: 38, confirmed: 21 },
};

const BALANCES: BalanceHistory = {
  accounts: [
    { account_id: 1, account_name: "ASN Betaal", points: [{ date: "2026-09-01", balance: "100.00" }] },
    { account_id: 2, account_name: "ASN Spaar", points: [{ date: "2026-09-01", balance: "900.00" }] },
  ],
  total: [{ date: "2026-09-01", balance: "1000.00" }],
} as BalanceHistory;

function mockApi(
  options: { categories?: CategoryBreakdownRow[]; balances?: BalanceHistory } = {},
) {
  const categories = options.categories ?? [cat()];
  const balances = options.balances ?? BALANCES;
  vi.mocked(api.get).mockImplementation(async (path: string) => {
    if (path.includes("/categories")) return categories as never;
    if (path.includes("/trend")) return TREND as never;
    if (path.includes("/accounts")) return ACCOUNTS as never;
    if (path.includes("/fixed-variable")) return SPLIT as never;
    if (path.includes("/balance-history")) return balances as never;
    return [] as never;
  });
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(api.get).mockReset();
});

describe("de verdeling", () => {
  it("houdt de ring leesbaar en vouwt de staart in Overig", async () => {
    // Het design system trekt de grens bij vijf of zes: "a ring of twelve slivers is a
    // colour-matching exercise". De tabel erachter houdt ze alle negen.
    mockApi({
      categories: Array.from({ length: 9 }, (_, i) =>
        cat({ category_id: i + 1, name: `Cat ${i + 1}`, expense: String(900 - i * 100) }),
      ),
    });
    renderPage();
    await screen.findByText("Cat 1");
    // Binnen deze kaart: de andere grafieken op de pagina hebben ook een legenda.
    const card = (await screen.findByText("Waar het geld heen ging")).closest("section")!;
    // Vijf plus Overig: zes bogen, de bovengrens van het design system.
    expect(card.querySelectorAll(".bt-legend__item").length).toBe(6);
    expect(within(card as HTMLElement).getByText("Overig (4)")).toBeInTheDocument();
  });

  it("zet de bedragen in de legenda, want een boog kan geen waarde tonen", async () => {
    mockApi({ categories: [cat({ name: "Boodschappen", expense: "2980.40" })] });
    renderPage();
    await screen.findByText("Boodschappen");
    const card = (await screen.findByText("Waar het geld heen ging")).closest("section")!;
    const legend = card.querySelector(".bt-legend__item")!;
    expect(legend).toHaveTextContent("Boodschappen");
    expect(legend).toHaveTextContent(/2\.980,40/);
  });

  it("geeft de grafiek een tabelweergave", async () => {
    // Het systeem vraagt dat van elke grafiek; hier is het ook de enige plek waar de
    // hele staart leesbaar is.
    mockApi({
      categories: [
        cat({ name: "Boodschappen", expense: "800.00", count: 92 }),
        cat({ category_id: 2, name: "Uitjes", expense: "200.00", count: 4 }),
      ],
    });
    renderPage();
    await screen.findByText("Boodschappen");
    const card = (await screen.findByText("Waar het geld heen ging"))
      .closest("section") as HTMLElement;
    expect(card.querySelector("table")).toBeNull();

    fireEvent.click(within(card).getByRole("button", { name: "Toon als tabel" }));
    const table = card.querySelector("table")!;
    expect(within(table).getByText("80%")).toBeInTheDocument();
    expect(within(table).getByText("92")).toBeInTheDocument();
  });

  it("waarschuwt pas als een flink deel ongecategoriseerd is, en biedt de weg eruit", async () => {
    mockApi({
      categories: [
        cat({ name: "Boodschappen", expense: "800.00" }),
        cat({ category_id: null, name: "Te categoriseren", expense: "200.00" }),
      ],
    });
    const { unmount } = renderPage();
    const banner = (await screen.findByText(/20% van je uitgaven/)).closest(
      ".bt-banner",
    ) as HTMLElement;
    expect(banner).toHaveClass("bt-banner--warning");
    expect(within(banner).getByRole("link", { name: /Werk je inbox weg/ })).toHaveAttribute(
      "href",
      "/transacties?inbox=1",
    );
    unmount();

    // 10% blijft onder de drempel: een waarschuwing die altijd staat is geen waarschuwing.
    mockApi({
      categories: [
        cat({ name: "Boodschappen", expense: "900.00" }),
        cat({ category_id: null, name: "Te categoriseren", expense: "100.00" }),
      ],
    });
    renderPage();
    await screen.findByText("Boodschappen");
    expect(screen.queryByText(/van je uitgaven staat op Te categoriseren/)).toBeNull();
  });
});

describe("de periode", () => {
  it("opent op dit jaar en zet het bereik om via een snelkeuze", async () => {
    mockApi();
    const { container } = renderPage();
    await screen.findAllByText("Boodschappen");
    expect(container.querySelector('[aria-selected="true"]')?.textContent).toBe("Dit jaar");

    fireEvent.click(screen.getByText("Deze maand"));
    // De eerste van de lopende maand, in de lokale zone - `toISOString` geeft hier in
    // Nederland de avond ervoor terug. Sinds de DatePicker-migratie naar `range`
    // (v9) staat van/tot in één "dd-mm-jjjj – dd-mm-jjjj" element, dus deelstring.
    const now = new Date();
    const first = `01-${String(now.getMonth() + 1).padStart(2, "0")}-${now.getFullYear()}`;
    await waitFor(() =>
      expect(screen.getByText((text) => text.startsWith(first))).toBeInTheDocument(),
    );
    expect(container.querySelector('[aria-selected="true"]')?.textContent).toBe("Deze maand");
  });
});

describe("de rekeningtabellen", () => {
  it("geeft alleen het nettobedrag een teken", async () => {
    // Het is de enige kolom die beide kanten op kan; een kolom mag geen tekenmodi
    // door elkaar gebruiken.
    mockApi();
    const { container } = renderPage();
    // Wacht op de IBAN: die staat maar op één plek, terwijl "ASN Betaal" ook in de
    // legenda van de vermogensgrafiek voorkomt.
    await screen.findByText("NL10ASNB0000000303");
    const rows = [...container.querySelectorAll("tbody tr")];
    const bankRow = rows.find((r) => r.textContent?.startsWith("ASN"))!;
    const cells = [...bankRow.querySelectorAll("td")];
    // Inkomsten en uitgaven dragen geen teken, netto wel.
    expect(cells[1].querySelector(".bt-amount__sign")).toBeNull();
    expect(cells[2].querySelector(".bt-amount__sign")).toBeNull();
    expect(cells[3].querySelector(".bt-amount__sign")).not.toBeNull();
  });

  it("legt uit waarom een saldo ontbreekt in plaats van alleen een streepje te zetten", async () => {
    mockApi();
    renderPage();
    const row = (await screen.findByText("NL43KNAB0000000101")).closest("tr") as HTMLElement;
    expect(within(row).getByLabelText("Uitleg")).toBeInTheDocument();
  });

  it("zet een IBAN in de mono-letter", async () => {
    // Een IBAN vergelijk je teken voor teken; daar is de mono-face voor.
    mockApi();
    renderPage();
    const iban = await screen.findByText("NL10ASNB0000000303");
    expect(iban.className).toContain("mono");
  });
});

describe("de grafieken", () => {
  it("houdt Netto en Saldo uit elkaar in de trendlijn", async () => {
    // Netto is wat de maand zelf overhield; Saldo is wat er stond. Die twee namen
    // door elkaar halen was precies de verwarring die deze pagina moest oplossen.
    mockApi();
    const { container } = renderPage();
    // De kaarttitel staat er al vóór de data; wacht op iets dat de data zelf tekent.
    await screen.findAllByText("Inkomsten");
    const legend = [...container.querySelectorAll(".bt-legend__item")].map((i) =>
      i.textContent?.trim(),
    );
    expect(legend).toContain("Netto");
    expect(legend).toContain("Saldo");
  });

  it("geeft elke rekening een eigen slot in plaats van een herhalende kleur", async () => {
    // Er stonden tien handgekozen hexwaarden in de component, opnieuw gebouwd bij
    // elke render en geen van tienen volgde het thema.
    mockApi();
    renderPage();
    await screen.findByText("NL10ASNB0000000303");
    const wealth = (await screen.findByText("Vermogen")).closest("section")!;
    const lines = [...wealth.querySelectorAll("path.bt-chart__line")].map((p) =>
      p.getAttribute("stroke"),
    );
    expect(lines.length).toBeGreaterThan(0);
    expect(new Set(lines).size).toBe(lines.length);
    for (const stroke of lines) expect(stroke).toMatch(/^var\(--/);
  });
});

describe("vermogen", () => {
  it("houdt twee rekeningen met dezelfde naam uit elkaar", async () => {
    // Regressie: elke lijn gebruikte de rekeningnaam als sleutel. Twee rekeningen die
    // allebei "Betaalrekening" heten deelden daardoor één datakolom (de ene overschreef
    // het saldo van de andere) en dezelfde React-key, waardoor de tooltip bij het
    // bewegen regels bleef bijmaken die pas bij opnieuw hoveren verdwenen.
    const balances = {
      accounts: [
        {
          account_id: 1,
          account_name: "Betaalrekening",
          bank: "ASN",
          points: [
            { date: "2026-09-01", balance: "100.00" },
            { date: "2026-09-02", balance: "110.00" },
            { date: "2026-09-03", balance: "120.00" },
          ],
        },
        {
          account_id: 7,
          account_name: "Betaalrekening",
          bank: "KNAB",
          points: [
            { date: "2026-09-02", balance: "900.00" },
            { date: "2026-09-03", balance: "950.00" },
          ],
        },
      ],
      total: [
        { date: "2026-09-01", balance: "100.00" },
        { date: "2026-09-02", balance: "1010.00" },
        { date: "2026-09-03", balance: "1070.00" },
      ],
    } as BalanceHistory;
    mockApi({ balances });
    renderPage();
    const chart = await screen.findByRole("img", { name: "Saldo per rekening en gecombineerd" });
    const section = chart.closest("section") as HTMLElement;
    const rowsAt = (clientX: number) => {
      fireEvent.mouseMove(chart, { clientX });
      return [...section.querySelectorAll(".bt-tooltip__row")].map((row) => row.textContent);
    };

    // Heen en weer over de punten waar de tweede rekening wel en niet bestaat.
    for (const clientX of [720, 64, 392, 720, 64, 720]) rowsAt(clientX);
    const last = rowsAt(720);
    expect(last).toHaveLength(3);
    expect(last.some((row) => /120,00/.test(row ?? ""))).toBe(true);
    expect(last.some((row) => /950,00/.test(row ?? ""))).toBe(true);
    expect(rowsAt(64)).toHaveLength(2);
    // Met de bank ervoor, zoals overal in de app, zijn ze ook uit elkaar te houden.
    const legend = [...section.querySelectorAll(".bt-legend__item")].map((i) => i.textContent);
    expect(legend).toEqual(["ASN · Betaalrekening", "KNAB · Betaalrekening", "Totaal"]);
  });

  it("stapelt geen regels in de tooltip als twee gelijknamige lijnen samen stoppen", async () => {
    // Regressie, gereproduceerd in de browser op 78 regels: twee paren gelijknamige
    // rekeningen, waarvan één paar ("Reserve") alleen in het midden een saldo heeft. Heen
    // en weer bewegen liet de tooltip steeds meer "Betaalrekening"-regels krijgen.
    const days = ["2026-09-01", "2026-09-02", "2026-09-03", "2026-09-04", "2026-09-05"];
    const series = (id: number, name: string, from: number, to: number) => ({
      account_id: id,
      account_name: name,
      points: days.slice(from, to).map((date) => ({ date, balance: `${id}00.00` })),
    });
    mockApi({
      balances: {
        accounts: [
          series(1, "Betaalrekening", 0, 5),
          series(2, "Reserve", 1, 3),
          series(3, "Betaalrekening", 0, 5),
          series(4, "Reserve", 1, 3),
        ],
        total: days.map((date) => ({ date, balance: "1000.00" })),
      } as BalanceHistory,
    });
    renderPage();
    const chart = await screen.findByRole("img", { name: "Saldo per rekening en gecombineerd" });
    const section = chart.closest("section") as HTMLElement;
    let most = 0;
    for (let pass = 0; pass < 3; pass++) {
      for (const clientX of [720, 556, 392, 228, 64, 228, 392, 556, 720]) {
        fireEvent.mouseMove(chart, { clientX });
        most = Math.max(most, section.querySelectorAll(".bt-tooltip__row").length);
      }
    }
    // Vier rekeningen en het totaal: nooit meer dan vijf regels.
    expect(most).toBeLessThanOrEqual(5);
  });
});

describe("per rekening", () => {
  const desktop = window.matchMedia;
  afterEach(() => {
    window.matchMedia = desktop;
  });

  it("geeft de geldkolommen van beide tabellen dezelfde breedte", async () => {
    // Regressie: bank- en rekeningtabel deelden hun kolommen maar niet hun breedtes,
    // waardoor Inkomsten, Uitgaven en de rest 150 px uit elkaar stonden.
    mockApi();
    renderPage();
    const section = (await screen.findByText("Per rekening")).closest("section") as HTMLElement;
    await within(section).findByText("ASN · ASN Betaal");
    const widths = [...section.querySelectorAll("table")].map((table) =>
      [...table.querySelectorAll("th")].slice(1).map((th) => (th as HTMLElement).style.width),
    );
    expect(widths).toHaveLength(2);
    expect(widths[0]).toEqual(widths[1]);
    expect(widths[0].every(Boolean)).toBe(true);
  });

  it("toont op de telefoon rijen in plaats van zijwaarts scrollende tabellen", async () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("max-width: 767px"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    mockApi();
    renderPage();
    const section = (await screen.findByText("Per rekening")).closest("section") as HTMLElement;
    expect(await within(section).findByText("ASN · ASN Betaal")).toBeInTheDocument();
    expect(section.querySelector("table")).toBeNull();
    // The balance is an Amount of its own inside the caption, like the desktop column.
    const captions = [...section.querySelectorAll(".caption")].map((c) =>
      (c.textContent ?? "").replace(/\s+/g, " "),
    );
    expect(captions).toContain("saldo € 84,30");
  });
});
