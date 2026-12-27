import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RulesPage from "./Rules";
import { ConfirmProvider } from "../components/Confirm";
import { ToastProvider } from "../components/Toast";
import { api } from "../lib/api";
import type {
  Category,
  Rule,
  RuleStats,
  RuleTestResult,
  Suggestion,
  SuggestionAcceptResult,
} from "../lib/types";

vi.mock("../lib/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const RULE: Rule = {
  id: 1,
  name: "ALDI -> Boodschappen",
  category_id: 1,
  category_name: "Boodschappen",
  match_field: "description",
  match_type: "startswith",
  pattern: "aldi",
  direction: "both",
  account_id: null,
  amount_min: null,
  amount_max: null,
  priority: 100,
  is_active: true,
  origin: "manual",
  times_applied: 4,
};

const SUGGESTION: Suggestion = {
  id: 9,
  match_field: "description",
  match_type: "startswith",
  pattern: "echt",
  category_id: 2,
  category_name: "Snacks",
  occurrences: 6,
  purity: 0.83,
  reason: "5 van 6 transacties die aan dit patroon voldoen staan op deze categorie",
  status: "pending",
  created_at: "2026-09-22T00:00:00Z",
};

const CATEGORIES: Category[] = [
  { id: 1, name: "Boodschappen", kind: "expense", color: "#000", effective_color: "#000", is_archived: false },
  { id: 2, name: "Snacks", kind: "expense", color: "#111", effective_color: "#111", is_archived: false },
] as unknown as Category[];

const PREVIEW: RuleTestResult = {
  matches: 6,
  would_recategorise: 1,
  would_fill: 2,
  conflicting_rules: [],
  sample: [
    {
      id: 101,
      account_id: 1,
      booking_date: "2026-09-01",
      value_date: null,
      amount: "-12.50",
      currency: "EUR",
      counterparty_iban: null,
      counterparty_name: "Echt Kiosk",
      description: "ECHT 100 KIOSK",
      payment_method: "Betaalautomaat",
      payment_kind: null,
      mandate_id: null,
      creditor_id: null,
      reference: null,
      statement_number: null,
      category_id: null,
      category_name: null,
      category_source: "none",
      applied_rule_id: null,
      is_internal_transfer: false,
      notes: null,
    },
  ] as unknown as RuleTestResult["sample"],
};

const ACCEPT_RESULT: SuggestionAcceptResult = {
  rule: { ...RULE, id: 2, name: "echt -> Snacks", pattern: "echt" },
  updated: 2,
  previous: [
    { transaction_id: 101, category_id: null },
    { transaction_id: 102, category_id: 1 },
  ],
};

function mockedApi() {
  return api as unknown as {
    get: ReturnType<typeof vi.fn>;
    post: ReturnType<typeof vi.fn>;
    patch: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
}

function renderPage(overrides?: {
  rules?: Rule[];
  pending?: Suggestion[];
  rejected?: Suggestion[];
  stats?: RuleStats;
}) {
  const rules = overrides?.rules ?? [RULE];
  const pending = overrides?.pending ?? [SUGGESTION];
  const rejected = overrides?.rejected ?? [];
  const stats: RuleStats = overrides?.stats ?? {
    active_rules: rules.length,
    rule_categorised: 4,
    categorised_total: 10,
    pending_suggestions: pending.length,
    overlapping_rule_ids: [],
  };
  const mocked = mockedApi();
  mocked.get.mockImplementation((path: string, params?: { status?: string }) => {
    if (path === "/api/rules") return Promise.resolve(rules);
    if (path === "/api/rules/stats") return Promise.resolve(stats);
    if (path === "/api/rules/suggestions") {
      const byStatus = { pending, rejected };
      return Promise.resolve(byStatus[(params?.status as keyof typeof byStatus) ?? "pending"]);
    }
    if (path === "/api/categories") return Promise.resolve(CATEGORIES);
    throw new Error(`unexpected GET ${path}`);
  });
  mocked.post.mockImplementation((path: string) => {
    if (path === "/api/rules/preview") return Promise.resolve(PREVIEW);
    if (path === `/api/rules/suggestions/${SUGGESTION.id}/accept`) return Promise.resolve(ACCEPT_RESULT);
    if (/\/api\/rules\/suggestions\/\d+\/reject$/.test(path)) return Promise.resolve({});
    if (/\/api\/rules\/suggestions\/\d+\/reconsider$/.test(path)) return Promise.resolve({});
    if (path === "/api/transactions/bulk-restore") return Promise.resolve({});
    throw new Error(`unexpected POST ${path}`);
  });

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ToastProvider>
          <ConfirmProvider>
            <RulesPage />
          </ConfirmProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, client };
}

