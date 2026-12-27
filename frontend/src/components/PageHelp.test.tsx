import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import PageHelp, { ROUTE_TOPICS } from "./PageHelp";
import { helpTopic } from "../content/help";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <PageHelp />
    </MemoryRouter>,
  );
}

describe("PageHelp", () => {
  it("gives every page of the app its own explanation", () => {
    // The intent: the "?" opens this page's explanation everywhere. Categorieën and API
    // once had none, so the same button went somewhere else there. A new page without
    // an entry here fails this.
    const pages = [
      "/",
      "/transacties",
      "/budget",
      "/rapportage",
      "/terugkerend",
      "/importeren",
      "/regels",
      "/categorieen",
      "/rekeningen",
      "/backup",
      "/ai-instellingen",
      "/weergave",
      "/api",
    ];
    for (const page of pages) {
      const topics = ROUTE_TOPICS[page] ?? [];
      expect(topics.length, page).toBeGreaterThan(0);
      for (const id of topics)
        expect(helpTopic(id), `${page} → ${id}`).toBeTruthy();
    }
  });

  it("links to the full explanation on a route with no mapped topic", () => {
    // An unknown path: an empty sheet would be worse than going straight to the full
    // page.
    renderAt("/bestaat-niet");
    expect(
      screen.queryByRole("button", { name: "Uitleg bij deze pagina" }),
    ).toBeNull();
    expect(screen.getByRole("link", { name: "Uitleg" })).toHaveAttribute(
      "href",
      "/uitleg",
    );
  });

  it("shows the regels topic on /regels", () => {
    renderAt("/regels");
    fireEvent.click(
      screen.getByRole("button", { name: "Uitleg bij deze pagina" }),
    );
    expect(screen.getByRole("dialog")).toHaveTextContent("Regels");
  });

  it("offers no smaller version of itself on the Uitleg page", () => {
    renderAt("/uitleg");
    expect(
      screen.queryByRole("button", { name: "Uitleg bij deze pagina" }),
    ).toBeNull();
    expect(screen.getByRole("link", { name: "Uitleg" })).toHaveAttribute(
      "href",
      "/uitleg",
    );
  });

  it("stays closed until clicked", () => {
    renderAt("/budget");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the topic's lead text on click, from the shared content", () => {
    renderAt("/budget");
    fireEvent.click(
      screen.getByRole("button", { name: "Uitleg bij deze pagina" }),
    );
    expect(screen.getByRole("dialog")).toHaveTextContent(
      /Vijf getallen bovenaan/,
    );
  });

  it("renders one heading per topic when a route covers more than one", () => {
    // Transacties explains categorising, internal transfers and AI suggestions at
    // once - one sheet, not three separate "?" buttons.
    renderAt("/transacties");
    fireEvent.click(
      screen.getByRole("button", { name: "Uitleg bij deze pagina" }),
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Categoriseren");
    expect(dialog).toHaveTextContent("Geld naar je eigen rekeningen");
    expect(dialog).toHaveTextContent("AI-suggesties");
  });

  it("closes on Escape", () => {
    renderAt("/budget");
    fireEvent.click(
      screen.getByRole("button", { name: "Uitleg bij deze pagina" }),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes on a tap beside the sheet, not on a tap inside it", () => {
    renderAt("/budget");
    fireEvent.click(
      screen.getByRole("button", { name: "Uitleg bij deze pagina" }),
    );
    fireEvent.click(screen.getByRole("dialog"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Sluiten" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("links to the whole Uitleg page from the sheet", () => {
    renderAt("/budget");
    fireEvent.click(
      screen.getByRole("button", { name: "Uitleg bij deze pagina" }),
    );
    expect(screen.getByRole("link", { name: "Alle uitleg" })).toHaveAttribute(
      "href",
      "/uitleg",
    );
  });

  it("links onward to the full explanation with screenshots", () => {
    renderAt("/budget");
    fireEvent.click(
      screen.getByRole("button", { name: "Uitleg bij deze pagina" }),
    );
    const link = screen.getByRole("link", { name: /Volledige uitleg/ });
    expect(link).toHaveAttribute("href", "/uitleg#budget");
  });
});
