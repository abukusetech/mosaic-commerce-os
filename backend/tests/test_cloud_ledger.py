from datetime import date
from uuid import UUID
import httpx
import pytest
from fastapi import HTTPException
from app.cloud import cloud_ledger_aging
from app.security import AuthenticatedUser

BUSINESS="11111111-1111-4111-8111-111111111111"
BRANCH="22222222-2222-4222-8222-222222222222"

def user():
    return AuthenticatedUser(user_id="33333333-3333-4333-8333-333333333333",
        role="authenticated",claims={"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"},
        access_token="verified-user-jwt")

def test_cloud_ledger_aging_uses_explicit_customer_and_supplier_allocations():
    def handler(request):
        path=request.url.path
        if path.endswith("/business_memberships"):
            return httpx.Response(200,json=[{"business_id":BUSINESS,"role":"manager","permissions":{},"status":"active"}])
        if path.endswith("/commerce_entries"):
            if request.url.params["kind"]=="eq.sale":
                assert request.url.params["payment_status"]=="eq.credit"
                return httpx.Response(200,json=[
                    {"id":"sale-1","description":"Credit sale","amount_minor":10000,"currency":"KES",
                     "created_at":"2026-11-01T09:00:00Z","due_date":"2026-11-20","receipt_reference":"MOS-001","branch_id":BRANCH,"payment_status":"credit"}
                ])
            assert request.url.params["kind"]=="eq.refund"
            return httpx.Response(200,json=[
                {"id":"refund-1","related_entry_id":"sale-1","amount_minor":1000,
                 "created_at":"2026-11-25T09:00:00Z","branch_id":BRANCH}
            ])
        if path.endswith("/business_operational_records"):
            assert request.url.params["record_type"]=="eq.supplier_invoice"
            return httpx.Response(200,json=[
                {"id":"invoice-1","branch_id":BRANCH,"created_at":"2026-11-05T09:00:00Z",
                 "payload":{"invoiceNumber":"SUP-001","amountMinor":20000,"currency":"KES","invoiceDate":"2026-11-05","dueDate":"2026-11-20","status":"unpaid"}},
                {"id":"invoice-2","branch_id":BRANCH,"created_at":"2026-11-06T09:00:00Z",
                 "payload":{"invoiceNumber":"SUP-002","amountMinor":5000,"currency":"KES","invoiceDate":"2026-11-06","status":"part_paid"}},
                {"id":"invoice-3","branch_id":BRANCH,"created_at":"2026-11-06T09:00:00Z",
                 "payload":{"invoiceNumber":"SUP-003","amountMinor":3000,"currency":"KES","invoiceDate":"2026-11-06","status":"paid"}},
                {"id":"invoice-4","branch_id":BRANCH,"created_at":"2026-11-06T09:00:00Z",
                 "payload":{"invoiceNumber":"SUP-004","amountMinor":7000,"currency":"KES","invoiceDate":"2026-11-06","status":"disputed"}},
                {"id":"invoice-5","branch_id":BRANCH,"created_at":"2026-11-06T09:00:00Z",
                 "payload":{"invoiceNumber":"SUP-005","amountMinor":9000,"currency":"KES","invoiceDate":"2026-11-06","status":"part_paid"}},
            ])
        if path.endswith("/financial_payment_allocations"):
            return httpx.Response(200,json=[
                {"id":"allocation-ar","document_type":"receivable","receivable_entry_id":"sale-1","supplier_invoice_id":None,
                 "currency":"KES","amount_minor":4000,"allocated_at":"2026-11-20T10:00:00Z","branch_id":BRANCH},
                {"id":"allocation-ap","document_type":"payable","receivable_entry_id":None,"supplier_invoice_id":"invoice-1",
                 "currency":"KES","amount_minor":5000,"allocated_at":"2026-12-01T10:00:00Z","branch_id":BRANCH},
                {"id":"allocation-ap-part","document_type":"payable","receivable_entry_id":None,"supplier_invoice_id":"invoice-5",
                 "currency":"KES","amount_minor":2000,"allocated_at":"2026-12-02T10:00:00Z","branch_id":BRANCH},
            ])
        pytest.fail("unexpected PostgREST table")
    result=cloud_ledger_aging(user=user(),business_id=UUID(BUSINESS),as_of=date(2026,12,6),branch_id=None,
        supabase_url="https://project.supabase.co",publishable_key="publishable-key",
        transport=httpx.MockTransport(handler))
    summary=result["summary"]
    rows={row.document_id:row for row in summary.documents}
    assert rows["sale-1"].original_amount_minor==9000
    assert rows["sale-1"].outstanding_minor==5000
    assert rows["sale-1"].aging_bucket=="1_30"
    assert rows["invoice-1"].outstanding_minor==15000
    assert rows["invoice-5"].outstanding_minor==7000
    assert "invoice-2" not in rows and "invoice-3" not in rows and "invoice-4" not in rows
    assert result["warnings"]=={
        "legacy_part_paid_supplier_invoices_without_amount_paid":1,
        "disputed_supplier_invoices_excluded":1,
    }
    assert summary.totals_by_currency["KES"]["receivable"]==5000
    assert summary.totals_by_currency["KES"]["payable"]==22000

