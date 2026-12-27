"""Rule-based categorisation and rule derivation.

Rules are user-owned: keywords or patterns mapped to a category. On import every
transaction is run through them; whatever does not match lands in the
"te categoriseren" inbox. Manual corrections never rewrite a rule silently - they
produce a *suggestion* that has to be confirmed.
"""

from __future__ import annotations

import re
from collections import Counter, defaultdict
from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import (
    CategoryRule,
    CategorySource,
    Direction,
    MatchField,
    MatchType,
    RuleSuggestion,
    SuggestionStatus,
    Transaction,
)
from app.parsers.normalize import merchant_group_key


def field_text(transaction, field: MatchField) -> str:
    description = getattr(transaction, "description", "") or ""
    name = getattr(transaction, "counterparty_name", None) or ""
    iban = getattr(transaction, "counterparty_iban", None) or ""
    method = getattr(transaction, "payment_method", None) or ""
    if field is MatchField.description:
        return description
    if field is MatchField.counterparty_name:
        return name
    if field is MatchField.counterparty_iban:
        return iban
    if field is MatchField.payment_method:
        return method
    return " ".join(part for part in (name, description, method) if part)


@dataclass(slots=True)
class CompiledRule:
    rule: CategoryRule
    regex: re.Pattern | None

    def matches(self, transaction, account_id: int | None = None) -> bool:
        rule = self.rule
        # Money moving between your own accounts is not an expense or income - a rule
        # is pattern-matching text, blind to that context, so it can just as easily
        # tag *both* legs of a transfer (found live: "Rente terugboeken" between two
        # own accounts, both legs categorised "Inkomen" by the same rule). Manually
        # categorising a transfer is still possible and sometimes correct (see
        # services/reports.py's _base_filters docstring - money leaving the budget for
        # good, into savings) but that is a deliberate, one-off human judgement call,
        # the same reason ai_categorization.py already excludes these from its own
        # candidate pool. A rule should not make that call automatically either.
        if getattr(transaction, "is_internal_transfer", False):
            return False
        if rule.account_id is not None:
            candidate_account = (
                account_id if account_id is not None else getattr(transaction, "account_id", None)
            )
            if candidate_account != rule.account_id:
                return False

        amount = Decimal(getattr(transaction, "amount", 0) or 0)
        if rule.direction is Direction.debit and amount >= 0:
            return False
        if rule.direction is Direction.credit and amount <= 0:
            return False
        magnitude = abs(amount)
        if rule.amount_min is not None and magnitude < Decimal(rule.amount_min):
            return False
        if rule.amount_max is not None and magnitude > Decimal(rule.amount_max):
            return False

        haystack = field_text(transaction, rule.match_field)
        if not haystack:
            return False
        if self.regex is not None:
            return bool(self.regex.search(haystack))

        needle = rule.pattern.strip().lower()
        value = haystack.lower()
        if rule.match_type is MatchType.equals:
            return value.strip() == needle
        if rule.match_type is MatchType.startswith:
            return value.lstrip().startswith(needle)
        return needle in value


class RuleEngine:
    """Evaluates rules in priority order; the first match wins."""

    def __init__(self, rules: list[CategoryRule]):
        ordered = sorted(rules, key=lambda rule: (-rule.priority, rule.id or 0))
        self.compiled: list[CompiledRule] = []
        self.invalid: list[tuple[CategoryRule, str]] = []
        for rule in ordered:
            if not rule.is_active:
                continue
            regex = None
            if rule.match_type is MatchType.regex:
                try:
                    regex = re.compile(rule.pattern, re.IGNORECASE)
                except re.error as exc:
                    self.invalid.append((rule, str(exc)))
                    continue
            self.compiled.append(CompiledRule(rule=rule, regex=regex))

    @classmethod
    def load(cls, db: Session) -> RuleEngine:
        rules = list(db.scalars(select(CategoryRule).where(CategoryRule.is_active.is_(True))))
        return cls(rules)

    def match(self, transaction, account_id: int | None = None) -> CategoryRule | None:
        for compiled in self.compiled:
            if compiled.matches(transaction, account_id=account_id):
                return compiled.rule
        return None


# --------------------------------------------------------------------------------------
# Deriving rule suggestions from already-categorised transactions
# --------------------------------------------------------------------------------------
def _common_prefix(values: list[str]) -> str:
    if not values:
        return ""
    prefix = values[0]
    for value in values[1:]:
        limit = min(len(prefix), len(value))
        index = 0
        while index < limit and prefix[index] == value[index]:
            index += 1
        prefix = prefix[:index]
        if not prefix:
            break
    return prefix.rstrip()


