// Budget Tracker — component types.
// The bundle is a classic script that defines `window.BudgetTracker`. In a Vite +
// React + TypeScript app, declare the global and destructure from it:
//
//   const { Amount, TransactionRow } = window.BudgetTracker;
//
// Amounts are always plain numbers in major units (euros), never cents and never
// strings. Formatting is the component's job, not the caller's.

import type * as React from "react";

export type Tone = "neutral" | "accent" | "positive" | "negative" | "warning" | "info";
export type AmountTone = "positive" | "negative" | "muted" | "plain";
export type AmountSize = "hero" | "lg" | "md" | "sm";
/** 1–8 are the categorical slots, assigned in order and never cycled. 0 is the Other bucket. */
export type ChartSlot = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type MeterState = "ontrack" | "near" | "over";
export type IconName =
  | "home" | "list" | "bars" | "donut" | "wallet" | "target" | "bank"
  | "plus" | "minus" | "search" | "filter" | "calendar" | "check" | "close"
  | "alert" | "info" | "settings" | "tag" | "arrow-up" | "arrow-down"
  | "chevron-up" | "chevron-down" | "chevron-left" | "chevron-right"
  | "refresh" | "upload" | "download" | "trash" | "pencil" | "split";

export interface MoneyFormatOptions {
  /** BCP-47 tag. Defaults to "nl-NL". */
  locale?: string;
  /** ISO 4217 code. Defaults to "EUR". */
  currency?: string;
  /** false drops the cents — for axis ticks and hero figures only. */
  decimals?: boolean;
}

/** Formats the absolute value; the sign is the caller's (or Amount's) job. */
export function formatMoney(value: number, opts?: MoneyFormatOptions): string;
export function formatPercent(fraction: number, locale?: string): string;
export function meterState(spent: number, limit: number, nearAt?: number): MeterState;

export interface IconProps extends React.SVGAttributes<SVGSVGElement> {
  name: IconName;
  /** 16 in chips and dense cells, 20 default, 24 in navigation. */
  size?: number;
  /** Supply only when the icon is the sole label; otherwise it stays aria-hidden. */
  title?: string;
}
export const Icon: React.FC<IconProps> & { glyphs: IconName[] };

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** One primary per view. `danger` is for destructive actions only. */
  variant?: "primary" | "secondary" | "ghost" | "danger";
  icon?: IconName;
  iconEnd?: IconName;
  /** Full width is the mobile default inside a Sheet footer. */
  fullWidth?: boolean;
  href?: string;
  as?: keyof JSX.IntrinsicElements;
}
export const Button: React.FC<ButtonProps>;

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  /** Required — becomes both aria-label and title. */
  label: string;
  bordered?: boolean;
  size?: number;
}
export const IconButton: React.FC<IconButtonProps>;

export interface Option<T = string> { value: T; label?: string; disabled?: boolean }

export interface SegmentedControlProps<T = string> {
  options: Array<Option<T> | T>;
  value: T;
  onChange?: (value: T) => void;
  /** Labels the radiogroup. Always supply one. */
  label?: string;
  className?: string;
}
export const SegmentedControl: <T extends string | number>(p: SegmentedControlProps<T>) => JSX.Element;

interface FieldBase {
  label?: string;
  help?: string;
  /** Present error text puts the field in its invalid state and wires aria-describedby. */
  error?: string;
  invalid?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export interface TextFieldProps extends FieldBase, Omit<React.InputHTMLAttributes<HTMLInputElement>, "className" | "style"> {
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  /** Sets the mono family — for IBANs, references and import filenames. */
  mono?: boolean;
}
export const TextField: React.FC<TextFieldProps>;

export interface AmountInputProps extends FieldBase, Omit<React.InputHTMLAttributes<HTMLInputElement>, "className" | "style"> {
  /** "cell" is the borderless grid variant: no affix, no direction switch,
   *  --row-h tall, for editing amounts inside a table. Pass `label` for its
   *  accessible name. */
  variant?: "cell";
  currencySymbol?: string;
  /** Renders the in/out switch. Keep the typed value unsigned and read direction from here. */
  direction?: "in" | "out";
  onDirectionChange?: (d: "in" | "out") => void;
}
export const AmountInput: React.FC<AmountInputProps>;

export interface SelectProps extends FieldBase, Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "className" | "style"> {
  options: Array<Option | string>;
  placeholder?: string;
}
export const Select: React.FC<SelectProps>;

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  label?: string;
  indeterminate?: boolean;
}
export const Checkbox: React.FC<CheckboxProps>;
export const Switch: React.FC<Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & { label?: string }>;

