// Money is always an exact decimal string ("400.00") on the wire; parse it only for
// display and charting, never to write a value back.
export type Money = string;

export interface User {
  id: number;
  username: string;
  email: string | null;
  display_name: string | null;
}

export interface AuthOptions {
  oidc_enabled: boolean;
  local_enabled: boolean;
  needs_bootstrap: boolean;
  /** A public demo instance: invented data, no login, and the destructive or billable
   * endpoints refuse. */
  demo_mode: boolean;
}

export interface Account {
  id: number;
  iban: string;
  bank: string;
  name: string;
  currency: string;
  is_active: boolean;
  include_in_budget: boolean;
  /** Everything on this account feeds the "Sparen" line: money in is saved, money out
   * is saved less. Stays out of income and expenses. */
  is_savings: boolean;
  sort_order: number;
  transaction_count: number;
  first_seen: string | null;
  last_seen: string | null;
  /** Balance just before the first imported transaction. Only needed for banks that
   * report no running balance themselves (KNAB); null means not set. */
  opening_balance: Money | null;
  /** From the bank's own figure where it reports one (ASN), otherwise counted up from
   * `opening_balance`. Null when neither is available. */
  current_balance: Money | null;
  balance_as_of: string | null;
  /** True when `current_balance` rests on `opening_balance` rather than the bank. */
  balance_is_derived: boolean;
}

export interface Category {
  id: number;
  name: string;
  kind: string;
  /** What you picked, or null for automatic. */
  color: string | null;
  /** What to draw: your choice, or the colour the app assigned. */
  effective_color: string;
  sort_order: number;
  default_monthly_budget: Money | null;
  is_archived: boolean;
  transaction_count: number;
  /** What deleting it takes along: its rules, and its budgeted months. */
  rule_count: number;
  budget_count: number;
}

export interface Transaction {
  id: number;
  account_id: number;
  account_iban: string | null;
  account_name: string | null;
  bank: string | null;
  booking_date: string;
  value_date: string | null;
  amount: Money;
  currency: string;
  counterparty_iban: string | null;
  counterparty_name: string | null;
  description: string;
  payment_method: string | null;
  payment_kind: string | null;
  category_id: number | null;
  category_name: string | null;
  category_source: "none" | "rule" | "manual" | "migrated" | "ai";
  is_internal_transfer: boolean;
  source_type: string;
  source_code: string | null;
  reference: string | null;
  notes: string | null;
}

export interface TransactionDetail extends Transaction {
  balance_before: Money | null;
  mandate_id: string | null;
  creditor_id: string | null;
  statement_number: string | null;
  import_batch_id: number | null;
  dedup_hash: string | null;
  created_at: string | null;
  raw: Record<string, string> | null;
}

export interface CoveredSpending {
  account_id: number;
  account_name: string | null;
  bank: string | null;
  date_from: string;
  date_to: string;
  total: Money;
  count: number;
  items: Transaction[];
}

export interface TransactionDetailResponse {
  transaction: TransactionDetail;
  counterpart: Transaction | null;
  covered: CoveredSpending | null;
  double_counted: boolean;
}

export interface TransactionIdList {
  ids: number[];
  total: number;
  truncated: boolean;
}

export interface TransactionPage {
  items: Transaction[];
  total: number;
  limit: number;
  offset: number;
  sum_amount: Money;
}

export interface UncategorisedGroup {
  key: string;
  label: string;
  count: number;
  total_amount: Money;
  transaction_ids: number[];
  sample: Transaction[];
  /** Filled only when an earlier categorisation of this merchant was unambiguous -
   * a hint for the dropdown, never applied on its own. */
  suggested_category_id: number | null;
  suggested_category_name: string | null;
}

export interface Rule {
  id: number;
  name: string;
  category_id: number;
  category_name: string | null;
  match_field: string;
  match_type: string;
  pattern: string;
  direction: string;
  account_id: number | null;
  amount_min: Money | null;
  amount_max: Money | null;
  priority: number;
  is_active: boolean;
  origin: string;
  times_applied: number;
}

export interface Suggestion {
  id: number;
  match_field: string;
  match_type: string;
  pattern: string;
  category_id: number;
  category_name: string | null;
  occurrences: number;
  purity: number;
  reason: string | null;
  status: string;
  created_at: string;
}

export interface PreviousCategory {
  transaction_id: number;
  category_id: number | null;
}

export interface BulkCategoriseResult {
  updated: number;
  suggestions: Suggestion[];
  /** What each transaction's category was right before this call - what an undo
   * needs to restore each one to its own previous value. */
  previous: PreviousCategory[];
}

