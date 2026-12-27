"""Import pipeline: parse -> resolve account -> deduplicate -> categorise -> store."""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass, field

from sqlalchemy import or_, select, update
from sqlalchemy.orm import Session

from app.models import (
    Account,
    Category,
    CategorySource,
    ImportBatch,
    ImportStatus,
    SourceType,
    Transaction,
)
from app.parsers import detect
from app.parsers.base import ParsedTransaction, ParseResult, UnsupportedFileError
from app.parsers.normalize import bank_from_iban, payment_kind
from app.services import dedup
from app.services.categorization import RuleEngine


@dataclass
class FileImportReport:
    filename: str
    source_type: str
    rows_total: int = 0
    imported: int = 0
    duplicates: int = 0
    failed: int = 0
    auto_categorised: int = 0
    uncategorised: int = 0
    new_accounts: list[str] = field(default_factory=list)
    # Every account this file touched, new or not - the balance-chain check after
    # upload needs the full set, not just the newly created ones.
    account_ids: set[int] = field(default_factory=set)
    internal_transfers_flagged: int = 0
    ics_collections_flagged: int = 0
    # Duplicates whose spreadsheet label was transferred onto the stored transaction.
    categories_adopted: int = 0
    new_categories: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    errors: list[dict] = field(default_factory=list)
    batch_id: int | None = None


@dataclass
class ImportReport:
    files: list[FileImportReport] = field(default_factory=list)

    @property
    def totals(self) -> dict:
        return {
            "files": len(self.files),
            "rows_total": sum(f.rows_total for f in self.files),
            "imported": sum(f.imported for f in self.files),
            "duplicates": sum(f.duplicates for f in self.files),
            "failed": sum(f.failed for f in self.files),
            "auto_categorised": sum(f.auto_categorised for f in self.files),
            "uncategorised": sum(f.uncategorised for f in self.files),
            "categories_adopted": sum(f.categories_adopted for f in self.files),
        }


def refresh_internal_transfers(db: Session) -> int:
    """Flag transfers whose counterparty is one of your own accounts.

    This cannot be settled while a single file is being read: importing KNAB before
    ASN means the ASN accounts do not exist yet, so transfers to them look external.
    Re-evaluating after every import makes the outcome independent of upload order.
    """
    own = select(Account.iban)
    result = db.execute(
        update(Transaction)
        .where(
            Transaction.is_internal_transfer.is_(False),
            Transaction.counterparty_iban.is_not(None),
            Transaction.counterparty_iban.in_(own),
            Transaction.account_id.in_(
                select(Account.id).where(Account.iban != Transaction.counterparty_iban)
            ),
        )
        .values(is_internal_transfer=True)
    )
    return result.rowcount or 0


# A card settlement lands on the statement a day or two either side of the date the
# bank debited it; five days is comfortably wider than anything measured and still
# far narrower than a statement cycle.
_ICS_PAIR_WINDOW = dt.timedelta(days=5)


