import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AccountsPage from "./Accounts";
import { api } from "../lib/api";
import type { Account } from "../lib/types";

vi.mock("../lib/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  withQuery: (path: string) => path,
}));

function account(overrides: Partial<Account> = {}): Account {
  return {
    id: 1,
    iban: "NL10ASNB0000000303",
    bank: "ASN",
    name: "ASN Betaal",
    currency: "EUR",
    is_active: true,
    include_in_budget: true,
    is_savings: false,
    sort_order: 0,
    transaction_count: 419,
    first_seen: "2026-03-23",
    last_seen: "2026-09-14",
    opening_balance: null,
    current_balance: "84.30",
    balance_is_derived: false,
    balance_as_of: "2026-09-14",
    ...overrides,
  } as Account;
}

/** jsdom matches no media query; the mobile tests say so themselves. */
function setViewport(kind: "mobile" | "desktop") {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes("max-width: 767px") ? kind === "mobile" : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

function mockApi(rows: Account[]) {
  vi.mocked(api.get).mockImplementation(async () => rows as never);
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AccountsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  setViewport("desktop");
  vi.mocked(api.get).mockReset();
  vi.mocked(api.patch).mockReset().mockResolvedValue({} as never);
});

describe("de lijst", () => {
  it("groepeert per bank", async () => {
    mockApi([
      account({ id: 1, bank: "ASN", name: "ASN Betaal" }),
      account({ id: 2, bank: "KNAB", name: "KNAB Betaal", iban: "NL32KNAB0000000202" }),
    ]);
    const { container } = renderPage();
    await screen.findByText("ASN Betaal");
    const headings = [...container.querySelectorAll("h2")].map((h) => h.textContent);
    expect(headings).toEqual(["ASN", "KNAB"]);
  });

  it("toont een saldo zonder teken, want een saldo is een stand", async () => {
    // Het design system: "Don't show a sign on the balance. Use negative tone for a
    // debt instead."
    mockApi([account({ current_balance: "-120.00" })]);
    const { container } = renderPage();
    await screen.findByText("ASN Betaal");
    const amount = container.querySelector(".bt-amount")!;
    expect(amount.querySelector(".bt-amount__sign")).toBeNull();
    expect(amount.className).toContain("bt-amount--negative");
  });

  it("zet een IBAN in de mono-letter", async () => {
    mockApi([account()]);
    renderPage();
    expect((await screen.findByText("NL10ASNB0000000303")).className).toContain("mono");
  });
});

describe("een rekening bewerken", () => {
  it("houdt de twee instellingen in de rij en de tekstvelden in de sheet", async () => {
    // Een schakelaar is voor "a setting that takes effect the moment it is flipped",
    // en het systeem waarschuwt juist tegen een switch in een sheet met een footer -
    // die twee zijn het dan oneens over wanneer de wijziging plaatsvond. Wat niet in
    // een tabelcel hoorde was een naamveld, een bedragveld en hun uitleg.
    mockApi([account()]);
    const { container } = renderPage();
    const row = (await screen.findByText("ASN Betaal")).closest("tr")!;
    expect(within(row).getAllByRole("switch")).toHaveLength(2);
    expect(container.querySelectorAll('tbody input[type="text"]')).toHaveLength(0);

    fireEvent.click(screen.getByText("ASN Betaal"));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByLabelText("Naam")).toHaveValue("ASN Betaal");
    expect(within(sheet).queryAllByRole("switch")).toHaveLength(0);
  });

  it("slaat een schakelaar meteen op, zonder de rij te openen", async () => {
    mockApi([account({ is_savings: false })]);
    renderPage();
    const row = (await screen.findByText("ASN Betaal")).closest("tr")!;
    fireEvent.click(
      within(row).getByRole("switch", { name: /is een spaarrekening/ }),
    );
    await waitFor(() => expect(api.patch).toHaveBeenCalled());
    expect(vi.mocked(api.patch).mock.calls[0][1]).toMatchObject({ is_savings: true });
    // En de sheet ging niet open: een schakelaar is geen rijklik.
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("slaat een naam op bij blur, zonder opslaanknop", async () => {
    mockApi([account()]);
    renderPage();
    fireEvent.click(await screen.findByText("ASN Betaal"));
    const input = within(await screen.findByRole("dialog")).getByLabelText("Naam");
    fireEvent.change(input, { target: { value: "Betaalrekening" } });
    fireEvent.blur(input);
    await waitFor(() => expect(api.patch).toHaveBeenCalled());
    expect(vi.mocked(api.patch).mock.calls[0][1]).toMatchObject({ name: "Betaalrekening" });
  });

  it("biedt een beginstand alleen aan waar de bank er geen meestuurt", async () => {
    // Bij ASN zou hij genegeerd worden, dus hij wordt niet aangeboden.
    mockApi([account({ balance_is_derived: false, current_balance: "84.30" })]);
    const { unmount } = renderPage();
    fireEvent.click(await screen.findByText("ASN Betaal"));
    let sheet = await screen.findByRole("dialog");
    expect(within(sheet).queryByLabelText("Beginstand")).toBeNull();
    expect(within(sheet).getByText(/stuurt zelf een saldo mee/)).toBeInTheDocument();
    unmount();
    // The closed sheet's fly-out copy (same title) goes once its animation is over.
    await waitFor(() => expect(document.querySelector(".bt-sheet-layer--leaving")).toBeNull());

    mockApi([account({ bank: "KNAB", balance_is_derived: true, opening_balance: "500.00" })]);
    renderPage();
    fireEvent.click(await screen.findByText("ASN Betaal"));
    sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByLabelText("Beginstand")).toHaveValue("500.00");
  });

  it("rolt een onleesbare beginstand terug in plaats van hem op te slaan", async () => {
    mockApi([account({ balance_is_derived: true, opening_balance: "500.00" })]);
    renderPage();
    fireEvent.click(await screen.findByText("ASN Betaal"));
    const input = within(await screen.findByRole("dialog")).getByLabelText("Beginstand");
    fireEvent.change(input, { target: { value: "vijfhonderd" } });
    fireEvent.blur(input);
    await waitFor(() => expect(input).toHaveValue("500.00"));
    expect(api.patch).not.toHaveBeenCalled();
  });
});

