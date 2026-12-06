from datetime import date
from uuid import UUID
import httpx
import pytest
from fastapi import HTTPException
from app.cloud import SupabaseUserRestClient, cloud_finance_summary
from app.security import AuthenticatedUser
from fastapi.testclient import TestClient
from app.main import app

BUSINESS="11111111-1111-4111-8111-111111111111"
BRANCH="22222222-2222-4222-8222-222222222222"

def user():
    return AuthenticatedUser(user_id="33333333-3333-4333-8333-333333333333",
        role="authenticated",claims={"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"},
        access_token="verified-user-jwt")

def test_cloud_finance_reads_with_user_jwt_and_membership_permissions():
    calls=[]
    def handler(request):
        calls.append(request)
        assert request.headers["authorization"]=="Bearer verified-user-jwt"
        assert request.headers["apikey"]=="publishable-key"
        if request.url.path.endswith("/business_memberships"):
            return httpx.Response(200,json=[{"business_id":BUSINESS,"role":"manager","permissions":{},"status":"active"}])
        assert request.url.path.endswith("/commerce_entries")
        assert request.url.params["business_id"]==f"eq.{BUSINESS}"
        assert request.url.params["currency"]=="eq.KES"
        assert "created_at.gte.2026-12-01" in request.url.params["and"]
        assert "created_at.lt.2026-12-07" in request.url.params["and"]
        return httpx.Response(200,json=[
            {"id":"s1","kind":"sale","amount_minor":10700,"currency":"KES","created_at":"2026-12-06T10:00:00Z","payment_status":"paid","subtotal_minor":10000,"discount_minor":1000,"tax_minor":1700,"branch_id":BRANCH},
            {"id":"e1","kind":"expense","amount_minor":1200,"currency":"KES","created_at":"2026-12-06T11:00:00Z","payment_status":None,"subtotal_minor":None,"discount_minor":0,"tax_minor":0,"branch_id":BRANCH},
        ])
    result=cloud_finance_summary(user=user(),business_id=UUID(BUSINESS),currency="kes",
        start_date=date(2026,12,1),end_date=date(2026,12,6),branch_id=None,
        supabase_url="https://project.supabase.co",publishable_key="publishable-key",
        transport=httpx.MockTransport(handler))
    assert result["source"]=="synced_cloud_records_only"
    assert result["record_count"]==2
    assert result["summary"].gross_sales_minor==10700
    assert result["summary"].sales_tax_minor==1700
    assert result["summary"].expenses_minor==1200
    assert len(calls)==2

def test_cloud_finance_rejects_non_member_before_reading_entries():
    calls=[]
    def handler(request):
        calls.append(request)
        return httpx.Response(200,json=[])
    with pytest.raises(HTTPException) as error:
        cloud_finance_summary(user=user(),business_id=UUID(BUSINESS),currency="KES",
            start_date=None,end_date=None,branch_id=None,supabase_url="https://project.supabase.co",
            publishable_key="publishable-key",transport=httpx.MockTransport(handler))
    assert error.value.status_code==403
    assert len(calls)==1

def test_cloud_finance_enforces_finance_permission_overrides():
    def handler(request):
        if request.url.path.endswith("/business_memberships"):
            return httpx.Response(200,json=[{"business_id":BUSINESS,"role":"manager","permissions":{"finance.read":False},"status":"active"}])
        pytest.fail("commerce records must not be queried after permission denial")
    with pytest.raises(HTTPException) as error:
        cloud_finance_summary(user=user(),business_id=UUID(BUSINESS),currency="KES",
            start_date=None,end_date=None,branch_id=None,supabase_url="https://project.supabase.co",
            publishable_key="publishable-key",transport=httpx.MockTransport(handler))
    assert error.value.status_code==403

def test_cloud_finance_rejects_suspended_membership():
    def handler(request):
        return httpx.Response(200,json=[{"business_id":BUSINESS,"role":"owner","permissions":{},"status":"suspended"}])
    with pytest.raises(HTTPException) as error:
        cloud_finance_summary(user=user(),business_id=UUID(BUSINESS),currency="KES",
            start_date=None,end_date=None,branch_id=None,supabase_url="https://project.supabase.co",
            publishable_key="publishable-key",transport=httpx.MockTransport(handler))
    assert error.value.status_code==403

def test_postgrest_client_paginates_using_range_headers():
    ranges=[]
    def handler(request):
        ranges.append(request.headers["range"])
        if request.headers["range"]=="0-1":
            return httpx.Response(200,json=[{"id":"1"},{"id":"2"}])
        return httpx.Response(200,json=[{"id":"3"}])
    client=SupabaseUserRestClient("https://project.supabase.co","publishable-key","jwt",
        transport=httpx.MockTransport(handler))
    try:
        rows=client.select_rows("commerce_entries",{"select":"id"},page_size=2)
    finally:
        client.close()
    assert [row["id"] for row in rows]==["1","2","3"]
    assert ranges==["0-1","2-3"]


def test_cloud_finance_route_fails_closed_without_supabase_server_config(monkeypatch):
    monkeypatch.delenv("SUPABASE_URL",raising=False)
    monkeypatch.delenv("SUPABASE_PUBLISHABLE_KEY",raising=False)
    response=TestClient(app).post("/v1/cloud/finance/summary",json={
        "business_id":BUSINESS,"currency":"KES","start_date":"2026-12-01","end_date":"2026-12-06"
    })
    assert response.status_code==503
