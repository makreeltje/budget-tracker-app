import { useEffect, useRef, useState, type ReactNode } from "react";
import { moneyWhole, money } from "../lib/format";

/**
 * The container's width in CSS pixels, so a chart can draw one SVG unit per pixel.
 *
 * Without this a chart renders into a fixed `viewBox` and is then stretched by CSS,
 * which scales the text along with it: measured live, the 560-unit "Vast en
 * variabel" chart was rendered 1110px wide - a factor 1.98, turning its 11px axis
 * labels into 22px ones. Drawing at the measured width keeps type at the size the
 * type scale says it is.
 */
function useMeasuredWidth(fallback: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    // jsdom has no ResizeObserver; tests then simply keep the fallback width.
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width);
      if (next > 0) setWidth(next);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

export type ChartSlot = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/** Slot 0 is the Other bucket; 1..8 are the categorical slots, assigned in
 *  order and never cycled - see the design system README's chart rules. */
function slotVar(slot?: ChartSlot): string {
  return `var(--chart-${slot === 0 ? "other" : (slot ?? 1)})`;
}

/** A bar rounded on its data end only, square where it meets the baseline. */
function barPath(x: number, y: number, w: number, hgt: number, r: number, down: boolean): string {
  if (!(hgt > 0)) return "";
  r = Math.min(r, w / 2, hgt);
  if (!(r > 0)) return `M${x} ${y}h${w}v${hgt}h${-w}Z`;
  if (down) {
    return (
      `M${x} ${y}h${w}V${y + hgt - r}` +
      `a${r} ${r} 0 0 1 ${-r} ${r}` +
      `h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}Z`
    );
  }
  return (
    `M${x} ${y + hgt}V${y + r}` +
    `a${r} ${r} 0 0 1 ${r} ${-r}` +
    `h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}V${y + hgt}Z`
  );
}

/** Rounds a bound up to the next 1/2/5 x 10^n step, so ticks land on readable numbers. */
function niceBound(v: number): number {
  if (!v) return 0;
  const sign = v < 0 ? -1 : 1;
  const a = Math.abs(v);
  const mag = Math.pow(10, Math.floor(Math.log(a) / Math.LN10));
  const n = a / mag;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return sign * step * mag;
}

/**
 * Drops a tick whose label would land within `gap` px of one already kept. Ticks come
 * in priority order - the top, then zero, then the bottom - so a bottom barely below
 * zero loses its label rather than printing on top of "€ 0". Measured on Vermogen:
 * −500 against a 20.000 top left the two labels 6px apart. The plot itself still
 * reaches down to the minimum; only the label goes.
 */
function spacedTicks(values: number[], pos: (v: number) => number, gap = 14): number[] {
  const kept: number[] = [];
  for (const v of values) {
    if (kept.includes(v)) continue;
    if (kept.every((k) => Math.abs(pos(k) - pos(v)) >= gap)) kept.push(v);
  }
  return kept;
}

function useTooltip() {
  return useState<{ x: number; y: number; content: ReactNode } | null>(null);
}

function TooltipLayer({
  tip,
  place = "above",
  rows = false,
}: {
  tip: { x: number; y: number; content: ReactNode } | null;
  /** "below" for an anchor near the top of the plot, where a tooltip drawn above
   *  it would be clipped by the container - a four-line tooltip is tall enough
   *  for that to matter. */
  place?: "above" | "below";
  /**
   * A tooltip carrying colour swatches cannot sit on `surface-inverse`: dark-theme
   * series colours are light, and a light swatch on a light inverse surface
   * disappears - measured on this exact tooltip, swatches at 1.02-2.53:1 contrast
   * where AA asks 3.0. `bt-tooltip--rows` moves it to a raised surface instead.
   */
  rows?: boolean;
}) {
  if (!tip) return null;
  return (
    <div
      className={`bt-tooltip${rows ? " bt-tooltip--rows" : ""}`}
      style={{
        left: tip.x,
        top: tip.y,
        transform: place === "below" ? "translate(-50%, 12px)" : "translate(-50%, -115%)",
      }}
    >
      {tip.content}
    </div>
  );
}

