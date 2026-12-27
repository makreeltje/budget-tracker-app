import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accountLabel, amount, bankText, capitalize, duration, formatDate, formatDateTime, money, moneyWhole, paymentKindLabel, percent, ratio, shortDate, toNumber } from "./format";

describe("toNumber", () => {
  it("parses the exact decimal strings amounts travel as", () => {
    expect(toNumber("400.00")).toBe(400);
    expect(toNumber("-52.47")).toBe(-52.47);
  });

  it("treats null and undefined as zero, never NaN", () => {
    expect(toNumber(null)).toBe(0);
    expect(toNumber(undefined)).toBe(0);
  });

  it("passes an already-numeric value through unchanged", () => {
    expect(toNumber(12.5)).toBe(12.5);
  });
});

describe("money", () => {
  it("formats with a euro sign and Dutch comma decimals", () => {
    const result = money("1234.5");
    expect(result).toContain("€");
    expect(result).toContain("1.234,50");
  });

  it("keeps the sign for a negative amount, as a true minus (U+2212) rather than a hyphen", () => {
    // Intl.NumberFormat('nl-NL', ...) itself renders a plain hyphen-minus (U+002D) -
    // measured directly - so money() swaps it for the design system's true minus.
    expect(money("-52.47")).toContain("−");
    expect(money("-52.47")).not.toContain("-");
  });

  it("treats a missing value as zero, not blank", () => {
    expect(money(null)).toContain("0,00");
  });
});

describe("amount", () => {
  it("formats without a currency symbol", () => {
    const result = amount("48.2");
    expect(result).not.toContain("€");
    expect(result).toContain("48,20");
  });
});

describe("percent", () => {
  it("appends a percent sign with Dutch decimals", () => {
    expect(percent(12.5)).toBe("12,50%");
  });

  it("is blank for null rather than showing 0%", () => {
    // A null percentage means "not applicable" (e.g. no budget set) - showing 0%
    // would misleadingly imply the budget is fully known and simply exhausted.
    expect(percent(null)).toBe("");
  });
});

describe("formatDate", () => {
  it("converts an ISO date to Dutch day-month-year", () => {
    expect(formatDate("2026-09-14")).toBe("14-09-2026");
  });

  it("is blank for null, matching an unset value", () => {
    expect(formatDate(null)).toBe("");
  });

  it("ignores a time component if present", () => {
    expect(formatDate("2026-09-14T10:30:00Z")).toBe("14-09-2026");
  });
});

describe("shortDate", () => {
  // De datumkolom van de transactietabel: "27-09-2026" in elke rij herhaalde het jaar.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-28T12:00:00"));
  });
  afterEach(() => vi.useRealTimers());

  it("laat het jaar weg als het dit jaar is", () => {
    expect(shortDate("2026-09-27")).toBe("27 sep");
  });

  it("zet het jaar erbij als het een ander jaar is", () => {
    expect(shortDate("2025-12-31")).toBe("31 dec 2025");
  });

  it("is leeg zonder datum", () => {
    expect(shortDate(null)).toBe("");
  });
});

describe("formatDateTime", () => {
  it("combines the Dutch date with a HH:MM time", () => {
    expect(formatDateTime("2026-09-14T10:30:00Z")).toMatch(
      /^14-09-2026 \d{2}:\d{2}$/,
    );
  });

  it("is blank for null", () => {
    expect(formatDateTime(null)).toBe("");
  });
});

describe("moneyWhole", () => {
  it("drops the cents, so a chart axis reads as money instead of a bare count", () => {
    expect(moneyWhole(4000)).toMatch(/^€\s?4\.000$/);
    expect(moneyWhole("1234.56")).toMatch(/^€\s?1\.235$/);
  });
});

describe("capitalize", () => {
  it("upper-cases the first letter and leaves the rest alone", () => {
    expect(capitalize("september")).toBe("September");
    expect(capitalize("vierwekelijks")).toBe("Vierwekelijks");
  });

  it("is a no-op on an empty string", () => {
    expect(capitalize("")).toBe("");
  });
});

describe("paymentKindLabel", () => {
  it("uses the proper spelling where the plain capitalisation would be wrong", () => {
    expect(paymentKindLabel("ideal")).toBe("iDEAL");
  });

  it("capitalises the ordinary kinds", () => {
    expect(paymentKindLabel("pin")).toBe("Pin");
    expect(paymentKindLabel("interne overboeking")).toBe("Interne overboeking");
  });

  it("falls back to a capitalisation for a kind the backend adds later", () => {
    expect(paymentKindLabel("cheque")).toBe("Cheque");
  });
});

describe("duration", () => {
  it("switches to days below a month, because 0,4 maand needs arithmetic to mean anything", () => {
    expect(duration(0.39)).toBe("12 dagen");
    expect(duration(0.033)).toBe("1 dag");
  });

  it("uses months above that, with one decimal at most", () => {
    expect(duration(1)).toBe("1 maand");
    expect(duration(3.27)).toBe("3,3 maanden");
    expect(duration(12)).toBe("12 maanden");
  });
});

describe("ratio", () => {
  it("drops a trailing zero rather than padding to two decimals", () => {
    expect(ratio(0.04)).toBe("4%");
    expect(ratio(0.0639)).toBe("6,4%");
    expect(ratio(-0.12)).toBe("-12%");
  });
});

describe("accountLabel", () => {
  it("zet de bank voor de naam", () => {
    expect(accountLabel("ASN", "Spaarrekening")).toBe("ASN · Spaarrekening");
  });

  it("valt terug op wat er is", () => {
    expect(accountLabel("ASN", null)).toBe("ASN");
    expect(accountLabel(null, "Spaarrekening")).toBe("Spaarrekening");
    expect(accountLabel(null, null)).toBe("");
  });
});

describe("bankText", () => {
  it("haalt de aanhalingstekens van ASN weg en verder niets", () => {
    // ASN zet "Omschrijving" tussen '…'. De rest blijft staan: een winkelnaam raden uit
    // een terminalregel is niet betrouwbaar, het formaat verschilt per bank en terminal.
    const raw = "'Tankstation Dorpstad>Dorpstad 01.09.2026 10U00 KV001 12345678 MCC:5542 Apple Pay betaling BEBELGIE'";
    expect(bankText(raw)).toBe(
      "Tankstation Dorpstad>Dorpstad 01.09.2026 10U00 KV001 12345678 MCC:5542 Apple Pay betaling BEBELGIE",
    );
  });

  it("laat tekst zonder omsluitende quotes ongemoeid", () => {
    expect(bankText("Albert Heijn 1234")).toBe("Albert Heijn 1234");
    expect(bankText("Jan's fietsen")).toBe("Jan's fietsen");
    expect(bankText("'")).toBe("'");
    expect(bankText(null)).toBe("");
  });
});