beforeEach(() => {
  mockedApi().get.mockReset();
  mockedApi().post.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("RulesPage", () => {
  it("does not accept a suggestion directly - 'Bekijken' opens a preview instead", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Bekijken" }));

    expect(await screen.findByRole("dialog", { name: "Voorstel bekijken" })).toBeInTheDocument();
    expect(mockedApi().post).not.toHaveBeenCalledWith(
      `/api/rules/suggestions/${SUGGESTION.id}/accept`,
      expect.anything(),
    );
  });

  it("shows the real match count, and that categorised transactions keep theirs", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Bekijken" }));

    const dialog = await screen.findByRole("dialog", { name: "Voorstel bekijken" });
    // The figures live in tiles now, but the rule is the same: what accepting would
    // actually do, before you accept it.
    const matches = (await within(dialog).findByText("Past op")).closest(".bt-stat")!;
    expect(matches).toHaveTextContent("6");
    // Regression: this tile said "Overschreven", in the warning colour, but accepting
    // only fills transactions without a category (only_uncategorised=True) - the ones
    // counted here keep what they have.
    expect(within(dialog).queryByText("Overschreven")).toBeNull();
    const kept = within(dialog).getByText("Blijft staan").closest(".bt-stat")!;
    expect(kept).toHaveTextContent("1");
    expect(kept).toHaveTextContent("hebben al een categorie, die houden ze");
    expect(kept.querySelector(".text-warning")).toBeNull();
  });

  it("accepting from the dialog creates the rule and offers an undo toast", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Bekijken" }));
    const dialog = await screen.findByRole("dialog", { name: "Voorstel bekijken" });
    await within(dialog).findByText("Past op");

    fireEvent.click(within(dialog).getByRole("button", { name: "Regel aanmaken en toepassen" }));

    await waitFor(() =>
      expect(mockedApi().post).toHaveBeenCalledWith(`/api/rules/suggestions/${SUGGESTION.id}/accept`, {}),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    const toast = await screen.findByRole("status");
    expect(toast).toHaveTextContent("Regel aangemaakt, 2 transactie(s) gecategoriseerd.");

    fireEvent.click(within(toast).getByRole("button", { name: "Ongedaan maken" }));
    await waitFor(() =>
      expect(mockedApi().post).toHaveBeenCalledWith("/api/transactions/bulk-restore", {
        items: ACCEPT_RESULT.previous,
      }),
    );
  });

  it("refreshes the nav count after rejecting a suggestion", async () => {
    // Regression: the count next to Regels comes from the dashboard query, and
    // rejecting only refreshed ["suggestions"] - the count stayed until a reload.
    const { client } = renderPage();
    client.setQueryData(["dashboard"], { pending_rule_suggestions: 1 });
    fireEvent.click(await screen.findByRole("button", { name: "Afwijzen" }));
    await waitFor(() => expect(client.getQueryState(["dashboard"])?.isInvalidated).toBe(true));
  });

  it("rejecting a suggestion does not open a dialog and confirms with a toast", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Afwijzen" }));

    await waitFor(() =>
      expect(mockedApi().post).toHaveBeenCalledWith(`/api/rules/suggestions/${SUGGESTION.id}/reject`),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Voorstel afgewezen.");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("explains the new threshold when there are no suggestions", async () => {
    renderPage({ pending: [] });
    expect(await screen.findByText("Geen openstaande voorstellen")).toBeInTheDocument();
    expect(screen.getByText(/aantoonbaar kloppen/)).toBeInTheDocument();
  });

  it("switches to the rejected view and can reconsider a suggestion back to pending", async () => {
    const rejectedSuggestion: Suggestion = { ...SUGGESTION, id: 99, status: "rejected" };
    renderPage({ pending: [SUGGESTION], rejected: [rejectedSuggestion] });

    expect(await screen.findByRole("tab", { name: /Openstaand/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Afgewezen/ }));

    expect(await screen.findByRole("button", { name: "Heroverwegen" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Bekijken" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Heroverwegen" }));
    await waitFor(() =>
      expect(mockedApi().post).toHaveBeenCalledWith(`/api/rules/suggestions/${rejectedSuggestion.id}/reconsider`),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Voorstel staat weer open.");
  });

  it("warns about an overlapping existing rule before accepting", async () => {
    const overlapping: Rule = { ...RULE, id: 7, name: "echt -> Snacks" };
    const previewWithConflict = { ...PREVIEW, conflicting_rules: [overlapping] };
    renderPage();
    mockedApi().post.mockImplementation((path: string) => {
      if (path === "/api/rules/preview") return Promise.resolve(previewWithConflict);
      if (path === `/api/rules/suggestions/${SUGGESTION.id}/accept`) return Promise.resolve(ACCEPT_RESULT);
      throw new Error(`unexpected POST ${path}`);
    });

    fireEvent.click(await screen.findByRole("button", { name: "Bekijken" }));
    const dialog = await screen.findByRole("dialog", { name: "Voorstel bekijken" });
    const banner = (await within(dialog).findByText(/"echt -> Snacks"/)).closest(
      ".bt-banner",
    ) as HTMLElement;
    expect(banner).toHaveClass("bt-banner--warning");

    fireEvent.click(within(dialog).getByRole("button", { name: "Regel aanmaken en toepassen" }));
    expect(await screen.findByRole("dialog", { name: "Bevestigen" })).toHaveTextContent(
      /overlapt met een bestaande regel/,
    );
  });

  it("shows the status bar and flags a rule the stats endpoint marked as overlapping", async () => {
    const stats: RuleStats = {
      active_rules: 1,
      rule_categorised: 7,
      categorised_total: 10,
      pending_suggestions: 1,
      overlapping_rule_ids: [RULE.id],
    };
    renderPage({ stats });

    expect(await screen.findByText("70%")).toBeInTheDocument(); // 7 / 10
    expect(screen.getByText("automatisch gecategoriseerd")).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.textContent === "1 actieve regels")).toBeInTheDocument();
    expect(screen.getByText(/met mogelijke overlap/)).toBeInTheDocument();
    expect(screen.getByText("Overlapt")).toBeInTheDocument();
  });

  it("hides the overlap stat and badge when nothing overlaps", async () => {
    renderPage();
    await screen.findByText("automatisch gecategoriseerd");
    expect(screen.queryByText(/met mogelijke overlap/)).not.toBeInTheDocument();
    expect(screen.queryByText("Overlapt")).not.toBeInTheDocument();
  });

  it("filters the rules list by name or pattern", async () => {
    const other: Rule = { ...RULE, id: 3, name: "Belbedrijf -> Rekeningen", pattern: "belbedrijf" };
    renderPage({ rules: [RULE, other] });

    expect(await screen.findByText("ALDI -> Boodschappen")).toBeInTheDocument();
    expect(screen.getByText("Belbedrijf -> Rekeningen")).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Zoek op naam of patroon"), {
      target: { value: "belbedrijf" },
    });

    expect(screen.queryByText("ALDI -> Boodschappen")).not.toBeInTheDocument();
    expect(screen.getByText("Belbedrijf -> Rekeningen")).toBeInTheDocument();
  });

  // Regressie: `w-44` stond op de Combobox zelf en verloor daar van het ongelaagde
  // `.bt-combo { width: 100% }` - 984 px breed op 1280 in plaats van 176. jsdom rekent
  // de cascade niet uit, dus dit legt vast waar de breedte staat.
  it("zet de breedte van de categoriefilters op een wrapper, niet op de Combobox", async () => {
    const { container } = renderPage();
    expect(await screen.findByText("ALDI -> Boodschappen")).toBeInTheDocument();

    for (const label of ["Filter voorstellen op categorie", "Filter regels op categorie"]) {
      const combo = screen.getByLabelText(label).closest(".bt-combo")!;
      expect(combo.className).not.toMatch(/(^|\s)(\w+:)?w-/);
      expect(combo.parentElement!.className).toMatch(/\bsm:w-44\b/);
    }
    expect(container.querySelectorAll(".bt-combo").length).toBeGreaterThanOrEqual(2);
  });
});