export interface SuggestionAcceptResult {
  rule: Rule;
  updated: number;
  previous: PreviousCategory[];
}

export interface RuleTestResult {
  matches: number;
  sample: Transaction[];
  /** Of `matches`: already on a *different* category (accepting would overwrite it)
   * versus still uncategorised (the safe part of the match). */
  would_recategorise: number;
  would_fill: number;
  /** Active rules of the same field whose pattern overlaps this one - empty in the
   * common case. Non-empty means this would create a rule that is redundant with (or
   * silently shadowed by, or shadows) one that already exists. */
  conflicting_rules: Rule[];
}

export interface RuleStats {
  active_rules: number;
  rule_categorised: number;
  categorised_total: number;
  pending_suggestions: number;
  overlapping_rule_ids: number[];
}

export interface AiSuggestion {
  id: number;
  transaction_id: number;
  category_id: number;
  category_name: string | null;
  reasoning: string | null;
  /** The model's own self-reported certainty, 0-1. Null for older suggestions. */
  confidence: number | null;
  model: string;
  status: string;
  created_at: string;
}

export interface AiStatus {
  configured: boolean;
  model: string;
  batch_size: number;
  pending_count: number;
  uncategorised_count: number;
  /** Suggestions generated in the rolling last 30 days. */
  generations_last_30_days: number;
}

export interface AiSettings {
  batch_size: number;
  excluded_categories: string;
  model: string;
  confidence_threshold: number;
  /** What each field would reset to - the env-var value, not editable here. */
  default_batch_size: number;
  default_excluded_categories: string;
  default_model: string;
  default_confidence_threshold: number;
}

export interface AiGenerateResult {
  created: number;
  suggestions: AiSuggestion[];
  /** Batches that failed even after a retry (e.g. Gemini overloaded or rate limited). */
  failed_batches: number;
}

export interface AiAcceptAllResult {
  accepted: number;
  suggestions: AiSuggestion[];
}

export interface ImportFileReport {
  filename: string;
  source_type: string;
  rows_total: number;
  imported: number;
  duplicates: number;
  failed: number;
  auto_categorised: number;
  uncategorised: number;
  internal_transfers_flagged: number;
  categories_adopted: number;
  new_accounts: string[];
  new_categories: string[];
  warnings: string[];
  errors: { row: number; message: string; raw: Record<string, string> | null }[];
  batch_id: number | null;
}

export interface BalanceGap {
  account_id: number;
  account_name: string;
  bank: string;
  after_date: string;
  before_date: string;
  expected_balance: Money;
  actual_balance: Money;
  difference: Money;
}

export interface ImportResponse {
  files: ImportFileReport[];
  balance_gaps: BalanceGap[];
  totals: {
    files: number;
    rows_total: number;
    imported: number;
    duplicates: number;
    failed: number;
    auto_categorised: number;
    uncategorised: number;
    categories_adopted: number;
  };
}

export interface ImportBatch {
  id: number;
  filename: string;
  source_type: string;
  status: string;
  rows_total: number;
  rows_imported: number;
  rows_duplicate: number;
  rows_failed: number;
  rows_auto_categorised: number;
  created_at: string;
  finished_at: string | null;
}

export interface Budget {
  id: number;
  category_id: number;
  year: number;
  month: number;
  amount: Money;
  note: string | null;
}

export interface MonthCell {
  month: number;
  budget: Money | null;
  actual: Money;
  difference: Money | null;
  percentage: number | null;
}

export interface BudgetCategoryRow {
  category_id: number;
  name: string;
  kind: string;
  color: string | null;
  months: MonthCell[];
  total_budget: Money;
  total_actual: Money;
  difference: Money;
  percentage: number | null;
}

export interface BudgetOverview {
  year: number;
  categories: BudgetCategoryRow[];
  uncategorised: {
    months: { month: number; income: Money; expense: Money }[];
    total_expense: Money;
    total_income: Money;
  };
  totals: {
    expense_budget: Money;
    expense_actual: Money;
    expense_difference: Money;
    /** Positive means money set aside on balance; negative means more taken out. */
    savings_budget: Money;
    savings_actual: Money;
    income_budget: Money;
    income_actual: Money;
    net: Money;
    expense_by_month: { month: number; actual: Money }[];
  };
}

export interface CategoryBreakdownRow {
  category_id: number | null;
  name: string;
  kind: string;
  color: string | null;
  total: Money;
  income: Money;
  expense: Money;
  count: number;
}

export interface TrendPoint {
  year: number;
  month: number;
  label: string;
  income: Money;
  expense: Money;
  net: Money;
}

