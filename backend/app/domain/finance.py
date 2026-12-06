"""Deterministic financial calculations using integer minor currency units."""

from collections import defaultdict
from dataclasses import dataclass
from datetime import date
from typing import Iterable


@dataclass(frozen=True, slots=True)
class FinancialEntry:
    kind: str
    amount_minor: int
    currency: str
    occurred_on: date
    payment_status: str | None = None


@dataclass(frozen=True, slots=True)
class FinancialSummary:
    currency: str
    gross_sales_minor: int
    refunds_minor: int
    net_sales_minor: int
    expenses_minor: int
    supplier_payments_minor: int
    operating_cash_flow_minor: int
    credit_sales_minor: int
    transaction_count: int


def summarize_finances(
    entries: Iterable[FinancialEntry],
    *,
    currency: str,
    start_date: date | None = None,
    end_date: date | None = None,
) -> FinancialSummary:
    """Summarize one currency and optional inclusive date range.

    Amounts remain integer minor units; currencies are never silently converted.
    """
    code = currency.strip().upper()
    if not code:
        raise ValueError("currency is required")
    if start_date and end_date and start_date > end_date:
        raise ValueError("start_date must not be after end_date")

    totals: dict[str, int] = defaultdict(int)
    count = 0
    for entry in entries:
        if entry.currency.strip().upper() != code:
            continue
        if start_date and entry.occurred_on < start_date:
            continue
        if end_date and entry.occurred_on > end_date:
            continue
        if entry.amount_minor < 0:
            raise ValueError("entry amounts must be non-negative")
        count += 1
        if entry.kind in {"sale", "refund", "expense", "supplier_payment", "payment"}:
            totals[entry.kind] += entry.amount_minor
            if entry.kind == "sale" and entry.payment_status == "credit":
                totals["credit_sales"] += entry.amount_minor

    gross_sales = totals["sale"]
    refunds = totals["refund"]
    net_sales = gross_sales - refunds
    expenses = totals["expense"]
    supplier_payments = totals["supplier_payment"]

    return FinancialSummary(
        currency=code,
        gross_sales_minor=gross_sales,
        refunds_minor=refunds,
        net_sales_minor=net_sales,
        expenses_minor=expenses,
        supplier_payments_minor=supplier_payments,
        operating_cash_flow_minor=net_sales - expenses - supplier_payments,
        credit_sales_minor=totals["credit_sales"],
        transaction_count=count,
    )