describe("wat de herbouw vastlegt", () => {
  it("dimt een uitgezette regel niet met opacity", async () => {
    // Het design system: "never opacity on a whole subtree, which drags amounts below
    // the contrast floor". Een "Uit"-badge draagt die staat nu in woorden.
    renderPage({
      rules: [{ ...RULE, id: 9, name: "Uitgezet", is_active: false }],
    });
    const row = (await screen.findByText("Uitgezet")).closest("tr")!;
    for (const el of [row, ...row.querySelectorAll("*")]) {
      expect(String((el as HTMLElement).className)).not.toMatch(/opacity-\d/);
    }
    expect(within(row).getByText("Uit")).toBeInTheDocument();
  });

  it("zet een patroon in de mono-letter, niet in een badge", async () => {
    // Een patroon vergelijk je teken voor teken met wat je bank schrijft; dat is waar
    // het systeem de mono-face voor reserveert. Een badge draagt een staat.
    renderPage();
    const pattern = await screen.findByTitle(RULE.pattern);
    expect(pattern.className).toContain("mono");
    expect(pattern.className).not.toContain("bt-badge");
  });

  it("scheidt openstaand en afgewezen met tabs die hun aantal tonen", async () => {
    const { container } = renderPage();
    await screen.findByText("Voorstellen");
    const tabs = [...container.querySelectorAll('[role="tab"]')].map((t) => t.textContent);
    expect(tabs[0]).toMatch(/^Openstaand/);
    expect(tabs[1]).toMatch(/^Afgewezen/);
  });
});

