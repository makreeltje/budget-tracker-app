import datetime as dt
from decimal import Decimal
from uuid import uuid4

from sqlalchemy import select

from app.models import (
    Account,
    Category,
    CategoryRule,
    CategorySource,
    Direction,
    MatchField,
    MatchType,
    RuleSuggestion,
    SourceType,
    SuggestionStatus,
    Transaction,
)
from app.seed import seed_categories
from app.services.categorization import (
    RuleEngine,
    apply_rule_to_existing,
    derive_suggestions,
    find_overlapping_rules,
    suggestion_from_correction,
)
from app.services.import_service import import_file
from tests import factories


def _rule(category_id, **kwargs):
    defaults = dict(
        name="test",
        category_id=category_id,
        match_field=MatchField.any_text,
        match_type=MatchType.contains,
        pattern="ALDI",
        direction=Direction.both,
        priority=100,
        is_active=True,
    )
    defaults.update(kwargs)
    return CategoryRule(**defaults)


def _transaction(**kwargs):
    # dedup_hash/dedup_weak/source_type: not relevant to any rule/suggestion test, but
    # non-nullable, so a random-but-unique value here is enough to make this helper
    # usable both in-memory (RuleEngine, never flushed) and for tests that do persist
    # these rows (a unique (account_id, dedup_hash) pair is required by the DB).
    defaults = dict(
        account_id=1,
        booking_date=None,
        amount=Decimal("-10.00"),
        description="ALDI 1234 AMSTERDAM",
        counterparty_name=None,
        counterparty_iban=None,
        payment_method="Betaalautomaat",
        source_type=SourceType.manual,
        dedup_hash=uuid4().hex,
        dedup_weak=uuid4().hex,
    )
    defaults.update(kwargs)
    return Transaction(**defaults)


def test_first_matching_rule_wins_by_priority(db):
    seed_categories(db)
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    random = db.scalar(select(Category).where(Category.name == "Random dingen"))
    engine = RuleEngine(
        [
            _rule(random.id, pattern="ALDI", priority=10),
            _rule(boodschappen.id, pattern="ALDI", priority=900),
        ]
    )
    for index, rule in enumerate(engine.compiled):
        rule.rule.id = index
    assert engine.match(_transaction()).category_id == boodschappen.id


def test_rule_conditions_narrow_the_match(db):
    seed_categories(db)
    category = db.scalar(select(Category).where(Category.name == "Verbouwen"))

    only_debit = RuleEngine([_rule(category.id, pattern="HORNBACH", direction=Direction.debit)])
    assert only_debit.match(_transaction(description="HORNBACH")) is not None
    assert only_debit.match(_transaction(description="HORNBACH", amount=Decimal("50"))) is None

    bounded = RuleEngine([_rule(category.id, pattern="HORNBACH", amount_min=Decimal("100"))])
    assert bounded.match(_transaction(description="HORNBACH")) is None
    assert bounded.match(_transaction(description="HORNBACH", amount=Decimal("-250"))) is not None


def test_match_fields_are_respected(db):
    seed_categories(db)
    category = db.scalar(select(Category).where(Category.name == "Rekeningen"))
    on_name = RuleEngine(
        [_rule(category.id, pattern="Zorgplus", match_field=MatchField.counterparty_name)]
    )
    assert on_name.match(_transaction(description="Zorgplus premie")) is None
    assert on_name.match(_transaction(counterparty_name="Zorgplus Zorgverzekeraar")) is not None


def test_invalid_regex_is_isolated_not_fatal(db):
    seed_categories(db)
    category = db.scalar(select(Category).where(Category.name == "Rekeningen"))
    engine = RuleEngine(
        [
            _rule(category.id, pattern="[onafgemaakt", match_type=MatchType.regex),
            _rule(category.id, pattern="ALDI"),
        ]
    )
    assert len(engine.invalid) == 1
    assert engine.match(_transaction()) is not None


