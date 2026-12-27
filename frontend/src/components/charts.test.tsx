import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BarChart, DonutChart, LineChart, OVERIG_COLOR, foldTail } from "./charts";

/** Every `M` starts a new unbroken run, so counting them counts the line's pieces. */
const runs = (d: string) => (d.match(/M/g) ?? []).length;

const pathFor = (container: HTMLElement, stroke: string) =>
  container.querySelector<SVGPathElement>(`path.bt-chart__line[stroke="${stroke}"]`)!.getAttribute("d")!;

describe("LineChart", () => {
  const rows = [
    { label: "jan", Saldo: 100 },
    { label: "feb", Saldo: null },
    { label: "mrt", Saldo: 300 },
  ];

  it("breaks the line at a gap", () => {
    // Regression against recharts' default: it joined across a missing month, so
    // the balance appeared to drift through a period that had no data at all.
    const { container } = render(
      <LineChart rows={rows} xKey="label" series={[{ key: "Saldo", color: "#111" }]} />,
    );
    expect(runs(pathFor(container, "#111"))).toBe(2);
  });

  it("draws straight across a gap with connectNulls", () => {
    const { container } = render(
      <LineChart
        rows={rows}
        xKey="label"
        series={[{ key: "Saldo", color: "#111", connectNulls: true }]}
      />,
    );
    expect(runs(pathFor(container, "#111"))).toBe(1);
  });

  it("holds a value until the next point with curve stepAfter", () => {
    const { container } = render(
      <LineChart
        rows={[
          { label: "jan", Saldo: 100 },
          { label: "feb", Saldo: 300 },
        ]}
        xKey="label"
        series={[{ key: "Saldo", color: "#111", curve: "stepAfter" }]}
      />,
    );
    const d = pathFor(container, "#111");
    expect(d).toMatch(/H[\d.]+V[\d.]+/);
    expect(d).not.toMatch(/L/);
  });

  it("slopes between points with the default curve", () => {
    const { container } = render(
      <LineChart
        rows={[
          { label: "jan", Saldo: 100 },
          { label: "feb", Saldo: 300 },
        ]}
        xKey="label"
        series={[{ key: "Saldo", color: "#111" }]}
      />,
    );
    expect(pathFor(container, "#111")).toMatch(/L[\d.]+ [\d.]+/);
  });

  it("shows a legend only once there is more than one series", () => {
    const single = render(
      <LineChart rows={rows} xKey="label" series={[{ key: "Saldo" }]} />,
    );
    expect(single.container.querySelector(".bt-legend")).toBeNull();
    single.unmount();

    const { container } = render(
      <LineChart
        rows={rows}
        xKey="label"
        series={[{ key: "Saldo" }, { key: "Netto" }]}
      />,
    );
    expect(container.querySelectorAll(".bt-legend__item")).toHaveLength(2);
  });

  it("does not paint its tooltip rows with the legend's own colour", () => {
    // Regression: the rows reused `.bt-legend__item`, which sets --ink-secondary
    // - a grey for a light surface - and that beat the --ink-inverse the tooltip
    // passes down. Measured live at a 1.75 contrast ratio on light and 1.66 on
    // dark, where AA asks for 4.5.
    const { container } = render(
      <LineChart
        rows={[
          { label: "jan", Inkomsten: 100, Uitgaven: -80 },
          { label: "feb", Inkomsten: 120, Uitgaven: -90 },
        ]}
        xKey="label"
        series={[{ key: "Inkomsten" }, { key: "Uitgaven" }]}
      />,
    );
    fireEvent.mouseMove(container.querySelector("svg.bt-chart")!, { clientX: 100 });
    const tooltip = container.querySelector(".bt-tooltip")!;
    expect(tooltip).not.toBeNull();
    expect(tooltip.querySelectorAll(".bt-tooltip__row")).toHaveLength(2);
    expect(tooltip.querySelector(".bt-legend__item")).toBeNull();
  });

  it("formats x labels through formatX", () => {
    render(
      <LineChart
        rows={[{ date: "2026-03-12", Saldo: 1 }]}
        xKey="date"
        formatX={(iso) => iso.slice(0, 4)}
        series={[{ key: "Saldo" }]}
      />,
    );
    expect(screen.getByText("2026")).toBeInTheDocument();
  });
});

