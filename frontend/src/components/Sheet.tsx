import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * A bottom sheet on mobile, a centred dialog from `bp-md` up - one component,
 * chosen by width rather than user agent (`bt-sheet--bottom`/`bt-sheet--dialog`
 * both ship in `design-system.css`; which one applies is decided by the
 * `variant` prop, not a media query, since only the caller knows whether "sits
 * at the bottom" makes sense for this particular sheet). Ported from the design
 * system's `Sheet`; replaces `Modal` for anything that benefits from being a
 * bottom sheet on a phone - a form, a confirmation, a detail view.
 */
export function Sheet({
  variant = "bottom",
  title,
  onClose,
  footer,
  children,
  className = "",
  style,
}: {
  /** "bottom" below bp-md, "dialog" from bp-md up. Pick from width, not user agent. */
  variant?: "bottom" | "dialog";
  title: string;
  onClose?: () => void;
  /** Buttons; they stretch on mobile and right-align from bp-md. */
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Every way of closing - drag, scrim, Escape, a footer button, a parent that stops
  // rendering the sheet after a save - ends in the same place: React removes the node
  // at once. So the fly-out is a copy, left behind for the length of the animation and
  // starting from wherever the sheet was (a drag included), rather than a closing
  // state every caller would have to wait for.
  const layerRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const layer = layerRef.current;
    return () => {
      if (!layer || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
      const scrollTop = layer.querySelector(".bt-sheet__body")?.scrollTop ?? 0;
      const ghost = layer.cloneNode(true) as HTMLElement;
      ghost.classList.add("bt-sheet-layer--leaving");
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      ghost.style.pointerEvents = "none";
      // Under a sheet that opens while this one is still leaving.
      ghost.style.zIndex = "calc(var(--z-overlay) - 1)";
      document.body.appendChild(ghost);
      const body = ghost.querySelector<HTMLElement>(".bt-sheet__body");
      if (body) body.scrollTop = scrollTop;
      const sheet = ghost.querySelector<HTMLElement>(".bt-sheet");
      const scrim = ghost.querySelector<HTMLElement>(".bt-scrim");
      const bottom = sheet?.classList.contains("bt-sheet--bottom");
      const ms = bottom ? 220 : 150;
      void ghost.offsetHeight; // commit the starting position before transitioning away
      if (sheet) {
        sheet.style.transition = `transform ${ms}ms ease-in, opacity ${ms}ms ease-in`;
        sheet.style.transform = bottom ? "translateY(100%)" : "translateY(8px)";
        if (!bottom) sheet.style.opacity = "0";
      }
      if (scrim) {
        scrim.style.transition = `opacity ${ms}ms ease-in`;
        scrim.style.opacity = "0";
      }
      const remove = () => ghost.remove();
      sheet?.addEventListener("transitionend", remove, { once: true });
      window.setTimeout(remove, ms + 150);
    };
  }, []);

  // The grip promises "drag me down", so the grip and the title bar honour it. Not the
  // body: that has to keep scrolling, and it holds inputs and pickers of its own.
  const sheetRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startY: number; dy: number; lastY: number; lastT: number; speed: number } | null>(null);
  const place = (dy: number, animate: boolean) => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    sheet.style.transition = animate ? "transform 200ms ease-out" : "none";
    sheet.style.transform = dy > 0 ? `translateY(${dy}px)` : "";
  };
  const draggable = variant === "bottom" && onClose;
  const dragProps = draggable
    ? {
        onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
          if ((event.target as Element).closest("button")) return;
          const now = Date.now();
          drag.current = { startY: event.clientY, dy: 0, lastY: event.clientY, lastT: now, speed: 0 };
          event.currentTarget.setPointerCapture?.(event.pointerId);
        },
        onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
          const d = drag.current;
          if (!d) return;
          const now = Date.now();
          // Speed of the last stretch, not the whole gesture: a slow drag that ends in
          // a flick should close, a fast start that then hesitates should not.
          d.speed = (event.clientY - d.lastY) / Math.max(1, now - d.lastT);
          d.lastY = event.clientY;
          d.lastT = now;
          d.dy = Math.max(0, event.clientY - d.startY);
          place(d.dy, false);
        },
        onPointerUp: () => {
          const d = drag.current;
          drag.current = null;
          if (!d) return;
          const height = sheetRef.current?.offsetHeight ?? 0;
          if (d.dy > Math.max(80, height / 4) || (d.dy > 20 && d.speed > 0.5)) onClose();
          else place(0, true);
        },
        onPointerCancel: () => {
          drag.current = null;
          place(0, true);
        },
      }
    : {};

  return (
    // `--z-overlay` (40), not `--z-toast` (50): a sheet is the same layer as `Modal`
    // (`.bt-modal-layer` uses the same token). At 50 the sheet painted *above* any
    // `Combobox`/`Menu`/`DatePicker` panel opened from inside it (those portal to
    // `document.body` at `--z-overlay` too, but later in paint order only wins the
    // tie when the sheet itself isn't parked a full layer higher) - every option in
    // a category picker inside the transaction detail sheet was unclickable, the
    // click landing on the sheet's own content underneath instead.
    <div ref={layerRef} className={`bt-sheet-layer ${className}`} style={{ position: "fixed", inset: 0, zIndex: "var(--z-overlay)", ...style }}>
      <button className="bt-scrim" aria-label="Sluiten" onClick={onClose} />
      <div ref={sheetRef} className={`bt-sheet bt-sheet--${variant}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className={draggable ? "bt-sheet__drag" : undefined} {...dragProps}>
          {variant === "bottom" && <div className="bt-sheet__grip" />}
          <div className="bt-sheet__head">
            {/* No close button: drag, the scrim (itself a "Sluiten" button, so VoiceOver
                keeps a way out), Escape and the footer cover it. */}
            <h2 className="bt-sheet__title">{title}</h2>
          </div>
        </div>
        <div className="bt-sheet__body">{children}</div>
        {footer && <div className="bt-sheet__foot">{footer}</div>}
      </div>
    </div>
  );
}
