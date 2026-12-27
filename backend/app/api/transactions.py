from __future__ import annotations

import calendar
import csv
import datetime as dt
import io
from collections import Counter, defaultdict
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy import String, func, or_, select
from sqlalchemy.orm import Session, aliased

from app.config import settings
from app.db import get_db
from app.models import Account, AiSuggestion, Category, CategorySource, Transaction
from app.parsers.normalize import merchant_group_key
from app.schemas import (
    BulkCategorise,
    BulkCategoriseResult,
    BulkRestore,
    CoveredSpending,
    PreviousCategory,
    SuggestionOut,
    TransactionDetail,
    TransactionDetailResponse,
    TransactionIdList,
    TransactionOut,
    TransactionPage,
    TransactionUpdate,
    UncategorisedGroup,
)
from app.security import current_user
from app.services.ai_categorization import still_open
from app.services.categorization import suggestion_from_correction
from app.services.reports import double_counted_transfers

router = APIRouter(
    prefix="/api/transactions", tags=["transactions"], dependencies=[Depends(current_user)]
)

# Upper bound on a single "select everything" action, so one click can never queue an
# unbounded update.
MAX_SELECT_ALL = 5000
# CSV rows are cheap to stream, so this is generous - just enough to stop an
# unfiltered export of years of history from running away.
MAX_EXPORT_ROWS = 20000


def _to_out(row) -> TransactionOut:
    transaction, iban, account_name, bank, category_name = row
    item = TransactionOut.model_validate(transaction)
    item.account_iban = iban
    item.account_name = account_name
    item.bank = bank
    item.category_name = category_name
    return item


def _query(
    *,
    q: str | None,
    account_ids: list[int] | None,
    bank: str | None,
    category_ids: list[int] | None,
    uncategorised: bool | None,
    date_from: dt.date | None,
    date_to: dt.date | None,
    amount_min: Decimal | None,
    amount_max: Decimal | None,
    direction: str | None,
    payment_kind: str | None,
    include_internal: bool,
    issue: str | None = None,
    has_ai_suggestion: bool = False,
):
    category = aliased(Category)
    query = (
        select(Transaction, Account.iban, Account.name, Account.bank, category.name)
        .join(Account, Account.id == Transaction.account_id)
        .outerjoin(category, category.id == Transaction.category_id)
    )
    if q:
        needle = f"%{q.strip()}%"
        query = query.where(
            or_(
                Transaction.description.ilike(needle),
                Transaction.counterparty_name.ilike(needle),
                Transaction.counterparty_iban.ilike(needle),
                Transaction.reference.ilike(needle),
                func.cast(Transaction.amount, String).ilike(needle),
            )
        )
    if account_ids:
        query = query.where(Transaction.account_id.in_(account_ids))
    if bank:
        query = query.where(Account.bank == bank)
    if uncategorised:
        query = query.where(Transaction.category_id.is_(None))
    elif category_ids:
        query = query.where(Transaction.category_id.in_(category_ids))
    if date_from:
        query = query.where(Transaction.booking_date >= date_from)
    if date_to:
        query = query.where(Transaction.booking_date <= date_to)
    if amount_min is not None:
        query = query.where(func.abs(Transaction.amount) >= amount_min)
    if amount_max is not None:
        query = query.where(func.abs(Transaction.amount) <= amount_max)
    if direction == "debit":
        query = query.where(Transaction.amount < 0)
    elif direction == "credit":
        query = query.where(Transaction.amount > 0)
    if payment_kind:
        query = query.where(Transaction.payment_kind == payment_kind)
    if issue == "double_counted_transfers":
        query = query.where(*double_counted_transfers())
    if has_ai_suggestion:
        # The way back to the suggestions. Without this they are a handful of badges
        # scattered through thousands of rows, findable only by scrolling.
        query = query.where(
            Transaction.id.in_(select(AiSuggestion.transaction_id).where(still_open()))
        )
        # And it has to show internal transfers, which the default below hides while
        # they have no category. "AI-suggesties voor selectie" deliberately accepts
        # internal transfers, so a proposal can sit on one - and then the badge counted
        # it while this list could never show it. A filter that reports a number and
        # then returns nothing is worse than no filter.
        include_internal = True
    if not include_internal:
        # Same rule as the reports: hide the plumbing, keep transfers you categorised.
        query = query.where(
            or_(
                Transaction.is_internal_transfer.is_(False),
                Transaction.category_id.is_not(None),
            )
        )
    return query


