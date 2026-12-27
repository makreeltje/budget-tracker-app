"""End-to-end import behaviour: account resolution, dedup, categorisation."""

from decimal import Decimal

from sqlalchemy import func, select

from app.models import Account, Category, CategoryRule, CategorySource, MatchField, Transaction
from app.seed import seed_categories
from app.services import reports
from app.services.import_service import import_file
from tests import factories


def _import(db, payload, filename="upload"):
    reports = import_file(db, payload, filename)
    db.flush()
    return reports


def test_knab_import_creates_account_and_transactions(db):
    (report,) = _import(db, factories.knab_xlsx(), "knab.xls")
    assert report.imported == 3
    assert report.duplicates == 0
    assert report.failed == 0

    account = db.scalar(select(Account).where(Account.iban == "NL43KNAB0000000101"))
    assert account.bank == "KNAB"
    rows = list(db.scalars(select(Transaction).order_by(Transaction.booking_date)))
    assert [row.amount for row in rows] == [
        Decimal("-180.25"),
        Decimal("-52.47"),
        Decimal("2750.00"),
    ]
    assert rows[0].payment_kind == "incasso"
    assert rows[1].payment_kind == "pin"


def test_reimporting_the_same_export_skips_everything(db):
    _import(db, factories.knab_xlsx(), "knab.xls")
    (second,) = _import(db, factories.knab_xlsx(), "knab-opnieuw.xls")
    assert second.imported == 0
    assert second.duplicates == 3
    assert db.scalar(select(Transaction.id).where(Transaction.id.is_not(None))) is not None
    assert len(list(db.scalars(select(Transaction)))) == 3


def test_overlapping_export_only_adds_the_new_rows(db):
    _import(db, factories.knab_xlsx(factories.KNAB_ROWS[:2]), "januari.xls")
    (second,) = _import(db, factories.knab_xlsx(factories.KNAB_ROWS), "januari-februari.xls")
    assert second.duplicates == 2
    assert second.imported == 1


def test_repeated_identical_payments_are_kept_but_not_duplicated(db):
    # Two identical coffees on the same day are two real transactions.
    rows = [factories.KNAB_ROWS[1], factories.KNAB_ROWS[1]]
    (first,) = _import(db, factories.knab_xlsx(rows), "dubbel.xls")
    assert first.imported == 2

    # Re-importing that same file must add nothing.
    (second,) = _import(db, factories.knab_xlsx(rows), "dubbel.xls")
    assert second.imported == 0
    assert second.duplicates == 2


def test_same_booking_from_another_source_is_detected_despite_different_wording(db):
    """The Sheets history and the bank export describe one booking differently."""
    sheets_row = [
        "NL43KNAB0000000101",
        "27-02-2026",
        "EUR",
        "D",
        "180,25",
        "NL86INGB0000000606",
        "Zorgplus Zorgverzekeraar N.V.",
        "27-02-2026",
        "Incasso",
        "Zorgpremie",
        "Rekeningen",
    ]
    _import(db, factories.sheets_csv([sheets_row]), "Invoer BANK.csv")
    (report,) = _import(db, factories.knab_xlsx([factories.KNAB_ROWS[0]]), "knab.xls")
    assert report.duplicates == 1
    assert report.imported == 0


def test_zip_with_one_csv_per_account_imports_all_accounts(db):
    reports = _import(db, factories.asn_zip(), "ASN-export.zip")
    assert len(reports) == 2
    assert sum(r.imported for r in reports) == 5
    ibans = {row.iban for row in db.scalars(select(Account))}
    assert ibans == {"NL10ASNB0000000303", "NL86ASNB0000000002"}
    # Newly created accounts are named in the report, so an unexpected account shows up.
    assert {iban for report in reports for iban in report.new_accounts} == ibans
    assert all(row.bank == "ASN" for row in db.scalars(select(Account)))


def test_transfer_between_own_accounts_is_flagged_internal(db):
    _import(db, factories.asn_zip(), "ASN-export.zip")
    internal = list(
        db.scalars(select(Transaction).where(Transaction.is_internal_transfer.is_(True)))
    )
    assert len(internal) == 2
    assert {row.source_code for row in internal} == {"NGI"}


