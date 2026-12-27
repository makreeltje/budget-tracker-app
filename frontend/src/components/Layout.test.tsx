import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Layout from "./Layout";
import { ConfirmProvider } from "./Confirm";
import { ThemeProvider } from "./Theme";
import { ToastProvider } from "./Toast";
import { api } from "../lib/api";
import type { AuthOptions, Dashboard, User } from "../lib/types";

vi.mock("../lib/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  withQuery: (path: string) => path,
}));

const USER = { username: "jan", display_name: "Jan", email: "jan@example.com" } as User;

function mockedApi() {
  return api as unknown as { get: ReturnType<typeof vi.fn>; post: ReturnType<typeof vi.fn> };
}

/** jsdom matches no media query, so every test states which shell it is exercising. */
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

function renderLayout(
  options: {
    viewport?: "mobile" | "desktop";
    entry?: string;
    inbox?: number;
    recurring?: number;
    rules?: number;
    demo?: boolean;
  } = {},
) {
  const { viewport = "desktop", entry = "/", inbox = 0, recurring = 0, rules = 0, demo = false } =
    options;
  setViewport(viewport);

  mockedApi().get.mockImplementation((path: string) => {
    if (path === "/api/reports/dashboard") {
      return Promise.resolve({
        uncategorised_count: inbox,
        recurring_to_review: recurring,
        pending_rule_suggestions: rules,
      } as unknown as Dashboard);
    }
    if (path === "/api/health") return Promise.resolve({ version: "test" });
    if (path === "/api/auth/options") {
      return Promise.resolve({ demo_mode: demo } as unknown as AuthOptions);
    }
    return new Promise(() => {});
  });

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <MemoryRouter initialEntries={[entry]}>
          <ToastProvider>
            <ConfirmProvider>
              <Routes>
                <Route element={<Layout user={USER} />}>
                  <Route path="*" element={<p>pagina-inhoud</p>} />
                </Route>
              </Routes>
            </ConfirmProvider>
          </ToastProvider>
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mockedApi().get.mockReset();
  mockedApi().post.mockReset();
  // The nav remembers its collapsed state; each test says what it expects.
  localStorage.removeItem("bt-nav-collapsed");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Layout - desktop shell", () => {
  it("puts every destination in the side nav and shows no bottom bar", async () => {
    renderLayout();
    const nav = await screen.findByRole("navigation", { name: "Hoofdnavigatie" });

    // Exact names: "Budget" must not also match the "Budget Tracker" masthead link.
    for (const label of ["Overzicht", "Transacties", "Budget", "Regels", "API", "Uitleg"]) {
      expect(within(nav).getByRole("link", { name: label })).toBeInTheDocument();
    }
    // Real links, not buttons: middle-click and "open in new tab" have to work.
    expect(within(nav).getByRole("link", { name: "Budget" })).toHaveAttribute("href", "/budget");
  });

  it("names the current page in the top bar", async () => {
    const { container } = renderLayout({ entry: "/rapportage" });
    await screen.findByRole("navigation", { name: "Hoofdnavigatie" });
    // Scoped to the bar itself - the side nav carries the same word as a link.
    expect(container.querySelector(".bt-topbar__title")).toHaveTextContent("Rapportage");
  });

  it("marks the current destination so the stylesheet can highlight it", async () => {
    renderLayout({ entry: "/budget" });
    const nav = await screen.findByRole("navigation", { name: "Hoofdnavigatie" });
    expect(within(nav).getByRole("link", { name: "Budget" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("carries the inbox count next to Transacties", async () => {
    localStorage.setItem("bt-nav-collapsed", "0");
    renderLayout({ inbox: 18 });
    const nav = await screen.findByRole("navigation", { name: "Hoofdnavigatie" });
    await waitFor(() => expect(within(nav).getByText("18")).toBeInTheDocument());
  });

  // M5 (docs/visie.md), in its simplified form: no review screen, just the same
  // quiet signal Transacties has, so you know something is waiting there.
  it("carries a count next to Terugkerend and Regels when something waits there", async () => {
    localStorage.setItem("bt-nav-collapsed", "0");
    renderLayout({ recurring: 4, rules: 2 });
    const nav = await screen.findByRole("navigation", { name: "Hoofdnavigatie" });
    const terugkerend = within(nav).getByRole("link", { name: /Terugkerend/ });
    const regels = within(nav).getByRole("link", { name: /Regels/ });
    await waitFor(() => expect(within(terugkerend).getByText("4")).toBeInTheDocument());
    expect(within(regels).getByText("2")).toBeInTheDocument();
  });

  it("shows no count there when nothing waits", async () => {
    localStorage.setItem("bt-nav-collapsed", "0");
    renderLayout({ inbox: 18 });
    const nav = await screen.findByRole("navigation", { name: "Hoofdnavigatie" });
    await waitFor(() => expect(within(nav).getByText("18")).toBeInTheDocument());
    expect(within(nav).getByRole("link", { name: /Terugkerend/ }).textContent).toBe("Terugkerend");
    expect(within(nav).getByRole("link", { name: /Regels/ }).textContent).toBe("Regels");
  });

  it("names the app once in the side nav", async () => {
    // Regression: an edit left the old title line in place next to the new one, so
    // the nav read "Budget Tracker" twice. Nothing errors on a duplicated node.
    localStorage.setItem("bt-nav-collapsed", "0");
    renderLayout();
    const nav = await screen.findByRole("navigation", { name: "Hoofdnavigatie" });
    expect(within(nav).getAllByText("Budget Tracker")).toHaveLength(1);
  });

  it("collapses to a rail, and keeps the count as a dot there", async () => {
    // The design system: 64px with the labels as titles and visually-hidden text.
    // The figure has no trailing edge to sit on there, but dropping it would lose the
    // signal it exists for - so the rail shows a dot and keeps the number readable to
    // a screen reader and in the title.
    localStorage.setItem("bt-nav-collapsed", "1");
    const { container } = renderLayout({ inbox: 18 });
    const nav = await screen.findByRole("navigation", { name: "Hoofdnavigatie" });
    expect(nav.className).toContain("bt-sidenav--collapsed");

    // The count arrives with the dashboard query, so wait for it.
    const link = within(nav).getByRole("link", { name: /Transacties/ });
    await waitFor(() => expect(link).toHaveAttribute("title", "Transacties (18)"));
    expect(container.querySelector(".bt-bottomnav__badge")).not.toBeNull();
    // The label is still there for assistive tech, just not on screen.
    expect(within(nav).getByText("Transacties").className).toContain("bt-sr");
  });

  it("remembers the choice rather than re-deciding on every load", async () => {
    // "Persist the collapsed state per person" - and a stored choice outranks the
    // width rule, otherwise expanding it on a narrow desktop would not stick.
    localStorage.setItem("bt-nav-collapsed", "0");
    renderLayout();
    const nav = await screen.findByRole("navigation", { name: "Hoofdnavigatie" });
    expect(nav.className).not.toContain("bt-sidenav--collapsed");

    fireEvent.click(within(nav).getByRole("button", { name: "Navigatie inklappen" }));
    expect(localStorage.getItem("bt-nav-collapsed")).toBe("1");
  });
});

describe("Layout - mobile shell", () => {
  it("swaps the side nav for a five-slot bottom bar", async () => {
    renderLayout({ viewport: "mobile" });
    const nav = await screen.findByRole("navigation", { name: "Hoofdnavigatie" });
    expect(within(nav).getAllByRole("link")).toHaveLength(4);
    expect(within(nav).getByRole("button", { name: "Meer" })).toBeInTheDocument();
  });

  it("opens the rest of the app in a sheet behind 'Meer'", async () => {
    renderLayout({ viewport: "mobile" });
    fireEvent.click(await screen.findByRole("button", { name: "Meer" }));

    const sheet = await screen.findByRole("dialog", { name: "Alles" });
    for (const label of ["Regels", "Categorieën", "Back-up", "API", "Uitleg"]) {
      expect(within(sheet).getByRole("link", { name: label })).toBeInTheDocument();
    }
    // The four already in the bottom bar are not repeated.
    expect(within(sheet).queryByRole("link", { name: "Overzicht" })).not.toBeInTheDocument();
  });
});

describe("Layout - mobile shell, te beoordelen", () => {
  it("puts a dot on 'Meer' when Terugkerend or Regels has something waiting", async () => {
    renderLayout({ viewport: "mobile", rules: 3 });
    const meer = await screen.findByRole("button", { name: "Meer" });
    await waitFor(() => expect(meer.querySelector(".bt-bottomnav__badge")).not.toBeNull());
  });

  it("leaves 'Meer' plain when nothing waits behind it", async () => {
    renderLayout({ viewport: "mobile", inbox: 5 });
    const nav = await screen.findByRole("navigation", { name: "Hoofdnavigatie" });
    // The inbox dot sits on Transacties, not on Meer.
    await waitFor(() => expect(nav.querySelector(".bt-bottomnav__badge")).not.toBeNull());
    expect(within(nav).getByRole("button", { name: "Meer" }).querySelector(".bt-bottomnav__badge")).toBeNull();
  });

  it("marks Terugkerend and Regels in the sheet with a dot", async () => {
    renderLayout({ viewport: "mobile", recurring: 4, rules: 2 });
    const meer = await screen.findByRole("button", { name: "Meer" });
    await waitFor(() => expect(meer.querySelector(".bt-bottomnav__badge")).not.toBeNull());
    fireEvent.click(meer);
    const sheet = await screen.findByRole("dialog", { name: "Alles" });
    expect(within(sheet).getByRole("link", { name: /Terugkerend/ }).querySelector("[data-waiting]")).not.toBeNull();
    expect(within(sheet).getByRole("link", { name: /Regels/ }).querySelector("[data-waiting]")).not.toBeNull();
    expect(within(sheet).getByRole("link", { name: /Categorieën/ }).querySelector("[data-waiting]")).toBeNull();
  });
});

describe("Layout - demo mode", () => {
  it("says so, and only when the server reports it", async () => {
    renderLayout({ demo: true });
    expect(await screen.findByText(/alle bedragen en rekeningen hier zijn verzonnen/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Demo resetten" })).toBeInTheDocument();
  });

  it("stays quiet on a normal instance", async () => {
    renderLayout();
    await screen.findByRole("navigation", { name: "Hoofdnavigatie" });
    expect(screen.queryByRole("button", { name: "Demo resetten" })).not.toBeInTheDocument();
  });
});

describe("Layout - uitleg", () => {
  // Regressie: een tweede "?" zweefde vast linksonder over alles heen, ook over open
  // vensters. De uitleg bij de pagina zit nu achter de "?" in de kopbalk.
  it.each(["mobile", "desktop"] as const)("heeft één vraagteken, in de kopbalk (%s)", async (viewport) => {
    const { container } = renderLayout({ viewport, entry: "/budget" });
    const help = await screen.findByRole("button", { name: "Uitleg bij deze pagina" });
    expect(help.closest(".bt-topbar")).not.toBeNull();
    expect(screen.getAllByRole("button", { name: "Uitleg bij deze pagina" })).toHaveLength(1);
    expect(within(container.querySelector(".bt-topbar") as HTMLElement).queryByRole("link", { name: "Uitleg" })).toBeNull();
  });

  it("opent het venster buiten de kopbalk", async () => {
    // Regressie: binnen de kopbalk (sticky, z-index --z-nav) kon het venster nooit
    // boven de onderste navigatiebalk uitkomen; die lag over "Alle uitleg".
    renderLayout({ viewport: "mobile", entry: "/budget" });
    fireEvent.click(await screen.findByRole("button", { name: "Uitleg bij deze pagina" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.closest(".sticky")).toBeNull();
    expect(dialog.closest(".bt-topbar")).toBeNull();
  });

  it("gaat naar de volledige uitleg op een pagina zonder eigen uitleg", async () => {
    const { container } = renderLayout({ entry: "/uitleg" });
    const topbar = await waitFor(() => container.querySelector(".bt-topbar") as HTMLElement);
    expect(within(topbar).getByRole("link", { name: "Uitleg" })).toHaveAttribute("href", "/uitleg");
  });
});