def refresh_ics_collections(db: Session) -> int:
    """Pair each bank payment to a credit card with the settlement on the card.

    A card statement is imported purchase by purchase (see ``app.parsers.ics``),
    which is the whole point - "Google", "Apple", "AliExpress" instead of one lump
    sum. The same money then leaves the checking account once, as a single payment
    to ICS. Both sides are real records of one transfer between two of your own
    accounts, so both are marked internal: without that, the purchases and the
    collection would each count as spending, and the settlement arriving on the
    card would count as income.

    Matched on the klantnummer, not the counterparty's name. Checked against real
    KNAB/ASN/Sheets data spanning two cards and 24 statements: the name each export
    writes varies ("INT CARD SERVICES" truncated in KNAB and the Sheets migration,
    "International Card Services B.V." spelled out in ASN), while every one of them
    carries the klantnummer in the description - inside a sentence for a scheduled
    collection ("...uw creditcard ICS-klantnummer 12345678901-Incassant ID...") and
    inside the payment reference for a manual iDEAL payment. An 11-digit customer
    number is specific enough to stand on its own, and it identifies *which* card,
    which a name never could.

    The card side is then found by amount and date rather than by description: the
    card's own wording for a settlement differs per payment method ("GEINCASSEERD
    VORIG SALDO" for the direct debit, "IDEAL BETALING, DANK U" for a manual
    transfer) and there is no reason to believe those two are the whole vocabulary.
    An equal and opposite amount on that exact card within a few days is evidence;
    a list of Dutch phrases is a guess.

    A full re-scan, not a one-shot check against the file just imported, for the
    same reason ``refresh_internal_transfers`` is: the statement and the bank export
    can be uploaded in either order, and the end state must not depend on which
    came first.
    """
    cards = db.scalars(select(Account).where(Account.iban.like("ICS%"))).all()
    paired = 0
    for card in cards:
        klantnummer = card.iban.removeprefix("ICS")
        payments = db.scalars(
            select(Transaction)
            .where(
                Transaction.account_id != card.id,
                Transaction.amount < 0,
                or_(
                    Transaction.description.ilike(f"%{klantnummer}%"),
                    Transaction.counterparty_name.ilike(f"%{klantnummer}%"),
                    Transaction.mandate_id.ilike(f"%{klantnummer}%"),
                ),
            )
            .order_by(Transaction.booking_date)
        ).all()

        # One settlement answers one payment: without this a card that was paid the
        # same amount twice in a month would have both payments point at whichever
        # settlement sorted first, and the second would stay visible as income.
        claimed: set[int] = set()
        for payment in payments:
            candidates = db.scalars(
                select(Transaction).where(
                    Transaction.account_id == card.id,
                    Transaction.amount == -payment.amount,
                    Transaction.booking_date.between(
                        payment.booking_date - _ICS_PAIR_WINDOW,
                        payment.booking_date + _ICS_PAIR_WINDOW,
                    ),
                )
            ).all()
            # Nearest in date wins, chosen here rather than in SQL: Postgres types
            # `date - date` as an integer, which no portable ordering expression
            # takes without a cast, and the candidate list is at most a handful.
            unclaimed = [t for t in candidates if t.id not in claimed]
            if not unclaimed:
                continue
            settlement = min(unclaimed, key=lambda t: abs(t.booking_date - payment.booking_date))
            claimed.add(settlement.id)
            if not (payment.is_internal_transfer and settlement.is_internal_transfer):
                paired += 1
            payment.is_internal_transfer = True
            settlement.is_internal_transfer = True
    return paired


def get_or_create_account(db: Session, iban: str, bank: str | None = None) -> tuple[Account, bool]:
    account = db.scalar(select(Account).where(Account.iban == iban))
    if account is not None:
        return account, False
    resolved_bank = bank or bank_from_iban(iban)
    account = Account(
        iban=iban,
        bank=resolved_bank,
        name=f"{resolved_bank} {iban[-4:]}",
        sort_order=db.scalar(select(Account.id).order_by(Account.id.desc()).limit(1)) or 0,
    )
    db.add(account)
    db.flush()
    return account, True


def _get_or_create_category(
    db: Session, name: str, cache: dict[str, Category]
) -> tuple[Category, bool]:
    key = name.strip().lower()
    if key in cache:
        return cache[key], False
    category = db.scalar(select(Category).where(Category.name.ilike(name.strip())))
    created = False
    if category is None:
        category = Category(name=name.strip(), kind="expense")
        db.add(category)
        db.flush()
        created = True
    cache[key] = category
    return category, created


