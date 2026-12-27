import { useEffect, useState } from "react";
import { ApiError } from "../lib/api";
import { Banner, Button, EmptyState } from "./ui";

/** A fetch that never reached the server rejects with a TypeError; anything the
 *  server itself answered - a 401 included - arrives as an ApiError. Without this
 *  distinction a phone without reception was sent to the login screen. */
export function isUnreachable(error: unknown): boolean {
  return error != null && !(error instanceof ApiError);
}

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

/** What the app shows when it could not even check who is logged in. The shell
 *  itself comes from the service worker's cache (public/sw.js); the data never does. */
export function OfflineScreen({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <EmptyState
        icon="alert"
        title="Geen verbinding"
        hint="De app kan de server nu niet bereiken. Je gegevens staan niet op dit apparaat, dus er valt offline niets te tonen."
        action={
          <Button variant="primary" icon="refresh" onClick={onRetry} disabled={retrying}>
            {retrying ? "Bezig…" : "Opnieuw proberen"}
          </Button>
        }
      />
    </div>
  );
}

/** For a connection that drops while the app is already open. `navigator.onLine`
 *  only knows about the device's own network, not a server that is down - that
 *  case still surfaces as each page's own error banner. */
export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <Banner tone="warning" title="Geen verbinding" className="rounded-none border-x-0 border-t-0">
      Nieuwe cijfers en wijzigingen wachten tot je weer verbinding hebt.
    </Banner>
  );
}
