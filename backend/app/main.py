"""MOSAIC Python API with deterministic calculations and read-only cloud analytics."""
from decimal import Decimal
import os
from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from app.security import AuthenticatedUser, require_authenticated_user
from app.cloud import cloud_finance_summary, cloud_inventory_valuation, cloud_replenishment_plan, cloud_ledger_aging
from app.domain.finance import FinancialEntry, summarize_finances
from app.domain.inventory import InventoryItem, InventoryMovement, reconcile_inventory, value_inventory
from app.domain.ledger import LedgerDocument, PaymentAllocation, age_open_documents
from app.domain.cashbook import CashAccount, CashMovement, calculate_account_balances
from app.domain.replenishment import ReplenishmentItem, StockIssue, plan_replenishment
from app.schemas import FinancialSummaryRequest, InventoryValuationRequest, InventoryReconciliationRequest, LedgerAgingRequest, CashbookRequest, ReplenishmentRequest, CloudFinanceSummaryRequest, CloudInventoryValuationRequest, CloudReplenishmentRequest, CloudLedgerAgingRequest

app=FastAPI(title="MOSAIC Business Services",version="0.5.0",description="Secure financial and inventory calculations with read-only cloud analytics.")
allowed_origins=[origin.strip() for origin in os.getenv("MOSAIC_ALLOWED_ORIGINS","http://localhost:5173,http://127.0.0.1:5173").split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET","POST","OPTIONS"],
    allow_headers=["Authorization","Content-Type"],
)
class HealthResponse(BaseModel):
    status:str
    service:str
    version:str

@app.get("/health",response_model=HealthResponse,tags=["operations"])
def health()->HealthResponse:
    return HealthResponse(status="ok",service="mosaic-python-api",version="0.5.0")

@app.post("/v1/finance/summary",tags=["finance"])
def finance_summary(request:FinancialSummaryRequest, user:AuthenticatedUser=Depends(require_authenticated_user)):
    entries=[FinancialEntry(kind=x.kind,amount_minor=x.amount_minor,currency=x.currency,occurred_on=x.occurred_on,payment_status=x.payment_status,subtotal_minor=x.subtotal_minor,discount_minor=x.discount_minor,tax_minor=x.tax_minor) for x in request.entries]
    try: return summarize_finances(entries,currency=request.currency,start_date=request.start_date,end_date=request.end_date)
    except ValueError as exc: raise HTTPException(status_code=422,detail=str(exc)) from exc

@app.post("/v1/inventory/valuation",tags=["inventory"])
def inventory_valuation(request:InventoryValuationRequest, user:AuthenticatedUser=Depends(require_authenticated_user)):
    items=[InventoryItem(product_id=x.product_id,name=x.name,quantity=Decimal(x.quantity),unit_cost_minor=x.unit_cost_minor,reorder_level=Decimal(x.reorder_level)) for x in request.items]
    try: valued=value_inventory(items)
    except ValueError as exc: raise HTTPException(status_code=422,detail=str(exc)) from exc
    return {"items":valued,"total_stock_value_minor":sum(x.stock_value_minor for x in valued),"reorder_alert_count":sum(x.below_reorder_level for x in valued)}

@app.post("/v1/inventory/reconcile",tags=["inventory"])
def inventory_reconciliation(request:InventoryReconciliationRequest, user:AuthenticatedUser=Depends(require_authenticated_user)):
    opening={(x.product_id,x.warehouse_id):Decimal(x.quantity) for x in request.opening_balances}
    movements=[InventoryMovement(product_id=x.product_id,movement_type=x.movement_type,quantity_delta=Decimal(x.quantity_delta),warehouse_id=x.warehouse_id) for x in request.movements]
    try: positions=reconcile_inventory(opening,movements,allow_negative=request.allow_negative)
    except ValueError as exc: raise HTTPException(status_code=422,detail=str(exc)) from exc
    return {"positions":positions,"product_position_count":len(positions),"negative_position_count":sum(x.closing_quantity<0 for x in positions)}


@app.post("/v1/finance/ledger-aging",tags=["finance"])
def ledger_aging(request:LedgerAgingRequest, user:AuthenticatedUser=Depends(require_authenticated_user)):
    documents=[LedgerDocument(document_id=x.document_id,document_type=x.document_type,reference=x.reference,currency=x.currency,amount_minor=x.amount_minor,document_date=x.document_date,due_date=x.due_date) for x in request.documents]
    allocations=[PaymentAllocation(allocation_id=x.allocation_id,document_id=x.document_id,currency=x.currency,amount_minor=x.amount_minor,allocated_on=x.allocated_on) for x in request.allocations]
    try:
        return age_open_documents(documents,allocations,as_of=request.as_of)
    except ValueError as exc:
        raise HTTPException(status_code=422,detail=str(exc)) from exc