# Tokens that vary per transaction and must never end up inside a rule pattern.
_VARIABLE_TOKEN = re.compile(
    r"^(?:\d+|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}[:.]\d{2}|pasvolgnr|pas|nr)$",
    re.IGNORECASE,
)


def _trim_variable_tail(text: str) -> str:
    """Cut a candidate pattern at the first token that changes per transaction.

    "aldi 1234 amsterdam" becomes "aldi": the store number differs per branch, so a
    pattern containing it would only ever match that one shop. Everything from the
    first variable token onwards is dropped rather than just that token, because what
    follows it (a city, a date, a card sequence) varies too.
    """
    kept: list[str] = []
    for token in text.split(" "):
        if _VARIABLE_TOKEN.match(token):
            break
        kept.append(token)
    return " ".join(kept).strip()


def _pattern_for_group(rows: list[Transaction]) -> tuple[MatchField, MatchType, str] | None:
    """Pick a pattern that actually occurs in the source text of the group.

    A counterparty name is the most reliable signal (direct debits, transfers). Card
    payments have no name, so the shared leading text of the descriptions is used.
    """
    names = [row.counterparty_name.strip() for row in rows if row.counterparty_name]
    if len(names) >= max(2, len(rows) // 2):
        most_common, _ = Counter(names).most_common(1)[0]
        if len(most_common) >= 3:
            return MatchField.counterparty_name, MatchType.contains, most_common

    descriptions = [(row.description or "").strip().lower() for row in rows if row.description]
    prefix = _common_prefix(descriptions)
    # Trim to a word boundary so half a word never becomes a rule.
    if " " in prefix:
        prefix = prefix[: prefix.rfind(" ")]
    prefix = _trim_variable_tail(prefix)
    # Four characters is enough for a real merchant name ("ALDI", "IKEA") while still
    # rejecting the accidental one- or two-letter overlap between unrelated texts.
    if len(prefix) >= 4:
        return MatchField.description, MatchType.startswith, prefix
    return None


def _evaluate_pattern(
    db: Session, match_field: MatchField, match_type: MatchType, pattern: str, category_id: int
) -> tuple[int, float, list[Transaction]]:
    """Run a candidate pattern through `RuleEngine`, the same way `/api/rules/preview`
    does, instead of trusting the merchant-group size/composition that produced it.

    A pattern derived from a group of N transactions does not necessarily match
    exactly those N once it becomes a `contains`/`startswith` predicate over every
    transaction - a short, coarse fallback pattern (e.g. a city-name fragment from a
    card description) can match a far larger and less pure set than the group it came
    from. `occurrences`/`purity` must describe what the pattern would actually do, not
    what the group happened to look like.
    """
    draft = CategoryRule(
        id=0,
        match_field=match_field,
        match_type=match_type,
        pattern=pattern,
        direction=Direction.both,
        priority=100,
        is_active=True,
    )
    engine = RuleEngine([draft])
    matches = [row for row in db.scalars(select(Transaction)) if engine.match(row) is not None]
    hits = sum(1 for row in matches if row.category_id == category_id)
    purity = hits / len(matches) if matches else 0.0
    return len(matches), purity, matches


def find_overlapping_rules(
    db: Session, match_field: MatchField, pattern: str, exclude_rule_id: int | None = None
) -> list[CategoryRule]:
    """Active rules of the same field whose pattern is a case-insensitive substring of
    - or a superset of - the given pattern (`"rente"` overlaps `"rente over positief
    saldo tot"`; `"Kantine Noord"` overlaps `"Catering - Kantine Noord"`).

    Two rules like that can both match the same transactions. Nothing stops
    `CategoryRule` from having two such rows - unlike `RuleSuggestion`, there is no
    uniqueness constraint on it - and `RuleEngine` resolves the overlap silently: the
    lower-id one wins ties on priority, and the newer rule just never fires again.
    That is easy to create by accident (accept two suggestions for what is really the
    same merchant) and easy to miss, since a rule that "works" and a rule that is
    silently shadowed look identical in the list.
    """
    needle = pattern.strip().lower()
    if not needle:
        return []
    overlapping = []
    for rule in db.scalars(
        select(CategoryRule).where(
            CategoryRule.is_active.is_(True), CategoryRule.match_field == match_field
        )
    ):
        if exclude_rule_id is not None and rule.id == exclude_rule_id:
            continue
        existing = rule.pattern.strip().lower()
        if existing and (existing in needle or needle in existing):
            overlapping.append(rule)
    return overlapping


def find_overlapping_active_rule_ids(db: Session) -> set[int]:
    """The same overlap check as `find_overlapping_rules`, but as a standing health
    check over the *whole* active rule set instead of one candidate pattern - powers
    the "mogelijke overlap" stat and the per-row badge in the Regels table, so an
    overlap that slipped in before this check existed (or via the manual "Nieuwe
    regel" form, which does not require running "Testen" first) does not just sit
    there unnoticed the way the three found on 2026-09-22 did.
    """
    rules = list(db.scalars(select(CategoryRule).where(CategoryRule.is_active.is_(True))))
    flagged: set[int] = set()
    for index, a in enumerate(rules):
        pa = a.pattern.strip().lower()
        if not pa:
            continue
        for b in rules[index + 1 :]:
            if a.match_field != b.match_field:
                continue
            pb = b.pattern.strip().lower()
            if pb and (pa in pb or pb in pa):
                flagged.add(a.id)
                flagged.add(b.id)
    return flagged


def derive_suggestions(
    db: Session,
    min_occurrences: int | None = None,
    min_purity: float | None = None,
    only_new: bool = True,
) -> list[RuleSuggestion]:
    """Propose merchant -> category rules from transactions that already have a category.

    Run after the Sheets migration to bootstrap from two years of manual labels, and
    again later to learn from manual corrections. Nothing is applied automatically.
    """
    min_occurrences = min_occurrences or settings.rule_suggestion_min_occurrences
    min_purity = min_purity if min_purity is not None else settings.rule_suggestion_min_purity

    # Excludes internal transfers for the same reason `CompiledRule.matches` now
    # refuses to match one: a manually-categorised transfer (a savings deposit, say)
    # is a deliberate one-off, not a pattern to generalise into a rule that would then
    # try to categorise every future transfer the same way.
    rows = list(
        db.scalars(
            select(Transaction).where(
                Transaction.category_id.is_not(None), Transaction.is_internal_transfer.is_(False)
            )
        )
    )
    groups: dict[str, list[Transaction]] = defaultdict(list)
    for row in rows:
        key = merchant_group_key(row.counterparty_name, row.description)
        if key:
            groups[key].append(row)

    engine = RuleEngine.load(db)
    existing = {
        (suggestion.match_field, suggestion.pattern.lower(), suggestion.category_id)
        for suggestion in db.scalars(select(RuleSuggestion))
    }

    created: list[RuleSuggestion] = []
    for _key, members in groups.items():
        if len(members) < min_occurrences:
            continue
        counts = Counter(row.category_id for row in members)
        category_id, hits = counts.most_common(1)[0]
        group_purity = hits / len(members)
        if group_purity < min_purity:
            # Cheap pre-filter on the group itself, before spending an O(n) pattern
            # evaluation on a candidate that was never going to pass anyway.
            continue

        pattern = _pattern_for_group(members)
        if pattern is None:
            continue
        match_field, match_type, needle = pattern
        if (match_field, needle.lower(), category_id) in existing:
            continue

        if only_new:
            # Skip merchants an existing rule already handles correctly. Two checks,
            # not one: matching a single sample transaction catches an exact-pattern
            # rule, but a *slightly* differently-worded existing rule for the same
            # merchant ("Kantine Noord" vs a new group deriving "Catering - Kantine Noord")
            # would pass that check yet still be a near-duplicate once accepted.
            sample = members[0]
            matched = engine.match(sample)
            if matched is not None and matched.category_id == category_id:
                continue
            if any(
                rule.category_id == category_id
                for rule in find_overlapping_rules(db, match_field, needle)
            ):
                continue

        # The group tells us *which* category and gives a cheap first filter, but the
        # pattern text is what actually gets applied - a coarse fallback pattern (a
        # short common description prefix) can match a far larger, less pure set than
        # the group that produced it. Re-check against what the pattern really does
        # before trusting it enough to show the user.
        occurrences, purity, real_matches = _evaluate_pattern(
            db, match_field, match_type, needle, category_id
        )
        if occurrences < min_occurrences or purity < min_purity:
            continue
        real_hits = sum(1 for row in real_matches if row.category_id == category_id)

        suggestion = RuleSuggestion(
            match_field=match_field,
            match_type=match_type,
            pattern=needle,
            category_id=category_id,
            occurrences=occurrences,
            purity=round(purity, 4),
            reason=(
                f"{real_hits} van {occurrences} transacties die aan dit patroon voldoen "
                f"staan op deze categorie"
            ),
            status=SuggestionStatus.pending,
        )
        db.add(suggestion)
        created.append(suggestion)
        existing.add((match_field, needle.lower(), category_id))

    db.flush()
    return created


def suggestion_from_correction(
    db: Session, transaction: Transaction, category_id: int
) -> RuleSuggestion | None:
    """After a manual (re)categorisation, propose a rule for this merchant.

    Returns ``None`` when a rule already produces the same outcome, or when no stable
    pattern can be derived from the transaction's text.
    """
    if transaction.is_internal_transfer:
        # A rule derived from this would never actually fire - CompiledRule.matches
        # refuses to match any internal transfer, on any rule - so proposing one here
        # would just be a suggestion that becomes a permanently inert "Nooit
        # toegepast" rule the moment it is accepted.
        return None

    engine = RuleEngine.load(db)
    matched = engine.match(transaction)
    if matched is not None and matched.category_id == category_id:
        return None

    pattern = _pattern_for_group([transaction])
    if pattern is None:
        return None
    match_field, match_type, needle = pattern

    # Same reasoning as derive_suggestions: an active rule worded slightly
    # differently for the same merchant would not have matched the single-sample
    # check above, but is still a near-duplicate once this becomes a second rule.
    if any(
        rule.category_id == category_id for rule in find_overlapping_rules(db, match_field, needle)
    ):
        return None

    # Case-insensitive, same (field, pattern, category) triple `derive_suggestions`
    # dedupes on - this path used to compare `pattern` case-sensitively, which let the
    # two suggestion-creation paths each derive a differently-cased pattern for the
    # same merchant and both survive as "different" rows (the observed live
    # duplicates: "echt" appearing multiple times).
    duplicate = db.scalar(
        select(RuleSuggestion).where(
            RuleSuggestion.match_field == match_field,
            func.lower(RuleSuggestion.pattern) == needle.lower(),
            RuleSuggestion.category_id == category_id,
        )
    )
    if duplicate is not None:
        if duplicate.status is SuggestionStatus.pending:
            occurrences, purity, _matches = _evaluate_pattern(
                db, match_field, match_type, duplicate.pattern, category_id
            )
            duplicate.occurrences = occurrences
            duplicate.purity = round(purity, 4)
        return duplicate if duplicate.status is SuggestionStatus.pending else None

    occurrences, purity, _matches = _evaluate_pattern(
        db, match_field, match_type, needle, category_id
    )
    if (
        occurrences < settings.rule_suggestion_min_occurrences
        or purity < settings.rule_suggestion_min_purity
    ):
        return None

    suggestion = RuleSuggestion(
        match_field=match_field,
        match_type=match_type,
        pattern=needle,
        category_id=category_id,
        occurrences=occurrences,
        purity=round(purity, 4),
        reason="Voorgesteld na handmatige categorisatie",
        status=SuggestionStatus.pending,
    )
    db.add(suggestion)
    db.flush()
    return suggestion


@dataclass
class RuleApplyResult:
    updated: int
    # (transaction_id, category_id_before) for every changed row - lets a caller offer
    # an undo that restores each transaction to its own previous value.
    previous: list[tuple[int, int | None]]


def apply_rule_to_existing(
    db: Session, rule: CategoryRule, only_uncategorised: bool = True
) -> RuleApplyResult:
    """Apply one rule to transactions already in the database."""
    engine = RuleEngine([rule])
    query = select(Transaction)
    if only_uncategorised:
        query = query.where(Transaction.category_id.is_(None))
    previous: list[tuple[int, int | None]] = []
    for transaction in db.scalars(query):
        if engine.match(transaction, account_id=transaction.account_id) is not None:
            previous.append((transaction.id, transaction.category_id))
            transaction.category_id = rule.category_id
            transaction.category_source = CategorySource.rule
            transaction.applied_rule_id = rule.id
    rule.times_applied += len(previous)
    db.flush()
    return RuleApplyResult(updated=len(previous), previous=previous)
