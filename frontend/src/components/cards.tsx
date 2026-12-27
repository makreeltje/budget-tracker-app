import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { Amount, CategoryChip, ProgressMeter, meterState } from "./ui";

/** A category's spend against its limit for the month - a `CategoryChip` +
 *  remaining amount up top, a `ProgressMeter` underneath. Ported from the
 *  design system's `BudgetCard`. */
export function BudgetCard({
  category,
  color,
  spent,
  limit,
  nearAt,
  showLimit = false,
  children,
  className = "",
}: {
  category: string;
  color?: string;
  spent: number;
  limit: number;
  nearAt?: number;
  /** The budget screen has the limit in its own amount field; elsewhere the card is
   *  the only place it could be read. */
  showLimit?: boolean;
  /** Under the meter. The budget screen puts the month's own amount field here. */
  children?: ReactNode;
  className?: string;
}) {
  const state = meterState(spent, limit, nearAt);
  return (
    <div className={`bt-card ${className}`} style={{ padding: "var(--space-3) var(--space-4)" }}>
      <div className="bt-card__head" style={{ alignItems: "center", marginBottom: "var(--space-2)" }}>
        <CategoryChip label={category} color={color} />
        {/* What is *left*, not what was spent: "€ 267,60 over" is the figure a person
            makes a decision with. `sign="none"` because a remainder is a total, and
            the meter under it says the same thing a second time in words. */}
        <Amount
          value={limit - spent}
          sign="none"
          size="lg"
          tone={state === "over" ? "negative" : "plain"}
        />
      </div>
      <ProgressMeter
        spent={spent}
        limit={limit}
        label={category}
        nearAt={nearAt}
        showLegend={false}
        captionLimit={showLimit}
      />
      {children}
    </div>
  );
}

/** A bank account: mark (icon or initials), name + IBAN, balance + optional
 *  badge. Interactive (a button) when `onClick` is given. */
export function AccountCard({
  name,
  iban,
  balance,
  initials,
  icon,
  badge,
  compact = false,
  onClick,
  className = "",
  ...props
}: React.HTMLAttributes<HTMLElement> & {
  name: string;
  iban?: string;
  /** Omitted when there is no balance to show, e.g. a missing opening balance. */
  balance?: number;
  /** Two letters when the bank has no mark to show. */
  initials?: string;
  icon?: IconName;
  badge?: ReactNode;
  /** Past about five accounts, inside a `ListFrame`: smaller mark, no IBAN. */
  compact?: boolean;
  onClick?: React.MouseEventHandler;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      className={`bt-account ${compact ? "bt-account--compact" : ""} ${className}`}
      onClick={onClick}
      {...props}
    >
      <span className="bt-account__mark">{icon ? <Icon name={icon} size={20} /> : initials || "??"}</span>
      <span style={{ flex: "1 1 auto", minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" }}>
        <span className="bt-account__name">{name}</span>
        {iban && <span className="bt-account__iban">{iban}</span>}
      </span>
      <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "var(--space-1)" }}>
        {balance !== undefined && (
          <Amount value={balance} signed={false} size="lg" tone={balance < 0 ? "negative" : "plain"} />
        )}
        {badge}
      </span>
    </Tag>
  );
}

/**
 * A single figure with a label, optional trend and caption - the building block of a
 * stats row.
 *
 * `deltaGoodWhen` is what keeps this honest: spending going *down* is good, income
 * going down is not. A cost tile passes `deltaGoodWhen="down"` and the arrow keeps
 * pointing down while the number turns positive - direction and judgement are separate
 * channels, so a 12% drop in spending is never coloured red.
 */
export function StatTile({
  label,
  value,
  display,
  size = "lg",
  sign = "none",
  tone,
  delta,
  deltaLabel,
  deltaGoodWhen = "up",
  deltaTone,
  caption,
  children,
  className = "",
  style,
}: {
  /** A node rather than a string: several tiles put an `Explain` beside the label,
   *  and as `children` it landed on a line of its own under the figure. */
  label: ReactNode;
  value?: number;
  /**
   * Shown instead of the amount. The one addition to the design system's own props,
   * for the figure that has no number at all: the budget tile reads "—" until a
   * budget exists, and `Amount` would turn that into a confident "€ 0,00".
   */
  display?: ReactNode;
  size?: "hero" | "lg" | "md" | "sm";
  /** "always" on a net figure that can go either way; "none" on totals and balances. */
  sign?: "auto" | "always" | "none";
  tone?: "positive" | "negative" | "muted" | "plain";
  /** Signed fraction, e.g. -0.12 for 12% down. */
  delta?: number;
  /**
   * Replaces the percentage the delta would print, for the case where a percentage
   * would lie: against a near-empty baseline it explodes. The arrow, the colour and
   * the `deltaGoodWhen` logic stay exactly the same - only the unit changes.
   */
  deltaLabel?: string;
  /** Which direction is good. Spending tiles pass "down". */
  deltaGoodWhen?: "up" | "down";
  deltaTone?: "positive" | "negative";
  /** Names the comparison - a delta with no baseline is noise. */
  caption?: ReactNode;
  /** A `Sparkline`, a small meter, or one more line of context under the foot. */
  children?: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const resolvedDeltaTone =
    deltaTone ??
    (delta !== undefined ? (deltaGoodWhen === "down" ? (delta <= 0 ? "positive" : "negative") : delta >= 0 ? "positive" : "negative") : undefined);
  return (
    <div className={`bt-stat ${className}`} style={style}>
      <span className="bt-stat__label">{label}</span>
      {display ?? <Amount value={value ?? 0} sign={sign} size={size} tone={tone} />}
      {(delta !== undefined || caption) && (
        <span className="bt-stat__foot">
          {delta !== undefined && (
            <>
              <Icon name={delta >= 0 ? "arrow-up" : "arrow-down"} size={14} />
              <span style={{ color: `var(--${resolvedDeltaTone})`, fontVariantNumeric: "tabular-nums" }}>
                {deltaLabel ??
                  new Intl.NumberFormat("nl-NL", { style: "percent", maximumFractionDigits: 0 }).format(Math.abs(delta))}
              </span>
            </>
          )}
          {caption && <span>{caption}</span>}
        </span>
      )}
      {children}
    </div>
  );
}