@app.post("/v1/finance/cashbook",tags=["finance"])
def cashbook(request:CashbookRequest, user:AuthenticatedUser=Depends(require_authenticated_user)):
    accounts=[CashAccount(account_id=x.account_id,name=x.name,currency=x.currency,opening_minor=x.opening_minor,statement_balance_minor=x.statement_balance_minor,opened_on=x.opened_on,statement_date=x.statement_date) for x in request.accounts]
    movements=[CashMovement(entry_id=x.entry_id,account_id=x.account_id,kind=x.kind,amount_minor=x.amount_minor,currency=x.currency,occurred_on=x.occurred_on,payment_status=x.payment_status) for x in request.movements]
    try:
        return calculate_account_balances(accounts,movements,as_of=request.as_of)
    except ValueError as exc:
        raise HTTPException(status_code=422,detail=str(exc)) from exc


@app.post("/v1/inventory/replenishment-plan",tags=["inventory"])
def replenishment_plan(request:ReplenishmentRequest, user:AuthenticatedUser=Depends(require_authenticated_user)):
    items=[ReplenishmentItem(product_id=x.product_id,stock_on_hand=Decimal(x.stock_on_hand),incoming_quantity=Decimal(x.incoming_quantity),order_multiple=Decimal(x.order_multiple)) for x in request.items]
    issues=[StockIssue(product_id=x.product_id,quantity_issued=Decimal(x.quantity_issued),occurred_on=x.occurred_on) for x in request.issues]
    try:
        return {"plans":plan_replenishment(items,issues,as_of=request.as_of,lookback_days=request.lookback_days,lead_time_days=request.lead_time_days,review_period_days=request.review_period_days,safety_stock_days=request.safety_stock_days)}
    except ValueError as exc:
        raise HTTPException(status_code=422,detail=str(exc)) from exc


@app.post("/v1/cloud/finance/summary",tags=["cloud","finance"])
def synced_cloud_finance_summary(request:CloudFinanceSummaryRequest,user:AuthenticatedUser=Depends(require_authenticated_user)):
    supabase_url=os.getenv("SUPABASE_URL","").strip()
    publishable_key=os.getenv("SUPABASE_PUBLISHABLE_KEY","").strip()
    if not supabase_url or not publishable_key:
        raise HTTPException(status_code=503,detail="Supabase read access is not configured on the API")
    return cloud_finance_summary(
        user=user,business_id=request.business_id,currency=request.currency,
        start_date=request.start_date,end_date=request.end_date,branch_id=request.branch_id,
        supabase_url=supabase_url,publishable_key=publishable_key,
    )


@app.post("/v1/cloud/inventory/valuation",tags=["cloud","inventory"])
def synced_cloud_inventory_valuation(request:CloudInventoryValuationRequest,user:AuthenticatedUser=Depends(require_authenticated_user)):
    supabase_url=os.getenv("SUPABASE_URL","").strip()
    publishable_key=os.getenv("SUPABASE_PUBLISHABLE_KEY","").strip()
    if not supabase_url or not publishable_key:
        raise HTTPException(status_code=503,detail="Supabase read access is not configured on the API")
    return cloud_inventory_valuation(
        user=user,business_id=request.business_id,branch_id=request.branch_id,currency=request.currency,
        supabase_url=supabase_url,publishable_key=publishable_key,
    )

@app.post("/v1/cloud/inventory/replenishment-plan",tags=["cloud","inventory"])
def synced_cloud_replenishment_plan(request:CloudReplenishmentRequest,user:AuthenticatedUser=Depends(require_authenticated_user)):
    supabase_url=os.getenv("SUPABASE_URL","").strip()
    publishable_key=os.getenv("SUPABASE_PUBLISHABLE_KEY","").strip()
    if not supabase_url or not publishable_key:
        raise HTTPException(status_code=503,detail="Supabase read access is not configured on the API")
    return cloud_replenishment_plan(
        user=user,business_id=request.business_id,branch_id=request.branch_id,as_of=request.as_of,
        lookback_days=request.lookback_days,lead_time_days=request.lead_time_days,
        review_period_days=request.review_period_days,safety_stock_days=request.safety_stock_days,
        supabase_url=supabase_url,publishable_key=publishable_key,
    )


@app.post("/v1/cloud/finance/ledger-aging",tags=["cloud","finance"])
def synced_cloud_ledger_aging(request:CloudLedgerAgingRequest,user:AuthenticatedUser=Depends(require_authenticated_user)):
    supabase_url=os.getenv("SUPABASE_URL","").strip()
    publishable_key=os.getenv("SUPABASE_PUBLISHABLE_KEY","").strip()
    if not supabase_url or not publishable_key:
        raise HTTPException(status_code=503,detail="Supabase read access is not configured on the API")
    return cloud_ledger_aging(
        user=user,business_id=request.business_id,as_of=request.as_of,branch_id=request.branch_id,
        supabase_url=supabase_url,publishable_key=publishable_key,
    )
