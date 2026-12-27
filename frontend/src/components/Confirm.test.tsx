import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmProvider, useConfirm } from "./Confirm";

type Confirm = ReturnType<typeof useConfirm>;

function Harness({ capture }: { capture: (confirm: Confirm) => void }) {
  const confirm = useConfirm();
  capture(confirm);
  return null;
}

function renderConfirm() {
  let confirm!: Confirm;
  render(
    <ConfirmProvider>
      <Harness capture={(fn) => (confirm = fn)} />
    </ConfirmProvider>,
  );
  // The confirm() call itself triggers a state update (opening the dialog), so it
  // needs the same act() wrapping a simulated click would get for free.
  return (message: string, options?: Parameters<Confirm>[1]) => {
    let result!: Promise<boolean>;
    act(() => {
      result = confirm(message, options);
    });
    return result;
  };
}

describe("ConfirmProvider", () => {
  it("shows the message and default labels", () => {
    renderConfirm()("Regel verwijderen?");
    expect(screen.getByRole("heading", { name: "Bevestigen" })).toBeInTheDocument();
    expect(screen.getByText("Regel verwijderen?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Annuleren" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bevestigen" })).toBeInTheDocument();
  });

  it("resolves true when confirmed, and closes the dialog", async () => {
    const result = renderConfirm()("Regel verwijderen?");
    fireEvent.click(screen.getByRole("button", { name: "Bevestigen" }));

    await expect(result).resolves.toBe(true);
    expect(screen.queryByRole("heading", { name: "Bevestigen" })).not.toBeInTheDocument();
  });

  it("resolves false when canceled", async () => {
    const result = renderConfirm()("Regel verwijderen?");
    fireEvent.click(screen.getByRole("button", { name: "Annuleren" }));

    await expect(result).resolves.toBe(false);
  });

  it("resolves false when dismissed via the dialog's own close button", async () => {
    const result = renderConfirm()("Regel verwijderen?");
    fireEvent.click(screen.getByRole("button", { name: "Sluiten" }));

    await expect(result).resolves.toBe(false);
  });

  it("uses custom title and button labels when given", () => {
    renderConfirm()("Import terugdraaien?", {
      title: "Weet je het zeker?",
      confirmLabel: "Terugdraaien",
      cancelLabel: "Nee toch niet",
    });

    expect(screen.getByRole("heading", { name: "Weet je het zeker?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Terugdraaien" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nee toch niet" })).toBeInTheDocument();
  });

  it("only shows one dialog even if a second confirm is requested first", () => {
    const confirm = renderConfirm();
    confirm("Eerste vraag");
    // A second call while one is open replaces it - only ever one dialog on screen.
    confirm("Tweede vraag");

    expect(screen.queryByText("Eerste vraag")).not.toBeInTheDocument();
    expect(screen.getByText("Tweede vraag")).toBeInTheDocument();
  });
});

describe("useConfirm", () => {
  it("throws when used outside a ConfirmProvider", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    function Bare() {
      useConfirm();
      return null;
    }
    expect(() => render(<Bare />)).toThrow(/ConfirmProvider/);
    consoleError.mockRestore();
  });
});
