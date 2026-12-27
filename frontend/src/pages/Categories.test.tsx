import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CategoriesPage from "./Categories";
import { ConfirmProvider } from "../components/Confirm";
import { ToastProvider } from "../components/Toast";
import { api } from "../lib/api";
import type { Category } from "../lib/types";

vi.mock("../lib/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  withQuery: (path: string) => path,
}));

function category(overrides: Partial<Category> = {}): Category {
  return {
    id: 1,
    name: "Boodschappen",
    kind: "expense",
    color: null,
    effective_color: "#aa0000",
    sort_order: 0,
    default_monthly_budget: "350.00",
    is_archived: false,
    transaction_count: 92,
    rule_count: 0,
    budget_count: 0,
    ...overrides,
  };
}

function mockApi(rows: Category[]) {
  vi.mocked(api.get).mockImplementation(async () => rows as never);
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ToastProvider>
          <ConfirmProvider>
            <CategoriesPage />
          </ConfirmProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(api.get).mockReset();
  vi.mocked(api.patch).mockReset().mockResolvedValue({} as never);
});

describe("de lijst", () => {
  it("waarschuwt als twee categorieën dezelfde kleur delen", async () => {
    // Automatische kleuren zijn per constructie uniek, maar twee handgekozen kleuren
    // kunnen botsen - en dan lijken twee lijnen in een grafiek één categorie.
    mockApi([
      category({ id: 1, name: "Eten", color: "#aa0000", effective_color: "#aa0000" }),
      category({ id: 2, name: "Drinken", color: "#aa0000", effective_color: "#aa0000" }),
    ]);
    renderPage();
    const banner = (await screen.findByText(/Eten, Drinken/)).closest(".bt-banner") as HTMLElement;
    expect(banner).toHaveClass("bt-banner--warning");

    const row = screen.getAllByText("Eten")[0].closest("tr")!;
    expect(within(row).getByText("Dubbele kleur")).toBeInTheDocument();
  });

  it("zwijgt over kleuren die de app zelf koos", async () => {
    // Twee automatische kleuren kunnen niet botsen, dus een waarschuwing zou ruis zijn.
    mockApi([
      category({ id: 1, name: "Eten", color: null, effective_color: "#aa0000" }),
      category({ id: 2, name: "Drinken", color: null, effective_color: "#aa0000" }),
    ]);
    renderPage();
    await screen.findAllByText("Eten");
    expect(screen.queryByText(/dezelfde kleur/)).toBeNull();
  });

  it("heeft een lege staat, die er eerder helemaal niet was", async () => {
    mockApi([]);
    renderPage();
    expect(await screen.findByText("Nog geen categorieën")).toBeInTheDocument();
  });

  it("toont de categorie als chip met haar eigen kleur", async () => {
    mockApi([category({ effective_color: "#cc3399" })]);
    const { container } = renderPage();
    await screen.findByText("Boodschappen");
    const dot = container.querySelector(".bt-chip__dot") as HTMLElement;
    expect(dot.style.background).toBe("rgb(204, 51, 153)");
  });

  it("waarschuwt bij verwijderen dat transacties terugkomen", async () => {
    mockApi([category({ transaction_count: 92 })]);
    renderPage();
    const row = (await screen.findByText("Boodschappen")).closest("tr")!;
    fireEvent.click(within(row).getByRole("button", { name: "Verwijderen" }));
    expect(await screen.findByRole("dialog", { name: "Bevestigen" })).toHaveTextContent(
      /92 transacties komen terug/,
    );
  });

  it("zegt dat regels en budgetten mee verdwijnen", async () => {
    // Regressie: verwijderen neemt de regels en begrote bedragen van de categorie mee
    // (ondelete=CASCADE), maar de vraag noemde alleen de transacties.
    mockApi([category({ transaction_count: 70, rule_count: 5, budget_count: 12 })]);
    renderPage();
    const row = (await screen.findByText("Boodschappen")).closest("tr")!;
    fireEvent.click(within(row).getByRole("button", { name: "Verwijderen" }));
    const dialog = await screen.findByRole("dialog", { name: "Bevestigen" });
    expect(dialog).toHaveTextContent(/70 transacties komen terug/);
    expect(dialog).toHaveTextContent(/5 regels/);
    expect(dialog).toHaveTextContent(/12 maanden/);
  });

  it("noemt geen regels of budgetten als die er niet zijn", async () => {
    mockApi([category({ transaction_count: 0, rule_count: 0, budget_count: 0 })]);
    renderPage();
    const row = (await screen.findByText("Boodschappen")).closest("tr")!;
    fireEvent.click(within(row).getByRole("button", { name: "Verwijderen" }));
    const dialog = await screen.findByRole("dialog", { name: "Bevestigen" });
    expect(dialog).not.toHaveTextContent(/regel/);
    expect(dialog).not.toHaveTextContent(/maand/);
  });

  it("spreekt één regel in het enkelvoud aan", async () => {
    mockApi([category({ transaction_count: 0, rule_count: 1, budget_count: 0 })]);
    renderPage();
    const row = (await screen.findByText("Boodschappen")).closest("tr")!;
    fireEvent.click(within(row).getByRole("button", { name: "Verwijderen" }));
    expect(await screen.findByRole("dialog", { name: "Bevestigen" })).toHaveTextContent(
      "Ook 1 regel wordt verwijderd.",
    );
  });
});

describe("op een telefoon", () => {
  // Regressie: de tabel bleef onder bp-md staan en de naamkolom (width 100%, max-w-0)
  // klapte dicht, zodat naam en label over "Uitgave" heen vielen. Het design system:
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

  it("toont een lijst in plaats van een tabel", async () => {
    mockApi([category({ transaction_count: 92 })]);
    const { container } = renderPage();
    const row = await screen.findByRole("button", { name: /Boodschappen/ });
    expect(container.querySelector("table")).toBeNull();
    expect(row).toHaveTextContent("Uitgave · 92 transacties");
    // Regressie: bijna elke rij droeg "Auto"; een automatische kleur is de norm.
    expect(row).not.toHaveTextContent("Auto");
  });

  it("legt in de intro uit wat de pagina doet, zonder het oude Sheets-tabblad", async () => {
    mockApi([category()]);
    renderPage();
    await screen.findByRole("button", { name: /Boodschappen/ });
    expect(screen.queryByText(/Settings-tabblad/)).toBeNull();
    expect(screen.getByText(/Kleuren kiest de app zelf/)).toBeInTheDocument();
  });

  it("opent het bewerkvenster, met archiveren en verwijderen erin", async () => {
    mockApi([category({ transaction_count: 92 })]);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /Boodschappen/ }));
    const sheet = await screen.findByRole("dialog", { name: "Categorie bewerken" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Archiveren" }));
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith("/api/categories/1", { is_archived: true }),
    );
    // Binnen het formulier: zonder type="button" zou dit ook het formulier opslaan.
    expect(api.patch).toHaveBeenCalledTimes(1);
  });
});