def import_file(
    db: Session,
    data: bytes,
    filename: str,
    *,
    dry_run: bool = False,
    create_missing_categories: bool = True,
) -> list[FileImportReport]:
    """Import one uploaded file. A .zip is expanded and each member imported separately."""
    if detect.is_zip_archive(data):
        reports: list[FileImportReport] = []
        members = detect.iter_archive(data)
        if not members:
            raise UnsupportedFileError("Het archief bevat geen bestanden")
        for member_name, member_data in members:
            reports.extend(
                import_file(
                    db,
                    member_data,
                    f"{filename}:{member_name}",
                    dry_run=dry_run,
                    create_missing_categories=create_missing_categories,
                )
            )
        return reports

    result = detect.parse(data, filename)
    return [
        _store(
            db,
            result,
            filename,
            dry_run=dry_run,
            create_missing_categories=create_missing_categories,
        )
    ]


def _store(
    db: Session,
    result: ParseResult,
    filename: str,
    *,
    dry_run: bool,
    create_missing_categories: bool,
) -> FileImportReport:
    report = FileImportReport(
        filename=filename,
        source_type=result.source_type.value,
        rows_total=result.rows_total,
        warnings=list(result.warnings),
    )
    for error in result.errors:
        report.failed += 1
        report.errors.append({"row": error.row, "message": error.message, "raw": error.raw})

    batch = ImportBatch(
        filename=filename,
        source_type=result.source_type,
        status=ImportStatus.running,
        rows_total=result.rows_total,
    )
    if not dry_run:
        db.add(batch)
        db.flush()

    engine = RuleEngine.load(db)
    category_cache: dict[str, Category] = {}
    own_ibans = {iban for (iban,) in db.execute(select(Account.iban))}

    ordinals = dedup.assign_ordinals(result.transactions)
    # Weak keys already consumed in this run, so two new rows never collapse onto the
    # same existing transaction.
    consumed_weak: set[str] = set()
    pending_strong: set[str] = set()

    for parsed, ordinal in zip(result.transactions, ordinals, strict=True):
        account, account_created = get_or_create_account(db, parsed.account_iban, parsed.bank)
        report.account_ids.add(account.id)
        if account_created:
            report.new_accounts.append(account.iban)
            own_ibans.add(account.iban)

        strong, weak = dedup.keys_for(parsed, ordinal)
        duplicate_of = None
        if strong not in pending_strong:
            duplicate_of = _find_duplicate(
                db, account.id, strong, weak, parsed.source_type, consumed_weak
            )
        if strong in pending_strong or duplicate_of is not None:
            report.duplicates += 1
            # A skipped row can still carry something the stored one lacks: the
            # category you assigned by hand in the spreadsheet. Losing that is the
            # whole point of the migration undone, so it is adopted rather than
            # dropped along with the duplicate.
            if duplicate_of is not None and parsed.category_hint and create_missing_categories:
                if _adopt_category(db, duplicate_of, parsed.category_hint, category_cache, report):
                    report.categories_adopted += 1
            continue
        pending_strong.add(strong)

        transaction = _to_model(parsed, account, strong, weak, own_ibans)

        if parsed.category_hint and create_missing_categories:
            category, category_created = _get_or_create_category(
                db, parsed.category_hint, category_cache
            )
            if category_created:
                report.new_categories.append(category.name)
            transaction.category_id = category.id
            transaction.category_source = CategorySource.migrated
        else:
            matched = engine.match(transaction, account_id=account.id)
            if matched is not None:
                transaction.category_id = matched.category_id
                transaction.category_source = CategorySource.rule
                transaction.applied_rule_id = matched.id
                report.auto_categorised += 1

        if transaction.category_id is None:
            report.uncategorised += 1

        if not dry_run:
            transaction.import_batch_id = batch.id
            db.add(transaction)
        report.imported += 1

    if not dry_run:
        batch.status = ImportStatus.completed
        batch.rows_imported = report.imported
        batch.rows_duplicate = report.duplicates
        batch.rows_failed = report.failed
        batch.rows_auto_categorised = report.auto_categorised
        batch.finished_at = dt.datetime.now(dt.UTC)
        batch.details = {
            "warnings": report.warnings,
            "errors": report.errors[:100],
            "new_accounts": report.new_accounts,
            "new_categories": report.new_categories,
            "categories_adopted": report.categories_adopted,
        }
        # Both passes below query the database for rows this import just added, and
        # this session is created with `autoflush=False` (see app/db.py) - without
        # an explicit flush those rows are still pending and simply invisible to
        # them. Measured on real data: a card statement whose settlement answered a
        # bank payment already stored came back unpaired, because the settlement
        # only reached the database after the pass that was looking for it.
        db.flush()
        report.internal_transfers_flagged = refresh_internal_transfers(db)
        # A full re-scan, not just this file: the card statement and the bank export
        # that pays it can arrive in either order, and either one can complete a
        # pair the other half of which was imported weeks ago.
        report.ics_collections_flagged = refresh_ics_collections(db)
        db.flush()
        report.batch_id = batch.id

    return report