export interface AmountProps extends MoneyFormatOptions {
  /** Major units. Negative means money out. */
  value: number;
  size?: AmountSize;
  /**
   * "auto" shows a minus on negatives only — the default.
   * "always" shows + and − and is for lists where both directions appear.
   * "none" drops the sign and is for balances, limits and totals.
   */
  sign?: "auto" | "always" | "none";
  /** Overrides the tone derived from the sign. */
  tone?: AmountTone;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
}
export const Amount: React.FC<AmountProps> & { format: typeof formatMoney };

export interface CategoryChipProps {
  label?: React.ReactNode;
  /** A category's own colour. Chart slots are for charts — pass any token here. */
  color?: string;
  icon?: IconName;
  /** Set for a filter pill; omit for a plain label. */
  pressed?: boolean;
  onClick?: React.MouseEventHandler;
  className?: string;
  children?: React.ReactNode;
}
export const CategoryChip: React.FC<CategoryChipProps>;

export interface BadgeProps {
  tone?: Tone;
  /** Required whenever the badge carries a state, so meaning never rests on colour. */
  icon?: IconName;
  children?: React.ReactNode;
  className?: string;
}
export const Badge: React.FC<BadgeProps>;

export interface ProgressMeterProps {
  spent: number;
  limit: number;
  /** Category or budget name — goes into the accessible label. */
  label?: string;
  /** Fraction at which the meter turns to `near`. Default 0.85. */
  nearAt?: number;
  /** Overrides the derived state. */
  state?: MeterState;
  /** A reference amount drawn as a tick, e.g. last month's spend. */
  marker?: number;
  /** false hides the figure row above the track — use inside BudgetCard. */
  showLegend?: boolean;
  /** false hides the remainder line below the track. */
  caption?: boolean;
  className?: string;
  style?: React.CSSProperties;
}
export const ProgressMeter: React.FC<ProgressMeterProps>;

export interface TransactionRowProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  title: React.ReactNode;
  /** The second line: date, account, category. Hidden at compact density. */
  meta?: React.ReactNode;
  amount: number;
  icon?: IconName;
  /** Running balance, shown under the amount in muted ink. */
  balance?: number;
  badge?: React.ReactNode;
  selected?: boolean;
  sign?: AmountProps["sign"];
}
export const TransactionRow: React.FC<TransactionRowProps>;

export interface DayDividerProps {
  /** "Vandaag", "22 sep" — uppercased by the stylesheet, not by you. */
  label: string;
  /** Day total, shown with an explicit + or −. */
  total?: number;
  className?: string;
}
export const DayDivider: React.FC<DayDividerProps>;

export interface BudgetCardProps {
  category: string;
  color?: string;
  spent: number;
  limit: number;
  nearAt?: number;
  className?: string;
}
export const BudgetCard: React.FC<BudgetCardProps>;

export interface AccountCardProps extends React.HTMLAttributes<HTMLElement> {
  name: string;
  /** The dense presentation: 28px mark, no IBAN. For more than about five
   *  accounts below bp-md. From bp-md up, accounts are a DataTable. */
  compact?: boolean;
  iban?: string;
  balance: number;
  /** Two letters when the bank has no mark to show. */
  initials?: string;
  icon?: IconName;
  badge?: React.ReactNode;
  onClick?: React.MouseEventHandler;
}
export const AccountCard: React.FC<AccountCardProps>;

export interface StatTileProps {
  label: string;
  value: number;
  size?: AmountSize;
  /**
   * REQUIRED. There is no safe default: a net figure can land either side of
   * zero, and defaulting to "auto" silently rendered a loss as a gain.
   * "always" for a net figure · "none" for a balance, total or limit ·
   * "auto" for a cost that is only ever negative.
   */
  sign: AmountProps["sign"];
  tone?: AmountTone;
  /** Signed fraction, e.g. -0.12 for 12% down. */
  delta?: number;
  /** Which direction is good. Spending tiles pass "down". */
  deltaGoodWhen?: "up" | "down";
  deltaTone?: "positive" | "negative";
  caption?: React.ReactNode;
  /** Expected end-of-period figure, on a second line under the delta. */
  projection?: number;
  projectionLabel?: string;
  /** An `Explain`, placed beside the label. */
  explain?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}
export const StatTile: React.FC<StatTileProps>;

