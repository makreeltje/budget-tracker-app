import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Sheet } from "./Sheet";

// De grip beloofde "sleep me naar beneden", maar deed niets. Slepen mag vanaf de grip
// en de titelbalk; de inhoud blijft gewoon scrollen.
describe("een onderblad wegslepen", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(0);
  });
  afterEach(() => vi.useRealTimers());

  function renderSheet(variant: "bottom" | "dialog" = "bottom") {
    const onClose = vi.fn();
    const view = render(
      <Sheet variant={variant} title="Boodschappen" onClose={onClose}>
        inhoud
      </Sheet>,
    );
    const sheet = screen.getByRole("dialog");
    const grip = view.container.querySelector(".bt-sheet__grip") as HTMLElement | null;
    return { onClose, sheet, grip, title: screen.getByText("Boodschappen") };
  }

  /** Langzaam genoeg dat het geen veeg is: alleen de afstand telt. */
  function drag(from: HTMLElement, dy: number) {
    fireEvent.pointerDown(from, { clientY: 100, pointerId: 1 });
    vi.setSystemTime(Date.now() + 500);
    fireEvent.pointerMove(from, { clientY: 100 + dy, pointerId: 1 });
    fireEvent.pointerUp(from, { clientY: 100 + dy, pointerId: 1 });
  }

  it("sluit als je de grip ver genoeg naar beneden sleept", () => {
    const { onClose, grip } = renderSheet();
    drag(grip!, 150);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("sluit ook vanaf de titel", () => {
    const { onClose, title } = renderSheet();
    drag(title, 150);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("volgt de vinger tijdens het slepen", () => {
    const { sheet, grip } = renderSheet();
    fireEvent.pointerDown(grip!, { clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(grip!, { clientY: 160, pointerId: 1 });
    expect(sheet.style.transform).toBe("translateY(60px)");
  });

  it("veert terug na een kort, langzaam stukje", () => {
    const { onClose, sheet, grip } = renderSheet();
    drag(grip!, 30);
    expect(onClose).not.toHaveBeenCalled();
    expect(sheet.style.transform).toBe("");
  });

  it("sluit na een korte, snelle veeg", () => {
    const { onClose, grip } = renderSheet();
    fireEvent.pointerDown(grip!, { clientY: 100, pointerId: 1 });
    vi.setSystemTime(Date.now() + 60);
    fireEvent.pointerMove(grip!, { clientY: 150, pointerId: 1 });
    fireEvent.pointerUp(grip!, { clientY: 150, pointerId: 1 });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("schuift niet omhoog", () => {
    const { sheet, grip } = renderSheet();
    fireEvent.pointerDown(grip!, { clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(grip!, { clientY: 20, pointerId: 1 });
    expect(sheet.style.transform).toBe("");
  });

  it("sleept niet als gecentreerd venster", () => {
    const { onClose, sheet, grip, title } = renderSheet("dialog");
    expect(grip).toBeNull();
    drag(title, 150);
    expect(onClose).not.toHaveBeenCalled();
    expect(sheet.style.transform).toBe("");
  });
});

describe("in- en uitvliegen", () => {
  afterEach(() => {
    document.querySelectorAll(".bt-sheet-layer--leaving").forEach((el) => el.remove());
  });

  it("heeft geen sluitkruisje meer", () => {
    render(
      <Sheet title="Boodschappen" onClose={() => {}}>
        inhoud
      </Sheet>,
    );
    // Alleen de scrim heet nog "Sluiten": de weg voor VoiceOver en voor tikken ernaast.
    const close = screen.getAllByRole("button", { name: "Sluiten" });
    expect(close).toHaveLength(1);
    expect(close[0]).toHaveClass("bt-scrim");
  });

  it("vliegt uit vanaf waar hij is losgelaten", () => {
    // Sluiten haalt het blad in React meteen weg (de ouder rendert hem niet meer), dus
    // het uitvliegen is een kopie die pas na de animatie verdwijnt - vanaf de plek
    // waar de vinger hem losliet.
    const view = render(
      <Sheet title="Boodschappen" onClose={() => {}}>
        inhoud
      </Sheet>,
    );
    const sheet = screen.getByRole("dialog");
    sheet.style.transform = "translateY(140px)";
    view.unmount();
    const ghost = document.querySelector(".bt-sheet-layer--leaving") as HTMLElement;
    expect(ghost).not.toBeNull();
    expect(ghost).toHaveAttribute("aria-hidden", "true");
    expect(ghost.style.pointerEvents).toBe("none");
    expect((ghost.querySelector(".bt-sheet") as HTMLElement).style.transform).toBe("translateY(100%)");
    // En hij telt niet mee als venster voor wie de pagina voorleest.
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("ruimt de kopie op na het uitvliegen", () => {
    vi.useFakeTimers();
    try {
      const view = render(
        <Sheet title="Boodschappen" onClose={() => {}}>
          inhoud
        </Sheet>,
      );
      view.unmount();
      expect(document.querySelector(".bt-sheet-layer--leaving")).not.toBeNull();
      vi.advanceTimersByTime(1000);
      expect(document.querySelector(".bt-sheet-layer--leaving")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("vliegt niet als het systeem minder beweging vraagt", () => {
    const original = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion: reduce"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    try {
      const view = render(
        <Sheet title="Boodschappen" onClose={() => {}}>
          inhoud
        </Sheet>,
      );
      view.unmount();
      expect(document.querySelector(".bt-sheet-layer--leaving")).toBeNull();
    } finally {
      window.matchMedia = original;
    }
  });
});