@router.get("/export.csv")
def export_transactions_csv(
    q: str | None = None,
    account_ids: list[int] | None = Query(None),
    bank: str | None = None,
    category_ids: list[int] | None = Query(None),
    uncategorised: bool = False,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    amount_min: Decimal | None = None,
    amount_max: Decimal | None = None,
    direction: str | None = Query(None, pattern="^(debit|credit)$"),
    payment_kind: str | None = None,
    include_internal: bool = False,
    issue: str | None = Query(None, pattern="^double_counted_transfers$"),
    has_ai_suggestion: bool = False,
    db: Session = Depends(get_db),
):
    """The current filter as a CSV file - a targeted export for one purpose (an
    accountant, the tax return, a category over one period), as an alternative to the
    full JSON backup under /api/backup for when you do not want the whole database.
    """
    query = _query(
        q=q,
        account_ids=account_ids,
        bank=bank,
        category_ids=category_ids,
        uncategorised=uncategorised,
        date_from=date_from,
        date_to=date_to,
        amount_min=amount_min,
        amount_max=amount_max,
        direction=direction,
        payment_kind=payment_kind,
        include_internal=include_internal,
        issue=issue,
        has_ai_suggestion=has_ai_suggestion,
    )
    rows = db.execute(
        query.order_by(Transaction.booking_date.asc(), Transaction.id.asc()).limit(MAX_EXPORT_ROWS)
    ).all()

    buffer = io.StringIO()
    # Semicolon, not comma: Dutch Excel treats a bare comma as a thousands separator
    # inside a CSV and mangles the amount column on open.
    writer = csv.writer(buffer, delimiter=";", lineterminator="\r\n")
    writer.writerow(
        [
            "Datum",
            "Rekening",
            "IBAN",
            "Bedrag",
            "Valuta",
            "Tegenpartij",
            "Tegenrekening",
            "Omschrijving",
            "Categorie",
            "Betaalwijze",
            "Referentie",
            "Notitie",
            "Interne overboeking",
        ]
    )
    for transaction, iban, account_name, _bank_name, category_name in rows:
        writer.writerow(
            [
                transaction.booking_date.isoformat(),
                account_name,
                iban,
                # Comma decimal, matching the delimiter's own locale convention.
                str(transaction.amount).replace(".", ","),
                transaction.currency,
                transaction.counterparty_name or "",
                transaction.counterparty_iban or "",
                transaction.description,
                category_name or "Te categoriseren",
                transaction.payment_method or "",
                transaction.reference or "",
                transaction.notes or "",
                "ja" if transaction.is_internal_transfer else "nee",
            ]
        )

    filename = f"transacties-{dt.date.today().isoformat()}.csv"
    # A BOM so Excel on Windows recognises the file as UTF-8 instead of guessing
    # Latin-1 and mangling euro signs and accented merchant names.
    content = "\ufeff" + buffer.getvalue()
    return StreamingResponse(
        iter([content]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("", response_model=TransactionPage)
def list_transactions(
    q: str | None = None,
    account_ids: list[int] | None = Query(None),
    bank: str | None = None,
    category_ids: list[int] | None = Query(None),
    uncategorised: bool = False,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    amount_min: Decimal | None = None,
    amount_max: Decimal | None = None,
    direction: str | None = Query(None, pattern="^(debit|credit)$"),
    payment_kind: str | None = None,
    include_internal: bool = False,
    issue: str | None = Query(
        None,
        pattern="^double_counted_transfers$",
        description="Toon alleen transacties met dit probleem",
    ),
    has_ai_suggestion: bool = False,
    sort: str = Query("date_desc", pattern="^(date_desc|date_asc|amount_desc|amount_asc)$"),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    query = _query(
        q=q,
        account_ids=account_ids,
        bank=bank,
        category_ids=category_ids,
        uncategorised=uncategorised,
        date_from=date_from,
        date_to=date_to,
        amount_min=amount_min,
        amount_max=amount_max,
        direction=direction,
        payment_kind=payment_kind,
        include_internal=include_internal,
        issue=issue,
        has_ai_suggestion=has_ai_suggestion,
    )
    subquery = query.subquery()
    total = db.scalar(select(func.count()).select_from(subquery)) or 0
    total_amount = db.scalar(select(func.coalesce(func.sum(subquery.c.amount), 0))) or Decimal(0)

    order = {
        "date_desc": (Transaction.booking_date.desc(), Transaction.id.desc()),
        "date_asc": (Transaction.booking_date.asc(), Transaction.id.asc()),
        "amount_desc": (Transaction.amount.desc(),),
        "amount_asc": (Transaction.amount.asc(),),
    }[sort]
    rows = db.execute(query.order_by(*order).limit(limit).offset(offset)).all()

    return TransactionPage(
        items=[_to_out(row) for row in rows],
        total=total,
        limit=limit,
        offset=offset,
        sum_amount=Decimal(total_amount),
    )


# Declared before /{transaction_id} so the literal path wins over the int parameter.
@router.get("/ids", response_model=TransactionIdList)
def list_transaction_ids(
    q: str | None = None,
    account_ids: list[int] | None = Query(None),
    bank: str | None = None,
    category_ids: list[int] | None = Query(None),
    uncategorised: bool = False,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    amount_min: Decimal | None = None,
    amount_max: Decimal | None = None,
    direction: str | None = Query(None, pattern="^(debit|credit)$"),
    payment_kind: str | None = None,
    include_internal: bool = False,
    issue: str | None = Query(None, pattern="^double_counted_transfers$"),
    has_ai_suggestion: bool = False,
    limit: int = Query(MAX_SELECT_ALL, ge=1, le=MAX_SELECT_ALL),
    db: Session = Depends(get_db),
):
    """The ids behind the current filter, for selecting everything at once.

    Returning ids rather than letting a bulk action re-run the filter keeps the
    selection an explicit set: what you act on is what you saw the count of, even if
    something else changes in between.
    """
    query = _query(
        q=q,
        account_ids=account_ids,
        bank=bank,
        category_ids=category_ids,
        uncategorised=uncategorised,
        date_from=date_from,
        date_to=date_to,
        amount_min=amount_min,
        amount_max=amount_max,
        direction=direction,
        payment_kind=payment_kind,
        include_internal=include_internal,
        issue=issue,
        has_ai_suggestion=has_ai_suggestion,
    )
    subquery = query.subquery()
    total = db.scalar(select(func.count()).select_from(subquery)) or 0
    ids = list(
        db.scalars(
            query.with_only_columns(Transaction.id)
            .order_by(Transaction.booking_date.desc(), Transaction.id.desc())
            .limit(limit)
        )
    )
    return TransactionIdList(ids=ids, total=total, truncated=total > len(ids))


# Declared before /{transaction_id}, same reason as /ids above.
@router.get("/uncategorised-groups", response_model=list[UncategorisedGroup])
def uncategorised_groups(
    q: str | None = None,
    account_ids: list[int] | None = Query(None),
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    direction: str | None = Query(None, pattern="^(debit|credit)$"),
    include_internal: bool = False,
    db: Session = Depends(get_db),
):
    """The "te categoriseren" inbox, collapsed by merchant instead of shown row by
    row (docs/roadmap.md, "Inbox groeperen op tegenpartij"): a real inbox of 136 rows
    turned out to be 18 actual decisions once grouped this way, 81% of which had
    already been tagged elsewhere before. Same `merchant_group_key` rule suggestions
    are derived from - one grouping rule for the whole app, not a second one here.
    """
    query = _query(
        q=q,
        account_ids=account_ids,
        bank=None,
        category_ids=None,
        uncategorised=True,
        date_from=date_from,
        date_to=date_to,
        amount_min=None,
        amount_max=None,
        direction=direction,
        payment_kind=None,
        include_internal=include_internal,
        issue=None,
        has_ai_suggestion=False,
    )
    rows = db.execute(query).all()

    groups: dict[str, list] = defaultdict(list)
    for row in rows:
        transaction = row[0]
        key = merchant_group_key(transaction.counterparty_name, transaction.description)
        groups[key or f"tx:{transaction.id}"].append(row)

    # One pass over already-categorised transactions to see, per merchant, what they
    # tend to become - a hint for the dropdown, never applied by itself. Mirrors
    # derive_suggestions's own grouping, just read-only here.
    category_votes: dict[str, Counter] = defaultdict(Counter)
    for transaction in db.scalars(select(Transaction).where(Transaction.category_id.is_not(None))):
        key = merchant_group_key(transaction.counterparty_name, transaction.description)
        if key:
            category_votes[key][transaction.category_id] += 1
    category_names = {category.id: category.name for category in db.scalars(select(Category))}

    result: list[UncategorisedGroup] = []
    for key, group_rows in groups.items():
        transactions = [row[0] for row in group_rows]
        names = [
            t.counterparty_name.strip()
            for t in transactions
            if t.counterparty_name and t.counterparty_name.strip()
        ]
        if names:
            label = Counter(names).most_common(1)[0][0]
        else:
            descriptions = [
                t.description.strip()
                for t in transactions
                if t.description and t.description.strip()
            ]
            label = Counter(descriptions).most_common(1)[0][0][:80] if descriptions else "Onbekend"

        suggested_id = None
        suggested_name = None
        votes = category_votes.get(key)
        if votes:
            category_id, hits = votes.most_common(1)[0]
            if hits / sum(votes.values()) >= settings.rule_suggestion_min_purity:
                suggested_id = category_id
                suggested_name = category_names.get(category_id)

        result.append(
            UncategorisedGroup(
                key=key,
                label=label,
                count=len(transactions),
                total_amount=sum((t.amount for t in transactions), Decimal(0)),
                transaction_ids=[t.id for t in transactions],
                sample=[_to_out(row) for row in group_rows[:3]],
                suggested_category_id=suggested_id,
                suggested_category_name=suggested_name,
            )
        )

    result.sort(key=lambda group: group.count, reverse=True)
    return result


@router.get("/{transaction_id}", response_model=TransactionDetailResponse)
def get_transaction(transaction_id: int, db: Session = Depends(get_db)):
    """One transaction in full, with the other side of the transfer if there is one.

    For a transfer that probably double-counts, the spending it funded is listed too:
    that is the money you would otherwise book a second time.
    """
    transaction = db.get(Transaction, transaction_id)
    if transaction is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Transactie niet gevonden")

    accounts = {row.id: row for row in db.scalars(select(Account))}
    by_iban = {row.iban: row for row in accounts.values()}

    def decorate(row: Transaction, model=TransactionOut):
        item = model.model_validate(row)
        account = accounts.get(row.account_id)
        if account is not None:
            item.account_iban = account.iban
            item.account_name = account.name
            item.bank = account.bank
        if row.category_id:
            category = db.get(Category, row.category_id)
            item.category_name = category.name if category else None
        return item

    detail = decorate(transaction, TransactionDetail)
    own = accounts.get(transaction.account_id)
    other = by_iban.get(transaction.counterparty_iban or "")

    counterpart = None
    if other is not None and own is not None:
        # The mirror leg: same money, opposite sign, on the other account within a few
        # days - banks do not always book both sides on the same date.
        window = dt.timedelta(days=5)
        candidate = db.scalar(
            select(Transaction)
            .where(
                Transaction.account_id == other.id,
                Transaction.counterparty_iban == own.iban,
                Transaction.amount == -transaction.amount,
                Transaction.booking_date.between(
                    transaction.booking_date - window, transaction.booking_date + window
                ),
            )
            # Subtracting two dates yields whole days in Postgres, so the closest
            # booking sorts first.
            .order_by(func.abs(Transaction.booking_date - transaction.booking_date))
            .limit(1)
        )
        if candidate is not None:
            counterpart = decorate(candidate)

    flagged = db.scalar(
        select(func.count(Transaction.id)).where(
            Transaction.id == transaction_id, *double_counted_transfers()
        )
    )

    covered = None
    if flagged and other is not None and own is not None:
        # Which account did this transfer feed? Money leaving funds the counterparty;
        # money arriving funds the account you are looking at.
        outgoing = transaction.amount < 0
        funded = other if outgoing else own

        # Everything real that left the funded account in the same calendar month.
        # Tying it to the month rather than to the gap until the next top-up matches
        # how the budget is calculated, and keeps a bill that happens to fall after
        # the next transfer from disappearing from view.
        date_from = transaction.booking_date.replace(day=1)
        date_to = dt.date(
            date_from.year,
            date_from.month,
            calendar.monthrange(date_from.year, date_from.month)[1],
        )
        rows = list(
            db.scalars(
                select(Transaction)
                .where(
                    Transaction.account_id == funded.id,
                    Transaction.is_internal_transfer.is_(False),
                    Transaction.amount < 0,
                    Transaction.booking_date.between(date_from, date_to),
                )
                .order_by(Transaction.booking_date)
            )
        )
        covered = CoveredSpending(
            account_id=funded.id,
            account_name=funded.name,
            bank=funded.bank,
            date_from=date_from,
            date_to=date_to,
            total=sum((Decimal(row.amount) for row in rows), Decimal("0.00")),
            count=len(rows),
            items=[decorate(row) for row in rows[:25]],
        )

    return TransactionDetailResponse(
        transaction=detail,
        counterpart=counterpart,
        covered=covered,
        double_counted=bool(flagged),
    )


@router.patch("/{transaction_id}")
def update_transaction(
    transaction_id: int, payload: TransactionUpdate, db: Session = Depends(get_db)
):
    """Manually (re)categorise. Returns the transaction plus an optional rule suggestion.

    The suggestion is never applied on its own - the user confirms it under /api/rules.
    """
    transaction = db.get(Transaction, transaction_id)
    if transaction is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Transactie niet gevonden")

    data = payload.model_dump(exclude_unset=True)
    suggestion = None
    if "category_id" in data:
        category_id = data["category_id"]
        if category_id is not None and db.get(Category, category_id) is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Categorie bestaat niet")
        changed = transaction.category_id != category_id
        transaction.category_id = category_id
        transaction.category_source = (
            CategorySource.manual if category_id is not None else CategorySource.none
        )
        transaction.applied_rule_id = None
        if changed and category_id is not None and payload.suggest_rule:
            suggestion = suggestion_from_correction(db, transaction, category_id)
    if "notes" in data:
        transaction.notes = data["notes"]
    if "is_internal_transfer" in data:
        transaction.is_internal_transfer = data["is_internal_transfer"]

    db.commit()
    return {
        "transaction": TransactionOut.model_validate(transaction),
        "suggestion": SuggestionOut.model_validate(suggestion) if suggestion else None,
    }


@router.post("/bulk-categorise", response_model=BulkCategoriseResult)
def bulk_categorise(payload: BulkCategorise, db: Session = Depends(get_db)):
    if payload.category_id is not None and db.get(Category, payload.category_id) is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Categorie bestaat niet")
    rows = list(db.scalars(select(Transaction).where(Transaction.id.in_(payload.transaction_ids))))
    # Captured before any row is touched, so an undo can put each transaction back
    # to its own previous category - not just the one value this call applied.
    previous = [
        PreviousCategory(transaction_id=row.id, category_id=row.category_id) for row in rows
    ]
    suggestions = []
    for transaction in rows:
        transaction.category_id = payload.category_id
        transaction.category_source = (
            CategorySource.manual if payload.category_id is not None else CategorySource.none
        )
        transaction.applied_rule_id = None
    if payload.suggest_rule and payload.category_id is not None and rows:
        suggestion = suggestion_from_correction(db, rows[0], payload.category_id)
        if suggestion is not None:
            suggestions.append(SuggestionOut.model_validate(suggestion))
    db.commit()
    return BulkCategoriseResult(updated=len(rows), suggestions=suggestions, previous=previous)


@router.post("/bulk-restore")
def bulk_restore(payload: BulkRestore, db: Session = Depends(get_db)):
    """Undo for /bulk-categorise: puts each transaction back to its own previous
    category instead of one shared value, since a selection rarely shared a single
    category to begin with."""
    ids = [item.transaction_id for item in payload.items]
    rows = {row.id: row for row in db.scalars(select(Transaction).where(Transaction.id.in_(ids)))}
    updated = 0
    for item in payload.items:
        transaction = rows.get(item.transaction_id)
        if transaction is None:
            continue
        transaction.category_id = item.category_id
        transaction.category_source = (
            CategorySource.manual if item.category_id is not None else CategorySource.none
        )
        transaction.applied_rule_id = None
        updated += 1
    db.commit()
    return {"updated": updated}


@router.get("/meta/payment-kinds", response_model=list[str])
def payment_kinds(db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Transaction.payment_kind).where(Transaction.payment_kind.is_not(None)).distinct()
    )
    return sorted(rows)
