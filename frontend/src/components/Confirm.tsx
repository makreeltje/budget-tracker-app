import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Button, Modal } from "./ui";

interface ConfirmOptions {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Styles the confirm button as destructive. Every call site so far guards an
   * actual deletion or rollback, so that is the default - opt out for a bulk edit
   * that is not itself dangerous, just worth a deliberate confirmation. */
  danger?: boolean;
}

interface ConfirmState extends ConfirmOptions {
  message: string;
  resolve: (value: boolean) => void;
}

type ConfirmFn = (message: string, options?: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

/**
 * `ConfirmProvider` rebuilt on `Modal` (v9's `bt-modal` classes, focus trap, scrim)
 * and composed the way v9's own `ConfirmDialog` does: cancel first in reading
 * order, confirm last, `tone="danger"` carrying the icon and the button colour
 * together rather than the button alone. The public `confirm(message, options)`
 * signature - a plain string, not v9's `{title, body, ...}` options object - is
 * this app's own sugar and stays exactly as every call site already uses it; v9's
 * README explicitly invites composing something ergonomic on top of its
 * primitives rather than dictating one shape.
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ConfirmState | null>(null);

  const confirm = useCallback<ConfirmFn>(
    (message, options) => new Promise<boolean>((resolve) => setState({ message, resolve, ...options })),
    [],
  );

  const settle = (value: boolean) => {
    state?.resolve(value);
    setState(null);
  };

  const danger = state?.danger !== false;

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {state && (
        <Modal
          title={state.title ?? "Bevestigen"}
          tone={danger ? "danger" : undefined}
          onClose={() => settle(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => settle(false)}>
                {state.cancelLabel ?? "Annuleren"}
              </Button>
              <Button variant={danger ? "danger" : "primary"} onClick={() => settle(true)}>
                {state.confirmLabel ?? "Bevestigen"}
              </Button>
            </>
          }
        >
          <p className="whitespace-pre-line text-sm text-ink-primary">{state.message}</p>
        </Modal>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const context = useContext(ConfirmContext);
  if (!context) throw new Error("useConfirm must be used within a ConfirmProvider");
  return context;
}
