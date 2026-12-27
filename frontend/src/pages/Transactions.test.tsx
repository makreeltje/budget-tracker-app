import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TransactionsPage from "./Transactions";
import { ConfirmProvider } from "../components/Confirm";
import { ToastProvider } from "../components/Toast";
import { api } from "../lib/api";
import type {
  AiSuggestion,
  AiStatus,
  Category,
  Dashboard,
  Transaction,
  TransactionPage,
  UncategorisedGroup,
} from "../lib/types";

vi.mock("../lib/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  withQuery: (path: string) => path,
}));

const CATEGORIES: Category[] = [
  { id: 1, name: "Boodschappen", effective_color: "#aa0000" },
  { id: 2, name: "Rekeningen", effective_color: "#0000aa" },
] as unknown as Category[];

const GROUPS: UncategorisedGroup[] = [
  {
    key: "zorgplus",
    label: "Zorgplus Zorgverzekeraar",
    count: 17,
    total_amount: "-850.00",
    transaction_ids: [101, 102, 103],
    sample: [],
    suggested_category_id: 2,
    suggested_category_name: "Rekeningen",
  },
  {
    key: "bouwmarkt",
    label: "Bouwmarkt Totaal",
    count: 1,
    total_amount: "-45.00",
    transaction_ids: [201],
    sample: [],
    suggested_category_id: null,
    suggested_category_name: null,
  },
];

function tx(overrides: Partial<Transaction> & { id: number }): Transaction {
  return {
    account_id: 1,
    account_iban: "NL01BANK0000000001",
    account_name: "Betaalrekening",
    bank: "ASN",
    booking_date: "2026-09-14",
    value_date: null,
    amount: "-36.50",
    currency: "EUR",
    counterparty_iban: null,
    counterparty_name: "Albert Heijn 1234",
    description: "Pin",
    payment_method: null,
    payment_kind: null,
    category_id: 1,
    category_name: "Boodschappen",
    category_source: "manual",
    is_internal_transfer: false,
    source_type: "asn_csv",
    source_code: null,
    reference: null,
    notes: null,
    ...overrides,
  } as Transaction;
}

const EMPTY_PAGE: TransactionPage = { items: [], total: 0, limit: 50, offset: 0, sum_amount: "0" };
const AI_OFF = { configured: false } as unknown as AiStatus;
const DASHBOARD = { uncategorised_count: 18 } as unknown as Dashboard;

function mockedApi() {
  return api as unknown as { get: ReturnType<typeof vi.fn>; post: ReturnType<typeof vi.fn> };
}

/**
 * jsdom reports no media query as matching, which would land every test in the band
 * between `bp-md` and `bp-lg`. The page renders three genuinely different layouts
 * from these breakpoints, so each test says which one it is exercising.
 */
