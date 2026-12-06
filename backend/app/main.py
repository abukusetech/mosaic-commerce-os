"""MOSAIC Python calculation API.

These first endpoints are stateless calculation services. They do not read or
write merchant data. Authenticated database-backed workflows are introduced
only after request-scoped Supabase JWT and RLS handling is in place.
"""

from datetime import date
from decimal import Decimal
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from app.domain.finance import FinancialEntry, summarize_finances
from app.domain.inventory import InventoryItem, value_inventory
from app.schemas import FinancialSummaryRequest, InventoryValuationRequest

app = FastAPI(
    title="MOSAIC Business Services",
    version="0.1.0",
    description="Deterministic financial and inventory calculation services.",
)


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str


@app.get("/health", response_model=HealthResponse, tags=["operations"])
def health() -> HealthResponse:
    return HealthResponse(status="ok", service="mosaic-python-api", version="0.1.0")


@app.post("/v1/finance/summary", tags=["finance"])
def finance_summary(request: FinancialSummaryRequest):
    entries = [
        FinancialEntry(
            kind=item.kind,
            amount_minor=item.amount_minor,
            currency=item.currency,
            occurred_on=item.occurred_on,
            payment_status=item.payment_status,
        )
        for item in request.entries
    ]
    try:
        result = summarize_finances(
            entries,
            currency=request.currency,
            start_date=request.start_date,
            end_date=request.end_date,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return result


@app.post("/v1/inventory/valuation", tags=["inventory"])
def inventory_valuation(request: InventoryValuationRequest):
    items = [
        InventoryItem(
            product_id=item.product_id,
            name=item.name,
            quantity=Decimal(item.quantity),
            unit_cost_minor=item.unit_cost_minor,
            reorder_level=Decimal(item.reorder_level),
        )
        for item in request.items
    ]
    try:
        valued = value_inventory(items)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return {
        "items": valued,
        "total_stock_value_minor": sum(row.stock_value_minor for row in valued),
        "reorder_alert_count": sum(row.below_reorder_level for row in valued),
    }
