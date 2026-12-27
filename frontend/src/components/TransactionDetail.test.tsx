import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import TransactionDetail from "./TransactionDetail";
import { ToastProvider } from "./Toast";
import { api } from "../lib/api";
import type { TransactionDetailResponse } from "../lib/types";

vi.mock("../lib/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  withQuery: (path: string) => path,
}));

function renderDetail(overrides: Record<string, unknown> = {}) {
  const response = {
    transaction: {
      id: 1,
      account_id: 1,
      account_name: "Betaalrekening",
      bank: "ASN",
      booking_date: "2026-09-27",
      value_date: "2026-09-27",
      amount: "-52.41",
      currency: "EUR",
      counterparty_name: "Dierentuin",
      counterparty_iban: null,
      description: "Dierentuin betaling",
      payment_method: null,
      payment_kind: null,
      category_id: null,
      category_name: null,
      category_source: "none",
      is_internal_transfer: false,
      source_type: "asn_csv",
      notes: null,
      balance_before: null,
      created_at: "2026-09-28T16:55:00Z",
      raw: null,
      ...overrides,
    },
    counterpart: null,
    covered: null,
  } as unknown as TransactionDetailResponse;
  vi.mocked(api.get).mockImplementation(async (path: string) =>
    (path === "/api/categories" ? [] : response) as never,
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ToastProvider>
          <TransactionDetail transactionId={1} onClose={() => {}} />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("het detailvenster", () => {
  it("zegt niet twee keer dat er nog geen categorie is", async () => {
    // Het veld toont "Te categoriseren"; eronder stond ook nog "nog geen categorie".
    renderDetail();
    await screen.findByText("Dierentuin betaling");
    expect(screen.queryByText("nog geen categorie")).toBeNull();
  });

  it("zegt wel waar een categorie vandaan komt", async () => {
    renderDetail({ category_id: 3, category_name: "Uitjes", category_source: "rule" });
    expect(await screen.findByText("door een regel")).toBeInTheDocument();
  });

  it("gebruikt één datumnotatie: de lange, zoals bovenaan", async () => {
    renderDetail({ value_date: "2026-09-26" });
    expect(await screen.findByText("26 september 2026")).toBeInTheDocument();
    expect(screen.queryByText("26-09-2026")).toBeNull();
  });
});
