import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider, useToast } from "./Toast";

type Notify = ReturnType<typeof useToast>["notify"];

function Harness({ capture }: { capture: (notify: Notify) => void }) {
  const { notify } = useToast();
  capture(notify);
  return null;
}

function renderToasts() {
  let notify!: Notify;
  render(
    <ToastProvider>
      <Harness capture={(fn) => (notify = fn)} />
    </ToastProvider>,
  );
  return (message: string, options?: Parameters<Notify>[1]) => act(() => notify(message, options));
}

const EXIT_MS = 180;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("ToastProvider", () => {
  it("shows a toast with the given message", () => {
    const notify = renderToasts();
    notify("Categorie gewijzigd");
    expect(screen.getByRole("status")).toHaveTextContent("Categorie gewijzigd");
  });

  it("uses role=alert for a negative toast, and never auto-dismisses it", () => {
    const notify = renderToasts();
    notify("Alles mislukt", { tone: "negative" });
    expect(screen.getByRole("alert")).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("auto-dismisses after its duration", () => {
    const notify = renderToasts();
    notify("Zo weg", { duration: 1000 });
    expect(screen.getByRole("status")).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(1000 + EXIT_MS));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("dismisses immediately when the close button is clicked", () => {
    const notify = renderToasts();
    notify("Handmatig sluiten", { duration: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Sluiten" }));

    act(() => vi.advanceTimersByTime(EXIT_MS));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("runs the action's onClick and dismisses the toast", () => {
    const notify = renderToasts();
    const onClick = vi.fn();
    notify("Ongedaan te maken", {
      action: { label: "Ongedaan maken", onClick },
    });

    fireEvent.click(screen.getByRole("button", { name: "Ongedaan maken" }));
    expect(onClick).toHaveBeenCalledOnce();

    act(() => vi.advanceTimersByTime(EXIT_MS));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("pauses the countdown on hover and resumes it on mouse-leave", () => {
    const notify = renderToasts();
    notify("Even lezen", { duration: 2000 });
    const toast = screen.getByRole("status");

    act(() => vi.advanceTimersByTime(1000)); // halfway
    fireEvent.mouseEnter(toast);

    // Well past the original 2000ms deadline - still here because it is paused.
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByRole("status")).toBeInTheDocument();

    fireEvent.mouseLeave(toast);
    // The remaining ~1000ms, plus the exit animation.
    act(() => vi.advanceTimersByTime(1000 + EXIT_MS));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("stacks multiple toasts independently", () => {
    const notify = renderToasts();
    notify("Eerste");
    notify("Tweede");
    expect(screen.getAllByRole("status")).toHaveLength(2);
  });
});

describe("useToast", () => {
  it("throws when used outside a ToastProvider", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    function Bare() {
      useToast();
      return null;
    }
    expect(() => render(<Bare />)).toThrow(/ToastProvider/);
    consoleError.mockRestore();
  });
});