def test_applying_a_rule_leaves_manual_choices_alone(db):
    seed_categories(db)
    import_file(db, factories.knab_xlsx(), "knab.xls")
    db.flush()
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    vakantie = db.scalar(select(Category).where(Category.name == "Vakantie"))

    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    aldi.category_id = vakantie.id
    aldi.category_source = CategorySource.manual
    db.flush()

    rule = _rule(boodschappen.id, pattern="ALDI")
    db.add(rule)
    db.flush()
    assert apply_rule_to_existing(db, rule, only_uncategorised=True).updated == 0
    assert aldi.category_id == vakantie.id


def test_suggestions_are_derived_from_the_migrated_history(db):
    seed_categories(db)
    # Same merchant in two cities, consistently tagged: one rule should cover both.
    rows = [
        [
            "NL43KNAB0000000101",
            f"0{index}-01-2024",
            "EUR",
            "D",
            "61,30",
            "",
            "",
            f"0{index}-01-2024",
            "Betaalautomaat",
            f"ALDI {index}00 {city}",
            "Boodschappen",
        ]
        for index, city in enumerate(["AMSTERDAM", "UTRECHT", "DELFT"], start=1)
    ]
    import_file(db, factories.sheets_csv(rows), "Invoer BANK.csv")
    db.flush()

    suggestions = derive_suggestions(db, min_occurrences=3)
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    assert any(
        s.category_id == boodschappen.id and s.pattern.lower().startswith("aldi")
        for s in suggestions
    )
    # Nothing is applied automatically: suggestions start as pending proposals.
    assert all(s.status is SuggestionStatus.pending for s in suggestions)
    assert db.scalar(select(CategoryRule.id)) is None


def test_a_mixed_merchant_does_not_produce_a_suggestion(db):
    seed_categories(db)
    rows = []
    for index, tag in enumerate(["Boodschappen", "Uit eten", "Vakantie"], start=1):
        rows.append(
            [
                "NL43KNAB0000000101",
                f"0{index}-01-2024",
                "EUR",
                "D",
                "20,00",
                "",
                "",
                f"0{index}-01-2024",
                "Betaalautomaat",
                f"GEMENGD {index}00 AMSTERDAM",
                tag,
            ]
        )
    import_file(db, factories.sheets_csv(rows), "Invoer BANK.csv")
    db.flush()
    suggestions = derive_suggestions(db, min_occurrences=3, min_purity=0.75)
    assert not [s for s in suggestions if "gemengd" in s.pattern.lower()]


def test_a_pattern_broader_than_its_own_group_is_rejected(db):
    """Reproduces the real "echt" bug (docs/roadmap.md, 2026-09-15): a coarse
    `startswith` pattern derived from a small, pure group can match a much larger,
    much less pure set once it is actually run as a rule predicate over every
    transaction - not just the group that produced it.

    Group of 3, no counterparty name, first word "echt" (mirrors ASN card
    descriptions where `merchant_group_key` coarsens to the first word): all three on
    "Boodschappen", group purity 100%. Five more transactions - each its own group (a
    distinct counterparty_name routes them through name-based grouping, so they never
    join the "echt" group and never affect its purity) - whose *description* also
    happens to start with "echt" and are tagged a different category. The old,
    group-based occurrences/purity would have approved this suggestion at 100%
    purity; the real match set is 3/8 = 37.5%, below the default 75% bar.
    """
    seed_categories(db)
    account = Account(iban="NL00TEST0123456789", bank="TEST", name="Test")
    db.add(account)
    db.flush()
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    uit_eten = db.scalar(select(Category).where(Category.name == "Uit eten"))

    db.add_all(
        _transaction(
            account_id=account.id,
            description=description,
            category_id=boodschappen.id,
            booking_date=dt.date(2024, 1, index),
        )
        for index, description in enumerate(
            ["ECHT 100 BIOSCOOP", "ECHT 200 CAFE", "ECHT 300 GARAGE"], start=1
        )
    )
    db.add_all(
        _transaction(
            account_id=account.id,
            description=f"Echt gezellig terras {city}",
            counterparty_name=f"Terras {city}",
            category_id=uit_eten.id,
            booking_date=dt.date(2024, 1, index),
        )
        for index, city in enumerate(["Utrecht", "Zwolle", "Leiden", "Delft", "Breda"], start=4)
    )
    db.flush()

    suggestions = derive_suggestions(db, min_occurrences=3, min_purity=0.75)
    assert not [s for s in suggestions if s.pattern.lower() == "echt"]


