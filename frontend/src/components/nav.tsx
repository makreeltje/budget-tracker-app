import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { Icon, type IconName } from "./icons";
import { IconButton } from "./ui";

/** The sticky top bar: optional back button, a title, and right-aligned
 *  actions (usually `IconButton`s). */
export function TopBar({
  title,
  onBack,
  actions,
  scrolled,
  className = "",
}: {
  title: ReactNode;
  onBack?: () => void;
  /** IconButtons, right-aligned. */
  actions?: ReactNode;
  scrolled?: boolean;
  className?: string;
}) {
  return (
    <div className={`bt-topbar ${scrolled ? "bt-topbar--scrolled" : ""} ${className}`}>
      {onBack && <IconButton icon="chevron-left" label="Terug" onClick={onBack} />}
      {/* An `h1`, not a `span`: this bar names the page, so it *is* the page's
          heading - and a page whose only heading scrolls away has none at all for
          anyone arriving by keyboard or screen reader. */}
      <h1 className="bt-topbar__title">{title}</h1>
      {actions}
    </div>
  );
}

export interface NavItem {
  value: string;
  label: string;
  icon: IconName;
  count?: number;
  dot?: boolean;
  /**
   * Render this entry as a real router link instead of a button. Navigation
   * wants middle-click, "open in new tab" and a real href in the status bar,
   * which `onChange` alone cannot give - the same reason the design system's
   * own `Button` grows an `<a>` when handed `href`.
   *
   * `NavLink` sets `aria-current="page"` itself, and both stylesheets key their
   * active state off exactly that, so the styling needs no extra wiring.
   */
  to?: string;
  /** Match this route exactly - for "/" , which otherwise matches everything. */
  end?: boolean;
}

/** One nav entry, as a link when it has a route and a button when it does not. */
function NavEntry({
  item,
  className,
  current,
  onChange,
  children,
  title,
}: {
  item: NavItem;
  className: string;
  current: boolean;
  onChange?: (value: string) => void;
  children: ReactNode;
  title?: string;
}) {
  if (item.to) {
    return (
      <NavLink to={item.to} end={item.end} className={className} title={title}>
        {children}
      </NavLink>
    );
  }
  return (
    <button
      type="button"
      className={className}
      aria-current={current ? "page" : undefined}
      title={title}
      onClick={() => onChange?.(item.value)}
    >
      {children}
    </button>
  );
}

/** The mobile tab bar, fixed at the bottom of the screen. */
export function BottomNav({
  items,
  value,
  onChange,
  label = "Hoofdnavigatie",
  className = "",
}: {
  items: NavItem[];
  value: string;
  onChange?: (value: string) => void;
  label?: string;
  className?: string;
}) {
  return (
    <nav className={`bt-bottomnav ${className}`} aria-label={label}>
      {items.map((it) => (
        <NavEntry
          key={it.value}
          item={it}
          className="bt-bottomnav__item"
          current={it.value === value}
          onChange={onChange}
        >
          <span style={{ position: "relative", display: "flex" }}>
            <Icon name={it.icon} size={24} />
            {it.dot && <span className="bt-bottomnav__badge" />}
          </span>
          <span>{it.label}</span>
        </NavEntry>
      ))}
    </nav>
  );
}

/** The desktop side nav: grouped items, collapsible to icons-only. */
export function SideNav({
  groups,
  value,
  onChange,
  collapsed,
  header,
  label = "Hoofdnavigatie",
  className = "",
}: {
  groups: { label?: string; items: NavItem[] }[];
  value: string;
  onChange?: (value: string) => void;
  collapsed?: boolean;
  /** The product mark at the top of the column. The design system's own SideNav
   *  has no slot for one, but every screen that shows this column also has to say
   *  which app it belongs to, and the top bar beside it is busy naming the page. */
  header?: ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <nav className={`bt-sidenav ${collapsed ? "bt-sidenav--collapsed" : ""} ${className}`} aria-label={label}>
      {header}
      {groups.map((g, gi) => (
        <div key={gi}>
          {g.label && !collapsed && <div className="bt-sidenav__group">{g.label}</div>}
          {g.items.map((it) => (
            <NavEntry
              key={it.value}
              item={it}
              className="bt-sidenav__item"
              current={it.value === value}
              onChange={onChange}
              title={
                collapsed
                  ? it.count !== undefined
                    ? `${it.label} (${it.count})`
                    : it.label
                  : undefined
              }
            >
              <Icon name={it.icon} size={20} />
              {collapsed ? <span className="bt-sr">{it.label}</span> : <span>{it.label}</span>}
              {it.count !== undefined &&
                (collapsed ? (
                  // 64px has no trailing edge to put a figure on, but losing the
                  // signal entirely is worse - the count is there to say something is
                  // waiting. A dot says that much, and the exact number rides along in
                  // the title and for a screen reader. Same idiom as `BottomNav`.
                  <>
                    <span className="bt-bottomnav__badge" aria-hidden />
                    <span className="bt-sr">
                      {new Intl.NumberFormat("nl-NL").format(it.count)}
                    </span>
                  </>
                ) : (
                  <span className="bt-sidenav__count">
                    {new Intl.NumberFormat("nl-NL").format(it.count)}
                  </span>
                ))}
            </NavEntry>
          ))}
        </div>
      ))}
    </nav>
  );
}

/** An underline-style tab bar - a set of views over the same content, not a
 *  set of combinable filters (that is `Segmented`). */
export function Tabs({
  items,
  value,
  onChange,
  label,
  className = "",
}: {
  items: { value: string; label: string; count?: number }[];
  value: string;
  onChange?: (value: string) => void;
  label?: string;
  className?: string;
}) {
  return (
    <div className={`bt-tabs ${className}`} role="tablist" aria-label={label}>
      {items.map((it) => {
        const selected = it.value === value;
        return (
          <button
            key={it.value}
            type="button"
            role="tab"
            className="bt-tabs__tab"
            aria-selected={selected}
            onClick={() => onChange?.(it.value)}
          >
            {it.label}
            {it.count !== undefined && <span className="bt-tabs__count">{new Intl.NumberFormat("nl-NL").format(it.count)}</span>}
          </button>
        );
      })}
    </div>
  );
}