export interface Column<R = any> {
  key: string;
  header: React.ReactNode;
  /** Right-aligns and applies tabular numerals. Every money column sets this. */
  numeric?: boolean;
  width?: string | number;
  sortable?: boolean;
  render?: (row: R) => React.ReactNode;
  /** Renders this column's cell in the footer, when it differs from `render`. */
  footer?: (row: R) => React.ReactNode;
}
export interface DataTableProps<R = any> {
  columns: Column<R>[];
  rows: R[];
  /** Describes the table for screen readers. */
  caption?: string;
  sort?: { key: string; dir: "asc" | "desc" };
  onSort?: (key: string) => void;
  onRowClick?: (row: R) => void;
  selectedId?: string | number;
  /** Pins the first column while the rest scrolls. Any table wider than the screen wants this. */
  stickyFirst?: boolean;
  /** Total rows, rendered through the same columns into a real <tfoot>. A column
   *  can supply `footer(row)` to render its own total differently. */
  footer?: R[];
  className?: string;
  style?: React.CSSProperties;
}
export const DataTable: <R>(p: DataTableProps<R>) => JSX.Element;

export interface BarSegment { key: string; value: number; slot?: ChartSlot }
export interface BarDatum {
  label: string;
  /** single-series */
  value?: number;
  slot?: ChartSlot;
  /** stacked: segments sum into one bar */
  segments?: BarSegment[];
  /** grouped: bars sit side by side within the band — income vs expenses per month */
  bars?: BarSegment[];
}
export interface BarChartProps {
  data: BarDatum[];
  /** "polarity" paints by sign around a zero line — for cash flow. */
  tone?: "categorical" | "polarity";
  height?: number;
  width?: number;
  padLeft?: number;
  ticks?: number[];
  title?: string;
  ariaLabel?: string;
  /** Required for two or more series. */
  legend?: React.ReactNode;
}
export const BarChart: React.FC<BarChartProps>;