export interface AccountComparison {
  accounts: {
    account_id: number;
    iban: string;
    name: string;
    bank: string;
    income: Money;
    expense: Money;
    net: Money;
    count: number;
    /** What the account actually held as of `balance_as_of` - not the same as
     * `net`, which is a cashflow total for the period. Only ASN reports this. */
    current_balance: Money | null;
    balance_as_of: string | null;
  }[];
  banks: {
    bank: string;
    income: Money;
    expense: Money;
    net: Money;
    count: number;
    current_balance: Money | null;
  }[];
}

export interface BudgetProgressRow {
  category_id: number;
  name: string;
  color: string | null;
  budget: Money;
  actual: Money;
  remaining: Money;
  percentage: number | null;
}

export interface UpcomingCharge {
  id: number;
  label: string;
  amount: Money;
  next_expected: string;
  cadence: string;
  direction: "debit" | "credit";
  category_name: string | null;
}

export interface RecentTransaction {
  id: number;
  booking_date: string;
  description: string;
  amount: Money;
  account_name: string | null;
  bank: string | null;
  category_name: string | null;
}

export interface BalancePoint {
  date: string;
  balance: Money;
}

export interface AccountBalanceSeries {
  account_id: number;
  account_name: string;
  bank: string;
  points: BalancePoint[];
}

export interface BalanceHistory {
  accounts: AccountBalanceSeries[];
  total: BalancePoint[];
}

/** Spending split into what recurs and what does not. */
export interface FixedVariable {
  months: { year: number; month: number; fixed: Money; variable: Money }[];
  median_fixed: Money;
  median_variable: Money;
  /** Fixed as a share of the total, as a fraction; null when there is nothing to split. */
  fixed_share: number | null;
  /** Unconfirmed series make the split rougher, so the page can say so. */
  series: { total: number; confirmed: number };
}

/** Where you stand, as opposed to how one month went. Month-independent on purpose. */
export interface FinancialPosition {
  /** Complete months the medians are built from; 0 when there is too little history. */
  months: number;
  /** Across every account the app can see a balance for; null when it can see none. */
  balance: Money | null;
  accounts_with_balance: number;
  /** Reported rather than silently counted as zero - it makes the buffer a lower bound. */
  accounts_without_balance: number;
  monthly_expenses: Money | null;
  /** Balance divided by a normal month's costs. */
  months_of_buffer: number | null;
  /** Net as a share of income, as a fraction. */
  savings_rate: number | null;
}

export interface Dashboard {
  year: number;
  month: number;
  /** Oldest and newest month holding a transaction, as "YYYY-MM"; null when empty. */
  available: { first: string; last: string } | null;
  income: Money;
  expenses: Money;
  net: Money;
  budget: Money;
  budget_remaining: Money;
  /** The month before, cut at the same day of the month so it compares like for like. */
  previous: { year: number; month: number; income: Money; expenses: Money; net: Money };
  /** How much of this month is in the data, so figures can be read in context. */
  period: { day: number; days_in_month: number; is_partial: boolean };
  /**
   * What a normal month looks like at this same point: the median of the preceding
   * months, cut at the same day. Null when there is too little history to say.
   */
  typical: { months: number; income: Money; expenses: Money; net: Money } | null;
  /**
   * Where the month lands if its remaining days go like the remaining days of other
   * months. Null once the month is complete - nothing left to project.
   */
  projection: { months: number; income: Money; expenses: Money; net: Money } | null;
  uncategorised_count: number;
  /** Active series neither confirmed nor ignored - the count next to Terugkerend. */
  recurring_to_review: number;
  /** "Openstaand" rule suggestions - the count next to Regels. */
  pending_rule_suggestions: number;
  double_counted_transfers: number;
  top_categories: CategoryBreakdownRow[];
  budget_progress: BudgetProgressRow[];
  upcoming: UpcomingCharge[];
  recent: RecentTransaction[];
}

export interface RecurringSeries {
  id: number;
  label: string;
  account_id: number | null;
  account_name: string | null;
  bank: string | null;
  category_id: number | null;
  category_name: string | null;
  counterparty_name: string | null;
  counterparty_iban: string | null;
  occurrences: number;
  average_amount: Money;
  min_amount: Money;
  max_amount: Money;
  median_interval_days: number;
  cadence: string;
  direction: "debit" | "credit";
  confidence: number;
  first_seen: string | null;
  last_seen: string | null;
  next_expected: string | null;
  /** When it is actually next due; null once it has missed too many turns to be "late". */
  expected_on: string | null;
  is_stopped: boolean;
  days_silent: number | null;
  is_confirmed: boolean;
  is_dismissed: boolean;
}
