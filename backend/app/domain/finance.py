"""Deterministic financial analysis using integer minor currency units.

This is an operational management summary, not a statutory P&L or balance sheet.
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
    subtotal_minor: int | None = None
    discount_minor: int = 0
    tax_minor: int = 0

@dataclass(frozen=True, slots=True)
class FinancialSummary:
    currency: str
    gross_sales_minor: int
    refunds_minor: int
    net_sales_minor: int
    sales_subtotal_minor: int
    sales_discount_minor: int
    sales_tax_minor: int
    sales_after_discount_before_tax_minor: int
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

    Sale amount_minor is the recorded sale total (after discount, including tax).
    subtotal_minor is the pre-discount subtotal when captured by POS.
    tax_minor and discount_minor are retained separately. Missing subtotal falls
    back to amount - tax + discount, preserving compatibility with older records.
    Receipt allocation and opening receivables are not available in this contract,
    so receivable_change_estimate_minor is explicitly not a closing balance.
    """
    code=currency.strip().upper()
    if not code: raise ValueError("currency is required")
    if start_date and end_date and start_date>end_date: raise ValueError("start_date must not be after end_date")
    totals:dict[str,int]=defaultdict(int)
    count=0
    valid={"sale","refund","expense","supplier_payment","payment","note"}
    for entry in entries:
        if entry.currency.strip().upper()!=code: continue
        if start_date and entry.occurred_on<start_date: continue
        if end_date and entry.occurred_on>end_date: continue
        if entry.kind not in valid: raise ValueError(f"unsupported financial entry kind: {entry.kind}")
        if min(entry.amount_minor,entry.discount_minor,entry.tax_minor)<0: raise ValueError("financial amounts must be non-negative")
        if entry.subtotal_minor is not None and entry.subtotal_minor<0: raise ValueError("subtotal_minor must be non-negative")
        if entry.kind=="sale":
            if entry.payment_status not in {None,"paid","credit"}: raise ValueError("sale payment_status must be paid or credit")
            if entry.tax_minor>entry.amount_minor: raise ValueError("sale tax cannot exceed recorded sale total")
            implied_subtotal=entry.amount_minor-entry.tax_minor+entry.discount_minor
            subtotal=entry.subtotal_minor if entry.subtotal_minor is not None else implied_subtotal
            if subtotal<entry.discount_minor: raise ValueError("sale discount cannot exceed subtotal")
            if subtotal-entry.discount_minor != entry.amount_minor-entry.tax_minor:
                raise ValueError("sale subtotal, discount, tax and amount do not reconcile")
            totals["sales_subtotal"]+=subtotal
            totals["sales_discount"]+=entry.discount_minor
            totals["sales_tax"]+=entry.tax_minor
            totals["sales_after_discount_before_tax"]+=entry.amount_minor-entry.tax_minor
            totals["credit_sales" if entry.payment_status=="credit" else "paid_sales"]+=entry.amount_minor
        elif entry.kind=="refund":
            if entry.payment_status not in {None,"paid","credit"}: raise ValueError("refund payment_status must be paid or credit")
            totals["credit_refunds" if entry.payment_status=="credit" else "cash_refunds"]+=entry.amount_minor
        count+=1
        totals[entry.kind]+=entry.amount_minor
    inflows=totals["paid_sales"]+totals["payment"]
    outflows=totals["cash_refunds"]+totals["expense"]+totals["supplier_payment"]
    return FinancialSummary(
        currency=code,gross_sales_minor=totals["sale"],refunds_minor=totals["refund"],
        net_sales_minor=totals["sale"]-totals["refund"],
        sales_subtotal_minor=totals["sales_subtotal"],sales_discount_minor=totals["sales_discount"],
        sales_tax_minor=totals["sales_tax"],sales_after_discount_before_tax_minor=totals["sales_after_discount_before_tax"],
        credit_sales_minor=totals["credit_sales"],paid_sales_minor=totals["paid_sales"],
        customer_receipts_minor=totals["payment"],cash_refunds_minor=totals["cash_refunds"],
        expenses_minor=totals["expense"],supplier_payments_minor=totals["supplier_payment"],
        cash_inflows_minor=inflows,cash_outflows_minor=outflows,
        operating_cash_flow_minor=inflows-outflows,
        receivable_change_estimate_minor=totals["credit_sales"]-totals["payment"]-totals["credit_refunds"],
        transaction_count=count)