// M6 (docs/visie.md): onder `bp-md` scrolde de rekeningtabel zijwaarts, terwijl het
// design system daar `AccountCard` voorschrijft. De twee schakelaars blijven meteen
// bedienbaar, onder de kaart, om dezelfde reden als in de tabelrij.
describe("op een telefoon", () => {
  it("toont kaarten in plaats van een tabel", async () => {
    setViewport("mobile");
    mockApi([account()]);
    const { container } = renderPage();
    const card = await screen.findByRole("button", { name: /ASN Betaal/ });
    expect(card.className).toContain("bt-account");
    expect(container.querySelector("table")).toBeNull();
  });

  it("zet de twee schakelaars onder elke kaart en slaat ze meteen op", async () => {
    setViewport("mobile");
    mockApi([account({ is_savings: false })]);
    renderPage();
    await screen.findByRole("button", { name: /ASN Betaal/ });
    expect(screen.getAllByRole("switch")).toHaveLength(2);
    fireEvent.click(screen.getByRole("switch", { name: /is een spaarrekening/ }));
    await waitFor(() => expect(api.patch).toHaveBeenCalled());
    expect(vi.mocked(api.patch).mock.calls[0][1]).toMatchObject({ is_savings: true });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opent het bewerkscherm met een tik op de kaart", async () => {
    setViewport("mobile");
    mockApi([account()]);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /ASN Betaal/ }));
    expect(within(await screen.findByRole("dialog")).getByLabelText("Naam")).toHaveValue(
      "ASN Betaal",
    );
  });

  it("toont tot vijf rekeningen als volle kaarten", async () => {
    setViewport("mobile");
    mockApi([1, 2, 3, 4, 5].map((id) => account({ id, name: `Rekening ${id}` })));
    const { container } = renderPage();
    await screen.findByRole("button", { name: /Rekening 1/ });
    expect(container.querySelectorAll(".bt-account--compact")).toHaveLength(0);
    expect(container.querySelector(".bt-listframe")).toBeNull();
  });

  it("toont er meer dan vijf compact, in één lijst per bank", async () => {
    // Het design system: "below bp-md with more than about five accounts -> AccountCard
    // with compact, inside a ListFrame". Eerst was elke kaart vol, ook bij acht.
    setViewport("mobile");
    mockApi([1, 2, 3, 4, 5, 6].map((id) => account({ id, name: `Rekening ${id}` })));
    const { container } = renderPage();
    await screen.findByRole("button", { name: /Rekening 1/ });
    expect(container.querySelectorAll(".bt-account--compact")).toHaveLength(6);
    expect(container.querySelectorAll(".bt-listframe")).toHaveLength(1);
    // De schakelaars blijven er, per rekening.
    expect(screen.getAllByRole("switch")).toHaveLength(12);
  });

  it("zegt het als de beginstand ontbreekt", async () => {
    setViewport("mobile");
    mockApi([account({ current_balance: null, balance_is_derived: true })]);
    renderPage();
    const card = await screen.findByRole("button", { name: /ASN Betaal/ });
    expect(within(card).getByText("beginstand ontbreekt")).toBeInTheDocument();
  });
});