export interface BarSegment {
  key: string;
  value: number;
  slot?: ChartSlot;
  /** Overrides the slot colour. Categories in this app carry their own
   *  user-chosen colour already (see Categories.tsx) - forcing those into the
   *  8-slot categorical system would silently repaint a colour someone picked
   *  on purpose, so a chart of categories passes `color` instead of `slot`. */
  color?: string;
}
export interface BarDatum {
  label: string;
  value?: number;
  slot?: ChartSlot;
  color?: string;
  /** Stacked: parts of one whole, drawn on top of each other. */
  segments?: BarSegment[];
  /**
   * Grouped: two or three measures of the same thing side by side, for a period.
   *
   * The design system knows single bars, stacks and polarity, not groups - but
   * income beside spending is neither a stack (they are not parts of one whole)
   * nor polarity (which shows one net bar and hides both figures). Same slot
   * rules apply: colour follows the series, never its rank.
   */
  bars?: BarSegment[];
}

/** A bar chart: plain categorical bars, stacked segments, side-by-side groups,
 *  or - with `tone="polarity"` - bars painted by sign around a zero line.
 *  Ported from the design system's `BarChart`, plus the grouped mode. */
export function BarChart({
  data,
  tone = "categorical",
  height = 180,
  width: fixedWidth,
  padLeft = 56,
  ticks,
  title,
  ariaLabel,
  legend,
}: {
  data: BarDatum[];
  /** "polarity" paints by sign around a zero line - for cash flow. */
  tone?: "categorical" | "polarity";
  height?: number;
  /** Leave unset to draw at the container's own width, one unit per pixel. */
  width?: number;
  padLeft?: number;
  ticks?: number[];
  title?: string;
  ariaLabel?: string;
  /** Required for two or more series. */
  legend?: ReactNode;
}) {
  const padB = 24;
  const padT = 8;
  const [tip, setTip] = useTooltip();
  const measured = useMeasuredWidth(fixedWidth ?? 560);
  const width = fixedWidth ?? measured.width;

  const totals = data.map((d) =>
    d.segments
      ? d.segments.reduce((a, s) => a + Math.max(0, s.value), 0)
      : d.bars
        ? Math.max(...d.bars.map((b) => Math.max(0, b.value)), 0)
        : Math.max(0, d.value ?? 0),
  );
  const mins = data.map((d) =>
    d.bars ? Math.min(...d.bars.map((b) => b.value), 0) : Math.min(0, d.segments ? 0 : (d.value ?? 0)),
  );
  const max = niceBound(Math.max(...totals, 0));
  const min = niceBound(Math.min(...mins, 0));
  const span = max - min || 1;
  const plotH = height - padB - padT;
  const y0 = padT + (max / span) * plotH;
  // The widest label decides how many labels fit. 6.2px is the average glyph
  // advance of the 11px tick font, plus 18px of gap between two neighbours.
  const labelWidth = 6.2 * Math.max(...data.map((d) => d.label.length), 1) + 18;
  const bandRaw = (width - padLeft) / Math.max(data.length, 1);
  const strideRaw = Math.max(1, Math.ceil(labelWidth / bandRaw));
  // Only the last band's label can run past the right edge, and only when the
  // stride happens to land on it (measured at 390px: "sep 26" lost the tail of
  // its "6" to the svg's own clip edge by 1.9px). Reserving room unconditionally
  // would leave a visibly empty margin on every other width instead.
  const padR =
    Math.floor((data.length - 1) / strideRaw) * strideRaw === data.length - 1
      ? Math.max(0, labelWidth / 2 - bandRaw / 2)
      : 0;
  const bandW = (width - padLeft - padR) / Math.max(data.length, 1);
  const labelStride = Math.max(1, Math.ceil(labelWidth / bandW));
  const barW = Math.max(6, bandW * 0.62);
  const resolvedTicks = ticks || (min < 0 ? [max, 0, min] : [max, max / 2, 0]);

  function pos(v: number) {
    return padT + ((max - v) / span) * plotH;
  }

  // One unit is one pixel now, so a point in chart space is already a point on
  // screen - no scale factor to apply.
  function enter(px: number, py: number, content: ReactNode) {
    setTip({ x: px, y: py, content });
  }

  return (
    <div className="bt-stack" style={{ gap: "var(--space-2)" }}>
      <div ref={measured.ref} style={{ position: "relative" }}>
        <svg
          className="bt-chart"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={ariaLabel || title || "Staafdiagram"}
          onMouseLeave={() => setTip(null)}
        >
          {spacedTicks(resolvedTicks, pos).map((v, i) => (
            <g key={`t${i}`}>
              <line className="bt-chart__grid" x1={padLeft} x2={width} y1={pos(v)} y2={pos(v)} />
              <text className="bt-chart__tick" x={padLeft - 8} y={pos(v) + 4} textAnchor="end">
                {moneyWhole(v)}
              </text>
            </g>
          ))}
          {min < 0 && <line className="bt-chart__baseline" x1={padLeft} x2={width} y1={y0} y2={y0} />}
          {data.map((d, i) => {
            const cx0 = padLeft + bandW * i + bandW / 2;
            const x = cx0 - barW / 2;
            if (d.segments) {
              let acc = 0;
              return (
                <g key={i}>
                  {d.segments.map((s, j) => {
                    const v = Math.max(0, s.value);
                    const yTop = pos(acc + v);
                    const yBot = pos(acc);
                    acc += v;
                    const hgt = Math.max(0, yBot - yTop - (j > 0 ? 2 : 0));
                    const isTop = j === (d.segments?.length ?? 0) - 1;
                    return (
                      <path
                        key={j}
                        className="bt-chart__bar"
                        fill={s.color || slotVar(s.slot ?? (((j % 8) + 1) as ChartSlot))}
                        d={barPath(x, yTop, barW, hgt, isTop ? 3 : 0, false)}
                        onMouseMove={() =>
                          enter(
                            cx0,
                            yTop,
                            <span>
                              {d.label} · {s.key} <span className="bt-tooltip__amount">{money(s.value)}</span>
                            </span>,
                          )
                        }
                      />
                    );
                  })}
                </g>
              );
            }
            if (d.bars) {
              // Side by side inside the band, with a 2px gutter, so the group
              // still reads as one period.
              const gap = 2;
              const each = (barW - gap * (d.bars.length - 1)) / d.bars.length;
              return (
                <g key={i}>
                  {d.bars.map((b, j) => {
                    const top = b.value >= 0 ? pos(b.value) : y0;
                    const hgt = Math.abs(pos(b.value) - y0);
                    const bx = x + j * (each + gap);
                    return (
                      <path
                        key={b.key}
                        className="bt-chart__bar"
                        fill={b.color || slotVar(b.slot ?? (((j % 8) + 1) as ChartSlot))}
                        d={barPath(bx, top, each, Math.max(1, hgt), 3, b.value < 0)}
                        onMouseMove={() =>
                          enter(
                            bx + each / 2,
                            top,
                            <span>
                              {d.label} · {b.key}{" "}
                              <span className="bt-tooltip__amount">{money(b.value)}</span>
                            </span>,
                          )
                        }
                      />
                    );
                  })}
                </g>
              );
            }
            const v2 = d.value ?? 0;
            const top = v2 >= 0 ? pos(v2) : y0;
            const hh = Math.abs(pos(v2) - y0);
            return (
              <path
                key={i}
                className="bt-chart__bar"
                fill={tone === "polarity" ? (v2 >= 0 ? "var(--positive)" : "var(--negative)") : d.color || slotVar(d.slot ?? 1)}
                d={barPath(x, top, barW, Math.max(1, hh), 3, v2 < 0)}
                onMouseMove={() =>
                  enter(
                    cx0,
                    top,
                    <span>
                      {d.label} <span className="bt-tooltip__amount">{money(v2)}</span>
                    </span>,
                  )
                }
              />
            );
          })}
          {/* Skip labels rather than let them collide: a 24-month series on a narrow
              card would otherwise overprint itself into a grey smear. */}
          {data.map((d, i) =>
            i % labelStride === 0 ? (
              <text
                key={`l${i}`}
                className="bt-chart__tick"
                x={padLeft + bandW * i + bandW / 2}
                y={height - 8}
                textAnchor="middle"
              >
                {d.label}
              </text>
            ) : null,
          )}
        </svg>
        <TooltipLayer tip={tip} />
      </div>
      {legend}
    </div>
  );
}

