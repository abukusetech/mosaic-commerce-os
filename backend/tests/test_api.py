from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"

def test_finance_endpoint_returns_cash_aware_summary():
    response = client.post("/v1/finance/summary", json={
        "currency": "kes",
        "entries": [
            {"kind":"sale","amount_minor":10000,"currency":"KES","occurred_on":"2026-12-01","payment_status":"paid"},
            {"kind":"sale","amount_minor":5000,"currency":"KES","occurred_on":"2026-12-01","payment_status":"credit"},
            {"kind":"payment","amount_minor":1000,"currency":"KES","occurred_on":"2026-12-02"},
            {"kind":"expense","amount_minor":2000,"currency":"KES","occurred_on":"2026-12-02"}
        ]
    })
    assert response.status_code == 200
    body = response.json()
    assert body["net_sales_minor"] == 15000
    assert body["cash_inflows_minor"] == 11000
    assert body["cash_outflows_minor"] == 2000
    assert body["operating_cash_flow_minor"] == 9000
    assert body["receivable_change_estimate_minor"] == 4000

def test_finance_endpoint_rejects_unknown_entry_kind():
    response = client.post("/v1/finance/summary", json={
        "currency":"KES",
        "entries":[{"kind":"unknown","amount_minor":1,"currency":"KES","occurred_on":"2026-12-01"}]
    })
    assert response.status_code == 422

def test_inventory_endpoint_returns_valuation():
    response = client.post("/v1/inventory/valuation", json={"items":[{
        "product_id":"p1","name":"Rice","quantity":"2.5","unit_cost_minor":10000,"reorder_level":"3"
    }]})
    assert response.status_code == 200
    assert response.json()["total_stock_value_minor"] == 25000
    assert response.json()["reorder_alert_count"] == 1


def test_cors_allows_local_mosaic_frontend_origin():
    response=client.options("/v1/finance/summary",headers={
        "Origin":"http://localhost:5173",
        "Access-Control-Request-Method":"POST",
        "Access-Control-Request-Headers":"authorization,content-type",
    })
    assert response.status_code==200
    assert response.headers["access-control-allow-origin"]=="http://localhost:5173"

def test_cors_does_not_allow_unconfigured_origins():
    response=client.options("/v1/finance/summary",headers={
        "Origin":"https://untrusted.example",
        "Access-Control-Request-Method":"POST",
    })
    assert "access-control-allow-origin" not in response.headers