def test_cloud_ledger_aging_requires_finance_permission():
    def handler(request):
        return httpx.Response(200,json=[{"business_id":BUSINESS,"role":"cashier","permissions":{},"status":"active"}])
    with pytest.raises(HTTPException) as error:
        cloud_ledger_aging(user=user(),business_id=UUID(BUSINESS),as_of=date(2026,12,6),branch_id=None,
            supabase_url="https://project.supabase.co",publishable_key="publishable-key",
            transport=httpx.MockTransport(handler))
    assert error.value.status_code==403

def test_cloud_ledger_aging_rejects_overallocated_cloud_records():
    def handler(request):
        path=request.url.path
        if path.endswith("/business_memberships"):
            return httpx.Response(200,json=[{"business_id":BUSINESS,"role":"manager","permissions":{},"status":"active"}])
        if path.endswith("/commerce_entries"):
            if request.url.params["kind"]=="eq.sale":
                return httpx.Response(200,json=[{"id":"sale-1","description":"Credit sale","amount_minor":1000,
                    "currency":"KES","created_at":"2026-11-01T09:00:00Z","receipt_reference":"MOS-001",
                    "branch_id":BRANCH,"payment_status":"credit"}])
            return httpx.Response(200,json=[])
        if path.endswith("/business_operational_records"):
            return httpx.Response(200,json=[])
        if path.endswith("/financial_payment_allocations"):
            return httpx.Response(200,json=[{"id":"allocation-ar","document_type":"receivable","receivable_entry_id":"sale-1",
                "supplier_invoice_id":None,"currency":"KES","amount_minor":1100,
                "allocated_at":"2026-11-20T10:00:00Z","branch_id":BRANCH}])
        pytest.fail("unexpected PostgREST table")
    with pytest.raises(HTTPException) as error:
        cloud_ledger_aging(user=user(),business_id=UUID(BUSINESS),as_of=date(2026,12,6),branch_id=None,
            supabase_url="https://project.supabase.co",publishable_key="publishable-key",
            transport=httpx.MockTransport(handler))
    assert error.value.status_code==502


def test_cloud_ledger_reports_credit_created_by_refund_after_full_receipt():
    def handler(request):
        path=request.url.path
        if path.endswith("/business_memberships"):
            return httpx.Response(200,json=[{"business_id":BUSINESS,"role":"manager","permissions":{},"status":"active"}])
        if path.endswith("/commerce_entries"):
            if request.url.params["kind"]=="eq.sale":
                return httpx.Response(200,json=[{"id":"sale-1","description":"Credit sale","amount_minor":10000,
                    "currency":"KES","created_at":"2026-11-01T09:00:00Z","receipt_reference":"MOS-001",
                    "branch_id":BRANCH,"payment_status":"credit"}])
            return httpx.Response(200,json=[{"id":"refund-1","related_entry_id":"sale-1","amount_minor":2000,
                "created_at":"2026-11-25T09:00:00Z","branch_id":BRANCH}])
        if path.endswith("/business_operational_records"):
            return httpx.Response(200,json=[])
        if path.endswith("/financial_payment_allocations"):
            return httpx.Response(200,json=[{"id":"allocation-ar","document_type":"receivable","receivable_entry_id":"sale-1",
                "supplier_invoice_id":None,"currency":"KES","amount_minor":10000,
                "allocated_at":"2026-11-20T10:00:00Z","branch_id":BRANCH}])
        pytest.fail("unexpected PostgREST table")
    result=cloud_ledger_aging(user=user(),business_id=UUID(BUSINESS),as_of=date(2026,12,6),branch_id=None,
        supabase_url="https://project.supabase.co",publishable_key="publishable-key",
        transport=httpx.MockTransport(handler))
    assert result["summary"].documents==()
    assert result["customer_credit_balances_by_currency"]["KES"]==2000
