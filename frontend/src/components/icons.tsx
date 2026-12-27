/**
 * Icons, name-based: `<Icon name="bank" />`.
 *
 * The 30 glyphs are ported from the Budget Tracker design system
 * (budget-tracker-design-system.zip, assets/Icons/ - 24px grid, 1.5px stroke, round
 * caps/joins, `currentColor` so an icon inherits the text colour around it). Twelve
 * more glyphs have no equivalent in that set (mostly page-navigation icons: this app
 * has pages the design system's icon set was never asked to cover, like Regels or
 * Terugkerend) and are redrawn here at the same 24px/1.5px/round-cap spec so nothing
 * in the navigation looks like it came from a different icon family.
 */
import type { ReactNode, SVGProps } from "react";

export type IconName =
  // Ported 1:1 from the design system.
  | "alert"
  | "arrow-down"
  | "arrow-up"
  | "bank"
  | "bars"
  | "calendar"
  | "check"
  | "chevron-down"
  | "chevron-left"
  | "chevron-right"
  | "chevron-up"
  | "close"
  | "donut"
  | "download"
  | "filter"
  | "home"
  | "info"
  | "list"
  | "minus"
  | "pencil"
  | "plus"
  | "refresh"
  | "search"
  | "settings"
  | "split"
  | "tag"
  | "target"
  | "trash"
  | "upload"
  | "wallet"
  // App-specific: no equivalent in the design system's 30, drawn at the same spec.
  | "overview"
  | "transactions"
  | "rules"
  | "help"
  | "sparkle"
  | "sun"
  | "moon"
  | "monitor"
  | "note"
  | "palette"
  | "dots"
  | "code";