def test_a_single_isolated_correction_is_not_enough_support(db):
    """One correction, no other transaction anywhere matching the same pattern: not
    enough real support to trust, so no suggestion - the same min-occurrences bar
    `derive_suggestions` applies, now applied here too (see roadmap: manual
    corrections on a merchant seen only once were a large share of the noisy,
    single-match suggestions)."""
    seed_categories(db)
    import_file(db, factories.knab_xlsx(), "knab.xls")  # exactly one ALDI transaction
    db.flush()
    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    aldi.category_id = boodschappen.id  # the API sets this before calling the function
    db.flush()

    assert suggestion_from_correction(db, aldi, boodschappen.id) is None
    assert db.scalar(select(RuleSuggestion.id)) is None
    assert db.scalar(select(CategoryRule.id)) is None


def test_manual_correction_proposes_a_rule_once_theres_enough_support(db):
    seed_categories(db)
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    # Two ALDI transactions already on the right category from an earlier import.
    rows = [
        [
            "NL43KNAB0000000101",
            f"0{index}-01-2024",
            "EUR",
            "D",
            "20,00",
            "",
            "",
            f"0{index}-01-2024",
            "Betaalautomaat",
            f"ALDI {index}00 {city}",
            "Boodschappen",
        ]
        for index, city in enumerate(["UTRECHT", "DELFT"], start=1)
    ]
    import_file(db, factories.sheets_csv(rows), "Invoer BANK.csv")
    db.flush()

    # A third, not yet categorised, now gets manually corrected.
    import_file(db, factories.knab_xlsx(), "knab.xls")
    db.flush()
    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%Pasvolgnr%")))
    aldi.category_id = boodschappen.id

    suggestion = suggestion_from_correction(db, aldi, boodschappen.id)
    assert suggestion is not None
    assert suggestion.status is SuggestionStatus.pending
    assert suggestion.occurrences == 3
    assert suggestion.purity == 1.0
    assert db.scalar(select(CategoryRule.id)) is None


def test_no_suggestion_when_an_existing_rule_already_agrees(db):
    seed_categories(db)
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    db.add(_rule(boodschappen.id, pattern="ALDI"))
    db.flush()
    import_file(db, factories.knab_xlsx(), "knab.xls")
    db.flush()

    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    assert suggestion_from_correction(db, aldi, boodschappen.id) is None


def test_a_derived_pattern_never_contains_a_store_number(db):
    """A pattern with "ALDI 1234" in it would only ever match that one branch."""
    seed_categories(db)
    import_file(db, factories.knab_xlsx(), "knab.xls")
    db.flush()
    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))

    # Two more, already on the right category, so the pattern has real support beyond
    # this one correction.
    db.add_all(
        [
            _transaction(
                account_id=aldi.account_id,
                description="ALDI 5678 UTRECHT",
                category_id=boodschappen.id,
                booking_date=dt.date(2024, 1, 1),
            ),
            _transaction(
                account_id=aldi.account_id,
                description="ALDI 9012 DELFT",
                category_id=boodschappen.id,
                booking_date=dt.date(2024, 1, 2),
            ),
        ]
    )
    aldi.category_id = boodschappen.id
    db.flush()

    suggestion = suggestion_from_correction(db, aldi, boodschappen.id)
    assert suggestion.pattern == "aldi"
    assert suggestion.match_type is MatchType.startswith

    # And the derived rule really does match the transaction it came from.
    engine = RuleEngine(
        [
            CategoryRule(
                id=1,
                name="x",
                category_id=boodschappen.id,
                match_field=suggestion.match_field,
                match_type=suggestion.match_type,
                pattern=suggestion.pattern,
                direction=Direction.both,
                priority=100,
                is_active=True,
            )
        ]
    )
    assert engine.match(aldi) is not None