describe("op een telefoon", () => {
  // Regressie: onder bp-md bleven beide tabellen staan; de kolommen Regel en Voorwaarde
  // klapten dicht ("Re Vo") en de knoppen vielen rechts buiten beeld. Het design system:
  // onder bp-md wordt een tabel een lijst met rijen.
  beforeEach(() => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("max-width: 767px"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
  });

  it("toont voorstellen en regels als rijen, met hun knoppen", async () => {
    const { container } = renderPage();
    expect(await screen.findByText("ALDI -> Boodschappen")).toBeInTheDocument();
    expect(container.querySelector("table")).toBeNull();
    // De voorwaarde, niet alleen de naam.
    expect(screen.getAllByText("aldi").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Bekijken" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Uitzetten" })).toBeInTheDocument();
    expect(screen.getByText(/× toegepast|Nooit/)).toBeInTheDocument();
  });

  it("zet de knoppen altijd op een eigen regel onder de labels", async () => {
    // Regressie: labels en knoppen deelden één regel met flex-wrap, dus de knoppen
    // stonden bij de ene regel ernaast en bij de volgende eronder, afhankelijk van
    // hoe lang de categorienaam was (gemeten op 390: 4 van de 23 regels ernaast).
    renderPage();
    const toggle = await screen.findByRole("button", { name: "Uitzetten" });
    const actionsRow = toggle.closest("span")!.parentElement!;
    expect(actionsRow.textContent).not.toMatch(/toegepast|Nooit/);
  });

  it("zet de filters van Regels in de sectie, niet naast de titel", async () => {
    // Regressie: als actie naast de titel waren de filters 353 px breed en krompen ze
    // niet; de titel "Regels" werd 0 px breed en de pagina scrolde op 320 zijwaarts.
    renderPage();
    const filter = await screen.findByRole("combobox", { name: "Filter regels op categorie" });
    expect(filter.closest(".bt-section__actions")).toBeNull();
    expect(filter.closest(".bt-section__body")).not.toBeNull();
  });
});
