from datetime import date
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.domain.ledger import LedgerDocument, PaymentAllocation, age_open_documents

client=TestClient(app)

def test_receivable_and_payable_aging_with_partial_allocations():
    docs=[
        LedgerDocument("ar-1","receivable","INV-1","KES",10000,date(2026,11,1),date(2026,11,15)),
        LedgerDocument("ap-1","payable","SUP-1","KES",20000,date(2026,11,10),date(2026,12,20)),
        LedgerDocument("ar-2","receivable","INV-2","USD",5000,date(2026,11,20),None),
    ]
    allocations=[
        PaymentAllocation("alloc-1","ar-1","KES",4000,date(2026,11,20)),
        PaymentAllocation("alloc-2","ap-1","KES",5000,date(2026,12,1)),
    ]
    result=age_open_documents(docs,allocations,as_of=date(2026,12,6))
    by_id={row.document_id:row for row in result.documents}
    assert by_id["ar-1"].outstanding_minor==6000
    assert by_id["ar-1"].aging_bucket=="1_30"
    assert by_id["ap-1"].outstanding_minor==15000
    assert by_id["ap-1"].aging_bucket=="current"
    assert by_id["ar-2"].aging_bucket=="undated"
    assert result.totals_by_currency["KES"]["receivable"]==6000
    assert result.totals_by_currency["KES"]["payable"]==15000
    assert result.totals_by_currency["USD"]["receivable"]==5000

def test_fully_allocated_documents_are_excluded_from_open_aging():
    doc=LedgerDocument("ar-1","receivable","INV-1","KES",1000,date(2026,12,1),date(2026,12,5))
    payment=PaymentAllocation("a1","ar-1","KES",1000,date(2026,12,5))
    result=age_open_documents([doc],[payment],as_of=date(2026,12,6))
    assert result.documents==()
    assert result.totals_by_currency=={}

@pytest.mark.parametrize("allocations",[
    [PaymentAllocation("a1","missing","KES",100,date(2026,12,1))],
    [PaymentAllocation("a1","ar-1","USD",100,date(2026,12,1))],
    [PaymentAllocation("a1","ar-1","KES",1100,date(2026,12,1))],
    [PaymentAllocation("a1","ar-1","KES",600,date(2026,12,1)),PaymentAllocation("a2","ar-1","KES",500,date(2026,12,2))],
])
def test_invalid_allocations_are_rejected(allocations):
    doc=LedgerDocument("ar-1","receivable","INV-1","KES",1000,date(2026,11,1),date(2026,11,10))
    with pytest.raises(ValueError):
        age_open_documents([doc],allocations,as_of=date(2026,12,6))

def test_ledger_aging_api_returns_currency_separated_totals():
    response=client.post("/v1/finance/ledger-aging",json={
        "as_of":"2026-12-06",
        "documents":[{"document_id":"ar-1","document_type":"receivable","reference":"INV-1","currency":"kes","amount_minor":10000,"document_date":"2026-11-01","due_date":"2026-11-15"}],
        "allocations":[{"allocation_id":"a1","document_id":"ar-1","currency":"KES","amount_minor":2500,"allocated_on":"2026-11-20"}]
    })
    assert response.status_code==200
    body=response.json()
    assert body["documents"][0]["outstanding_minor"]==7500
    assert body["documents"][0]["aging_bucket"]=="1_30"
    assert body["totals_by_currency"]["KES"]["receivable"]==7500

def test_ledger_aging_api_rejects_unknown_document_allocation():
    response=client.post("/v1/finance/ledger-aging",json={
        "as_of":"2026-12-06","documents":[],
        "allocations":[{"allocation_id":"a1","document_id":"missing","currency":"KES","amount_minor":100,"allocated_on":"2026-12-01"}]
    })
    assert response.status_code==422


def test_future_payment_does_not_reduce_historical_as_of_balance():
    doc=LedgerDocument("ar-1","receivable","INV-1","KES",1000,date(2026,11,1),date(2026,11,10))
    future=PaymentAllocation("a1","ar-1","KES",700,date(2026,12,10))
    result=age_open_documents([doc],[future],as_of=date(2026,12,6))
    assert result.documents[0].outstanding_minor==1000