def test_a_date_in_the_description_is_cut_from_the_pattern(db):
    seed_categories(db)
    rows = [
        [
            "NL43KNAB0000000101",
            f"0{index}-01-2024",
            "EUR",
            "D",
            "40,00",
            "",
            "",
            f"0{index}-01-2024",
            "Betaalautomaat",
            f"HORNBACH AMSTERDAM 0{index}-01-2024 11:2{index} Pasvolgnr 004",
            "Verbouwen",
        ]
        for index in (1, 2, 3)
    ]
    import_file(db, factories.sheets_csv(rows), "Invoer BANK.csv")
    db.flush()

    suggestion = next(
        s for s in derive_suggestions(db, min_occurrences=3) if "hornbach" in s.pattern
    )
    assert suggestion.pattern == "hornbach amsterdam"


def test_find_overlapping_rules_matches_either_direction(db):
    """Reproduces the real overlap found live (docs/roadmap.md, 2026-09-22): "rente"
    and "rente over positief saldo tot" both active, both -> Rekeningen. Neither
    contains the other as a *typo*, one is just a more specific phrasing of the same
    merchant - exactly the case a byte-for-byte duplicate check would miss."""
    seed_categories(db)
    rekeningen = db.scalar(select(Category).where(Category.name == "Rekeningen"))
    db.add(_rule(rekeningen.id, name="a", pattern="rente"))
    db.flush()

    # The new, longer pattern contains the existing short one.
    assert (
        len(find_overlapping_rules(db, MatchField.any_text, "rente over positief saldo tot")) == 1
    )
    # And the reverse also holds: a new, short pattern inside an existing long one.
    db.add(_rule(rekeningen.id, name="b", pattern="rente over positief saldo tot"))
    db.flush()
    assert len(find_overlapping_rules(db, MatchField.any_text, "rente")) == 2

    # An unrelated pattern is not flagged.
    assert find_overlapping_rules(db, MatchField.any_text, "Belbedrijf") == []
    # A different match_field is not flagged, even with the same text.
    assert find_overlapping_rules(db, MatchField.description, "rente") == []


def test_derive_suggestions_skips_a_merchant_an_overlapping_rule_already_covers(db):
    """Reproduces the "Kantine Noord" / "Catering - Kantine Noord" case found live: an active
    rule already covers this merchant under a slightly different phrasing, so a new
    group for the same merchant should not become a second, overlapping suggestion -
    even though the single-sample check alone would not catch it, since the sample
    transaction's own text does not literally match the shorter existing pattern."""
    seed_categories(db)
    takeout = db.scalar(select(Category).where(Category.name == "Takeout"))
    db.add(_rule(takeout.id, name="Kantine Noord -> Takeout", pattern="Kantine Noord"))
    db.flush()

    rows = [
        [
            "NL43KNAB0000000101",
            f"0{index}-01-2024",
            "EUR",
            "D",
            "20,00",
            "",
            "",
            f"0{index}-01-2024",
            "Betaalautomaat",
            f"Catering - Kantine Noord {index}",
            "Takeout",
        ]
        for index in (1, 2, 3)
    ]
    import_file(db, factories.sheets_csv(rows), "Invoer BANK.csv")
    db.flush()

    suggestions = derive_suggestions(db, min_occurrences=3)
    assert not [s for s in suggestions if "kantine noord" in s.pattern.lower()]