def test_rules_categorise_on_import_and_the_rest_lands_in_the_inbox(db):
    seed_categories(db)
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    db.add(
        CategoryRule(
            name="ALDI",
            category_id=boodschappen.id,
            match_field=MatchField.any_text,
            pattern="ALDI",
        )
    )
    db.flush()

    (report,) = _import(db, factories.knab_xlsx(), "knab.xls")
    assert report.auto_categorised == 1
    assert report.uncategorised == 2

    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    assert aldi.category_id == boodschappen.id
    assert aldi.category_source is CategorySource.rule


def test_sheets_migration_keeps_the_existing_tags(db):
    seed_categories(db)
    (report,) = _import(db, factories.sheets_csv(), "Invoer BANK.csv")
    assert report.imported == 3
    assert report.new_categories == []  # all tags already exist as categories

    rows = list(db.scalars(select(Transaction).order_by(Transaction.booking_date)))
    names = [db.get(Category, row.category_id).name for row in rows]
    assert names == ["Boodschappen", "Hypotheek", "Inkomen"]
    assert all(row.category_source is CategorySource.migrated for row in rows)


def test_unknown_tag_becomes_a_new_category(db):
    seed_categories(db)
    row = list(factories.SHEETS_ROWS[0])
    row[10] = "Nieuwe categorie"
    (report,) = _import(db, factories.sheets_csv([row]), "Invoer BANK.csv")
    assert report.new_categories == ["Nieuwe categorie"]


def test_dry_run_reports_without_writing(db):
    reports = import_file(db, factories.knab_xlsx(), "knab.xls", dry_run=True)
    assert reports[0].imported == 3
    assert db.scalar(select(Transaction.id)) is None


def test_spending_funded_by_a_flagged_transfer_can_be_traced(db):
    """A transfer that double-counts should be able to show what it paid for."""
    seed_categories(db)
    # The account the bills are paid from, funded from the daily account.
    transfer_row = [
        "NL43KNAB0000000101",
        "01-02-2026",
        "EUR",
        "D",
        "500.00",
        "NL32KNAB0000000202",
        "J Jansen",
        "01-02-2026",
        "Overboeking",
        "Naar vaste lasten",
        "",
        "",
        "",
        "",
        "REF-T",
        "01-02-2026",
    ]
    bill_row = [
        "NL32KNAB0000000202",
        "05-02-2026",
        "EUR",
        "D",
        "180.25",
        "NL86INGB0000000606",
        "Zorgplus Zorgverzekeraar N.V.",
        "05-02-2026",
        "Periodieke incasso",
        "Zorgpremie",
        "",
        "",
        "",
        "",
        "REF-B",
        "05-02-2026",
    ]
    _import(db, factories.knab_xlsx([transfer_row, bill_row]), "knab.xls")
    db.flush()

    transfer = db.scalar(select(Transaction).where(Transaction.reference == "REF-T"))
    assert transfer.is_internal_transfer is True
    # Give it a category, the way the migrated spreadsheet history does.
    transfer.category_id = db.scalar(select(Category.id).where(Category.name == "Rekeningen"))
    db.flush()

    flagged = list(db.scalars(select(Transaction).where(*reports.double_counted_transfers())))
    assert [row.reference for row in flagged] == ["REF-T"]


def test_internal_transfers_are_flagged_regardless_of_import_order(db):
    """Importing KNAB before ASN must not leave transfers to my own ASN account
    looking like ordinary spending."""
    knab_row = [
        "NL43KNAB0000000101",
        "07-06-2026",
        "EUR",
        "D",
        "250.00",
        "NL10ASNB0000000303",
        "J Jansen",
        "07-06-2026",
        "Overboeking",
        "Naar eigen rekening",
        "",
        "",
        "",
        "",
        "REF1",
        "07-06-2026",
    ]
    # The ASN account does not exist yet at this point.
    _import(db, factories.knab_xlsx([knab_row]), "knab.xls")
    transfer = db.scalar(select(Transaction).where(Transaction.reference == "REF1"))
    assert transfer.is_internal_transfer is False

    # Importing the ASN export reveals that the counterparty is my own account.
    _import(db, factories.asn_csv(), "asn.csv")
    db.refresh(transfer)
    assert transfer.is_internal_transfer is True