export interface DonutDatum {
  label: string;
  value: number;
  slot?: ChartSlot;
  /** See `BarSegment.color` - a category's own colour, when it has one. */
  color?: string;
}

/** A ring chart with a legend beside it, and an optional centre label/value.
 *  Ported from the design system's `DonutChart`. */
/**
 * At most six arcs: the first five, and the rest as one "Overig" on `chart-other`.
 * The design system draws the line at five or six - "a ring of twelve slivers is a
 * colour-matching exercise". Folding a single category would only rename it.
 *
 * `chart-other` mixed toward the track, not the plain token: "Te categoriseren" has no
 * colour of its own and falls back on `chart-other` too, and two identical greys in
 * one ring could only be told apart through the legend. Mixed into another token rather
 * than made transparent, so the swatch and the arc are the same colour in both themes.
 */
export const OVERIG_COLOR = "color-mix(in srgb, var(--chart-other) 55%, var(--chart-track))";

export function foldTail(data: DonutDatum[], keep = 5): DonutDatum[] {
  if (data.length <= keep + 1) return data;
  const tail = data.slice(keep);
  return [
    ...data.slice(0, keep),
    {
      label: `Overig (${tail.length})`,
      value: tail.reduce((sum, d) => sum + d.value, 0),
      color: OVERIG_COLOR,
    },
  ];
}