def test_suggestion_from_correction_skips_when_an_overlapping_rule_exists(db):
    seed_categories(db)
    rekeningen = db.scalar(select(Category).where(Category.name == "Rekeningen"))
    db.add(_rule(rekeningen.id, name="rente -> Rekeningen", pattern="rente"))
    db.flush()
    import_file(db, factories.knab_xlsx(), "knab.xls")
    db.flush()

    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    aldi.description = "Rente over positief saldo tot 2500 euro"
    aldi.category_id = rekeningen.id
    db.flush()

    assert suggestion_from_correction(db, aldi, rekeningen.id) is None


def test_a_rule_never_matches_an_internal_transfer(db):
    """Reproduces the real bug (docs/roadmap.md, 2026-09-22): both legs of an actual
    transfer between the user's own accounts ("Rente terugboeken", KNAB Betaal <->
    KNAB Reserve) got tagged "Inkomen" by the same rule. A rule cannot tell a transfer
    from a real payment, so it should never touch one at all - the same reason
    ai_categorization.py already excludes these from its own candidate pool."""
    seed_categories(db)
    inkomen = db.scalar(select(Category).where(Category.name == "Inkomen"))
    rule = _rule(
        inkomen.id,
        pattern="rente",
        match_field=MatchField.description,
        match_type=MatchType.startswith,
    )
    engine = RuleEngine([rule])
    for index, compiled in enumerate(engine.compiled):
        compiled.rule.id = index

    external = _transaction(description="Rente terugboeken")
    internal = _transaction(description="Rente terugboeken", is_internal_transfer=True)
    assert engine.match(external) is not None
    assert engine.match(internal) is None


def test_apply_rule_to_existing_skips_internal_transfers(db):
    seed_categories(db)
    account = Account(iban="NL00TEST0000000001", bank="TEST", name="A")
    db.add(account)
    db.flush()
    inkomen = db.scalar(select(Category).where(Category.name == "Inkomen"))
    rule = _rule(
        inkomen.id,
        pattern="rente",
        match_field=MatchField.description,
        match_type=MatchType.startswith,
    )
    db.add(rule)
    db.flush()

    external = _transaction(
        account_id=account.id, description="Rente ontvangen", booking_date=dt.date(2024, 1, 1)
    )
    internal = _transaction(
        account_id=account.id,
        description="Rente terugboeken",
        is_internal_transfer=True,
        booking_date=dt.date(2024, 1, 2),
    )
    db.add_all([external, internal])
    db.flush()

    result = apply_rule_to_existing(db, rule, only_uncategorised=True)
    assert result.updated == 1
    assert external.category_id == inkomen.id
    assert internal.category_id is None


def test_derive_suggestions_ignores_internal_transfers_as_training_data(db):
    seed_categories(db)
    account = Account(iban="NL00TEST0000000002", bank="TEST", name="B")
    db.add(account)
    db.flush()
    inkomen = db.scalar(select(Category).where(Category.name == "Inkomen"))
    db.add_all(
        _transaction(
            account_id=account.id,
            description=f"Rente terugboeken {index}",
            category_id=inkomen.id,
            is_internal_transfer=True,
            booking_date=dt.date(2024, 1, index),
        )
        for index in (1, 2, 3)
    )
    db.flush()

    suggestions = derive_suggestions(db, min_occurrences=3)
    assert not [s for s in suggestions if "rente" in s.pattern.lower()]


def test_suggestion_from_correction_returns_none_for_an_internal_transfer(db):
    seed_categories(db)
    account = Account(iban="NL00TEST0000000003", bank="TEST", name="C")
    db.add(account)
    db.flush()
    inkomen = db.scalar(select(Category).where(Category.name == "Inkomen"))
    tx = _transaction(
        account_id=account.id,
        description="Rente terugboeken",
        is_internal_transfer=True,
        category_id=inkomen.id,
        booking_date=dt.date(2024, 1, 1),
    )
    db.add(tx)
    db.flush()

    assert suggestion_from_correction(db, tx, inkomen.id) is None