function setViewport(kind: "mobile" | "desktop" | "wide") {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes("max-width: 767px")
      ? kind === "mobile"
      : query.includes("min-width: 1024px")
        ? kind === "wide"
        : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

function renderPage(
  options: {
    groups?: UncategorisedGroup[];
    pages?: TransactionPage[];
    ai?: AiStatus;
    viewport?: "mobile" | "desktop" | "wide";
    entry?: string;
    categories?: Category[];
    aiSuggestions?: AiSuggestion[];
  } = {},
) {
  const {
    groups = GROUPS,
    pages = [EMPTY_PAGE],
    ai = AI_OFF,
    viewport = "wide",
    categories = CATEGORIES,
    aiSuggestions = [],
  } = options;
  const entry = options.entry ?? "/transacties?inbox=1";
  setViewport(viewport);

  const mocked = mockedApi();
  mocked.get.mockImplementation((path: string, params?: Record<string, unknown>) => {
    if (path === "/api/categories") return Promise.resolve(categories);
    if (path === "/api/accounts") return Promise.resolve([]);
    if (path === "/api/reports/dashboard") return Promise.resolve(DASHBOARD);
    if (path === "/api/transactions") {
      const offset = Number(params?.offset ?? 0);
      return Promise.resolve(pages.find((page) => page.offset === offset) ?? pages[0]);
    }
    if (path === "/api/transactions/uncategorised-groups") return Promise.resolve(groups);
    if (path === "/api/ai-suggestions/status") return Promise.resolve(ai);
    if (path === "/api/ai-suggestions") return Promise.resolve(aiSuggestions);
    if (path.startsWith("/api/transactions/")) return new Promise(() => {});
    throw new Error(`unexpected GET ${path}`);
  });
  mocked.post.mockImplementation((path: string) => {
    if (path.startsWith("/api/ai-suggestions/")) return Promise.resolve({});
    if (path === "/api/transactions/bulk-categorise") {
      return Promise.resolve({ updated: 17, suggestions: [], previous: [] });
    }
    throw new Error(`unexpected POST ${path}`);
  });

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <ToastProvider>
          <ConfirmProvider>
            <TransactionsPage />
          </ConfirmProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mockedApi().get.mockReset();
  mockedApi().post.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("TransactionsPage - AI-voorstel op de telefoon", () => {
  // Regressie: het voorstel bestond alleen als tabelkolom. Op de telefoon (een lijst van
  // TransactionRows) stond onder "Met AI-voorstel" alleen "Te categoriseren", zonder het
  // voorstel en zonder manier om het over te nemen.
  const suggestion = {
    id: 7,
    transaction_id: 1,
    category_id: 1,
    category_name: "Uitjes",
    reasoning: null,
    confidence: 0.91,
    model: "gemini",
    status: "pending",
    created_at: "2026-09-27T10:00:00Z",
  } as AiSuggestion;

  it("toont het voorstel en neemt het over met één tik", async () => {
    const row = tx({ id: 1, counterparty_name: "Dierentuin", category_id: null, category_name: null });
    renderPage({
      entry: "/transacties",
      viewport: "mobile",
      ai: { configured: true, pending_count: 1, uncategorised_count: 1 } as unknown as AiStatus,
      pages: [{ items: [row], total: 1, limit: 50, offset: 0, sum_amount: row.amount }],
      aiSuggestions: [suggestion],
    });
    fireEvent.click(await screen.findByRole("tab", { name: /Met AI-voorstel/ }));
    const accept = await screen.findByRole("button", { name: /Uitjes \(91%\)/ });
    fireEvent.click(accept);
    await waitFor(() => expect(mockedApi().post).toHaveBeenCalledWith("/api/ai-suggestions/7/accept", {}));
    expect(screen.getByRole("button", { name: "Voorstel afwijzen" })).toBeInTheDocument();
  });
});

describe("TransactionsPage - kop en filters", () => {
  // Gemeten: de eerste transactie begon op 364 van 844 px (telefoon) en 417 van 800 px
  // (laptop). Kop, samenvatting, tabbladen en filters namen de helft van het scherm.
  it("zet de tabbladen boven de samenvatting, die bij de lijst hoort", async () => {
    renderPage({ entry: "/transacties" });
    const summary = await screen.findByText(/transacties, samen/);
    const tabs = screen.getByRole("tablist", { name: "Transactieweergave" });
    expect(tabs.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("zet op de telefoon zoeken en de filterknop op één regel, zonder los label", async () => {
    renderPage({ entry: "/transacties", viewport: "mobile" });
    const search = await screen.findByRole("textbox", { name: "Zoeken" });
    const filters = screen.getByRole("button", { name: "Meer filters" });
    expect(search.closest("[data-searchbar]")).not.toBeNull();
    expect(search.closest("[data-searchbar]")).toBe(filters.closest("[data-searchbar]"));
    expect(screen.queryByText("Zoeken", { selector: "label, .bt-field__label" })).toBeNull();
  });
});

describe("TransactionsPage - rijen", () => {
  // Het design system: een transactie zonder categorie krijgt een waarschuwingslabel
  // vóór het bedrag. Het stond als gewone chip in de tabel en als tekst in de
  // metaregel, waar het op een telefoon werd afgekapt.
  const open = tx({ id: 1, counterparty_name: "Dierentuin", category_id: null, category_name: null });

  it("markeert te categoriseren met een waarschuwingslabel op de telefoon", async () => {
    renderPage({ entry: "/transacties", viewport: "mobile", pages: [{ items: [open], total: 1, limit: 50, offset: 0, sum_amount: open.amount }] });
    const row = (await screen.findByText("Dierentuin")).closest(".bt-txrow") as HTMLElement;
    expect(row.querySelector(".bt-badge--warning")).toHaveTextContent("Te categoriseren");
    expect(row.querySelector(".bt-txrow__meta")).not.toHaveTextContent("Te categoriseren");
  });

  it("zet op de telefoon de categorie vóór de rekening, met de bank erbij", async () => {
    // "ASN · Betaalrekening" vooraan kapte op 390 px in de meeste rijen de categorie af;
    // wat nu nog wegvalt is het eind van de rekeningnaam.
    const groceries = tx({ id: 3, counterparty_name: "Versmarkt", category_name: "Boodschappen" });
    renderPage({ entry: "/transacties", viewport: "mobile", pages: [{ items: [groceries], total: 1, limit: 50, offset: 0, sum_amount: groceries.amount }] });
    const row = (await screen.findByText("Versmarkt")).closest(".bt-txrow") as HTMLElement;
    expect(row.querySelector(".bt-txrow__meta")).toHaveTextContent("Boodschappen · ASN · Betaalrekening");
  });

  it("markeert te categoriseren met een waarschuwingslabel in de tabel", async () => {
    renderPage({ entry: "/transacties", pages: [{ items: [open], total: 1, limit: 50, offset: 0, sum_amount: open.amount }] });
    const row = (await screen.findByText("Dierentuin")).closest("tr") as HTMLElement;
    expect(row.querySelector(".bt-badge--warning")).toHaveTextContent("Te categoriseren");
  });

  it("noemt een interne overboeking zonder categorie geen to-do", async () => {
    const transfer = tx({ id: 2, counterparty_name: "Spaarrekening", category_id: null, category_name: null, is_internal_transfer: true });
    renderPage({ entry: "/transacties", pages: [{ items: [transfer], total: 1, limit: 50, offset: 0, sum_amount: transfer.amount }] });
    const row = (await screen.findByText("Spaarrekening")).closest("tr") as HTMLElement;
    expect(row.querySelector(".bt-badge--warning")).toBeNull();
    expect(row).toHaveTextContent("Intern");
  });
});

describe("TransactionsPage - views", () => {
  it("keeps the tab set the same shape whether or not AI has anything waiting", async () => {
    renderPage({
      entry: "/transacties",
      ai: { configured: true, pending_count: 0, uncategorised_count: 0 } as unknown as AiStatus,
    });
    // A tab that appears and disappears cannot be learned, so it is present at 0.
    expect(await screen.findByRole("tab", { name: /Met AI-voorstel/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Alles/ })).toHaveAttribute("aria-selected", "true");
  });

  it("hides the AI tab entirely when the feature is not configured", async () => {
    renderPage({ entry: "/transacties" });
    await screen.findByRole("tab", { name: /Alles/ });
    expect(screen.queryByRole("tab", { name: /Met AI-voorstel/ })).not.toBeInTheDocument();
  });

  it("lands on the uncategorised tab when the dashboard links here with ?inbox=1", async () => {
    renderPage();
    expect(await screen.findByRole("tab", { name: /Te categoriseren/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});

describe("TransactionsPage - the list itself", () => {
  const PAGE: TransactionPage = {
    items: [tx({ id: 1 }), tx({ id: 2, counterparty_name: "Jumbo", category_id: null, category_name: null })],
    total: 2,
    limit: 50,
    offset: 0,
    sum_amount: "-73.00",
  };

  it("shows the category as a chip rather than a per-row dropdown", async () => {
    renderPage({ entry: "/transacties", pages: [PAGE], viewport: "wide" });
    await screen.findByText("Albert Heijn 1234");
    const table = within(screen.getByRole("table"));

    expect(table.getByText("Boodschappen")).toBeInTheDocument();
    expect(table.getByText("Te categoriseren")).toBeInTheDocument();
    // The old page put a listbox in every row; the rebuilt one does not -
    // categorising happens in the grouped inbox, the selection bar or the sheet.
    expect(table.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("drops the account column between bp-md and bp-lg but keeps the category", async () => {
    renderPage({ entry: "/transacties", pages: [PAGE], viewport: "desktop" });
    await screen.findByText("Albert Heijn 1234");
    // A deliberate narrowing of the design system's "drop both": this app's nav is
    // a top bar rather than a 248px side nav, so the table has the width for the
    // one column the whole page is about.
    expect(screen.queryByRole("columnheader", { name: /Rekening/ })).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Categorie/ })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Bedrag/ })).toBeInTheDocument();
  });

  it("folds every filter but the search box away on a phone, with the active count kept visible", async () => {
    renderPage({ entry: "/transacties", pages: [PAGE], viewport: "mobile" });
    await screen.findByPlaceholderText("Omschrijving, tegenpartij, bedrag");

    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    const trigger = screen.getByRole("button", { name: /Meer filters/ });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(trigger);
    expect(await screen.findByRole("button", { name: /Meer filters/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getAllByRole("combobox").length).toBeGreaterThan(0);
  });

  it("asks the server for a different ordering when a sortable header is clicked", async () => {
    renderPage({ entry: "/transacties", pages: [PAGE], viewport: "wide" });
    await screen.findByText("Albert Heijn 1234");

    fireEvent.click(screen.getByRole("button", { name: /Datum/ }));

    await waitFor(() =>
      expect(mockedApi().get).toHaveBeenCalledWith(
        "/api/transactions",
        expect.objectContaining({ sort: "date_asc" }),
      ),
    );
  });

  it("groups rows under day headings on mobile instead of showing a table", async () => {
    const twoDays: TransactionPage = {
      items: [tx({ id: 1 }), tx({ id: 2, booking_date: "2026-09-13", counterparty_name: "Jumbo" })],
      total: 2,
      limit: 50,
      offset: 0,
      sum_amount: "-73.00",
    };
    renderPage({ entry: "/transacties", pages: [twoDays], viewport: "mobile" });

    expect(await screen.findByText("14 sep")).toBeInTheDocument();
    expect(screen.getByText("13 sep")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("loads the next page onto the end of the list instead of replacing it", async () => {
    const first: TransactionPage = { items: [tx({ id: 1 })], total: 2, limit: 50, offset: 0, sum_amount: "0" };
    const second: TransactionPage = {
      items: [tx({ id: 2, counterparty_name: "Jumbo" })],
      total: 2,
      limit: 50,
      offset: 1,
      sum_amount: "0",
    };
    renderPage({ entry: "/transacties", pages: [first, second], viewport: "wide" });

    await screen.findByText("Albert Heijn 1234");
    fireEvent.click(screen.getByRole("button", { name: /Meer laden/ }));

    // Both are on screen: pages accumulate, so a day is never cut in half by a page
    // boundary the way the old offset pager did it.
    expect(await screen.findByText("Jumbo")).toBeInTheDocument();
    expect(screen.getByText("Albert Heijn 1234")).toBeInTheDocument();
  });

  it("names the filters that are excluding everything in the empty state", async () => {
    renderPage({ entry: "/transacties", pages: [EMPTY_PAGE], viewport: "wide" });
    await screen.findByRole("tab", { name: /Alles/ });

    fireEvent.change(screen.getByPlaceholderText("Omschrijving, tegenpartij, bedrag"), {
      target: { value: "kruidvat" },
    });

    expect(await screen.findByText("Geen transacties gevonden")).toBeInTheDocument();
    expect(screen.getByText(/zoekterm "kruidvat"/)).toBeInTheDocument();
  });

  it("invites an import when there is nothing to show and no filter to blame", async () => {
    renderPage({ entry: "/transacties", pages: [EMPTY_PAGE], viewport: "wide" });
    expect(await screen.findByText("Nog geen transacties")).toBeInTheDocument();
  });
});

describe("TransactionsPage - selection", () => {
  const PAGE: TransactionPage = {
    items: [tx({ id: 1 }), tx({ id: 2, counterparty_name: "Jumbo" })],
    total: 2,
    limit: 50,
    offset: 0,
    sum_amount: "-73.00",
  };

  it("categorises the whole selection in one call", async () => {
    renderPage({ entry: "/transacties", pages: [PAGE], viewport: "wide" });
    await screen.findByText("Albert Heijn 1234");

    fireEvent.click(screen.getByRole("checkbox", { name: "Albert Heijn 1234 selecteren" }));
    const bar = await screen.findByRole("toolbar", { name: /1 geselecteerde/ });

    fireEvent.click(within(bar).getByRole("combobox"));
    fireEvent.click(await screen.findByRole("option", { name: "Rekeningen" }));

    await waitFor(() =>
      expect(mockedApi().post).toHaveBeenCalledWith("/api/transactions/bulk-categorise", {
        transaction_ids: [1],
        category_id: 2,
        suggest_rule: false,
      }),
    );
  });

  it("selects and clears every loaded row from the header checkbox", async () => {
    renderPage({ entry: "/transacties", pages: [PAGE], viewport: "wide" });
    await screen.findByText("Albert Heijn 1234");

    const all = screen.getByRole("checkbox", { name: "Alle geladen transacties selecteren" });
    fireEvent.click(all);
    expect(await screen.findByRole("toolbar", { name: /2 geselecteerde/ })).toBeInTheDocument();

    fireEvent.click(all);
    await waitFor(() => expect(screen.queryByRole("toolbar")).not.toBeInTheDocument());
  });
});

// Gemeten op 390px (M2, docs/visie.md): één groep per scherm, een dropdown die op iOS
// het toetsenbord opent over 21 categorieën, en een Toepassen-knop van 28px. Op mobiel
// wordt categoriseren daarom één tik op een grote knop.
const MOBILE_CATEGORIES: Category[] = [
  { id: 1, name: "Boodschappen", kind: "expense", transaction_count: 120, effective_color: "#a00" },
  { id: 2, name: "Rekeningen", kind: "expense", transaction_count: 40, effective_color: "#00a" },
  { id: 3, name: "Salaris", kind: "income", transaction_count: 500, effective_color: "#0a0" },
  { id: 4, name: "Uit eten", kind: "expense", transaction_count: 60, effective_color: "#aa0" },
  { id: 5, name: "Sparen", kind: "savings", transaction_count: 30, effective_color: "#0aa" },
  { id: 6, name: "Kleding", kind: "expense", transaction_count: 10, effective_color: "#a0a" },
  { id: 7, name: "Cadeaus", kind: "expense", transaction_count: 5, effective_color: "#555" },
] as unknown as Category[];

function groupRow(label: string) {
  return screen.getByText(label).closest("[data-group-row]") as HTMLElement;
}

/** The quick choices of a group, without its Bekijken and Andere… buttons. */
function quickChoices(label: string) {
  return within(groupRow(label))
    .getAllByRole("button")
    .map((b) => b.textContent)
    .filter((text) => text !== "Bekijken" && text !== "Andere…");
}

describe("TransactionsPage - grouped inbox op mobiel", () => {
  it("past het voorstel toe met één tik", async () => {
    renderPage({ viewport: "mobile", categories: MOBILE_CATEGORIES });
    await screen.findByText("Zorgplus Zorgverzekeraar");
    fireEvent.click(within(groupRow("Zorgplus Zorgverzekeraar")).getByRole("button", { name: "Rekeningen" }));
    await waitFor(() =>
      expect(mockedApi().post).toHaveBeenCalledWith("/api/transactions/bulk-categorise", {
        transaction_ids: [101, 102, 103],
        category_id: 2,
        suggest_rule: false,
      }),
    );
  });

  it("biedt de meestgebruikte categorieën in dezelfde richting, zonder het voorstel dubbel", async () => {
    renderPage({ viewport: "mobile", categories: MOBILE_CATEGORIES });
    await screen.findByText("Zorgplus Zorgverzekeraar");
    // Afschrijving met voorstel "Rekeningen": dat plus de drie meestgebruikte uitgaven-
    // of spaarcategorieën. Salaris (inkomsten) hoort er bij een afschrijving niet bij.
    const withSuggestion = quickChoices("Zorgplus Zorgverzekeraar");
    expect(withSuggestion.slice(0, 4)).toEqual(["Rekeningen", "Boodschappen", "Uit eten", "Sparen"]);
    expect(withSuggestion).not.toContain("Salaris");
    // Zonder voorstel: vier snelkeuzes.
    const without = quickChoices("Bouwmarkt Totaal");
    expect(without.slice(0, 4)).toEqual(["Boodschappen", "Uit eten", "Rekeningen", "Sparen"]);
  });

  it("biedt bij een bijschrijving inkomstencategorieën", async () => {
    const refund = { ...GROUPS[1], key: "refund", label: "Terugbetaling", total_amount: "45.00" };
    renderPage({ viewport: "mobile", categories: MOBILE_CATEGORIES, groups: [refund] });
    await screen.findByText("Terugbetaling");
    const labels = quickChoices("Terugbetaling");
    expect(labels.slice(0, 2)).toEqual(["Salaris", "Sparen"]);
    expect(labels).not.toContain("Boodschappen");
  });

  it("past een snelkeuze direct toe", async () => {
    renderPage({ viewport: "mobile", categories: MOBILE_CATEGORIES });
    await screen.findByText("Bouwmarkt Totaal");
    fireEvent.click(within(groupRow("Bouwmarkt Totaal")).getByRole("button", { name: "Uit eten" }));
    await waitFor(() =>
      expect(mockedApi().post).toHaveBeenCalledWith("/api/transactions/bulk-categorise", {
        transaction_ids: [201],
        category_id: 4,
        suggest_rule: false,
      }),
    );
  });

  it("zet snelkeuzes, Andere… en Bekijken samen in één rij", async () => {
    // Regressie op hoogte: de snelkeuzes stonden in een 2x2-raster met Andere…/Bekijken
    // op een eigen regel; één groep was 201 px hoog, twee per scherm.
    renderPage({ viewport: "mobile", categories: MOBILE_CATEGORIES });
    await screen.findByText("Bouwmarkt Totaal");
    const row = within(groupRow("Bouwmarkt Totaal"));
    const strip = row.getByRole("button", { name: "Uit eten" }).parentElement!;
    expect(row.getByRole("button", { name: "Andere…" }).parentElement).toBe(strip);
    expect(strip).toHaveClass("overflow-x-auto");
    expect(row.getByRole("button", { name: "Bekijken" })).toBeInTheDocument();
  });

  it("toont de keuzelijst pas na 'Andere…', zodat er geen toetsenbord opent", async () => {
    renderPage({ viewport: "mobile", categories: MOBILE_CATEGORIES });
    await screen.findByText("Bouwmarkt Totaal");
    const row = groupRow("Bouwmarkt Totaal");
    expect(within(row).queryByLabelText("Categorie voor Bouwmarkt Totaal")).toBeNull();
    fireEvent.click(within(row).getByRole("button", { name: "Andere…" }));
    expect(within(row).getByLabelText("Categorie voor Bouwmarkt Totaal")).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Toepassen" })).toBeDisabled();
  });
});

describe("TransactionsPage - grouped inbox", () => {
  it("shows the grouped view by default on the uncategorised tab, sorted by impact", async () => {
    renderPage();
    expect(await screen.findByText("Zorgplus Zorgverzekeraar")).toBeInTheDocument();
    const rows = screen.getAllByText(/\d+×/).map((el) => el.textContent);
    expect(rows).toEqual(["17×", "1×"]);
  });

  it("applies the suggested category to the whole group with one click", async () => {
    // Same quick choices as on a phone: the laptop row had a full-width dropdown and
    // a Toepassen on a line of its own (125 px a group), because `w-44` on the
    // Combobox lost to `.bt-combo { width: 100% }`.
    renderPage();
    await screen.findByText("Zorgplus Zorgverzekeraar");
    fireEvent.click(within(groupRow("Zorgplus Zorgverzekeraar")).getByRole("button", { name: "Rekeningen" }));

    await waitFor(() =>
      expect(mockedApi().post).toHaveBeenCalledWith("/api/transactions/bulk-categorise", {
        transaction_ids: [101, 102, 103],
        category_id: 2,
        suggest_rule: false,
      }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      'Categorie gewijzigd naar "Rekeningen" voor 17 transactie(s).',
    );
  });

  it("disables Toepassen under Andere… until a category is chosen", async () => {
    renderPage();
    await screen.findByText("Bouwmarkt Totaal");
    const row = groupRow("Bouwmarkt Totaal");
    fireEvent.click(within(row).getByRole("button", { name: "Andere…" }));
    expect(within(row).getByRole("button", { name: "Toepassen" })).toBeDisabled();
  });

  it("keeps AI-suggesties genereren a secondary action", async () => {
    // Opt-in, and not the page's one main action: that is categorising.
    renderPage({ ai: { configured: true, pending_count: 0, uncategorised_count: 3, model: "m", generations_last_30_days: 0 } as unknown as AiStatus });
    const button = await screen.findByRole("button", { name: "AI-suggesties genereren" });
    expect(button).toHaveClass("bt-btn--secondary");
  });

  it("switches to Lijst and filters to the merchant when 'Bekijken' is clicked", async () => {
    renderPage();
    await screen.findByText("Zorgplus Zorgverzekeraar");
    fireEvent.click(within(groupRow("Zorgplus Zorgverzekeraar")).getByRole("button", { name: "Bekijken" }));

    await waitFor(() =>
      expect(screen.getByPlaceholderText("Omschrijving, tegenpartij, bedrag")).toHaveValue(
        "Zorgplus Zorgverzekeraar",
      ),
    );
    expect(screen.queryByText("Zorgplus Zorgverzekeraar")).not.toBeInTheDocument(); // group row gone
    expect(screen.getByRole("tab", { name: "Lijst" })).toHaveAttribute("aria-selected", "true");
  });

  it("shows an empty state instead of a group list when the inbox is empty", async () => {
    renderPage({ groups: [] });
    expect(await screen.findByText("Niets te categoriseren")).toBeInTheDocument();
  });
});