export interface DonutDatum { label: string; value: number; slot?: ChartSlot }
export interface DonutChartProps {
  data: DonutDatum[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerValue?: number;
  ariaLabel?: string;
}
export const DonutChart: React.FC<DonutChartProps>;

export interface SparklineProps {
  values: number[];
  /**
   * Measures the container and redraws the path at that width — it does not
   * stretch, so the stroke and the dot keep their size. Use it inside a
   * StatTile, where a fixed 120px leaves the right of the tile empty. Tiles in
   * one row share a width, so the shapes stay comparable.
   */
  fill?: boolean;
  /** Class for the fill wrapper. Ignored unless `fill`. */
  wrapClassName?: string;
  /** Ignored when `fill` is set. Default 120. */
  width?: number;
  height?: number;
  slot?: ChartSlot;
  ariaLabel?: string;
  className?: string;
}
export const Sparkline: React.FC<SparklineProps>;

export interface LegendItem { label: string; slot?: ChartSlot; color?: string; value?: React.ReactNode }
export const ChartLegend: React.FC<{ items: LegendItem[]; vertical?: boolean; className?: string }>;

export interface BannerProps {
  tone?: "info" | "positive" | "warning" | "negative";
  title?: string;
  icon?: IconName;
  /** A Button, usually ghost. */
  action?: React.ReactNode;
  onDismiss?: () => void;
  children?: React.ReactNode;
  className?: string;
}
export const Banner: React.FC<BannerProps>;

export interface EmptyStateProps {
  title: string;
  icon?: IconName;
  action?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}
export const EmptyState: React.FC<EmptyStateProps>;

export const Skeleton: React.FC<{
  width?: number | string;
  height?: number | string;
  circle?: boolean;
  className?: string;
  style?: React.CSSProperties;
}>;

export const TopBar: React.FC<{
  title: React.ReactNode;
  onBack?: () => void;
  /** IconButtons, right-aligned. */
  actions?: React.ReactNode;
  scrolled?: boolean;
  className?: string;
}>;

export interface NavItem { value: string; label: string; icon: IconName; count?: number; dot?: boolean }
export const BottomNav: React.FC<{
  items: NavItem[];
  value: string;
  onChange?: (value: string) => void;
  label?: string;
  className?: string;
}>;
export const SideNav: React.FC<{
  groups: Array<{ label?: string; items: NavItem[] }>;
  value: string;
  onChange?: (value: string) => void;
  collapsed?: boolean;
  label?: string;
  className?: string;
}>;
export const Tabs: React.FC<{
  items: Array<{ value: string; label: string; count?: number }>;
  value: string;
  onChange?: (value: string) => void;
  label?: string;
  className?: string;
}>;

export const Sheet: React.FC<{
  /** "bottom" below bp-md, "dialog" from bp-md up. Pick from width, not user agent. */
  variant?: "bottom" | "dialog";
  title: string;
  onClose?: () => void;
  /** Buttons; they stretch on mobile and right-align from bp-md. */
  footer?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}>;

/* ======================================================================
   Added after the first real app was built on the system.
   ====================================================================== */

export interface MenuItem {
  value?: string;
  label?: React.ReactNode;
  icon?: IconName;
  /** Right-aligned, muted, tabular — a shortcut or a count. */
  hint?: React.ReactNode;
  /** "danger" is the destructive variant. Put it last, after a separator. */
  tone?: "danger";
  disabled?: boolean;
  onSelect?: () => void;
  /** A rule between groups. Every other field is ignored. */
  separator?: boolean;
}
export const Menu: React.FC<{
  items: MenuItem[];
  onSelect?: (value: string | undefined, item: MenuItem) => void;
  /** Replaces the default IconButton trigger. */
  trigger?: React.ReactElement;
  /** Accessible name for the trigger and the menu. Default "Meer acties". */
  label?: string;
  icon?: IconName;
  align?: "start" | "center" | "end";
  bordered?: boolean;
  /** Opens on mount. For previews and documentation, not for app code. */
  defaultOpen?: boolean;
  className?: string;
}>;

export const Modal: React.FC<{
  title: string;
  /** false makes the scrim and Escape inert. Correct only when there is no safe
   *  default — otherwise let people out. */
  dismissible?: boolean;
  onClose?: () => void;
  /** Actions in reading order: cancel first, confirm last. */
  footer?: React.ReactNode;
  /** "wide" widens to size-content-max, for an impact table. */
  size?: "wide";
  tone?: "danger" | "info";
  id?: string;
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}>;

export interface ConfirmOptions {
  title: string;
  /** The consequence. Say what survives as well as what goes. */
  body?: React.ReactNode;
  /** The verb — "Ontkoppelen", not "OK". */
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger";
  dismissible?: boolean;
}
export const ConfirmDialog: React.FC<ConfirmOptions & {
  open?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
  children?: React.ReactNode;
}>;
/** Render `dialog`; `await confirm({...})`. Never window.confirm. */
export function useConfirm(): {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  dialog: React.ReactElement | null;
  pending: boolean;
};

export type ToastTone = "info" | "positive" | "warning" | "negative";
export interface ToastInput {
  tone?: ToastTone;
  title?: string;
  body?: React.ReactNode;
  icon?: IconName;
  /** ms. 0 makes it persistent — use only in documentation. Default 5000. */
  duration?: number;
  /** "Ongedaan maken". The undo that makes a bulk destructive action safe. */
  actionLabel?: string;
  onAction?: () => void;
  id?: string;
}
export const Toast: React.FC<ToastInput & { onDismiss?: () => void; children?: React.ReactNode; className?: string }>;
export const ToastHost: React.FC<{
  toasts: Array<ToastInput & { id: string }>;
  onDismiss?: (id: string) => void;
  /** "top" on mobile, to clear the BottomNav. */
  placement?: "bottom" | "top";
  label?: string;
  className?: string;
}>;
/** Queue with a stack limit; the oldest falls off. */
export function useToasts(opts?: { limit?: number; duration?: number }): {
  toasts: Array<ToastInput & { id: string }>;
  push: (t: ToastInput) => string;
  dismiss: (id: string) => void;
  clear: () => void;
};

/** The (i) that replaces `title` for explanatory text. */
export const Explain: React.FC<{
  children?: React.ReactNode;
  title?: string;
  /** Accessible name for the trigger. Default "Uitleg". */
  label?: string;
  align?: "start" | "center" | "end";
  icon?: IconName;
  size?: number;
  defaultOpen?: boolean;
  id?: string;
  className?: string;
}>;

export interface FieldRenderArgs {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
  "aria-describedby": string | undefined;
}
export const Field: React.FC<{
  label?: string;
  help?: string;
  error?: string;
  invalid?: boolean;
  /** An `Explain`, beside the label. */
  explain?: React.ReactNode;
  id?: string;
  /**
   * A FUNCTION, deliberately. Cloning the child to attach aria-describedby
   * silently does nothing when the child is a wrapper rather than the input —
   * only the caller knows where the focusable element is.
   *   {(f) => <DatePicker id={f.id} aria-describedby={f.describedBy} />}
   */
  children: ((f: FieldRenderArgs) => React.ReactNode) | React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}>;

export interface RadioOption<T = string> {
  value: T;
  label?: React.ReactNode;
  /** The second line. This is the reason to use RadioGroup over SegmentedControl. */
  help?: React.ReactNode;
  trailing?: React.ReactNode;
  disabled?: boolean;
}
export const RadioGroup: <T extends string | number>(p: {
  options: RadioOption<T>[];
  value: T;
  onChange?: (value: T) => void;
  label?: string;
  name?: string;
  horizontal?: boolean;
  className?: string;
}) => JSX.Element;

export interface ComboOption<T = string> {
  value: T;
  label?: string;
  /** Right-aligned and tabular — a count, a limit. */
  hint?: React.ReactNode;
  /** The category dot. Use the same token the charts use for that category. */
  color?: string;
  disabled?: boolean;
}
/** Past about 12 options, or any list that grows with the person's data. */
export const Combobox: <T extends string | number>(p: {
  options: ComboOption<T>[];
  value: T;
  onChange?: (value: T, option: ComboOption<T>) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  invalid?: boolean;
  defaultOpen?: boolean;
  id?: string;
  "aria-describedby"?: string;
  className?: string;
}) => JSX.Element;

export type ISODate = string;             /** "YYYY-MM-DD" */
export interface DateRange { from: ISODate | null; to: ISODate | null }
/** Displays dd-mm-jjjj always; value and onChange are ISO strings. */
export const DatePicker: React.FC<{
  value?: ISODate | DateRange;
  onChange?: (value: any) => void;
  range?: boolean;
  min?: ISODate;
  max?: ISODate;
  locale?: string;
  placeholder?: string;
  label?: string;
  disabled?: boolean;
  invalid?: boolean;
  align?: "start" | "center" | "end";
  defaultOpen?: boolean;
  id?: string;
  "aria-describedby"?: string;
  className?: string;
}>;
export function formatDate(iso: ISODate): string;
export function toISODate(d: Date): ISODate;
export function parseISODate(iso: ISODate): Date | null;

export interface DroppedFile { name: string; size?: number; error?: string }
export const FileDropzone: React.FC<{
  /** You own the list; the component renders it. Push rejects back with `error`. */
  files?: DroppedFile[];
  onFiles?: (files: File[]) => void;
  onRemove?: (file: DroppedFile, index: number) => void;
  accept?: string;
  multiple?: boolean;
  title?: string;
  hint?: string;
  invalid?: boolean;
  "aria-describedby"?: string;
  className?: string;
}>;

export const LoadMore: React.FC<{
  loaded: number;
  total: number;
  onLoad?: () => void;
  loading?: boolean;
  /** What is being counted, for the end state: "transacties". */
  noun?: string;
  label?: string;
  loadingLabel?: string;
  doneLabel?: string;
  id?: string;
  className?: string;
}>;

/** A heading and its content. There is no Card — see the README. */
export const Section: React.FC<{
  title: React.ReactNode;
  /** A period, a scope, a count. */
  caption?: React.ReactNode;
  actions?: React.ReactNode;
  explain?: React.ReactNode;
  children?: React.ReactNode;
  id?: string;
  className?: string;
  style?: React.CSSProperties;
}>;
/** A flex column at space-6. That is the whole component. */
export const Sections: React.FC<{ children?: React.ReactNode; className?: string; style?: React.CSSProperties }>;

/** Border + radius + overflow:hidden around a stack of rows. The clip is the point. */
export const ListFrame: React.FC<{
  header?: React.ReactNode;
  footer?: React.ReactNode;
  /** Edge to edge: drops the side borders and radius. For below bp-md. */
  flush?: boolean;
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}>;

export interface LineSeries {
  key: string;
  slot?: ChartSlot;
  /** One per label. `null` is a gap. */
  values: Array<number | null>;
}
export const LineChart: React.FC<{
  labels: string[];
  series: LineSeries[];
  /**
   * "stepAfter" for a balance — it changes on the day of a transaction and is
   * flat until the next one. Linear (the default) is for genuine flows.
   */
  curve?: "linear" | "stepAfter";
  /** Draws through gaps. Only honest when missing means "unchanged". */
  connectNulls?: boolean;
  width?: number;
  height?: number;
  padLeft?: number;
  ticks?: number[];
  title?: string;
  ariaLabel?: string;
  /** Required for two or more series. */
  legend?: React.ReactNode;
}>;

export const Portal: React.FC<{ children?: React.ReactNode; container?: Element }>;