def _ics_collection_asn_row(amount="-41,25", date="25-08-2026", klantnummer="12345678901"):
    """An ASN row for the lump-sum direct debit an ICS statement triggers.

    Shaped after a real export, not a plausible-looking guess: the counterparty
    name ASN/KNAB/the Sheets migration actually write is the abbreviated "INT CARD
    SERVICES", not "International Card Services" - `refresh_ics_collections`
    matches on the klantnummer inside the description instead, which is the one
    string confirmed present across all three real sources.
    """
    return [
        date,
        "NL10ASNB0000000303",
        "",
        "INT CARD SERVICES",
        "",
        "",
        "",
        "EUR",
        "500,00",
        "EUR",
        amount,
        date,
        date,
        "1234",
        "EIC",
        "000456",
        "",
        f"Europese incasso: Incasso betreffende uw creditcard ICS-klantnummer "
        f"{klantnummer}-Incassant ID: NL00ZZZ000000020000",
        "13",
    ]


def _card_settlement(db) -> Transaction:
    return db.scalar(select(Transaction).where(Transaction.description.ilike("%GEINCASSEERD%")))


def _bank_payment(db, klantnummer="12345678901") -> Transaction:
    return db.scalar(select(Transaction).where(Transaction.description.ilike(f"%{klantnummer}%")))


def test_ics_import_creates_one_transaction_per_row(db):
    (report,) = _import(db, factories.ics_pdf(), "ics.pdf")
    assert report.imported == 3
    assert report.failed == 0

    account = db.scalar(select(Account).where(Account.iban == "ICS12345678901"))
    assert account.bank == "ICS"
    rows = list(db.scalars(select(Transaction).order_by(Transaction.booking_date)))
    assert [row.amount for row in rows] == [
        Decimal("-13.99"),
        Decimal("41.25"),  # the settlement, not skipped
        Decimal("-22.00"),
    ]


def test_a_card_that_is_paid_off_returns_to_its_opening_balance(db):
    """The property the whole design exists for, asserted directly.

    A card is spent down and settled; over a closed cycle its balance must come
    back to where it started. Measured on real data this was out by exactly the
    sum of every settlement, because the settlement row was skipped - a bug no
    per-row assertion catches, only this one.
    """
    rows = [
        "25 aug. 26 aug. TESTWINKEL.NL INTERNET NL 40,00 Af",
        "28 sep. 28 sep. GEINCASSEERD VORIG SALDO 40,00 Bij",
    ]
    _import(db, factories.ics_pdf(statement_date="20 oktober 2026", rows=rows), "ics.pdf")

    card = db.scalar(select(Account).where(Account.iban == "ICS12345678901"))
    balance = sum(
        db.scalars(select(Transaction.amount).where(Transaction.account_id == card.id)),
        Decimal("0"),
    )
    assert balance == Decimal("0.00")


def test_both_sides_of_the_settlement_are_flagged_when_the_card_comes_first(db):
    _import(db, factories.ics_pdf(), "ics.pdf")
    (asn_report,) = _import(db, factories.asn_csv([_ics_collection_asn_row()]), "asn.csv")
    assert asn_report.ics_collections_flagged == 1

    assert _bank_payment(db).is_internal_transfer is True
    assert _card_settlement(db).is_internal_transfer is True


def test_both_sides_of_the_settlement_are_flagged_when_the_bank_comes_first(db):
    """Order must not matter - the same reason KNAB-before-ASN transfers work."""
    _import(db, factories.asn_csv([_ics_collection_asn_row()]), "asn.csv")
    assert _bank_payment(db).is_internal_transfer is False

    (ics_report,) = _import(db, factories.ics_pdf(), "ics.pdf")
    assert ics_report.ics_collections_flagged == 1
    assert _bank_payment(db).is_internal_transfer is True
    assert _card_settlement(db).is_internal_transfer is True