export function DonutChart({
  data,
  size = 168,
  thickness = 22,
  centerLabel,
  centerValue,
  ariaLabel,
}: {
  data: DonutDatum[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerValue?: number;
  ariaLabel?: string;
}) {
  const r = (size - thickness) / 2;
  const c = size / 2;
  const total = data.reduce((a, d) => a + d.value, 0) || 1;
  const [tip, setTip] = useTooltip();
  const gap = 0.012;
  let angle = -Math.PI / 2;

  function arc(a0: number, a1: number) {
    const x0 = c + r * Math.cos(a0);
    const y0 = c + r * Math.sin(a0);
    const x1 = c + r * Math.cos(a1);
    const y1 = c + r * Math.sin(a1);
    const large = a1 - a0 > Math.PI ? 1 : 0;
    return `M${x0} ${y0} A${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
  }

  const arcs = data.map((d, i) => {
    const frac = d.value / total;
    const a0 = angle + gap / 2;
    const a1 = angle + frac * Math.PI * 2 - gap / 2;
    angle += frac * Math.PI * 2;
    return {
      d,
      path: arc(a0, Math.max(a0 + 0.001, a1)),
      color: d.color || slotVar((d.slot ?? ((i % 8) + 1)) as ChartSlot),
      mid: (a0 + a1) / 2,
      frac,
    };
  });

  return (
    // Wrapping, not `nowrap`: on a phone ring and legend do not fit side by side, and
    // unwrapped the legend hung over the edge and dragged the page with it. Wrapped,
    // it moves under the ring. Side by side the legend takes the rest of the row up to
    // a readable width, and the pair is centred rather than huddled top-left.
    <div
      className="bt-row"
      style={{
        gap: "var(--space-6)",
        alignItems: "center",
        justifyContent: "center",
        flexWrap: "wrap",
        width: "100%",
      }}
    >
      <div style={{ position: "relative", flex: "none", width: size, height: size }}>
        <svg
          viewBox={`0 0 ${size} ${size}`}
          width={size}
          height={size}
          role="img"
          aria-label={ariaLabel || "Ringdiagram"}
          onMouseLeave={() => setTip(null)}
        >
          <circle cx={c} cy={c} r={r} fill="none" stroke="var(--chart-track)" strokeWidth={thickness} />
          {arcs.map((a, i) => (
            <path
              key={i}
              d={a.path}
              fill="none"
              stroke={a.color}
              strokeWidth={thickness}
              strokeLinecap="butt"
              onMouseMove={() =>
                setTip({
                  x: c + r * 0.9 * Math.cos(a.mid),
                  y: c + r * 0.9 * Math.sin(a.mid),
                  content: (
                    <span>
                      {a.d.label} <span className="bt-tooltip__amount">{money(a.d.value)}</span>{" "}
                      · {new Intl.NumberFormat("nl-NL", { style: "percent", maximumFractionDigits: 0 }).format(a.frac)}
                    </span>
                  ),
                })
              }
            />
          ))}
          {centerLabel && (
            <text
              x={c}
              y={c - 4}
              textAnchor="middle"
              style={{ fill: "var(--ink-muted)", font: "600 11px var(--font-sans)", letterSpacing: "0.06em" }}
            >
              {centerLabel}
            </text>
          )}
          {centerValue !== undefined && (
            <text
              x={c}
              y={c + 16}
              textAnchor="middle"
              style={{ fill: "var(--ink-primary)", font: "600 18px var(--font-sans)", fontVariantNumeric: "tabular-nums" }}
            >
              {moneyWhole(centerValue)}
            </text>
          )}
        </svg>
        <TooltipLayer tip={tip} />
      </div>
      <div style={{ flex: "1 1 14rem", minWidth: 0, maxWidth: "26rem" }}>
        <ChartLegend
          items={data.map((d, i) => ({
            label: d.label,
            color: d.color || slotVar((d.slot ?? ((i % 8) + 1)) as ChartSlot),
            value: money(d.value),
          }))}
          vertical
        />
      </div>
    </div>
  );
}

export interface LineSeries {
  /** The key to read from each row, and the name shown in the legend. */
  key: string;
  /** The name to show instead of `key`, where two series can share a name - two
   *  accounts both called "Betaalrekening". `key` has to stay unique: it is the data
   *  column and the React key. */
  label?: string;
  color?: string;
  slot?: ChartSlot;
  width?: number;
  /**
   * "stepAfter" holds a value until the next point instead of sloping towards
   * it (v9's own name for it, matched here even though this component predates
   * the v9 export - a straight line reads as a slope, and a bank balance only
   * moves when a transaction lands). A trend over months is a real progression
   * and takes "linear".
   */
  curve?: "linear" | "stepAfter";
  /** Draw straight across gaps rather than breaking the line. */
  connectNulls?: boolean;
}

/**
 * Several measures over the same x axis. Built before v9 shipped its own
 * `LineChart`, so it predates rather than ports that component - but it follows
 * the same chart rules regardless: `chart-grid` behind, `chart-axis` for ticks,
 * amounts without cents, one tooltip on `surface-inverse` naming every series at
 * the hovered point, a legend whenever there is more than one series.
 *
 * `curve`/`connectNulls` sit on each `LineSeries` here, not on the chart as a
 * whole the way v9's own `LineChart` has them - the "Inkomsten en uitgaven"
 * trend on Rapportage genuinely mixes them in one chart: `Saldo` connects
 * through gaps the other three series never have, and no single chart-level
 * flag can express that. `curve` in practice is always uniform per chart (the
 * "Vermogen" chart sets `stepAfter` on every series), so nothing is lost by
 * keeping it alongside `connectNulls` at the series level - just gained.
 */
export function LineChart({
  rows,
  xKey,
  series,
  height = 280,
  padLeft = 64,
  formatX = String,
  formatTooltipX,
  ariaLabel,
}: {
  rows: Record<string, unknown>[];
  xKey: string;
  series: LineSeries[];
  height?: number;
  padLeft?: number;
  formatX?: (value: string) => string;
  formatTooltipX?: (value: string) => string;
  ariaLabel?: string;
}) {
  const padB = 28;
  const padT = 10;
  const [hover, setHover] = useState<number | null>(null);
  const { ref, width } = useMeasuredWidth(720);

  const numbers = rows.flatMap((row) =>
    series.map((s) => row[s.key]).filter((v): v is number => typeof v === "number"),
  );
  const max = niceBound(Math.max(...numbers, 0));
  const min = niceBound(Math.min(...numbers, 0));
  const span = max - min || 1;
  const plotH = height - padB - padT;
  // Wide enough for the widest label this chart actually draws: at a fixed guess
  // the balance chart's "01-01-2026" labels overprinted each other (measured at
  // 1440px). 6.2px is the average glyph advance of the 11px tick font; the 18px
  // is the gap left between two neighbours.
  const labelWidth =
    6.2 * Math.max(...rows.map((row) => formatX(String(row[xKey])).length), 1) + 18;
  // The last point sits on the right edge, so the plot stops half a label short
  // of it - otherwise its centred label runs off the card. Nudging the label
  // inwards instead does not work: the stride only reserves one label width
  // between neighbours, so a nudge of half a label eats straight into it
  // (measured: -20px overlap on the balance chart at every width).
  const padR = labelWidth / 2;
  const stepX = rows.length > 1 ? (width - padLeft - padR) / (rows.length - 1) : 0;

  const x = (i: number) => padLeft + i * stepX;
  const y = (v: number) => padT + ((max - v) / span) * plotH;
  const ticks = spacedTicks([max, min < 0 ? 0 : (max + min) / 2, min], y);

  /** One path per unbroken run, so a gap in the data is a gap in the line. */
  const pathFor = (s: LineSeries) => {
    const runs: string[] = [];
    let current = "";
    rows.forEach((row, i) => {
      const value = row[s.key];
      if (typeof value !== "number") {
        if (!s.connectNulls) {
          if (current) runs.push(current);
          current = "";
        }
        return;
      }
      const px = x(i);
      const py = y(value);
      if (!current) {
        current = `M${px.toFixed(1)} ${py.toFixed(1)}`;
        return;
      }
      current +=
        s.curve === "stepAfter"
          ? `H${px.toFixed(1)}V${py.toFixed(1)}`
          : `L${px.toFixed(1)} ${py.toFixed(1)}`;
    });
    if (current) runs.push(current);
    return runs.join(" ");
  };

  const labelStride = Math.max(1, Math.ceil(labelWidth / (stepX || 1)));

  return (
    <div className="bt-stack" style={{ gap: "var(--space-2)" }}>
      <div ref={ref} style={{ position: "relative" }}>
        <svg
          className="bt-chart"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={ariaLabel || "Lijndiagram"}
          onMouseLeave={() => setHover(null)}
          onMouseMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            const px = event.clientX - box.left;
            const i = Math.round((px - padLeft) / (stepX || 1));
            setHover(i >= 0 && i < rows.length ? i : null);
          }}
        >
          {ticks.map((v, i) => (
            <g key={`t${i}`}>
              <line className="bt-chart__grid" x1={padLeft} x2={width} y1={y(v)} y2={y(v)} />
              <text className="bt-chart__tick" x={padLeft - 8} y={y(v) + 4} textAnchor="end">
                {moneyWhole(v)}
              </text>
            </g>
          ))}
          {min < 0 && (
            <line className="bt-chart__baseline" x1={padLeft} x2={width} y1={y(0)} y2={y(0)} />
          )}

          {series.map((s, i) => (
            <path
              key={s.key}
              className="bt-chart__line"
              d={pathFor(s)}
              stroke={s.color || slotVar(s.slot ?? (((i % 8) + 1) as ChartSlot))}
              strokeWidth={s.width ?? 2}
            />
          ))}

          {hover !== null && (
            <line
              className="bt-chart__grid"
              x1={x(hover)}
              x2={x(hover)}
              y1={padT}
              y2={padT + plotH}
            />
          )}

          {rows.map((row, i) =>
            i % labelStride === 0 ? (
              <text
                key={`l${i}`}
                className="bt-chart__tick"
                x={x(i)}
                y={height - 8}
                textAnchor="middle"
              >
                {formatX(String(row[xKey]))}
              </text>
            ) : null,
          )}
        </svg>

        {hover !== null && (
          <TooltipLayer
            rows
            // Anchored to the highest line at this x, and flipped below it when
            // that point sits in the top third - where "above" would be clipped.
            place={
              Math.min(
                ...series
                  .map((s) => rows[hover][s.key])
                  .filter((v): v is number => typeof v === "number")
                  .map((v) => y(v)),
                padT + plotH,
              ) <
              padT + plotH / 3
                ? "below"
                : "above"
            }
            tip={{
              x: x(hover),
              y: Math.min(
                ...series
                  .map((s) => rows[hover][s.key])
                  .filter((v): v is number => typeof v === "number")
                  .map((v) => y(v)),
                padT + plotH,
              ),
              content: (
                <span className="bt-stack" style={{ gap: "2px" }}>
                  <span className="bt-tooltip__heading">
                    {(formatTooltipX ?? formatX)(String(rows[hover][xKey]))}
                  </span>
                  {series.map((s, i) => {
                    const value = rows[hover][s.key];
                    if (typeof value !== "number") return null;
                    return (
                      <span key={s.key} className="bt-tooltip__row">
                        <span
                          className="bt-tooltip__swatch"
                          style={{
                            background: s.color || slotVar(s.slot ?? (((i % 8) + 1) as ChartSlot)),
                          }}
                        />
                        <span className="bt-tooltip__label">{s.label ?? s.key}</span>
                        <span className="bt-tooltip__amount">{money(value)}</span>
                      </span>
                    );
                  })}
                </span>
              ),
            }}
          />
        )}
      </div>

      {series.length > 1 && (
        <ChartLegend
          items={series.map((s, i) => ({
            label: s.label ?? s.key,
            color: s.color || slotVar(s.slot ?? (((i % 8) + 1) as ChartSlot)),
          }))}
        />
      )}
    </div>
  );
}

/** A single-series trend line with no axes - a tiny inline chart for a
 *  stat tile or an account row. */
export function Sparkline({
  values,
  width = 120,
  height = 32,
  fill = false,
  slot = 1,
  ariaLabel,
  className = "",
  wrapClassName = "",
}: {
  values: number[];
  /** Ignored when `fill` is set. */
  width?: number;
  height?: number;
  /**
   * Measures the container and redraws the path at that width - it does not
   * stretch, so the stroke and the dot keep their size. For a StatTile, where a
   * fixed 120px left the right of the tile empty; tiles in one row share a width,
   * so the shapes stay comparable (design system v10).
   */
  fill?: boolean;
  slot?: ChartSlot;
  ariaLabel?: string;
  className?: string;
  /** Class for the fill wrapper. Ignored unless `fill`. */
  wrapClassName?: string;
}) {
  const measured = useMeasuredWidth(width);
  const drawn = fill ? measured.width : width;
  // The last point's dot (r=3 plus its 2px ring) would otherwise sit on the SVG's
  // edge and be clipped in half. The line's own start only needs half its 2px stroke,
  // so it lines up with the text above it.
  const inset = 5;
  const start = 1;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const step = values.length > 1 ? (drawn - start - inset) / (values.length - 1) : 0;
  const x = (i: number) => start + i * step;
  const y = (v: number) => height - ((v - min) / span) * (height - 2 * inset) - inset;
  const d = values
    .map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)
    .join(" ");
  const last = values.length ? values[values.length - 1] : 0;
  const svg = (
    <svg
      // `bt-chart` alone is `width: 100%`, which stretched every sparkline to its
      // column (measured: 240px at 1440, 414 at 1024, 286 at 768 - the same series,
      // three different shapes). `bt-chart--fixed` is v9's own fix for exactly this -
      // reported back and acknowledged as the export's bug, not a local workaround.
      // With `fill` the width is still exact: drawn at the measured width, never
      // stretched, so the stroke and the dot keep their size.
      className={`bt-chart bt-chart--fixed ${className}`}
      viewBox={`0 0 ${drawn} ${height}`}
      width={drawn}
      height={height}
      role="img"
      aria-label={ariaLabel || `Trend, laatste waarde ${money(last)}`}
    >
      <path className={`bt-chart__line bt-s${slot}`} d={d} />
      <circle
        className={`bt-chart__dot bt-c${slot}`}
        cx={x(values.length - 1)}
        cy={y(last)}
        r={3}
      />
    </svg>
  );
  return fill ? (
    <div ref={measured.ref} className={`bt-sparkline-fill ${wrapClassName}`}>
      {svg}
    </div>
  ) : (
    svg
  );
}

export interface LegendItem {
  label: string;
  slot?: ChartSlot;
  color?: string;
  value?: ReactNode;
}

/** The swatch + label (+ value) list beside a chart - required whenever a
 *  chart shows two or more series, per the design system's chart rules. */
export function ChartLegend({
  items,
  vertical,
  className = "",
}: {
  items: LegendItem[];
  vertical?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`bt-legend ${className}`}
      style={
        vertical
          ? { flexDirection: "column", gap: "var(--space-2)", minWidth: 0 }
          : { minWidth: 0 }
      }
    >
      {items.map((it, i) => (
        // Vertical, each row spans the legend and the amount is pushed to its right
        // edge: amounts straight after the name made a ragged column that could not be
        // compared at a glance.
        <span className="bt-legend__item" key={i} style={vertical ? { display: "flex" } : undefined}>
          <span className="bt-legend__swatch" style={{ background: it.color || slotVar(it.slot ?? ((i + 1) as ChartSlot)) }} />
          <span style={vertical ? { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } : undefined}>
            {it.label}
          </span>
          {it.value !== undefined && (
            <span className="bt-legend__value" style={vertical ? { marginLeft: "auto", paddingLeft: "var(--space-3)" } : undefined}>
              {it.value}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}
