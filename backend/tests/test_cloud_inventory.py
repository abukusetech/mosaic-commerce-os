from datetime import date
from uuid import UUID
import httpx
import pytest
from fastapi import HTTPException
from app.cloud import cloud_inventory_valuation, cloud_replenishment_plan
from app.security import AuthenticatedUser

BUSINESS="11111111-1111-4111-8111-111111111111"
BRANCH="22222222-2222-4222-8222-222222222222"

def user():
    return AuthenticatedUser(user_id="33333333-3333-4333-8333-333333333333",
        role="authenticated",claims={"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"},
        access_token="verified-user-jwt")

def test_cloud_inventory_valuation_groups_values_by_currency():
    def handler(request):
        if request.url.path.endswith("/business_memberships"):
            return httpx.Response(200,json=[{"business_id":BUSINESS,"role":"stock_controller","permissions":{},"status":"active"}])
        assert request.url.path.endswith("/products")
        return httpx.Response(200,json=[
            {"id":"p1","name":"Rice","quantity":"2.5","cost_minor":10000,"reorder_level":"3","currency":"KES","branch_id":BRANCH},
            {"id":"p2","name":"Tea","quantity":"4","cost_minor":500,"reorder_level":"2","currency":"KES","branch_id":BRANCH},
            {"id":"p3","name":"Coffee","quantity":"2","cost_minor":300,"reorder_level":"1","currency":"USD","branch_id":BRANCH},
        ])
    result=cloud_inventory_valuation(user=user(),business_id=UUID(BUSINESS),branch_id=None,currency=None,
        supabase_url="https://project.supabase.co",publishable_key="publishable-key",
        transport=httpx.MockTransport(handler))
    assert result["product_count"]==3
    assert result["valuations_by_currency"]["KES"]["total_stock_value_minor"]==27000
    assert result["valuations_by_currency"]["USD"]["total_stock_value_minor"]==600

def test_cloud_inventory_valuation_requires_inventory_permission():
    def handler(request):
        return httpx.Response(200,json=[{"business_id":BUSINESS,"role":"cashier","permissions":{},"status":"active"}])
    with pytest.raises(HTTPException) as error:
        cloud_inventory_valuation(user=user(),business_id=UUID(BUSINESS),branch_id=None,currency=None,
            supabase_url="https://project.supabase.co",publishable_key="publishable-key",
            transport=httpx.MockTransport(handler))
    assert error.value.status_code==403

def test_cloud_replenishment_uses_sales_issues_and_open_order_quantities():
    def handler(request):
        path=request.url.path
        if path.endswith("/business_memberships"):
            return httpx.Response(200,json=[{"business_id":BUSINESS,"role":"manager","permissions":{},"status":"active"}])
        if path.endswith("/products"):
            return httpx.Response(200,json=[
                {"id":"p1","name":"Rice","quantity":"2","reorder_level":"3","currency":"KES","branch_id":BRANCH}
            ])
        if path.endswith("/inventory_movements"):
            assert request.url.params["movement_type"]=="eq.sale"
            assert "occurred_at.gte.2026-11-30" in request.url.params["and"]
            assert "occurred_at.lt.2026-12-07" in request.url.params["and"]
            return httpx.Response(200,json=[
                {"product_id":"p1","quantity_delta":"-14","occurred_at":"2026-12-06T10:00:00Z","branch_id":BRANCH}
            ])
        if path.endswith("/purchase_orders"):
            return httpx.Response(200,json=[
                {"id":"po1","status":"ordered","branch_id":BRANCH,
                 "items":[{"productId":"p1","quantity":5,"receivedQuantity":2}]}
            ])
        pytest.fail("unexpected PostgREST table")
    result=cloud_replenishment_plan(user=user(),business_id=UUID(BUSINESS),as_of=date(2026,12,6),
        lookback_days=7,lead_time_days=7,review_period_days=0,safety_stock_days=0,branch_id=None,
        supabase_url="https://project.supabase.co",publishable_key="publishable-key",
        transport=httpx.MockTransport(handler))
    plan=result["plans"][0]["plan"]
    assert plan.suggested_order_quantity==9
    assert plan.incoming_quantity==3
    assert result["assumptions"]["demand_basis"]=="negative sale inventory movements"

def test_cloud_replenishment_requires_procurement_read_permission():
    def handler(request):
        if request.url.path.endswith("/business_memberships"):
            return httpx.Response(200,json=[{"business_id":BUSINESS,"role":"stock_controller","permissions":{},"status":"active"}])
        pytest.fail("product or order data must not be queried without both permissions")
    with pytest.raises(HTTPException) as error:
        cloud_replenishment_plan(user=user(),business_id=UUID(BUSINESS),as_of=date(2026,12,6),
            lookback_days=7,lead_time_days=7,review_period_days=0,safety_stock_days=0,branch_id=None,
            supabase_url="https://project.supabase.co",publishable_key="publishable-key",
            transport=httpx.MockTransport(handler))
    assert error.value.status_code==403