def test_a_payment_outside_the_date_window_is_not_paired(db):
    """A same-amount payment months away is not this statement's settlement - the
    window keeps a coincidence from being written off as a transfer."""
    _import(db, factories.ics_pdf(), "ics.pdf")
    _import(db, factories.asn_csv([_ics_collection_asn_row(date="25-11-2026")]), "asn.csv")

    assert _bank_payment(db).is_internal_transfer is False
    assert _card_settlement(db).is_internal_transfer is False


def test_settlements_for_two_cards_are_not_cross_matched(db):
    """Two cards, same settlement amount and date - a real scenario, not a
    contrived one: this user has exactly two. The klantnummer decides which card a
    bank payment belongs to; amount and date alone could not."""
    _import(db, factories.ics_pdf(klantnummer="11111111111"), "kaart-een.pdf")
    _import(db, factories.ics_pdf(klantnummer="22222222222"), "kaart-twee.pdf")

    (report,) = _import(
        db,
        factories.asn_csv(
            [
                _ics_collection_asn_row(klantnummer="11111111111"),
                _ics_collection_asn_row(klantnummer="22222222222"),
            ]
        ),
        "asn.csv",
    )
    assert report.ics_collections_flagged == 2

    for klantnummer in ("11111111111", "22222222222"):
        card = db.scalar(select(Account).where(Account.iban == f"ICS{klantnummer}"))
        settlement = db.scalar(
            select(Transaction).where(Transaction.account_id == card.id, Transaction.amount > 0)
        )
        assert settlement.is_internal_transfer is True
        assert _bank_payment(db, klantnummer).is_internal_transfer is True


def test_a_settlement_pairs_within_the_import_that_adds_it(db):
    """The card account already exists, so nothing else flushes during this import.

    Reproduces a real miss: on live data the settlement came back unpaired because
    the session does not autoflush, so the row had not reached the database yet
    when the pairing pass went looking for it. Every other pairing test hides this
    - they each import into a fresh account, which flushes on the way in.
    """
    _import(db, factories.ics_pdf(), "statement-a.pdf")  # creates the card account
    _import(
        db,
        factories.asn_csv([_ics_collection_asn_row(amount="-40,00", date="25-09-2026")]),
        "asn.csv",
    )
    assert _bank_payment(db).is_internal_transfer is False

    later = [
        "26 sep. 26 sep. GEINCASSEERD VORIG SALDO 40,00 Bij",
        "02 okt. 03 okt. TESTWINKEL.NL INTERNET NL 12,00 Af",
    ]
    (report,) = _import(
        db,
        factories.ics_pdf(statement_date="20 oktober 2026", rows=later, previous_balance="40,00"),
        "statement-b.pdf",
    )
    assert report.ics_collections_flagged == 1

    assert _bank_payment(db).is_internal_transfer is True
    settlement = db.scalar(select(Transaction).where(Transaction.amount == Decimal("40.00")))
    assert settlement.is_internal_transfer is True


def test_a_refund_on_the_card_stays_real_income(db):
    """Only a credit that answers a bank payment is a transfer. A merchant refund
    has no counterpart and must keep counting - two of these sit in the real data
    ("TERUGGAVE BIJDR HOOFDCARD", a web shop refund)."""
    rows = [
        "25 aug. 26 aug. TESTWINKEL.NL INTERNET NL 13,99 Af",
        "30 aug. 31 aug. TESTWINKEL.NL TERUGGAVE NL 13,99 Bij",
    ]
    _import(db, factories.ics_pdf(rows=rows, previous_balance="0,00"), "ics.pdf")

    refund = db.scalar(select(Transaction).where(Transaction.amount > 0))
    assert refund.is_internal_transfer is False


ZORGPLUS_SHEETS_ROW = [
    "NL43KNAB0000000101",
    "27-02-2026",
    "EUR",
    "D",
    "180,25",
    "NL86INGB0000000606",
    "Zorgplus Zorgverzekeraar N.V.",
    "27-02-2026",
    "Incasso",
    "Zorgpremie",
    "Rekeningen",
]


def _zorgplus(db) -> Transaction:
    return db.scalar(select(Transaction).where(Transaction.counterparty_name.ilike("%Zorgplus%")))


