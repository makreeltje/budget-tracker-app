import {
  cloneElement,
  forwardRef,
  isValidElement,
  useCallback,
  useId,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { MONTHS_LONG, formatDate, money, toNumber } from "../lib/format";
import { Icon, type IconName } from "./icons";

/** True minus (U+2212), not a hyphen - see Amount below. */
const MINUS = "−";

/** Live answer to a media query. The design system picks layouts from the
 *  available width - "never from the user agent" - so every breakpoint decision
 *  in a component goes through this rather than through a CSS class that only
 *  hides things: a `DataTable` that is display:none still builds every row. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = () => setMatches(list.matches);
    setMatches(list.matches);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

/** Below `bp-md` (768px): one column, `TransactionRow` lists, bottom sheets. */
export const useIsMobile = () => useMediaQuery("(max-width: 767px)");

/**
 * For the two portalled pickers (Select, Combobox) on a touch screen. Their panel is
 * `position: fixed` and re-placed on every scroll event, which lags behind iOS
 * momentum scrolling: reported on an iPhone as the page scrolling along while the
 * list drifted away at another speed. So the page is frozen while one is open, and
 * the caller skips focusing the search field - that would open the keyboard, which
 * scrolls the page by itself. Returns whether this is a touch screen.
 */
function useTouchPicker(open: boolean): boolean {
  const coarse = useMediaQuery("(pointer: coarse)");
  useEffect(() => {
    if (!open || !coarse) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, [open, coarse]);
  return coarse;
}

/** From `bp-lg` (1024px) the transaction table earns its category and account
 *  columns; below it they are dropped rather than squeezed. */
export const useIsWide = () => useMediaQuery("(min-width: 1024px)");

/** Close a popover on navigation, on Escape, and on a click outside it. */
export function useDismiss(open: boolean, close: () => void) {
  const container = useRef<HTMLDivElement>(null);
  const location = useLocation();

  useEffect(() => close(), [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    const onClick = (event: MouseEvent) => {
      if (!container.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open, close]);

  return container;
}

/**
 * Shared machinery behind every portalled overlay (Menu, Explain, DatePicker,
 * Combobox): fixed-to-the-viewport positioning that flips above the trigger when
 * there is no room below, clamped into the viewport on both axes. Fixed rather
 * than absolute is what stops an `overflow:hidden` ancestor - a ListFrame, a
 * scrolling table, a Sheet - from clipping the panel. Ported from the design
 * system's own `useAnchor`, which every overlay component in the export shares.
 */
const VIEWPORT_PAD = 8;

function useAnchor(
  anchorRef: RefObject<HTMLElement | null>,
  open: boolean,
  opts: { align?: "start" | "center" | "end"; gap?: number; matchWidth?: boolean } = {},
) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width?: number; placement: "top" | "bottom" } | null>(
    null,
  );
  const align = opts.align ?? "start";
  const gap = opts.gap ?? 6;

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    const place = () => {
      const a = anchorRef.current;
      const p = panelRef.current;
      if (!a || !p) return;
      const r = a.getBoundingClientRect();
      const pw = p.offsetWidth;
      const ph = p.offsetHeight;
      const roomBelow = window.innerHeight - r.bottom - gap - VIEWPORT_PAD;
      const roomAbove = r.top - gap - VIEWPORT_PAD;
      const flip = ph > roomBelow && roomAbove > roomBelow;
      let top = flip ? r.top - gap - ph : r.bottom + gap;
      top = Math.max(VIEWPORT_PAD, Math.min(top, window.innerHeight - ph - VIEWPORT_PAD));
      let left = align === "end" ? r.right - pw : align === "center" ? r.left + r.width / 2 - pw / 2 : r.left;
      left = Math.max(VIEWPORT_PAD, Math.min(left, window.innerWidth - pw - VIEWPORT_PAD));
      setPos({
        top: Math.round(top),
        left: Math.round(left),
        width: opts.matchWidth ? Math.round(r.width) : undefined,
        placement: flip ? "top" : "bottom",
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, align, gap, opts.matchWidth]);

  return {
    panelRef,
    placement: pos?.placement ?? "bottom",
    style: pos
      ? ({ position: "fixed", top: pos.top, left: pos.left, width: pos.width } as const)
      : ({ position: "fixed", top: -9999, left: -9999 } as const),
  };
}

/** Multi-ref sibling of `useDismiss` above, for a trigger and a portalled panel
 *  that are no longer DOM-adjacent. */
function useDismissRefs(refs: RefObject<HTMLElement | null>[], active: boolean, onClose: () => void) {
  const location = useLocation();
  useEffect(() => onClose(), [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!active) return;
    const inside = (target: Node) => refs.some((ref) => ref.current?.contains(target));
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onDown = (event: Event) => {
      if (!inside(event.target as Node)) onClose();
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("touchstart", onDown, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("touchstart", onDown, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, onClose]);
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Moves focus in, keeps Tab inside, and puts focus back where it came from. */
function useFocusTrap(ref: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const prev = document.activeElement as HTMLElement | null;
    const node = ref.current;
    const first = node?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? node)?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !ref.current) return;
      const items = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      prev?.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
}

/** Roving active index for a list of options (Menu, Combobox). Returns a keydown
 *  handler for the element that owns the keyboard - the trigger or the search
 *  input - not for the list itself. */
function useListKeys(count: number, active: number, setActive: (i: number) => void, onPick: (i: number) => void, onClose?: () => void) {
  return (event: React.KeyboardEvent) => {
    if (!count) {
      if (event.key === "Escape") onClose?.();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((active + 1) % count);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((active - 1 + count) % count);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActive(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActive(count - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      if (active >= 0) {
        event.preventDefault();
        onPick(active);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      onClose?.();
    }
  };
}

/**
 * A page section: a heading, an optional note, and the thing itself.
 *
 * This is what the design system uses instead of a box around everything. Its own
 * previews build a section as `stack(gap: space-2)` of a 16px heading, a caption and
 * the content, with `space-6` between sections - and `bt-card` appears exactly once in
 * the whole bundle, inside `BudgetCard`. A card there is one *thing* (a budget, an
 * account) that tiles in a grid, not a wrapper around a page section.
 *
 * That distinction is also what the repeated "blok in blok" reports were about: a
 * `DataTable` brings its own surface, border and radius, so putting one inside a
 * bordered card draws two boxes around the same content.
 */
export function Section({
  title,
  note,
  action,
  explain,
  id,
  children,
  className = "",
  style,
}: {
  title: ReactNode;
  /** One short line under the heading - what the section is measured over, usually. */
  note?: ReactNode;
  action?: ReactNode;
  /** An `Explain`, placed beside the title - not tucked into `note`, which is
   *  smaller, muted text a reader may never look at. Several sections did that
   *  before this prop existed (see docs/roadmap.md, fase G); this is the fix. */
  explain?: ReactNode;
  id?: string;
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const autoId = useId();
  const titleId = `${id || autoId}-title`;
  return (
    <section className={`bt-section ${className}`} style={style} aria-labelledby={titleId}>
      <div className="bt-section__head">
        <div className="bt-section__heading">
          <h2 className="bt-section__title" id={titleId}>
            {title}
            {explain}
          </h2>
          {note && <p className="bt-section__caption">{note}</p>}
        </div>
        {action && <div className="bt-section__actions">{action}</div>}
      </div>
      <div className="bt-section__body">{children}</div>
    </section>
  );
}

/** A flex column at `space-6` - the rhythm a screen's `Section`s sit in. Most
 *  pages still write that gap by hand (`bt-stack` + an inline style); this is
 *  the named version, available for a page being touched anyway. */
export function Sections({
  children,
  className = "",
  style,
}: {
  children?: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={`bt-sections ${className}`} style={style}>
      {children}
    </div>
  );
}

/**
 * The one box around a stack of rows.
 *
 * `DataTable` brings its own; a list of `bt-txrow`s does not, and the design system's
 * own transaction-list preview wraps exactly this around them: a `border-default`
 * outline, `radius-md`, and `overflow: hidden` so the first and last row clip to the
 * corners. It is not a `Card` - there is no title, no padding and no second surface,
 * only the frame the rows need.
 */
export function ListFrame({
  header,
  footer,
  flush = false,
  children,
  className = "",
  style,
}: {
  header?: ReactNode;
  footer?: ReactNode;
  /** Edge to edge: drops the side borders and radius. For below `bp-md`, where
   *  the page gutter already reads as the frame. */
  flush?: boolean;
  children?: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={`bt-listframe ${flush ? "bt-listframe--flush" : ""} ${className}`} style={style}>
      {header && <div className="bt-listframe__head">{header}</div>}
      {children}
      {footer && <div className="bt-listframe__foot">{footer}</div>}
    </div>
  );
}

export function Card({
  title,
  action,
  children,
  className = "",
  tone = "raised",
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /**
   * `recessed` sinks the card into the page instead of lifting it off, for the odd
   * panel that does not behave like its neighbours.
   *
   * A prop rather than something a caller passes through `className`: `bg-surface-base`
   * and the default `bg-surface-raised` are equally specific, so which one wins is
   * decided by their order in the generated stylesheet, not by the order in the class
   * attribute. Passing `className="bg-surface-base"` silently did nothing at all.
   */
  tone?: "raised" | "recessed";
}) {
  return (
    // `bt-card` brings the surface, the border, the radius and one padding for the
    // whole card; `bt-card__head` is a plain flex row with no rule under it. This used
    // to be a bordered <header> with its own padding above a separately padded body,
    // which is a box drawn inside a box - the thing the rebuild is getting rid of.
    // The title is `bt-card__title` (20px), which is what the system calls a card
    // title; it was 14px here, one step below the section headings inside the card.
    //
    // min-w-0: as a grid or flex item a section defaults to min-width:auto, which
    // refuses to shrink below its own min-content width. On a phone that made the
    // dashboard's budget card 470px wide in a 390px viewport and dragged the whole
    // page into sideways scrolling.
    <section
      className={`bt-card min-w-0 ${
        // Colour alone does not carry this: in the light theme canvas and surface are
        // three percent apart and the difference simply is not visible. The dashed edge
        // is a difference in *shape*, which survives both themes.
        tone === "recessed" ? "border-dashed border-border-subtle bg-surface-base" : ""
      } ${className}`}
    >
      {(title || action) && (
        <div className="bt-card__head" style={{ marginBottom: "var(--space-4)" }}>
          <h2 className="bt-card__title">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * One button, five weights - pick by *role*, not by how it should look, so the same
 * kind of action looks the same on every page:
 *
 * - `primary`   the single main action of a page, form or dialog ("Nieuwe categorie").
 * - `secondary` (default) a normal action in a page header or toolbar ("Exporteren").
 * - `ghost`     a low-emphasis action inside a table row ("Bewerken", "Bevestigen").
 * - `dangerGhost` the destructive action inside a table row ("Verwijderen") - same
 *   text weight as its neighbours so rows stay calm, red only to mark what it does.
 * - `danger`    a destructive action that is the point of the screen or dialog
 *   ("Import terugdraaien", the confirm button in a delete dialog).
 *
 * The rule of thumb: inside a table row everything is ghost; outside one, nothing is.
 */
type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "dangerGhost" | "danger";
  size?: "sm" | "md";
  icon?: IconName;
  iconEnd?: IconName;
};

const BUTTON_VARIANTS = ["primary", "secondary", "ghost", "dangerGhost", "danger"] as const;

export function Button({
  variant = "secondary",
  size = "md",
  icon,
  iconEnd,
  className = "",
  children,
  ...props
}: ButtonProps) {
  const safeVariant = (BUTTON_VARIANTS as readonly string[]).includes(variant) ? variant : "secondary";
  if (safeVariant !== variant) console.warn(`Button: onbekende variant "${variant}", terugvallen op "secondary".`);
  return (
    <button
      className={`bt-btn bt-btn--${safeVariant} ${size === "sm" ? "bt-btn--sm" : ""} ${className}`}
      {...props}
    >
      {icon && <Icon name={icon} size={16} />}
      {children}
      {iconEnd && <Icon name={iconEnd} size={16} />}
    </button>
  );
}

/** A small, bordered, icon-only button - a row's "..." trigger, a sheet's close
 *  button. `label` is required: it becomes both the accessible name and the title,
 *  since an icon alone never labels a destructive or irreversible action. */
export function IconButton({
  icon,
  label,
  bordered = false,
  size = 20,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconName;
  label: string;
  bordered?: boolean;
  size?: number;
}) {
  return (
    <button
      type="button"
      className={`bt-iconbtn ${bordered ? "bt-iconbtn--bordered" : ""} ${className}`}
      aria-label={label}
      title={label}
      {...props}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}

export function Input({ className = "", ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`bt-input ${className}`} {...props} />;
}

export type SelectOption = { value: string; label: string; hint?: string };

/** How many options before a search box is worth the extra row. Below this, arrow
 *  keys reach anything faster than typing does. */
const SEARCH_THRESHOLD = 8;

/**
 * A listbox, not a native `<select>`. The native one takes its popup from the OS, so
 * it ignores the app's theme entirely - a light-grey system menu dropping out of a
 * dark page - and it cannot show a search box, which the category picker badly wants
 * at thirty-odd options.
 *
 * The popup renders in a portal against the viewport rather than inside the trigger.
 * Half these selects sit in a table row, and `Table` scrolls horizontally: an
 * absolutely-positioned panel would be clipped by that overflow container the moment
 * it grew taller than the row.
 *
 * `onChange` hands back the plain string value, so call sites read
 * `onChange={(next) => ...}` instead of digging through an event.
 */
export function Select({
  value,
  onChange,
  options,
  placeholder = "Kies…",
  disabled = false,
  className = "",
  ariaLabel,
}: {
  value: string | number;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState<React.CSSProperties | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const touch = useTouchPicker(open);

  const current = options.find((option) => option.value === String(value));
  const searchable = options.length >= SEARCH_THRESHOLD;
  const needle = query.trim().toLowerCase();
  const visible = needle
    ? options.filter((option) => option.label.toLowerCase().includes(needle))
    : options;

  // Anchored to the viewport, so it has to be re-anchored whenever the viewport
  // moves. `capture` catches scrolling in inner containers too, which a listener on
  // window alone would miss.
  const place = useCallback(() => {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const gap = 4;
    const room = { below: window.innerHeight - rect.bottom - gap - 8, above: rect.top - gap - 8 };
    const upwards = room.below < 220 && room.above > room.below;
    setPosition({
      position: "fixed",
      left: rect.left,
      width: rect.width,
      maxHeight: Math.max(120, Math.min(320, upwards ? room.above : room.below)),
      ...(upwards ? { bottom: window.innerHeight - rect.top + gap } : { top: rect.bottom + gap }),
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    place();
    const onScroll = () => place();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !panel.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [open, place]);

  useEffect(() => setOpen(false), [location.pathname]);

  // Opening lands on the current value, so arrow keys start from where you are.
  const show = () => {
    if (disabled) return;
    setQuery("");
    setActive(Math.max(0, options.findIndex((option) => option.value === String(value))));
    setOpen(true);
  };

  const choose = (option: SelectOption) => {
    onChange(option.value);
    setOpen(false);
    trigger.current?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!open) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) {
        event.preventDefault();
        show();
      }
      return;
    }
    if (event.key === "Escape" || event.key === "Tab") {
      setOpen(false);
      if (event.key === "Escape") trigger.current?.focus();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => (visible.length ? (index + delta + visible.length) % visible.length : 0));
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setActive(event.key === "Home" ? 0 : visible.length - 1);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const option = visible[active];
      if (option) choose(option);
    }
  };

  return (
    <div className={`relative ${className}`} onKeyDown={onKeyDown}>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        className={`bt-input flex cursor-pointer items-center justify-between gap-2 text-left transition ${
          open ? "!border-accent" : ""
        }`}
      >
        <span className={`truncate ${current ? "text-ink-primary" : "text-ink-muted"}`}>
          {current?.label ?? placeholder}
        </span>
        <Icon
          name="chevron-down"
          size={16}
          className={`shrink-0 text-ink-muted transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open &&
        position &&
        createPortal(
          <div
            ref={panel}
            style={position}
            onKeyDown={onKeyDown}
            className="z-50 flex flex-col overflow-hidden rounded-xl border border-border-default bg-surface-raised shadow-lg"
          >
            {searchable && (
              <div className="flex items-center gap-2 border-b border-border-default px-3 py-2">
                <Icon name="search" className="h-4 w-4 shrink-0 text-ink-muted" />
                <input
                  autoFocus={!touch}
                  value={query}
                  placeholder="Zoeken…"
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActive(0);
                  }}
                  className="w-full bg-transparent text-sm outline-none placeholder:text-ink-muted"
                />
              </div>
            )}
            <div role="listbox" className="overflow-y-auto overscroll-contain py-1">
              {visible.length === 0 && (
                <p className="px-3 py-2 text-sm text-ink-muted">Geen resultaten</p>
              )}
              {visible.map((option, index) => {
                const isSelected = option.value === String(value);
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    ref={(node) => {
                      // Optional call, not optional chaining on the node: jsdom has no
                      // scrollIntoView at all, so the tests would throw on every render.
                      if (index === active) node?.scrollIntoView?.({ block: "nearest" });
                    }}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => choose(option)}
                    className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition ${
                      index === active ? "bg-surface-base" : ""
                    } ${isSelected ? "font-medium text-accent" : "text-ink-primary"}`}
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {option.label}
                      {option.hint && (
                        <span className="ml-2 text-xs font-normal text-ink-muted">{option.hint}</span>
                      )}
                    </span>
                    {isSelected && <Icon name="check" className="h-4 w-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

export interface ComboOption<T extends string = string> {
  value: T;
  label?: string;
  /** Right-aligned and tabular - a count, a limit. */
  hint?: ReactNode;
  /** The category dot. Pass the category's own colour, not a chart slot - chart
   *  slots belong to chart series and nothing else. */
  color?: string;
  disabled?: boolean;
}

/**
 * A searchable listbox for a list past about twelve options, or any list that
 * grows with the person's data - categories here. `Select`'s own search kicks in
 * past 8 options too, but stays a single component for both cases; `Combobox` is
 * v9's dedicated, separately-styled answer to the long-list case (`bt-combo__*`,
 * matches anywhere in the label rather than only from the start - the whole
 * reason a native select's own type-ahead is not enough at thirty-odd
 * categories). Only the category pickers move here; every short, fixed list
 * (accounts, periods, directions, match types) stays on `Select`.
 */
export function Combobox<T extends string = string>({
  options,
  value,
  onChange,
  placeholder = "Kies…",
  searchPlaceholder = "Zoeken…",
  emptyLabel = "Geen resultaten",
  disabled = false,
  invalid = false,
  id,
  "aria-describedby": describedBy,
  "aria-label": ariaLabel,
  className = "",
}: {
  options: ComboOption<T>[];
  value: T;
  onChange: (value: T, option: ComboOption<T>) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
  "aria-describedby"?: string;
  /** v9's own Combobox has no accessible-name prop at all - fine wrapped in a
   *  `Field` (its `htmlFor` labels the trigger via `id`), not fine standalone in
   *  a filter bar or a table row. Required there. */
  "aria-label"?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const anchor = useAnchor(anchorRef, open, { matchWidth: true });
  const touch = useTouchPicker(open);
  useDismissRefs([anchorRef, anchor.panelRef], open, () => {
    setOpen(false);
    setQuery("");
  });
  const autoId = useId();
  const listId = `${id || autoId}-list`;

  const q = query.trim().toLowerCase();
  // Matches anywhere in the label, which is the whole point of replacing a native
  // select here: its type-ahead only matches from the start.
  const shown = q ? options.filter((o) => (o.label ?? o.value).toLowerCase().includes(q)) : options;
  const selected = options.find((o) => o.value === value);

  const choose = (i: number) => {
    const o = shown[i];
    if (!o || o.disabled) return;
    onChange(o.value, o);
    setOpen(false);
    setQuery("");
    anchorRef.current?.focus();
  };
  const onKey = useListKeys(shown.length, active, setActive, choose, () => {
    setOpen(false);
    setQuery("");
  });

  useEffect(() => setActive(0), [query, open]);
  useEffect(() => {
    if (open && !touch) inputRef.current?.focus();
  }, [open, touch]);

  return (
    <span className={`bt-combo ${className}`}>
      <button
        ref={anchorRef}
        type="button"
        id={id}
        className={`bt-combo__trigger ${invalid ? "bt-combo__trigger--invalid" : ""}`}
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-haspopup="listbox"
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "Enter") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        {selected?.color && <span className="bt-chip__dot" style={{ background: selected.color }} />}
        <span className={`bt-combo__value ${!selected ? "bt-combo__value--empty" : ""}`}>
          {selected ? (selected.label ?? selected.value) : placeholder}
        </span>
        <Icon name="chevron-down" size={16} className="bt-combo__chev" />
      </button>

      {open &&
        createPortal(
          <div ref={anchor.panelRef} style={anchor.style} className="bt-combo__panel">
            <div className="bt-combo__search">
              <Icon name="search" size={16} />
              <input
                ref={inputRef}
                className="bt-combo__input"
                type="text"
                value={query}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                aria-controls={listId}
                aria-autocomplete="list"
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={onKey}
              />
            </div>
            <div className="bt-combo__list" id={listId} role="listbox">
              {shown.length ? (
                shown.map((o, i) => (
                  <button
                    key={o.value}
                    type="button"
                    role="option"
                    aria-selected={o.value === value}
                    className={`bt-combo__opt ${i === active ? "bt-combo__opt--active" : ""}`}
                    disabled={o.disabled}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => choose(i)}
                  >
                    {o.color && <span className="bt-chip__dot" style={{ background: o.color }} />}
                    <span className="bt-combo__opt-label">{o.label ?? o.value}</span>
                    {o.hint && <span className="bt-combo__opt-hint">{o.hint}</span>}
                    {o.value === value && <Icon name="check" size={16} />}
                  </button>
                ))
              ) : (
                <span className="bt-combo__empty">{emptyLabel}</span>
              )}
            </div>
          </div>,
          document.body,
        )}
    </span>
  );
}

export interface RadioOption<T extends string = string> {
  value: T;
  label?: ReactNode;
  /** The second line - the reason to reach for `RadioGroup` over `Segmented`. */
  help?: ReactNode;
  trailing?: ReactNode;
  disabled?: boolean;
}

/** A vertical, labelled one-of-many, for options that carry a second line or do
 *  not fit on one row - `Segmented` is for up to four bare labels, `Select` or
 *  `Combobox` for a picker; this is for the case in between. */
export function RadioGroup<T extends string = string>({
  options,
  value,
  onChange,
  label,
  name,
  horizontal = false,
  className = "",
}: {
  options: RadioOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
  name?: string;
  horizontal?: boolean;
  className?: string;
}) {
  const autoId = useId();
  const groupName = name || autoId;
  return (
    <div
      className={`bt-radiogroup ${horizontal ? "bt-radiogroup--horizontal" : ""} ${className}`}
      role="radiogroup"
      aria-label={label}
    >
      {options.map((o) => {
        const id = `${groupName}-${String(o.value).replace(/[^A-Za-z0-9_-]/g, "")}`;
        return (
          <label
            key={o.value}
            htmlFor={id}
            className={`bt-radio ${o.disabled ? "bt-radio--disabled" : ""} ${value === o.value ? "bt-radio--checked" : ""}`}
          >
            <input
              id={id}
              type="radio"
              name={groupName}
              value={o.value}
              className="bt-radio__dot"
              checked={value === o.value}
              disabled={o.disabled}
              onChange={() => onChange(o.value)}
            />
            <span className="bt-radio__text">
              <span className="bt-radio__label">{o.label ?? o.value}</span>
              {o.help && <span className="bt-radio__help">{o.help}</span>}
            </span>
            {o.trailing && <span className="bt-radio__trailing">{o.trailing}</span>}
          </label>
        );
      })}
    </div>
  );
}

export interface DroppedFile {
  name: string;
  size?: number;
  error?: string;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} kB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** A drag-and-drop target for one or more files - the app's own answer where the
 *  design system has none, but on tokens throughout. The caller owns the file
 *  list (`files`) and renders it; this pushes accepted `File[]` back via
 *  `onFiles` and lets the caller reject one with an `error` string on its entry. */
export function FileDropzone({
  files = [],
  onFiles,
  onRemove,
  accept,
  multiple = false,
  title = "Sleep je bestand hierheen",
  hint = "of klik om een bestand te kiezen",
  invalid = false,
  "aria-describedby": describedBy,
  className = "",
}: {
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
}) {
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const take = (list: FileList | null) => {
    const arr = Array.from(list ?? []);
    if (!arr.length) return;
    onFiles?.(multiple ? arr : arr.slice(0, 1));
  };

  return (
    <div className={`bt-drop-wrap ${className}`}>
      <button
        type="button"
        className={`bt-drop ${over ? "bt-drop--over" : ""} ${invalid ? "bt-drop--invalid" : ""}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragEnter={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          take(event.dataTransfer?.files ?? null);
        }}
        aria-describedby={describedBy}
      >
        <Icon name="upload" size={24} className="bt-drop__mark" />
        <span className="bt-drop__title">{title}</span>
        <span className="bt-drop__hint">{hint}</span>
        {accept && <span className="bt-drop__accept">{accept}</span>}
      </button>
      <input
        ref={inputRef}
        type="file"
        className="bt-sr"
        accept={accept}
        multiple={multiple}
        tabIndex={-1}
        onChange={(event) => {
          take(event.target.files);
          event.target.value = "";
        }}
      />
      {files.length > 0 && (
        <ul className="bt-drop__files">
          {files.map((f, i) => (
            <li key={f.name + i} className="bt-drop__file">
              <Icon
                name={f.error ? "alert" : "check"}
                size={16}
                className={f.error ? "bt-drop__file-mark--error" : "bt-drop__file-mark--ok"}
              />
              <span className="bt-drop__file-name">{f.name}</span>
              <span className="bt-drop__file-size">{f.error ?? formatBytes(f.size ?? 0)}</span>
              <IconButton icon="close" label={`Verwijder ${f.name}`} onClick={() => onRemove?.(f, i)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const wholeNumber = new Intl.NumberFormat("nl-NL");

/** The end of a long list: a button while there is more, a quiet line once
 *  everything is loaded. */
export function LoadMore({
  loaded,
  total,
  onLoad,
  loading = false,
  noun = "transacties",
  label = "Meer laden",
  loadingLabel = "Laden…",
  doneLabel,
  id,
  className = "",
}: {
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
}) {
  const done = total > 0 && loaded >= total;
  return (
    <div className={`bt-loadmore ${className}`}>
      {done ? (
        <span className="bt-loadmore__done">{doneLabel ?? `Alle ${wholeNumber.format(total)} ${noun} geladen`}</span>
      ) : (
        <>
          <Button variant="secondary" onClick={onLoad} disabled={loading} aria-describedby={id ? `${id}-count` : undefined}>
            {loading ? loadingLabel : label}
          </Button>
          <span className="bt-loadmore__count" id={id ? `${id}-count` : undefined} aria-live="polite">
            {wholeNumber.format(loaded)} van {wholeNumber.format(total)}
          </span>
        </>
      )}
    </div>
  );
}

/**
 * A row of mutually exclusive views over the same list - not a set of filters you
 * combine, which is why it is a segmented control and not three toggle buttons.
 *
 * It scrolls inside itself rather than wrapping. Wrapping makes the surrounding block
 * jump by a whole row the moment a count grows a digit; scrolling keeps the height
 * fixed, and on a phone it keeps the page itself from scrolling sideways.
 */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className = "",
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; count?: number }[];
  className?: string;
}) {
  return (
    <div
      role="tablist"
      // min-w-0 and max-w-full are what make overflow-x-auto actually do something:
      // inside a flex row the default is to grow to the content, and the strip would
      // then push the page sideways instead of scrolling within itself.
      className={`bt-seg no-scrollbar min-w-0 max-w-full overflow-x-auto ${className}`}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            // The active look comes from the stylesheet, keyed on `aria-selected`.
            // It used to be reapplied here with utility classes, which silently did
            // nothing: `.bt-seg__item` sets background, colour and the font shorthand,
            // and an equally specific utility loaded before it never wins.
            className="bt-seg__item flex shrink-0 items-center gap-1.5"
          >
            {option.label}
            {option.count !== undefined && (
              <span
                className={`rounded px-1.5 py-0.5 text-xs tabular-nums ${
                  active ? "bg-accent-subtle text-accent" : "bg-surface-sunken text-ink-muted"
                }`}
              >
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** A "there is more, but rarely" menu. Keeps a page header one fixed, small width
 *  however many occasional actions a page grows. */
/** One item in a `Menu`. `separator` inserts a rule and ignores every other field. */
export interface MenuItemSpec {
  value?: string;
  label?: ReactNode;
  icon?: IconName;
  /** Right-aligned, muted, tabular - a shortcut or a count. */
  hint?: ReactNode;
  /** The destructive variant. Put it last, after a separator. */
  tone?: "danger";
  disabled?: boolean;
  onSelect?: () => void;
  separator?: boolean;
}

/**
 * A trigger plus a short list of occasional actions, so a header stays one fixed
 * small width however many actions a screen grows. Portalled and fixed to the
 * viewport (`useAnchor`), so a `ListFrame` or scrolling table cannot clip it, and
 * it flips above the trigger when there is no room below.
 */
export function Menu({
  items,
  onSelect,
  trigger,
  label = "Meer acties",
  icon,
  align = "end",
  bordered = false,
  className = "",
}: {
  items: MenuItemSpec[];
  onSelect?: (value: string | undefined, item: MenuItemSpec) => void;
  /** Replaces the default IconButton trigger. */
  trigger?: React.ReactElement;
  label?: string;
  icon?: IconName;
  align?: "start" | "center" | "end";
  bordered?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const anchorRef = useRef<HTMLElement>(null);
  const anchor = useAnchor(anchorRef, open, { align });
  useDismissRefs([anchorRef, anchor.panelRef], open, () => setOpen(false));

  const enabled = items.filter((it) => !it.disabled && !it.separator);
  const pick = (idx: number) => {
    const it = enabled[idx];
    if (!it) return;
    setOpen(false);
    onSelect?.(it.value, it);
    it.onSelect?.();
  };
  const onKey = useListKeys(enabled.length, active, setActive, pick, () => setOpen(false));

  useEffect(() => {
    if (!open) setActive(-1);
  }, [open]);

  const triggerEl = trigger ? (
    cloneElement(trigger, {
      ref: anchorRef,
      onClick: () => setOpen((value) => !value),
      "aria-haspopup": "menu",
      "aria-expanded": open,
    } as Partial<unknown>)
  ) : (
    <button
      ref={anchorRef as RefObject<HTMLButtonElement>}
      type="button"
      className={`bt-iconbtn ${bordered ? "bt-iconbtn--bordered" : ""}`}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label={label}
      title={label}
      onClick={() => setOpen((value) => !value)}
      onKeyDown={(event) => {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          setOpen(true);
          setActive(0);
        }
      }}
    >
      <Icon name={icon || "dots"} size={20} />
    </button>
  );

  let idx = -1;
  return (
    <span className={`bt-menu ${className}`}>
      {triggerEl}
      {open &&
        createPortal(
          <div
            ref={anchor.panelRef}
            style={anchor.style}
            className={`bt-menu__panel bt-menu__panel--${anchor.placement}`}
            role="menu"
            tabIndex={-1}
            onKeyDown={onKey}
            aria-label={label}
          >
            {items.map((it, i) => {
              if (it.separator) return <span key={`s${i}`} className="bt-menu__sep" role="separator" />;
              if (!it.disabled) idx++;
              const myIdx = idx;
              return (
                <button
                  key={it.value ?? i}
                  type="button"
                  role="menuitem"
                  className={`bt-menu__item ${it.tone === "danger" ? "bt-menu__item--danger" : ""} ${
                    !it.disabled && myIdx === active ? "bt-menu__item--active" : ""
                  }`}
                  disabled={it.disabled}
                  onMouseEnter={() => !it.disabled && setActive(myIdx)}
                  onClick={() => pick(myIdx)}
                >
                  {it.icon ? <Icon name={it.icon} size={16} /> : <span className="bt-menu__gutter" />}
                  <span className="bt-menu__label">{it.label}</span>
                  {it.hint && <span className="bt-menu__hint">{it.hint}</span>}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </span>
  );
}

/**
 * A short explanation attached to a figure, shown on hover or keyboard focus.
 *
 * Not the `title` attribute, which is what this replaces. That one gives no sign it is
 * there, waits a second and a half, does not exist on a touch screen, and - like every
 * piece of browser chrome - ignores the app's theme. If a number needs its method
 * explained, the explanation has to be findable.
 *
 * `children` is the panel's own content, not a visible label next to the trigger - a
 * caller that wants visible text beside the `(i)` renders it as a sibling. Portalled
 * and fixed to the viewport (`useAnchor`), so a tooltip on the rightmost tile cannot
 * run off the edge of the screen.
 */
export function Explain({
  children,
  title,
  label = "Uitleg",
  align = "center",
  icon,
  size = 14,
  className = "",
}: {
  children?: ReactNode;
  /** An optional bold heading above the body. */
  title?: string;
  label?: string;
  align?: "start" | "center" | "end";
  icon?: IconName;
  size?: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const anchor = useAnchor(anchorRef, open, { align });
  useDismissRefs([anchorRef, anchor.panelRef], open, () => setOpen(false));
  const autoId = useId();
  const panelId = `${autoId}-panel`;
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const openSoon = () => {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setOpen(true), 120);
  };
  const closeSoon = () => {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setOpen(false), 120);
  };
  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  return (
    <span className={`bt-explain ${className}`}>
      <button
        ref={anchorRef}
        type="button"
        className="bt-explain__trigger"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? panelId : undefined}
        onClick={() => {
          clearTimeout(hoverTimer.current);
          setOpen((value) => !value);
        }}
        onMouseEnter={openSoon}
        onMouseLeave={closeSoon}
        onFocus={() => setOpen(true)}
        onBlur={closeSoon}
      >
        <Icon name={icon || "info"} size={size} />
      </button>
      {open &&
        createPortal(
          <div
            ref={anchor.panelRef}
            id={panelId}
            role="tooltip"
            style={anchor.style}
            className={`bt-explain__panel bt-explain__panel--${anchor.placement}`}
            onMouseEnter={() => clearTimeout(hoverTimer.current)}
            onMouseLeave={closeSoon}
          >
            {title && <span className="bt-explain__title">{title}</span>}
            <span>{children}</span>
          </div>,
          document.body,
        )}
    </span>
  );
}

/**
 * A labelled form field, with the help and error lines the design system puts on
 * every field (`FieldBase`: label, help, error, invalid).
 *
 * The help and error sit *outside* the `<label>` and reach the control through
 * `aria-describedby`. Inside the label they would become part of the control's
 * accessible *name* instead of its description - measurably so: the opening-balance
 * field announced itself as "Beginstand Saldo vlak vóór de eerste geïmporteerde
 * transactie…" and `getByLabelText("Beginstand")` stopped matching it.
 *
 * `children` may be a function, and a composite field has to use that form. Cloning
 * whatever node is passed only works when that node *is* the control; `TextField`
 * wraps its input in an affix span, so the clone put `aria-describedby` on the span
 * and nothing reached the input at all. The function form hands the attributes to
 * whoever actually owns the input.
 */
export function Field({
  label,
  help,
  error,
  children,
}: {
  label?: string;
  help?: ReactNode;
  error?: string;
  children: ReactNode | ((a11y: { "aria-describedby"?: string }) => ReactNode);
}) {
  const id = useId();
  const describedBy = error ? `${id}-error` : help ? `${id}-help` : undefined;
  const a11y = { "aria-describedby": describedBy };

  let control: ReactNode;
  if (typeof children === "function") {
    control = children(a11y);
  } else if (describedBy && isValidElement(children)) {
    control = cloneElement(children as React.ReactElement<typeof a11y>, a11y);
  } else {
    control = children;
  }

  return (
    <div className="bt-field">
      <label className="block">
        {label && <span className="bt-field__label mb-1 block">{label}</span>}
        {control}
      </label>
      {error ? (
        <span className="bt-field__error" id={`${id}-error`}>
          <Icon name="alert" size={14} />
          {error}
        </span>
      ) : (
        help && (
          <span className="bt-field__help" id={`${id}-help`}>
            {help}
          </span>
        )
      )}
    </div>
  );
}

const BADGE_TONES = ["neutral", "positive", "negative", "accent", "warning", "info"] as const;

export function Badge({
  children,
  tone = "neutral",
  icon,
  className = "",
}: {
  children: ReactNode;
  /** These are the stylesheet's own names. "brand" was not one of them and
   *  silently rendered an unstyled badge - measured: a transparent background
   *  where its neighbours carried their tint. TypeScript already blocks that typo
   *  at every call site in this app, but `tone` can still arrive as a plain string
   *  wherever it is threaded through untyped data - so the fallback below (the same
   *  hardening Claude Design System applied to the v9 export's own Badge, Button,
   *  Banner and Amount) is defence in depth, not a fix for a live bug here. */
  tone?: "neutral" | "positive" | "negative" | "accent" | "warning" | "info";
  icon?: IconName;
  /** For the rare badge that sits on something other than a plain card. */
  className?: string;
}) {
  const safeTone = (BADGE_TONES as readonly string[]).includes(tone) ? tone : "neutral";
  if (safeTone !== tone) console.warn(`Badge: onbekende tone "${tone}", terugvallen op "neutral".`);
  return (
    <span className={`bt-badge bt-badge--${safeTone} ${className}`}>
      {icon && <Icon name={icon} size={12} />}
      {children}
    </span>
  );
}

/**
 * Amount with a sign-driven colour. `signed` keeps the minus for real transactions.
 *
 * Formats via `Intl.NumberFormat` for the digits, but the sign glyph is drawn
 * separately as a literal `−` (U+2212, true minus) rather than trusted to
 * `Intl`'s own negative rendering, which varies by ICU version/build - the design
 * system's own `formatMoney` makes the same choice, for the same reason.
 */
const AMOUNT_TONES = ["positive", "negative", "muted", "plain"] as const;

export function Amount({
  value,
  signed = true,
  sign,
  size = "md",
  tone,
  className = "",
}: {
  value: string | number | null;
  /** The older two-state form. `sign` supersedes it where both are given. */
  signed?: boolean;
  /**
   * "auto" shows a minus on negatives only - the default.
   * "always" shows + and −, for a list where both directions appear (which is most
   * transaction lists; the design system asks for it by name there).
   * "none" drops the sign, for balances, limits and totals.
   */
  sign?: "auto" | "always" | "none";
  size?: "hero" | "lg" | "md" | "sm";
  /** Overrides the tone derived from the sign. */
  tone?: "positive" | "negative" | "muted" | "plain";
  className?: string;
}) {
  const numeric = toNumber(value);
  const mode = sign ?? (signed ? "auto" : "none");
  const derived = mode === "none" ? "plain" : numeric < 0 ? "negative" : numeric > 0 ? "positive" : "muted";
  const resolved = tone && AMOUNT_TONES.includes(tone) ? tone : derived;
  if (tone && !AMOUNT_TONES.includes(tone)) console.warn(`Amount: onbekende tone "${tone}", teruggevallen op de afgeleide tone.`);
  const toneClass = resolved === "plain" ? "" : `bt-amount--${resolved}`;
  const glyph = mode === "none" ? "" : numeric < 0 ? MINUS : mode === "always" && numeric > 0 ? "+" : "";
  return (
    <span className={`bt-amount bt-amount--${size} ${toneClass} ${className}`}>
      {glyph && (
        <>
          <span className="bt-amount__sign" aria-hidden="true">
            {glyph}
          </span>
          <span className="bt-sr">{glyph === MINUS ? "min " : "plus "}</span>
        </>
      )}
      {money(Math.abs(numeric))}
    </span>
  );
}

export function Spinner({ label = "Laden…" }: { label?: string }) {
  return <p className="py-8 text-center text-sm text-ink-muted">{label}</p>;
}

export function ErrorBanner({ error }: { error: unknown }) {
  if (!error) return null;
  const message = error instanceof Error ? error.message : String(error);
  return (
    <Banner tone="negative" icon="alert">
      {message}
    </Banner>
  );
}

export function EmptyState({
  title,
  hint,
  icon = "list",
  action,
}: {
  title: string;
  hint?: string;
  icon?: IconName;
  action?: ReactNode;
}) {
  return (
    <div className="bt-empty">
      {/* Always drawn, with "list" standing in: a glyph plus one sentence is the
          house style for an empty screen, and leaving it off on the pages that
          never passed an icon made those read as a rendering gap instead. */}
      <span className="bt-empty__mark">
        <Icon name={icon} size={32} />
      </span>
      <span className="bt-empty__title">{title}</span>
      {hint && <span className="bt-empty__body">{hint}</span>}
      {action}
    </div>
  );
}

export function Table({
  head,
  children,
  minWidth = "min-w-[640px]",
}: {
  head: ReactNode;
  children: ReactNode;
  /** Lower it for a table that lives in a narrow column, so it does not force a scrollbar. */
  minWidth?: string;
}) {
  return (
    <div className="bt-table-wrap">
      <table className={`bt-table w-full ${minWidth}`}>
        <thead>{head}</thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** A tinted, iconed block for a notice that outlives a toast - an import summary, a
 *  standing warning about a stale connection. `onDismiss` gets a close button;
 *  omit it for a notice that is not the user's to dismiss. */
export function Banner({
  tone = "info",
  title,
  icon,
  action,
  onDismiss,
  children,
  className = "",
}: {
  tone?: "info" | "positive" | "warning" | "negative";
  title?: string;
  icon?: IconName;
  action?: ReactNode;
  onDismiss?: () => void;
  children?: ReactNode;
  className?: string;
}) {
  const defaultIcon: Record<"info" | "positive" | "warning" | "negative", IconName> = {
    info: "info",
    positive: "check",
    warning: "alert",
    negative: "alert",
  };
  // An unknown tone here is worse than Badge's cosmetic gap: `defaultIcon[tone]`
  // would be undefined and Icon has no icon to fall back to, so the guard is load-
  // bearing rather than only defensive.
  const safeTone = tone in defaultIcon ? tone : "info";
  if (safeTone !== tone) console.warn(`Banner: onbekende tone "${tone}", terugvallen op "info".`);
  return (
    <div className={`bt-banner bt-banner--${safeTone} ${className}`} role={safeTone === "negative" ? "alert" : "status"}>
      <Icon name={icon || defaultIcon[safeTone]} size={20} />
      <div className="bt-banner__body">
        {title && <span className="bt-banner__title">{title}</span>}
        {children && <span>{children}</span>}
        {action}
      </div>
      {onDismiss && <IconButton icon="close" label="Sluiten" onClick={onDismiss} />}
    </div>
  );
}

/** A category or budget's progress against its limit - the fill, the "op
 *  schema/bijna op/over budget" badge, and the remainder caption. `showLegend`
 *  and `caption` can each be switched off for a context that already shows the
 *  figures itself (e.g. inside `BudgetCard`). */
export function ProgressMeter({
  spent,
  limit,
  label,
  nearAt = 0.85,
  state,
  marker,
  showLegend = true,
  caption = true,
  captionLimit = false,
  className = "",
}: {
  spent: number;
  limit: number;
  label?: string;
  nearAt?: number;
  state?: "ontrack" | "near" | "over";
  marker?: number;
  showLegend?: boolean;
  caption?: boolean;
  /** Name the limit in the caption, for a meter without its legend and without the
   *  limit anywhere else in view. */
  captionLimit?: boolean;
  className?: string;
}) {
  const resolved = state ?? meterState(spent, limit, nearAt);
  const frac = limit > 0 ? Math.min(spent / limit, 1) : 0;
  const remaining = limit - spent;
  const words = { ontrack: "Op schema", near: "Bijna op", over: "Over budget" };
  const icons: Record<typeof resolved, IconName> = { ontrack: "check", near: "alert", over: "alert" };
  const badgeTone = resolved === "ontrack" ? "positive" : resolved === "near" ? "warning" : "negative";
  return (
    <div className={`bt-meter ${className}`}>
      {showLegend && (
        <div className="bt-meter__legend">
          <Amount value={spent} signed={false} />
          <span className="bt-meter__caption">van {money(limit)}</span>
          <span className="bt-spacer" />
          <Badge tone={badgeTone} icon={icons[resolved]}>
            {words[resolved]}
          </Badge>
        </div>
      )}
      <div
        className="bt-meter__track"
        role="progressbar"
        aria-valuenow={Math.round((limit > 0 ? spent / limit : 0) * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${label || "Budget"}: ${words[resolved]}`}
      >
        <div className={`bt-meter__fill bt-meter__fill--${resolved}`} style={{ width: `${frac * 100}%` }} />
        {marker !== undefined && limit > 0 && (
          <div className="bt-meter__marker" style={{ left: `${Math.min(marker / limit, 1) * 100}%` }} />
        )}
      </div>
      {caption && (
        <span className="bt-meter__caption">
          {remaining >= 0
            ? `Nog ${money(remaining)} ${captionLimit ? `van ${money(limit)} ` : ""}te besteden`
            : `${money(-remaining)} over het budget${captionLimit ? ` van ${money(limit)}` : ""}`}
        </span>
      )}
    </div>
  );
}

/** The state of a budget/limit pair - `over` past 100%, `near` past `nearAt`
 *  (default 85%), `ontrack` otherwise. Shared by `ProgressMeter` and `BudgetCard`
 *  so both agree on when a category is "bijna op". */
export function meterState(spent: number, limit: number, nearAt = 0.85): "ontrack" | "near" | "over" {
  const frac = limit > 0 ? spent / limit : 0;
  if (frac > 1) return "over";
  if (frac >= nearAt) return "near";
  return "ontrack";
}

/** A category's own colour as a small dot (or an icon instead, for a filter
 *  pill that represents something other than a category). Set `pressed` for a
 *  filter pill; omit it for a plain label. */
export function CategoryChip({
  label,
  color,
  icon,
  pressed,
  onClick,
  className = "",
  children,
}: {
  label?: ReactNode;
  color?: string;
  icon?: IconName;
  pressed?: boolean;
  onClick?: React.MouseEventHandler;
  className?: string;
  children?: ReactNode;
}) {
  const Tag = onClick ? "button" : "span";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      className={`bt-chip ${onClick ? "bt-chip--button" : ""} ${className}`}
      onClick={onClick}
      aria-pressed={onClick ? (pressed ? "true" : "false") : undefined}
    >
      {icon ? (
        <Icon name={icon} size={14} />
      ) : (
        <span className="bt-chip__dot" style={{ background: color || "var(--chart-1)" }} />
      )}
      {label || children}
    </Tag>
  );
}

export const Switch = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label?: string }>(
  function Switch({ label, className = "", ...props }, ref) {
    return (
      <label className={`bt-check ${props.disabled ? "bt-check--disabled" : ""} ${className}`}>
        <input ref={ref} type="checkbox" role="switch" className="bt-switch" {...props} />
        {label && <span className="bt-check__label">{label}</span>}
      </label>
    );
  },
);

/**
 * A labelled text input: the design system's `TextField`.
 *
 * Label, help and error come from `Field`; `prefix`/`suffix` are the affixes the
 * stylesheet already draws (`bt-field__affix`), and `mono` switches to the face the
 * system reserves for strings compared character by character. Having this as one
 * component is what keeps a help line from being written as a loose `<p>` under the
 * field - which is how the AI settings page carried four of them, unconnected to the
 * inputs they described.
 */
export function TextField({
  label,
  help,
  error,
  prefix,
  suffix,
  mono,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  help?: ReactNode;
  error?: string;
  prefix?: ReactNode;
  suffix?: ReactNode;
  /** The mono family - for IBANs, references and import filenames. */
  mono?: boolean;
}) {
  return (
    <Field label={label} help={help} error={error}>
      {(a11y) => (
        <span className="bt-field__wrap">
          {/* aria-hidden: an affix is a visual unit, not part of the field's name.
              Left in the accessible name it made this field announce itself as
              "Minimale zekerheid %". What the unit means belongs in `help`. */}
          {prefix && (
            <span className="bt-field__affix bt-field__affix--start" aria-hidden>
              {prefix}
            </span>
          )}
          <input
            className={`bt-input ${prefix ? "bt-input--has-start" : ""} ${
              suffix ? "bt-input--has-end" : ""
            } ${error ? "bt-input--invalid" : ""} ${mono ? "mono" : ""} ${className}`}
            aria-invalid={error ? true : undefined}
            {...a11y}
            {...props}
          />
          {suffix && (
            <span className="bt-field__affix bt-field__affix--end" aria-hidden>
              {suffix}
            </span>
          )}
        </span>
      )}
    </Field>
  );
}

/** A `TextField` variant for a signed amount: an optional in/out `SegmentedControl`
 *  next to a currency-prefixed input. Keep the typed value unsigned and read
 *  direction from `direction`/`onDirectionChange`. */
export function AmountInput({
  currencySymbol = "€",
  direction,
  onDirectionChange,
  variant,
  label,
  help,
  error,
  className = "",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  currencySymbol?: string;
  /** "cell": the borderless grid variant - no affix, no direction switch,
   *  `--row-h` tall, for editing an amount inside a table. `label` becomes its
   *  accessible name instead of a visible `Field` label, since a `Field` (with a
   *  label row and help/error lines) does not fit a ~60px-wide grid cell - that
   *  combination once turned a budget grid into eighty bordered boxes with their
   *  amounts clipped ("350." instead of "350,00"). */
  variant?: "cell";
  label?: string;
  help?: string;
  error?: string;
  direction?: "in" | "out";
  onDirectionChange?: (d: "in" | "out") => void;
}) {
  const autoId = useId();
  if (variant === "cell") {
    return (
      <input
        inputMode="decimal"
        type="text"
        aria-label={label}
        className={`bt-input bt-input--amount bt-input--cell ${className}`}
        {...props}
      />
    );
  }

  // Not `Field`: that wraps everything in one <label>, and a label belongs to its
  // first control - with a direction switch that was the "Uit" button, so tapping
  // the label pressed Uit instead of focusing the amount. Here the label points at
  // the input by id, and help/error are tied to it the way `Field` would.
  const describedBy = error ? `${autoId}-error` : help ? `${autoId}-help` : undefined;
  return (
    <div className="bt-field">
      {label && (
        <label htmlFor={autoId} className="bt-field__label mb-1 block">
          {label}
        </label>
      )}
      <span className="bt-row" style={{ gap: "var(--space-2)", flexWrap: "nowrap" }}>
        {direction && (
          <Segmented
            value={direction}
            onChange={onDirectionChange || (() => {})}
            options={[
              { value: "out", label: `${MINUS} Uit` },
              { value: "in", label: "+ In" },
            ]}
          />
        )}
        <span className="bt-field__wrap" style={{ flex: "1 1 auto" }}>
          <span className="bt-field__affix bt-field__affix--start">{currencySymbol}</span>
          <input
            id={autoId}
            inputMode="decimal"
            type="text"
            aria-describedby={describedBy}
            className={`bt-input bt-input--amount bt-input--has-start ${className}`}
            {...props}
          />
        </span>
      </span>
      {error ? (
        <span className="bt-field__error" id={`${autoId}-error`}>
          <Icon name="alert" size={14} />
          {error}
        </span>
      ) : (
        help && (
          <span className="bt-field__help" id={`${autoId}-help`}>
            {help}
          </span>
        )
      )}
    </div>
  );
}

export function Skeleton({
  width = "100%",
  height = 14,
  circle = false,
  className = "",
  style,
}: {
  width?: number | string;
  height?: number | string;
  circle?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <span
      className={`bt-skel ${circle ? "bt-skel--circle" : ""} ${className}`}
      style={{ display: "block", width, height, ...(style ?? {}) }}
      aria-hidden="true"
    />
  );
}

/**
 * A decision that has to block - the fourth of the four "telling someone
 * something" surfaces (`Toast`/`Banner`/`Modal`/`Sheet`), for the two that answer
 * "blocks: yes". `Sheet` is for editing one record; a `Modal` is for a decision or
 * the impact of one - an impact-preview table before accepting a suggestion,
 * a bulk destructive confirmation.
 */
export function Modal({
  title,
  dismissible = true,
  onClose,
  footer,
  size,
  tone,
  id,
  children,
  className = "",
  style,
}: {
  title: string;
  /** false makes the scrim and Escape inert. Correct only when there is no safe
   *  default - otherwise let people out. */
  dismissible?: boolean;
  onClose?: () => void;
  /** Actions in reading order: cancel first, confirm last. */
  footer?: ReactNode;
  /** "wide" widens to `size-content-max`, for an impact table. */
  size?: "wide";
  tone?: "danger" | "info";
  id?: string;
  children?: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && dismissible !== false && onClose) {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [dismissible, onClose]);

  // The export's own scrim closes on any click that lands there. Extended here: the
  // *press* has to have started on the scrim too, or selecting text in the dialog
  // and releasing the mouse past its edge discards what you were reading.
  const pressedScrim = useRef(false);

  // v9's own default here is the literal "bt-modal-title" whenever `id` is
  // omitted - fine for one modal, but this app legitimately stacks two (an impact
  // preview, then a nested confirmation): both got the same id, so
  // `aria-labelledby` on the second resolved to the first modal's `<h2>` instead
  // of its own (`getElementById` returns the first match). `useId()` gives every
  // instance a unique default regardless of how many are mounted at once.
  const autoId = useId();
  const titleId = `${id || autoId}-title`;

  return (
    <div className={`bt-modal-layer ${className}`} style={style}>
      <div
        className="bt-scrim"
        onMouseDown={(event) => {
          pressedScrim.current = event.target === event.currentTarget;
        }}
        onClick={(event) => {
          if (dismissible !== false && onClose && event.target === event.currentTarget && pressedScrim.current) onClose();
        }}
      />
      <div ref={ref} className={`bt-modal ${size === "wide" ? "bt-modal--wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="bt-modal__head">
          {tone && <Icon name={tone === "danger" ? "alert" : "info"} size={20} className={`bt-modal__mark bt-modal__mark--${tone}`} />}
          <h2 className="bt-modal__title" id={titleId}>
            {title}
          </h2>
          {dismissible !== false && onClose && <IconButton icon="close" label="Sluiten" onClick={onClose} />}
        </div>
        <div className="bt-modal__body">{children}</div>
        {footer && <div className="bt-modal__foot">{footer}</div>}
      </div>
    </div>
  );
}

/** A checkbox that actually looks like part of this app instead of the browser's
 * default - same border/brand tokens as everything else, supports `indeterminate`
 * via a ref since that can only ever be set imperatively (there is no HTML attribute
 * for it). */
export const Checkbox = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Checkbox({ className = "", ...props }, ref) {
    return <input ref={ref} type="checkbox" className={`bt-check__box ${className}`} {...props} />;
  },
);

/** Same idea as `Checkbox`, styled as a radio instead: a ring that turns brand-
 * coloured with a filled centre dot when checked, rather than a solid fill - the
 * usual visual cue that this is a single choice among several, not a toggle. */
export const Radio = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Radio({ className = "", ...props }, ref) {
    return (
      <span className="relative inline-flex h-[18px] w-[18px] shrink-0 align-middle">
        <input
          ref={ref}
          type="radio"
          className={`peer h-[18px] w-[18px] shrink-0 appearance-none rounded-full border border-border-strong bg-surface-raised transition-colors checked:border-accent hover:border-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
          {...props}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 peer-checked:opacity-100"
        >
          <span className="h-2 w-2 rounded-full bg-accent" />
        </span>
      </span>
    );
  },
);

const WEEKDAYS = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];

function parseISODate(value: string): Date | null {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addDays(date: Date, n: number): Date {
  const next = new Date(date.getTime());
  next.setDate(next.getDate() + n);
  return next;
}

export interface DateRange {
  from: string | null;
  to: string | null;
}

function CalendarGrid({
  view,
  value,
  range,
  from,
  to,
  min,
  max,
  onPick,
}: {
  view: Date;
  value?: string;
  range?: boolean;
  from?: string | null;
  to?: string | null;
  min?: string;
  max?: string;
  onPick: (iso: string) => void;
}) {
  const first = startOfMonth(view);
  // JS getDay() is 0=Sunday..6=Saturday; shift so the grid starts on Monday.
  const lead = (first.getDay() + 6) % 7;
  const start = addDays(first, -lead);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const todayISO = toISODate(new Date());

  return (
    <div className="bt-cal__grid" role="grid">
      {WEEKDAYS.map((day) => (
        <span key={day} className="bt-cal__wd" role="columnheader" aria-label={day}>
          {day}
        </span>
      ))}
      {days.map((d) => {
        const iso = toISODate(d);
        const outside = d.getMonth() !== view.getMonth();
        const disabled = !!((min && iso < min) || (max && iso > max));
        const inRange = range && from && to && iso > from && iso < to;
        const edge = range && (iso === from || iso === to);
        const selected = range ? edge : iso === value;
        return (
          <button
            key={iso}
            type="button"
            role="gridcell"
            disabled={disabled}
            aria-selected={selected ? "true" : "false"}
            aria-current={iso === todayISO ? "date" : undefined}
            className={`bt-cal__day ${outside ? "bt-cal__day--outside" : ""} ${
              selected ? "bt-cal__day--selected" : ""
            } ${inRange ? "bt-cal__day--inrange" : ""} ${iso === todayISO ? "bt-cal__day--today" : ""}`}
            onClick={() => onPick(iso)}
          >
            {d.getDate()}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A calendar popover instead of the browser's native `<input type="date">` - that
 * one renders wildly differently per browser, does not follow the app's light/dark
 * theme, and shows the date in whatever order the OS locale picked instead of the
 * dd-mm-jjjj this app uses everywhere else. Value and onChange use plain
 * "YYYY-MM-DD" strings, or a `{from, to}` pair in `range` mode - a from/to picking
 * one date at a time, the second click closing the range.
 *
 * No month/year quick-jump here, unlike the version this replaces - v9's own
 * `CalendarGrid` only steps by month. With ~21 months of history that is at most
 * 21 clicks to the oldest transaction, not the "thirty" the old comment warned
 * about; worth revisiting if the app's history grows a lot further.
 */
export function DatePicker({
  value,
  onChange,
  range = false,
  min,
  max,
  placeholder,
  label,
  disabled = false,
  invalid = false,
  align = "start",
  id,
  "aria-describedby": describedBy,
  className = "",
}: {
  value?: string | DateRange;
  onChange?: (value: string | DateRange) => void;
  range?: boolean;
  min?: string;
  max?: string;
  placeholder?: string;
  label?: string;
  disabled?: boolean;
  invalid?: boolean;
  align?: "start" | "center" | "end";
  id?: string;
  "aria-describedby"?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const from = range && value && typeof value === "object" ? value.from : null;
  const to = range && value && typeof value === "object" ? value.to : null;
  const single = !range && typeof value === "string" ? value : "";
  const [view, setView] = useState(() => startOfMonth(parseISODate(range ? (from ?? "") : single) ?? new Date()));
  const [pending, setPending] = useState<string | null>(null);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const anchor = useAnchor(anchorRef, open, { align });
  useDismissRefs([anchorRef, anchor.panelRef], open, () => {
    setOpen(false);
    setPending(null);
  });

  // The visible month follows the value when it changes from outside (e.g.
  // "Filters wissen"), but does not fight the user while they browse months.
  useEffect(() => {
    const next = parseISODate(range ? (from ?? "") : single);
    if (next) setView(startOfMonth(next));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range ? from : single]);

  const commit = (iso: string) => {
    if (!range) {
      onChange?.(iso);
      setOpen(false);
      return;
    }
    if (!pending) {
      setPending(iso);
      return;
    }
    const a = pending < iso ? pending : iso;
    const b = pending < iso ? iso : pending;
    setPending(null);
    onChange?.({ from: a, to: b });
    setOpen(false);
  };

  const display = range ? (from || to ? `${formatDate(from)} – ${formatDate(to)}` : "") : formatDate(single);

  return (
    <span className={`bt-datepicker ${className}`}>
      <button
        ref={anchorRef}
        type="button"
        id={id}
        className={`bt-datepicker__trigger ${invalid ? "bt-datepicker__trigger--invalid" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name="calendar" size={16} />
        <span className={`bt-datepicker__value ${!display ? "bt-datepicker__value--empty" : ""}`}>
          {display || placeholder || (range ? "dd-mm-jjjj – dd-mm-jjjj" : "dd-mm-jjjj")}
        </span>
      </button>

      {open &&
        createPortal(
          <div ref={anchor.panelRef} style={anchor.style} className="bt-cal" role="dialog" aria-label={label || "Datum kiezen"}>
            <div className="bt-cal__head">
              <IconButton
                icon="chevron-left"
                label="Vorige maand"
                onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))}
              />
              <span className="bt-cal__month" aria-live="polite">
                {MONTHS_LONG[view.getMonth()]} {view.getFullYear()}
              </span>
              <IconButton
                icon="chevron-right"
                label="Volgende maand"
                onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))}
              />
            </div>
            <CalendarGrid
              view={view}
              value={single}
              range={range}
              from={pending || from}
              to={pending ? pending : to}
              min={min}
              max={max}
              onPick={commit}
            />
            {range && (
              <div className="bt-cal__foot">
                <span className="bt-cal__hint">{pending ? "Kies de einddatum" : "Kies de begindatum"}</span>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setPending(null);
                    onChange?.({ from: null, to: null });
                    setOpen(false);
                  }}
                >
                  Wissen
                </Button>
              </div>
            )}
          </div>,
          document.body,
        )}
    </span>
  );
}