// Het decimale toetsenbord van iOS heeft geen minteken, dus een negatieve beginstand
// (een creditcard die met een schuld begint) was op een iPhone niet in te typen.
// `AmountInput` met richting lost dat op: het bedrag zonder teken, de richting apart.
describe("de beginstand als bedrag", () => {
  function openSheet(opening: string | null) {
    mockApi([account({ bank: "ICS", balance_is_derived: true, opening_balance: opening })]);
    renderPage();
    return screen.findByText("ASN Betaal").then((el) => {
      fireEvent.click(el);
      return screen.findByRole("dialog");
    });
  }

  it("koppelt het label aan het bedragveld", async () => {
    const sheet = await openSheet("500.00");
    expect(within(sheet).getByLabelText("Beginstand").tagName).toBe("INPUT");
  });

  it("toont een negatieve beginstand met zijn minteken, zonder Uit/In-knoppen", async () => {
    // "− Uit / + In" las als geld dat eraf of erbij ging, maar een beginstand is een
    // stand, geen beweging. De gebruiker koos: zelf een minteken typen.
    const sheet = await openSheet("-150.25");
    expect(within(sheet).getByLabelText("Beginstand")).toHaveValue("-150.25");
    expect(within(sheet).queryByRole("tab")).toBeNull();
  });

  it("geeft een toetsenbord met minteken", async () => {
    // Het decimale toetsenbord van iOS (inputMode "decimal") heeft geen minteken.
    const sheet = await openSheet(null);
    expect(within(sheet).getByLabelText("Beginstand")).not.toHaveAttribute("inputmode", "decimal");
  });

  it("slaat een getypt minteken op als negatief bedrag", async () => {
    const sheet = await openSheet(null);
    const input = within(sheet).getByLabelText("Beginstand");
    fireEvent.change(input, { target: { value: "-300,50" } });
    fireEvent.blur(input);
    await waitFor(() => expect(api.patch).toHaveBeenCalled());
    expect(vi.mocked(api.patch).mock.calls[0][1]).toMatchObject({ opening_balance: "-300.50" });
  });

  it("maakt een bedrag positief als je het minteken weghaalt", async () => {
    const sheet = await openSheet("-150.25");
    const input = within(sheet).getByLabelText("Beginstand");
    fireEvent.change(input, { target: { value: "150.25" } });
    fireEvent.blur(input);
    await waitFor(() => expect(api.patch).toHaveBeenCalled());
    expect(vi.mocked(api.patch).mock.calls[0][1]).toMatchObject({ opening_balance: "150.25" });
  });

  it("wist de beginstand met een leeg veld", async () => {
    const sheet = await openSheet("500.00");
    const input = within(sheet).getByLabelText("Beginstand");
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.blur(input);
    await waitFor(() => expect(api.patch).toHaveBeenCalled());
    expect(vi.mocked(api.patch).mock.calls[0][1]).toMatchObject({ opening_balance: null });
  });
});

describe("de naam van een rekening", () => {
  it("waarschuwt bij een naam die bij dezelfde bank al bestaat", async () => {
    // De app zet overal de bank voor de naam, dus alleen dezelfde naam bij dezelfde
    // bank is niet meer uit elkaar te houden.
    mockApi([
      account({ id: 1, name: "Betaalrekening" }),
      account({ id: 2, iban: "NL85ASNB0000000505", name: "Spaarrekening" }),
    ]);
    renderPage();
    fireEvent.click(await screen.findByText("Spaarrekening"));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText(/Overal in de app staat de bank ervoor: ASN · Spaarrekening/)).toBeInTheDocument();

    fireEvent.change(within(sheet).getByLabelText("Naam"), { target: { value: "betaalrekening " } });
    expect(within(sheet).getByText(/al een rekening met deze naam bij ASN/)).toBeInTheDocument();
  });

  it("waarschuwt niet bij dezelfde naam bij een andere bank", async () => {
    mockApi([
      account({ id: 1, name: "Betaalrekening" }),
      account({ id: 2, iban: "NL91KNAB0417164300", bank: "KNAB", name: "Spaarrekening" }),
    ]);
    renderPage();
    fireEvent.click(await screen.findByText("Spaarrekening"));
    const sheet = await screen.findByRole("dialog");
    fireEvent.change(within(sheet).getByLabelText("Naam"), { target: { value: "Betaalrekening" } });
    expect(within(sheet).queryByText(/al een rekening met deze naam/)).toBeNull();
    expect(within(sheet).getByText(/KNAB · Betaalrekening/)).toBeInTheDocument();
  });
});
