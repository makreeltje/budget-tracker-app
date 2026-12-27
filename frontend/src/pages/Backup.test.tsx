import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import BackupPage from "./Backup";

vi.mock("../lib/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), upload: vi.fn() },
}));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <BackupPage />
    </QueryClientProvider>,
  );
}

describe("back-up terugzetten", () => {
  it("kiest het bestand in dezelfde sleepzone als Importeren", async () => {
    // Regressie: hier stond de kale browserknop ("Choose File / No file chosen"), in de
    // taal van de browser en in een stijl die nergens anders in de app voorkwam.
    const { container } = renderPage();
    const zone = container.querySelector(".bt-drop") as HTMLElement;
    expect(zone).not.toBeNull();
    expect(screen.getByText("Sleep je back-up hierheen")).toBeInTheDocument();

    fireEvent.drop(zone, { dataTransfer: { files: [new File(["{}"], "backup-2026-09-29.json")] } });
    expect(await screen.findByText("backup-2026-09-29.json")).toBeInTheDocument();
    expect(screen.getByLabelText("Typ VERVANGEN om te bevestigen")).toBeInTheDocument();
  });

  it("rekt de downloadknop niet uit over de hele breedte", () => {
    renderPage();
    expect(screen.getByRole("button", { name: "Back-up downloaden" })).toHaveClass("self-start");
  });
});