describe("BarChart grouped mode", () => {
  const data = [
    { label: "jan", bars: [{ key: "Inkomsten", value: 3000 }, { key: "Uitgaven", value: -2000 }] },
    { label: "feb", bars: [{ key: "Inkomsten", value: 3200 }, { key: "Uitgaven", value: -2400 }] },
  ];

  it("draws one bar per series per period", () => {
    const { container } = render(<BarChart data={data} width={560} />);
    expect(container.querySelectorAll("path.bt-chart__bar")).toHaveLength(4);
  });

  it("colours by series, not by rank within the group", () => {
    const { container } = render(
      <BarChart
        data={[
          { label: "jan", bars: [{ key: "In", value: 10, color: "#0a0" }, { key: "Uit", value: -5, color: "#a00" }] },
        ]}
        width={560}
      />,
    );
    const fills = [...container.querySelectorAll("path.bt-chart__bar")].map((p) =>
      p.getAttribute("fill"),
    );
    expect(fills).toEqual(["#0a0", "#a00"]);
  });

  it("puts a zero baseline in once a bar goes negative", () => {
    const { container } = render(<BarChart data={data} width={560} />);
    expect(container.querySelector("line.bt-chart__baseline")).not.toBeNull();
  });
});

describe("foldTail", () => {
  const data = (n: number) => Array.from({ length: n }, (_, i) => ({ label: `C${i + 1}`, value: 100 - i }));

  it("houdt vijf bogen en vouwt de rest in één Overig", () => {
    const folded = foldTail(data(8));
    expect(folded.map((d) => d.label)).toEqual(["C1", "C2", "C3", "C4", "C5", "Overig (3)"]);
    expect(folded[5].value).toBe(95 + 94 + 93);
    // Niet hetzelfde grijs als "Te categoriseren", dat ook op chart-other terugvalt.
    expect(folded[5].color).toBe(OVERIG_COLOR);
    expect(OVERIG_COLOR).not.toBe("var(--chart-other)");
  });

  it("vouwt geen enkele categorie tot 'Overig (1)'", () => {
    expect(foldTail(data(6)).map((d) => d.label)).toEqual(["C1", "C2", "C3", "C4", "C5", "C6"]);
  });
});

describe("DonutChart legenda", () => {
  it("zet de bedragen in één kolom aan de rechterkant", () => {
    // Regressie: het bedrag stond direct achter de naam, dus de bedragen sprongen
    // heen en weer met de lengte van elke categorienaam.
    const { container } = render(
      <DonutChart data={[{ label: "Woning", value: 640.50 }, { label: "Snacks", value: 260.2 }]} />,
    );
    for (const value of container.querySelectorAll<HTMLElement>(".bt-legend__value")) {
      expect(value.style.marginLeft).toBe("auto");
    }
  });
});

describe("y-as-labels", () => {
  const tickYs = (container: HTMLElement) =>
    [...container.querySelectorAll<SVGTextElement>("text.bt-chart__tick[text-anchor='end']")].map((t) => ({
      text: (t.textContent ?? "").replace(/\s/g, " "),
      y: Number(t.getAttribute("y")),
    }));

  it("zet € 0 en een klein negatief minimum niet over elkaar (lijngrafiek)", () => {
    // Regressie: Vermogen liep van −500 tot 20.000 en tekende "€ 0" en "€ −500" op
    // een paar pixels van elkaar, zodat ze over elkaar heen stonden.
    const { container } = render(
      <LineChart
        rows={[{ d: "a", Saldo: 18000 }, { d: "b", Saldo: -350 }, { d: "c", Saldo: 9000 }]}
        xKey="d"
        height={320}
        series={[{ key: "Saldo" }]}
      />,
    );
    const ticks = tickYs(container);
    expect(ticks.map((t) => t.text)).toContain("€ 0");
    for (const a of ticks) for (const b of ticks) if (a !== b) expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(14);
  });

  it("doet hetzelfde in de staafgrafiek", () => {
    const { container } = render(
      <BarChart
        data={[
          { label: "jan", value: 18000 },
          { label: "feb", value: -350 },
        ]}
        height={280}
      />,
    );
    const ticks = tickYs(container);
    for (const a of ticks) for (const b of ticks) if (a !== b) expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(14);
  });

  it("houdt het minimum als het ver genoeg van nul ligt", () => {
    const { container } = render(
      <LineChart rows={[{ d: "a", N: 900 }, { d: "b", N: -800 }]} xKey="d" height={320} series={[{ key: "N" }]} />,
    );
    expect(tickYs(container).map((t) => t.text)).toEqual(["€ 1.000", "€ 0", "€ −1.000"]);
  });
});
