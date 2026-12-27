import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { Amount } from "./ui";

/** One row in a list of transactions - a merchant mark, title + meta line, an
 *  optional badge, and the amount (with a running balance under it, if given).
 *  Ported from the design system's `TransactionRow`. */
export function TransactionRow({
  title,
  meta,
  amount,
  icon = "tag",
  balance,
  badge,
  selected,
  sign = "auto",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  title: ReactNode;
  /** The second line: date, account, category. Hidden at compact density. */
  meta?: ReactNode;
  amount: number;
  icon?: IconName;
  /** Running balance, shown under the amount in muted ink. */
  balance?: number;
  badge?: ReactNode;
  selected?: boolean;
  /** Pass "always" in any list that can hold both income and spending - which is
   *  most of them. */
  sign?: "auto" | "always" | "none";
}) {
  return (
    <button
      type="button"
      className={`bt-txrow ${className}`}
      aria-selected={selected === undefined ? undefined : selected}
      {...props}
    >
      <span className="bt-txrow__mark">
        <Icon name={icon} size={16} />
      </span>
      <span className="bt-txrow__body">
        <span className="bt-txrow__title">{title}</span>
        {meta && <span className="bt-txrow__meta">{meta}</span>}
      </span>
      {badge}
      <span className="bt-txrow__end">
        <Amount value={amount} sign={sign} />
        {balance != null && <Amount value={balance} sign="none" size="sm" tone="muted" />}
      </span>
    </button>
  );
}

/** The sticky date header above a run of `TransactionRow`s - "VANDAAG", "22 SEP" -
 *  with the day's total on the right. */
export function DayDivider({
  label,
  total,
  className = "",
}: {
  /** Uppercased by the stylesheet, not by you. */
  label: string;
  total?: number;
  className?: string;
}) {
  return (
    <div className={`bt-daydivider ${className}`}>
      <span>{label}</span>
      {/* A signed day total is how a person spots the day they got paid without
          reading every row, so it always carries its direction. */}
      {total != null && <Amount value={total} sign="always" size="sm" tone="muted" />}
    </div>
  );
}
