import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OfflineBanner, OfflineScreen, isUnreachable } from "./Offline";
import { ApiError } from "../lib/api";

// M3 (docs/visie.md): zonder verbinding opende de app het inlogscherm, omdat een
// mislukte /api/auth/me hetzelfde opleverde als "niet ingelogd". Een fetch die de
// server nooit bereikt faalt met een TypeError, een echte afwijzing met een ApiError.
describe("isUnreachable", () => {
  it("ziet een netwerkfout als onbereikbaar", () => {
    expect(isUnreachable(new TypeError("Load failed"))).toBe(true);
  });

  it("ziet een antwoord van de server niet als onbereikbaar, ook niet een 401", () => {
    expect(isUnreachable(new ApiError(401, "Niet ingelogd"))).toBe(false);
    expect(isUnreachable(new ApiError(500, "Serverfout"))).toBe(false);
  });

  it("ziet geen fout niet als onbereikbaar", () => {
    expect(isUnreachable(null)).toBe(false);
    expect(isUnreachable(undefined)).toBe(false);
  });
});

describe("OfflineScreen", () => {
  it("zegt dat er geen verbinding is en laat opnieuw proberen", () => {
    const onRetry = vi.fn();
    render(<OfflineScreen onRetry={onRetry} retrying={false} />);
    expect(screen.getByText("Geen verbinding")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Opnieuw proberen" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe("OfflineBanner", () => {
  const original = Object.getOwnPropertyDescriptor(Navigator.prototype, "onLine");

  function setOnline(value: boolean) {
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => value });
  }

  afterEach(() => {
    delete (navigator as { onLine?: boolean }).onLine;
    if (original) Object.defineProperty(Navigator.prototype, "onLine", original);
  });

  it("verschijnt als de verbinding wegvalt en verdwijnt als hij terugkomt", () => {
    setOnline(true);
    render(<OfflineBanner />);
    expect(screen.queryByText("Geen verbinding")).toBeNull();

    setOnline(false);
    act(() => void window.dispatchEvent(new Event("offline")));
    expect(screen.getByText("Geen verbinding")).toBeInTheDocument();

    setOnline(true);
    act(() => void window.dispatchEvent(new Event("online")));
    expect(screen.queryByText("Geen verbinding")).toBeNull();
  });

  it("staat er meteen als de app offline start", () => {
    setOnline(false);
    render(<OfflineBanner />);
    expect(screen.getByText("Geen verbinding")).toBeInTheDocument();
  });
});
