import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Icon } from "./icons";
import { IconButton } from "./ui";

const KEY = "bt-help-return";

type Trail = { id: string; label: string };

/**
 * Remembers which explanation sent you into the app.
 *
 * Deliberately not a toast from the toast system. Those live in React state and are
 * meant to be read and forgotten; this one has to survive a refresh and stay until you
 * either follow it back or dismiss it, which is a different kind of thing altogether -
 * a way back, not a notification. Hence sessionStorage: it lasts as long as the tab and
 * disappears on its own when the visit ends.
 */
export function rememberHelp(trail: Trail) {
  sessionStorage.setItem(KEY, JSON.stringify(trail));
  // Same-tab writes fire no storage event, so the banner is told directly.
  window.dispatchEvent(new CustomEvent("bt-help-return"));
}

function read(): Trail | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Trail;
    return value?.id && value?.label ? value : null;
  } catch {
    return null;
  }
}

function forget() {
  sessionStorage.removeItem(KEY);
  window.dispatchEvent(new CustomEvent("bt-help-return"));
}

export default function HelpReturn() {
  const { pathname } = useLocation();
  const [trail, setTrail] = useState<Trail | null>(read);

  useEffect(() => {
    const sync = () => setTrail(read());
    window.addEventListener("bt-help-return", sync);
    return () => window.removeEventListener("bt-help-return", sync);
  }, []);

  // Arriving back at the explanation is the errand done, so the way back goes with it.
  useEffect(() => {
    if (pathname === "/uitleg" && read()) forget();
  }, [pathname]);

  if (!trail || pathname === "/uitleg") return null;

  // No `fixed` positioning of its own any more: this renders as a plain flex item
  // inside the shared bottom-left stack that Layout.tsx owns (alongside PageHelp), the
  // same way one Toast is a plain item inside Toast.tsx's own fixed container. Only
  // `pointer-events-auto` is needed, to opt back in under that stack's
  // `pointer-events-none`.
  return (
    <div className="pointer-events-auto flex max-w-[min(22rem,calc(100vw-2rem))] items-center gap-3 rounded-xl border border-border-default bg-surface-raised px-3 py-2.5 shadow-lg">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-subtle text-accent">
        <Icon name="help" className="h-4 w-4" />
      </span>
      <span className="min-w-0 text-sm">
        <Link className="font-medium text-accent hover:underline" to={`/uitleg#${trail.id}`}>
          Terug naar de uitleg
        </Link>
        <span className="block truncate text-xs text-ink-muted">over {trail.label}</span>
      </span>
      <IconButton icon="close" label="Sluiten" onClick={forget} className="ml-1 shrink-0" />
    </div>
  );
}
