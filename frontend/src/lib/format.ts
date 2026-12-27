const euro = new Intl.NumberFormat("nl-NL", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
});

const plain = new Intl.NumberFormat("nl-NL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const plainWhole = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 0 });

// Chart axes: cents are noise there, and "4000" without a currency reads as a count.
const euroWhole = new Intl.NumberFormat("nl-NL", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** Amounts travel as exact decimal strings; parse only at the point of display. */
export const toNumber = (value: string | number | null | undefined): number =>
  value === null || value === undefined ? 0 : typeof value === "number" ? value : Number(value);

/** `Intl.NumberFormat` renders a negative nl-NL amount with a plain hyphen-minus
 *  (U+002D) - measured directly, not assumed. The design system specifies a true
 *  minus (U+2212) for every negative amount in the app, so every formatter below
 *  swaps it in; at most one hyphen ever appears in a formatted amount, so a
 *  first-occurrence replace is exact, not a heuristic. */
const trueMinus = (formatted: string): string => formatted.replace("-", "−");

export const money = (value: string | number | null | undefined): string =>
  trueMinus(euro.format(toNumber(value)));

export const amount = (value: string | number | null | undefined): string =>
  trueMinus(plain.format(toNumber(value)));

/**
 * Whole euros without a currency symbol, for a dense grid: "15.000".
 *
 * Measured on the budget matrix: "15.000,00" is 63px wide and the same figure without
 * its cents is 43px. Across thirteen columns that difference is what decides whether a
 * year fits on the screen or has to be scrolled sideways.
 */
export const amountWhole = (value: string | number | null | undefined): string =>
  trueMinus(plainWhole.format(toNumber(value)));

/** Whole euros, for chart axis ticks: "€ 4.000". */
export const moneyWhole = (value: string | number | null | undefined): string =>
  trueMinus(euroWhole.format(toNumber(value)));

/**
 * First letter upper-case.
 *
 * Dutch month names and the payment kinds the parsers produce are lower-case, which
 * is right inside a sentence but reads as a typo in a heading, a picker label or a
 * badge standing on its own.
 */
export const capitalize = (text: string): string =>
  text.length === 0 ? text : text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Display names for the payment kinds `normalize.payment_kind` produces. Anything
 * not listed falls back to a plain capitalisation, so a new kind on the backend
 * shows up readably instead of breaking.
 */
const PAYMENT_KIND_LABELS: Record<string, string> = {
  pin: "Pin",
  ideal: "iDEAL",
  incasso: "Incasso",
  overboeking: "Overboeking",
  "interne overboeking": "Interne overboeking",
  online: "Online",
  opname: "Opname",
  rente: "Rente",
  tanken: "Tanken",
  betaalverzoek: "Betaalverzoek",
  kosten: "Kosten",
  ontvangst: "Ontvangst",
  acceptgiro: "Acceptgiro",
  overig: "Overig",
};

export const paymentKindLabel = (kind: string): string =>
  PAYMENT_KIND_LABELS[kind] ?? capitalize(kind);

export const MONTHS = [
  "jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec",
];

export const MONTHS_LONG = [
  "januari", "februari", "maart", "april", "mei", "juni",
  "juli", "augustus", "september", "oktober", "november", "december",
];

export const formatDate = (iso: string | null): string => {
  if (!iso) return "";
  const [year, month, day] = iso.slice(0, 10).split("-");
  return `${day}-${month}-${year}`;
};

export const formatDateTime = (iso: string | null): string => {
  if (!iso) return "";
  const date = new Date(iso);
  return `${formatDate(date.toISOString())} ${date.toLocaleTimeString("nl-NL", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
};

/** Today's date as "YYYY-MM-DD" in the *local* zone. `toISOString()` converts to UTC
 *  first, which in the Netherlands lands on yesterday's date all evening. */
const localIso = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;

/**
 * The date heading above a day's transactions: "Vandaag", "Gisteren", or "22 sep".
 *
 * Relative labels stop after yesterday on purpose - "3 dagen geleden" makes people
 * count, and a bare ISO date never appears in the UI at all.
 */
export const dayLabel = (iso: string): string => {
  const day = iso.slice(0, 10);
  const today = new Date();
  if (day === localIso(today)) return "Vandaag";
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (day === localIso(yesterday)) return "Gisteren";
  const [, month, date] = day.split("-");
  return `${Number(date)} ${MONTHS[Number(month) - 1]}`;
};

/** "27 sep", or "31 dec 2025" outside this year - a table's date column. The full
 *  "27-09-2026" repeated the year on every row of a list that is mostly this year. */
export const shortDate = (iso: string | null): string => {
  if (!iso) return "";
  const [year, month, day] = iso.slice(0, 10).split("-");
  const short = `${Number(day)} ${MONTHS[Number(month) - 1]}`;
  return Number(year) === new Date().getFullYear() ? short : `${short} ${year}`;
};

/** "22 september 2026" - the long form a detail view uses. */
export const dateLong = (iso: string | null): string => {
  if (!iso) return "";
  const [year, month, day] = iso.slice(0, 10).split("-");
  return `${Number(day)} ${MONTHS_LONG[Number(month) - 1]} ${year}`;
};

const oneDecimal = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 1 });

const DAYS_PER_MONTH = 30.4;

/**
 * A stretch of time, in the unit a reader can act on.
 *
 * Under a month it switches to days: "0,4 maand" needs mental arithmetic before it
 * means anything, "12 dagen" does not. Above that, months, with one decimal - the
 * precision of the underlying median does not justify more.
 */
export const duration = (inMonths: number): string => {
  if (inMonths < 1) {
    const days = Math.round(inMonths * DAYS_PER_MONTH);
    return `${days} ${days === 1 ? "dag" : "dagen"}`;
  }
  const rounded = Math.round(inMonths * 10) / 10;
  return `${oneDecimal.format(rounded)} ${rounded === 1 ? "maand" : "maanden"}`;
};

/** A fraction as a percentage, at most one decimal: "4%", "6,4%". */
export const ratio = (fraction: number): string => `${oneDecimal.format(fraction * 100)}%`;

export const percent = (value: number | null): string =>
  value === null ? "" : `${plain.format(value)}%`;

/**
 * "ASN · Spaarrekening": the bank comes from the IBAN, the name is the one you gave it.
 * Every place that names an account goes through this, so an account reads the same
 * on every page - and so the name itself can say what the account is for without
 * repeating the bank. Two accounts at different banks may share a name.
 */
export const accountLabel = (
  bank: string | null | undefined,
  name: string | null | undefined,
): string => [bank, name].filter(Boolean).join(" · ");

/**
 * Bank text as shown on screen. ASN wraps its "Omschrijving" field in '…' in the CSV;
 * that is the file's own quoting, not part of the text, so it goes. Nothing else is
 * touched - no guessing a shop name out of a terminal string, which changes per bank
 * and per terminal. Display only: the stored description is part of the key that
 * recognises a re-imported row as a duplicate, so it must stay byte for byte.
 */
export const bankText = (text: string | null | undefined): string => {
  const trimmed = (text ?? "").trim();
  return trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")
    ? trimmed.slice(1, -1).trim()
    : trimmed;
};
