from datetime import date
from decimal import Decimal
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.domain.replenishment import ReplenishmentItem, StockIssue, plan_replenishment

client=TestClient(app)

def test_replenishment_plan_accounts_for_lead_time_safety_stock_and_incoming():
    items=[ReplenishmentItem("rice",Decimal("20"),Decimal("5"),Decimal("5"))]
    issues=[StockIssue("rice",Decimal("10"),date(2026,12,1)),StockIssue("rice",Decimal("20"),date(2026,12,3))]
    result=plan_replenishment(items,issues,as_of=date(2026,12,6),lookback_days=10,lead_time_days=5,review_period_days=2,safety_stock_days=3)
    row=result[0]
    assert row.units_sold==Decimal("30")
    assert row.average_daily_demand==Decimal("3")
    assert row.target_stock==Decimal("30")
    assert row.suggested_order_quantity==Decimal("5")

def test_replenishment_ignores_out_of_window_issues_and_rounds_order_multiple():
    items=[ReplenishmentItem("tea",Decimal("0"),Decimal("0"),Decimal("4"))]
    issues=[StockIssue("tea",Decimal("100"),date(2026,11,1)),StockIssue("tea",Decimal("3"),date(2026,12,6))]
    row=plan_replenishment(items,issues,as_of=date(2026,12,6),lookback_days=7,lead_time_days=7)[0]
    assert row.units_sold==Decimal("3")
    assert row.suggested_order_quantity==Decimal("4")

def test_replenishment_rejects_invalid_product_references_and_parameters():
    with pytest.raises(ValueError):
        plan_replenishment([ReplenishmentItem("p1",Decimal("1"),Decimal("0"))],[StockIssue("missing",Decimal("1"),date(2026,12,1))],as_of=date(2026,12,6),lookback_days=7,lead_time_days=2)
    with pytest.raises(ValueError):
        plan_replenishment([],[],as_of=date(2026,12,6),lookback_days=0,lead_time_days=2)

def test_replenishment_api_returns_suggested_order_quantity():
    response=client.post("/v1/inventory/replenishment-plan",json={
        "as_of":"2026-12-06","lookback_days":7,"lead_time_days":7,
        "review_period_days":0,"safety_stock_days":0,
        "items":[{"product_id":"p1","stock_on_hand":"2","incoming_quantity":"0","order_multiple":"1"}],
        "issues":[{"product_id":"p1","quantity_issued":"14","occurred_on":"2026-12-01"}]
    })
    assert response.status_code==200
    assert response.json()["plans"][0]["suggested_order_quantity"]==12
