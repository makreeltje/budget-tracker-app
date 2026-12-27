import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "./icons";
import { useIsMobile } from "./ui";

type ToastTone = "info" | "positive" | "negative" | "warning";

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastItem {
  id: number;
  message: ReactNode;
  tone: ToastTone;
  action?: ToastAction;
  duration: number;
}

interface ToastOptions {
  tone?: ToastTone;
  /** Milliseconds before auto-dismiss. 0 keeps it until closed by hand. */
  duration?: number;
  /** A single follow-up action, e.g. "Ongedaan maken" - clicking it also dismisses
   * the toast, so the handler does not need to do that itself. */
  action?: ToastAction;
}

interface ToastContextValue {
  notify: (message: ReactNode, options?: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

// A warning gets more reading time than a routine confirmation, and an error stays
// until you dismiss it - it deserves a deliberate acknowledgement, not a five-second
// window to have read it. v9 defaults every tone to 5000ms; this app keeps its own
// per-tone policy on top of the official Toast/bt-toast rendering.
const DEFAULT_DURATION: Record<ToastTone, number> = {
  info: 4000,
  positive: 4000,
  warning: 7000,
  negative: 0,
};

const TOAST_ICONS: Record<ToastTone, IconName> = {
  info: "info",
  positive: "check",
  warning: "alert",
  negative: "alert",
};

/** One toast: pause-on-hover/focus, and a `bt-toast__timer` CSS animation for the
 *  countdown rather than a hand-rolled progress bar. Ported from v9's own `Toast`,
 *  which manages its pause/resume state per instance rather than centrally. */
function ToastEntry({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  const [paused, setPaused] = useState(false);
  const left = useRef(item.duration);
  const since = useRef(0);

  useEffect(() => {
    if (!item.duration || paused) return;
    since.current = Date.now();
    const t = setTimeout(onDismiss, left.current);
    return () => {
      clearTimeout(t);
      left.current = Math.max(0, left.current - (Date.now() - since.current));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, item.duration]);

  return (
    <div
      className={`bt-toast bt-toast--${item.tone}`}
      role={item.tone === "negative" ? "alert" : "status"}
      aria-live={item.tone === "negative" ? "assertive" : "polite"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon name={TOAST_ICONS[item.tone]} size={20} className="bt-toast__mark" />
      <div className="bt-toast__body">
        <span className="whitespace-pre-line">{item.message}</span>
      </div>
      {item.action && (
        <button
          type="button"
          className="bt-toast__action"
          onClick={() => {
            item.action?.onClick();
            onDismiss();
          }}
        >
          {item.action.label}
        </button>
      )}
      <button type="button" className="bt-toast__close" aria-label="Sluiten" onClick={onDismiss}>
        <Icon name="close" size={16} />
      </button>
      {item.duration > 0 && (
        <span
          className="bt-toast__timer"
          style={{ animationDuration: `${item.duration}ms`, animationPlayState: paused ? "paused" : "running" }}
        />
      )}
    </div>
  );
}

let nextId = 1;

/**
 * Toast/ToastHost rebuilt on v9's official `bt-toast*` classes (tinted background
 * per tone, a `bt-toast__timer` CSS-animation countdown), behind the app's own
 * ergonomic `notify(message, options)` - the same public shape every call site
 * already used, so nothing outside this file had to change. `useToasts`'s push/
 * dismiss/clear queue shape lives internally; `notify` is the sugar on top v9's own
 * README invites ("compose your own on the primitive").
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const mobile = useIsMobile();

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((message: ReactNode, options?: ToastOptions) => {
    const tone = options?.tone ?? "info";
    const duration = options?.duration ?? DEFAULT_DURATION[tone];
    const id = nextId++;
    // Stack limit of 3, same as v9's own `useToasts` default: past that a toast
    // stops being a toast and starts being a screen the user has to triage.
    setToasts((current) => [...current, { id, message, tone, action: options?.action, duration }].slice(-3));
  }, []);

  const value = useMemo(() => ({ notify }), [notify]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toasts.length > 0 &&
        createPortal(
          <div
            className={`bt-toast-host bt-toast-host--${mobile ? "top" : "bottom"}`}
            role="region"
            aria-label="Meldingen"
          >
            {toasts.map((toast) => (
              <ToastEntry key={toast.id} item={toast} onDismiss={() => dismiss(toast.id)} />
            ))}
          </div>,
          document.body,
        )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used within a ToastProvider");
  return context;
}