def _find_duplicate(
    db: Session,
    account_id: int,
    strong: str,
    weak: str,
    source_type: SourceType,
    consumed_weak: set[str],
) -> Transaction | None:
    """Return the stored transaction this row duplicates, or ``None``."""
    existing = db.scalar(
        select(Transaction).where(
            Transaction.account_id == account_id, Transaction.dedup_hash == strong
        )
    )
    if existing is not None:
        return existing

    # Cross-source match: same account, date, amount and counterparty, but stored from
    # a different export where the description is worded differently.
    if weak in consumed_weak:
        return None
    candidate = db.scalar(
        select(Transaction).where(
            Transaction.account_id == account_id,
            Transaction.dedup_weak == weak,
            Transaction.source_type != source_type,
        )
    )
    if candidate is not None:
        consumed_weak.add(weak)
    return candidate


def _adopt_category(
    db: Session,
    transaction: Transaction,
    category_name: str,
    cache: dict[str, Category],
    report: FileImportReport,
) -> bool:
    """Put a migrated label onto an already-stored transaction.

    A choice you made in the app afterwards outranks the spreadsheet, so a manual or
    AI-accepted category is never overwritten. A category a rule guessed is, because
    the spreadsheet label is a human decision and the rule is an automation.
    """
    if transaction.category_source in (
        CategorySource.manual,
        CategorySource.migrated,
        CategorySource.ai,
    ):
        return False
    category, created = _get_or_create_category(db, category_name, cache)
    if created:
        report.new_categories.append(category.name)
    if transaction.category_id == category.id:
        return False
    transaction.category_id = category.id
    transaction.category_source = CategorySource.migrated
    transaction.applied_rule_id = None
    return True


def _to_model(
    parsed: ParsedTransaction,
    account: Account,
    strong: str,
    weak: str,
    own_ibans: set[str],
) -> Transaction:
    internal = (
        bool(
            parsed.counterparty_iban
            and parsed.counterparty_iban in own_ibans
            and parsed.counterparty_iban != account.iban
        )
        or (parsed.source_code or "").upper() == "NGI"
    )

    return Transaction(
        account_id=account.id,
        booking_date=parsed.booking_date,
        value_date=parsed.value_date,
        amount=parsed.amount,
        currency=parsed.currency or "EUR",
        balance_before=parsed.balance_before,
        counterparty_iban=parsed.counterparty_iban,
        counterparty_name=parsed.counterparty_name,
        description=parsed.description or "",
        payment_method=parsed.payment_method,
        payment_kind=payment_kind(parsed.source_code or parsed.payment_method),
        mandate_id=parsed.mandate_id,
        creditor_id=parsed.creditor_id,
        reference=parsed.reference,
        statement_number=parsed.statement_number,
        source_type=parsed.source_type,
        source_code=parsed.source_code,
        dedup_hash=strong,
        dedup_weak=weak,
        is_internal_transfer=internal,
        raw=parsed.raw or None,
    )