def test_migrating_after_the_bank_export_still_carries_the_category_over(db):
    """The usual order: bank exports first, spreadsheet history second.

    The spreadsheet row is a duplicate of a booking already stored, but it holds the
    one thing the bank export does not: the category assigned by hand over two years.
    """
    seed_categories(db)
    _import(db, factories.knab_xlsx(), "knab.xls")
    assert _zorgplus(db).category_id is None

    (report,) = _import(db, factories.sheets_csv([ZORGPLUS_SHEETS_ROW]), "Invoer BANK.csv")
    assert report.imported == 0
    assert report.duplicates == 1
    assert report.categories_adopted == 1

    transaction = _zorgplus(db)
    assert db.get(Category, transaction.category_id).name == "Rekeningen"
    assert transaction.category_source is CategorySource.migrated
    # No second copy of the booking was created.
    assert len(list(db.scalars(select(Transaction)))) == 3


def test_a_category_chosen_in_the_app_survives_a_later_migration(db):
    seed_categories(db)
    _import(db, factories.knab_xlsx(), "knab.xls")
    vakantie = db.scalar(select(Category).where(Category.name == "Vakantie"))
    transaction = _zorgplus(db)
    transaction.category_id = vakantie.id
    transaction.category_source = CategorySource.manual
    db.flush()

    (report,) = _import(db, factories.sheets_csv([ZORGPLUS_SHEETS_ROW]), "Invoer BANK.csv")
    assert report.categories_adopted == 0
    assert _zorgplus(db).category_id == vakantie.id


def test_an_ai_accepted_category_survives_a_later_migration(db):
    """Accepting an AI suggestion is a human decision too - the spreadsheet's
    historic label must not silently override it."""
    seed_categories(db)
    _import(db, factories.knab_xlsx(), "knab.xls")
    vakantie = db.scalar(select(Category).where(Category.name == "Vakantie"))
    transaction = _zorgplus(db)
    transaction.category_id = vakantie.id
    transaction.category_source = CategorySource.ai
    db.flush()

    (report,) = _import(db, factories.sheets_csv([ZORGPLUS_SHEETS_ROW]), "Invoer BANK.csv")
    assert report.categories_adopted == 0
    assert _zorgplus(db).category_id == vakantie.id


def test_a_hand_written_label_outranks_one_a_rule_guessed(db):
    seed_categories(db)
    vakantie = db.scalar(select(Category).where(Category.name == "Vakantie"))
    db.add(
        CategoryRule(
            name="Zorgplus",
            category_id=vakantie.id,
            match_field=MatchField.any_text,
            pattern="Zorgplus",
        )
    )
    db.flush()
    _import(db, factories.knab_xlsx(), "knab.xls")
    assert _zorgplus(db).category_source is CategorySource.rule

    (report,) = _import(db, factories.sheets_csv([ZORGPLUS_SHEETS_ROW]), "Invoer BANK.csv")
    assert report.categories_adopted == 1
    assert db.get(Category, _zorgplus(db).category_id).name == "Rekeningen"


def test_migrating_the_same_export_twice_adopts_nothing_the_second_time(db):
    seed_categories(db)
    _import(db, factories.knab_xlsx(), "knab.xls")
    first = _import(db, factories.sheets_csv([ZORGPLUS_SHEETS_ROW]), "Invoer BANK.csv")[0]
    second = _import(db, factories.sheets_csv([ZORGPLUS_SHEETS_ROW]), "Invoer BANK.csv")[0]
    assert first.categories_adopted == 1
    assert second.categories_adopted == 0


def test_the_starting_categories_are_seeded_only_once(db):
    """Deleting a starting category must not bring it back on the next restart.

    Seeding used to add whatever was missing, which ran on every boot and resurrected
    every category you had thrown away.
    """
    first = seed_categories(db)
    db.flush()
    assert "DUO" in first

    duo = db.scalar(select(Category).where(Category.name == "DUO"))
    db.delete(duo)
    db.flush()

    # A restart: the app seeds again.
    assert seed_categories(db) == []
    db.flush()
    assert db.scalar(select(Category).where(Category.name == "DUO")) is None


def test_seeding_still_works_on_an_empty_installation(db):
    assert len(seed_categories(db)) == 21
    db.flush()
    assert db.scalar(select(func.count(Category.id))) == 21