const GLYPHS: Record<IconName, ReactNode> = {
  alert: (
    <>
      <path d="M12 4 2.8 20h18.4Z" />
      <path d="M12 10v4.2M12 17h.01" />
    </>
  ),
  "arrow-down": (
    <>
      <path d="M12 5v13.6" />
      <path d="M6.4 13 12 18.6 17.6 13" />
    </>
  ),
  "arrow-up": (
    <>
      <path d="M12 19V5.4" />
      <path d="M6.4 11 12 5.4 17.6 11" />
    </>
  ),
  bank: (
    <>
      <path d="M3 10 12 4.5 21 10" />
      <path d="M5.5 10v9M12 10v9M18.5 10v9" />
      <path d="M3 20h18" />
    </>
  ),
  bars: (
    <>
      <path d="M5 20v-6M11 20V8M17 20v-10" />
      <path d="M3 20h18" />
    </>
  ),
  calendar: (
    <>
      <path d="M4.5 6.5h15v13h-15Z" />
      <path d="M8 4v4M16 4v4M4.5 11h15" />
    </>
  ),
  check: <path d="m5 12.5 4.2 4.3L19 6.8" />,
  "chevron-down": <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />,
  "chevron-left": <path d="m14.5 6.5-5.5 5.5 5.5 5.5" />,
  "chevron-right": <path d="m9.5 6.5 5.5 5.5-5.5 5.5" />,
  "chevron-up": <path d="m6.5 14.5 5.5-5.5 5.5 5.5" />,
  close: <path d="M6.2 6.2 17.8 17.8M17.8 6.2 6.2 17.8" />,
  donut: (
    <>
      <path d="M12 4a8 8 0 1 0 8 8h-8Z" />
      <path d="M12 4a8 8 0 0 1 8 8" />
    </>
  ),
  download: (
    <>
      <path d="M4 20h16" />
      <path d="M12 4v11.6" />
      <path d="M7 10.6l5 5 5-5" />
    </>
  ),
  filter: <path d="M3.5 5.5h17L14 13.5V19l-4-2v-3.5Z" />,
  home: (
    <>
      <path d="M3 11 12 4l9 7" />
      <path d="M5.5 9.7V20h13V9.7" />
    </>
  ),
  info: (
    <>
      <path d="M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z" />
      <path d="M12 11v5.2M12 8h.01" />
    </>
  ),
  list: (
    <>
      <path d="M8 6h13M8 12h13M8 18h13" />
      <path d="M3.6 6h.01M3.6 12h.01M3.6 18h.01" />
    </>
  ),
  minus: <path d="M5 12h14" />,
  pencil: <path d="M4 20h4.2L20.2 8 16 3.8 4 15.8Z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  refresh: (
    <>
      <path d="M20 12a8 8 0 1 1-2.6-5.9" />
      <path d="M20.5 4.5v4h-4" />
    </>
  ),
  search: (
    <>
      <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z" />
      <path d="M16.2 16.2 21 21" />
    </>
  ),
  settings: (
    <>
      <path d="M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />
      <path d="M12 2.5v2.6M12 18.9v2.6M4.9 6.6l1.9 1.9M17.2 15.5l1.9 1.9M2.5 12h2.6M18.9 12h2.6M4.9 17.4l1.9-1.9M17.2 8.5l1.9-1.9" />
    </>
  ),
  split: (
    <>
      <path d="M4 7h4.5l7 10H20" />
      <path d="M4 17h4.5l7-10H20" />
      <path d="M17.5 4.5 20 7l-2.5 2.5" />
      <path d="M17.5 14.5 20 17l-2.5 2.5" />
    </>
  ),
  tag: (
    <>
      <path d="M4 12.2V5.2A1.2 1.2 0 0 1 5.2 4h7L20 11.8 12 19.8Z" />
      <path d="M8 8h.01" />
    </>
  ),
  target: (
    <>
      <path d="M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z" />
      <path d="M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16" />
      <path d="M9.5 7V4.5h5V7" />
      <path d="M6.2 7 7.3 20h9.4L17.8 7" />
    </>
  ),
  upload: (
    <>
      <path d="M4 20h16" />
      <path d="M12 16V4.4" />
      <path d="M7 9.4 12 4.4l5 5" />
    </>
  ),
  wallet: (
    <>
      <path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h13A2.5 2.5 0 0 1 21 8.5v8A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5Z" />
      <path d="M15.5 12.5h3" />
    </>
  ),

  overview: (
    <>
      <rect x="3" y="3" width="7" height="8" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="11" width="7" height="10" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  transactions: (
    <>
      <path d="M4 8h13" />
      <path d="m14 5 3 3-3 3" />
      <path d="M20 16H7" />
      <path d="m10 13-3 3 3 3" />
    </>
  ),
  rules: <path d="M3 5h18l-7 8v6l-4 2v-8z" />,
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.2 2.4c-.6.2-1 .8-1 1.4v.4" />
      <path d="M12 17.2h.01" />
    </>
  ),
  sparkle: (
    <>
      <path d="M12 3v4" />
      <path d="M12 17v4" />
      <path d="M3 12h4" />
      <path d="M17 12h4" />
      <path d="m5.6 5.6 2.8 2.8" />
      <path d="m15.6 15.6 2.8 2.8" />
      <path d="m18.4 5.6-2.8 2.8" />
      <path d="m8.4 15.6-2.8 2.8" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.5v2.5" />
      <path d="M12 19v2.5" />
      <path d="M4.6 4.6l1.8 1.8" />
      <path d="M17.6 17.6l1.8 1.8" />
      <path d="M2.5 12h2.5" />
      <path d="M19 12h2.5" />
      <path d="M4.6 19.4l1.8-1.8" />
      <path d="M17.6 6.4l1.8-1.8" />
    </>
  ),
  moon: <path d="M20 14.5a8.5 8.5 0 1 1-9.5-13 7 7 0 0 0 9.5 13Z" />,
  monitor: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="1.5" />
      <path d="M8 20h8" />
      <path d="M12 16v4" />
    </>
  ),
  note: (
    <>
      <path d="M5 3.5h14a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1Z" />
      <path d="M8 8h8" />
      <path d="M8 12h8" />
      <path d="M8 16h5" />
    </>
  ),
  palette: (
    <>
      <path d="M12 3a9 8 0 1 0 0 16c1.1 0 1.8-.9 1.8-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.7-1.6 1.6-1.6H16a5 4.4 0 0 0 5-4.4C21 5.7 17 3 12 3Z" />
      <circle cx="7.5" cy="11" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="10.5" cy="7.2" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="7.5" r="1.1" fill="currentColor" stroke="none" />
    </>
  ),
  dots: (
    <>
      <circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  code: (
    <>
      <path d="m9 8-4 4 4 4" />
      <path d="m15 8 4 4-4 4" />
    </>
  ),
};

export type IconProps = SVGProps<SVGSVGElement> & {
  name: IconName;
  /** 16 in chips and dense cells, 20 default, 24 in navigation. */
  size?: number;
  /** Supply only when the icon is the sole label; otherwise it stays aria-hidden. */
  title?: string;
};

export function Icon({ name, size = 20, title, className = "", ...props }: IconProps) {
  return (
    <svg
      // `bt-icon` is the system's own rule for a glyph: `flex: none` so it never
      // shrinks in a flex row, and `vertical-align: -0.2em` so it sits on the text
      // baseline. Without it every caller had to remember `shrink-0` by hand.
      className={`bt-icon ${className}`.trim()}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : "true"}
      role={title ? "img" : undefined}
      {...props}
    >
      {title && <title>{title}</title>}
      {GLYPHS[name]}
    </svg>
  );
}

Icon.glyphs = Object.keys(GLYPHS) as IconName[];
