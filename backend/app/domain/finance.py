"""Deterministic cash and sales analysis using integer minor currency units.
Operational management summary only; not an accrual P&L or statutory balance sheet.
"""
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
    credit_sales_minor: int
    paid_sales_minor: int
    customer_receipts_minor: int
    cash_refunds_minor: int
    expenses_minor: int
    supplier_payments_minor: int
    cash_inflows_minor: int
    cash_outflows_minor: int
    operating_cash_flow_minor: int
    receivable_change_estimate_minor: int
    transaction_count: int

def summarize_finances(entries: Iterable[FinancialEntry], *, currency: str,
                       start_date: date | None = None, end_date: date | None = None) -> FinancialSummary:
    """Summarize one currency and inclusive date range without FX conversion.

    Paid sales and payment records are cash inflows. Credit sales are not.
    Credit refunds reduce the receivable movement estimate; paid refunds are
    cash outflows. The receivable figure is a period movement estimate, not a
    closing balance because opening receivables and payment allocations are absent.
    """
    code = currency.strip().upper()
    if not code:
        raise ValueError("currency is required")
    if start_date and end_date and start_date > end_date:
        raise ValueError("start_date must not be after end_date")
    totals: dict[str, int] = defaultdict(int)
    count = 0
    valid = {"sale", "refund", "expense", "supplier_payment", "payment", "note"}
    for entry in entries:
        if entry.currency.strip().upper() != code:
            continue
        if start_date and entry.occurred_on < start_date:
            continue
        if end_date and entry.occurred_on > end_date:
            continue
        if entry.kind not in valid:
            raise ValueError(f"unsupported financial entry kind: {entry.kind}")
        if entry.amount_minor < 0:
            raise ValueError("entry amounts must be non-negative")
        if entry.kind in {"sale", "refund"} and entry.payment_status not in {None, "paid", "credit"}:
            raise ValueError(f"{entry.kind} payment_status must be paid or credit")
        count += 1
        totals[entry.kind] += entry.amount_minor
        if entry.kind == "sale":
            totals["credit_sales" if entry.payment_status == "credit" else "paid_sales"] += entry.amount_minor
        elif entry.kind == "refund":
            totals["credit_refunds" if entry.payment_status == "credit" else "cash_refunds"] += entry.amount_minor
    inflows = totals["paid_sales"] + totals["payment"]
    outflows = totals["cash_refunds"] + totals["expense"] + totals["supplier_payment"]
    return FinancialSummary(
        currency=code, gross_sales_minor=totals["sale"], refunds_minor=totals["refund"],
        net_sales_minor=totals["sale"] - totals["refund"],
        credit_sales_minor=totals["credit_sales"], paid_sales_minor=totals["paid_sales"],
        customer_receipts_minor=totals["payment"], cash_refunds_minor=totals["cash_refunds"],
        expenses_minor=totals["expense"], supplier_payments_minor=totals["supplier_payment"],
        cash_inflows_minor=inflows, cash_outflows_minor=outflows,
        operating_cash_flow_minor=inflows - outflows,
        receivable_change_estimate_minor=totals["credit_sales"] - totals["payment"] - totals["credit_refunds"],
        transaction_count=count,
    )
