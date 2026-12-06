"""Invoice balances and aging from explicit, invoice-linked allocations."""
from collections import defaultdict
from dataclasses import dataclass
from datetime import date
from typing import Iterable, Literal

@dataclass(frozen=True, slots=True)
class LedgerDocument:
    document_id: str
    document_type: Literal["receivable", "payable"]
    reference: str
    currency: str
    amount_minor: int
    document_date: date
    due_date: date | None = None

@dataclass(frozen=True, slots=True)
class PaymentAllocation:
    allocation_id: str
    document_id: str
    currency: str
    amount_minor: int
    allocated_on: date

@dataclass(frozen=True, slots=True)
class AgedDocument:
    document_id: str
    document_type: str
    reference: str
    currency: str
    original_amount_minor: int
    allocated_amount_minor: int
    outstanding_minor: int
    document_date: date
    due_date: date | None
    days_overdue: int | None
    aging_bucket: str

@dataclass(frozen=True, slots=True)
class LedgerAgingSummary:
    as_of: date
    documents: tuple[AgedDocument, ...]
    totals_by_currency: dict[str, dict[str, int]]

def age_open_documents(documents: Iterable[LedgerDocument], allocations: Iterable[PaymentAllocation], *, as_of: date) -> LedgerAgingSummary:
    """Calculate open AR/AP using explicit allocations; never infer a payment match."""
    docs=list(documents)
    pays=list(allocations)
    by_id={}
    for doc in docs:
        if not doc.document_id.strip(): raise ValueError("document_id is required")
        if doc.document_id in by_id: raise ValueError(f"duplicate document_id: {doc.document_id}")
        if doc.document_type not in {"receivable","payable"}: raise ValueError("unsupported document_type")
        if doc.amount_minor<=0: raise ValueError("document amount must be positive")
        if not doc.currency.strip(): raise ValueError("document currency is required")
        if doc.document_date>as_of: raise ValueError("document_date cannot be after as_of")
        if doc.due_date and doc.due_date<doc.document_date: raise ValueError("due_date cannot be before document_date")
        by_id[doc.document_id]=doc
    allocated=defaultdict(int)
    seen=set()
    for payment in pays:
        if not payment.allocation_id.strip(): raise ValueError("allocation_id is required")
        if payment.allocation_id in seen: raise ValueError(f"duplicate allocation_id: {payment.allocation_id}")
        seen.add(payment.allocation_id)
        doc=by_id.get(payment.document_id)
        if doc is None: raise ValueError(f"allocation references unknown document: {payment.document_id}")
        if payment.currency.strip().upper()!=doc.currency.strip().upper(): raise ValueError("allocation currency must match document currency")
        if payment.amount_minor<=0: raise ValueError("allocation amount must be positive")
        if payment.allocated_on<=as_of:
            allocated[payment.document_id]+=payment.amount_minor
        if allocated[payment.document_id]>doc.amount_minor: raise ValueError(f"allocations exceed document amount: {payment.document_id}")
    rows=[]
    totals=defaultdict(lambda:defaultdict(int))
    for doc in docs:
        paid=allocated[doc.document_id]
        outstanding=doc.amount_minor-paid
        if outstanding==0: continue
        if doc.due_date is None:
            bucket="undated"; overdue=None
        else:
            overdue=max(0,(as_of-doc.due_date).days)
            if overdue==0: bucket="current"
            elif overdue<=30: bucket="1_30"
            elif overdue<=60: bucket="31_60"
            elif overdue<=90: bucket="61_90"
            else: bucket="over_90"
        rows.append(AgedDocument(doc.document_id,doc.document_type,doc.reference,doc.currency.upper(),doc.amount_minor,paid,outstanding,doc.document_date,doc.due_date,overdue,bucket))
        group=totals[doc.currency.upper()]
        group[doc.document_type]+=outstanding
        group[f"{doc.document_type}_{bucket}"]+=outstanding
    return LedgerAgingSummary(as_of,tuple(rows),{code:dict(values) for code,values in totals.items()})
