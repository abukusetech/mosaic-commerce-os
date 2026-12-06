from datetime import date
from decimal import Decimal
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.domain.finance import FinancialEntry,summarize_finances
from app.domain.inventory import InventoryItem,InventoryMovement,reconcile_inventory,value_inventory
from app.schemas import InventoryMovementInput

client=TestClient(app)

def test_finance_separates_sales_receipts_and_cash_flow():
    entries=[FinancialEntry("sale",12500,"KES",date(2026,12,1),"paid"),FinancialEntry("sale",5000,"KES",date(2026,12,2),"credit"),FinancialEntry("payment",2000,"KES",date(2026,12,2)),FinancialEntry("refund",1000,"KES",date(2026,12,2),"paid"),FinancialEntry("refund",500,"KES",date(2026,12,2),"credit"),FinancialEntry("expense",2500,"KES",date(2026,12,2)),FinancialEntry("supplier_payment",1000,"KES",date(2026,12,2)),FinancialEntry("sale",9000,"USD",date(2026,12,2))]
    r=summarize_finances(entries,currency="kes")
    assert (r.gross_sales_minor,r.refunds_minor,r.net_sales_minor)==(17500,1500,16000)
    assert (r.cash_inflows_minor,r.cash_outflows_minor,r.operating_cash_flow_minor)==(14500,4500,10000)
    assert r.receivable_change_estimate_minor==2500 and r.transaction_count==7

def test_finance_inclusive_date_range():
    rows=[FinancialEntry("sale",n,"KES",date(2026,12,d)) for d,n in [(1,100),(2,200),(3,300)]]
    assert summarize_finances(rows,currency="KES",start_date=date(2026,12,2),end_date=date(2026,12,2)).gross_sales_minor==200

def test_finance_rejects_invalid_range_and_status():
    with pytest.raises(ValueError): summarize_finances([],currency="KES",start_date=date(2026,12,3),end_date=date(2026,12,1))
    with pytest.raises(ValueError): summarize_finances([FinancialEntry("sale",1,"KES",date(2026,12,1),"pending")],currency="KES")

def test_inventory_valuation():
    rows=value_inventory([InventoryItem("p1","Rice",Decimal("2.5"),10000,Decimal("3")),InventoryItem("p2","Tea",Decimal("10"),250,Decimal("5"))])
    assert rows[0].stock_value_minor==25000 and rows[0].below_reorder_level
    assert rows[1].stock_value_minor==2500 and not rows[1].below_reorder_level

def test_inventory_rejects_negative_quantity():
    with pytest.raises(ValueError): value_inventory([InventoryItem("p1","Rice",Decimal("-1"),100,Decimal("0"))])

def test_reconciles_stock_by_warehouse_and_transfer():
    opening={("rice","A"):Decimal("10"),("rice","B"):Decimal("2")}
    moves=[InventoryMovement("rice","sale",Decimal("-3"),"A"),InventoryMovement("rice","transfer",Decimal("-2"),"A"),InventoryMovement("rice","transfer",Decimal("2"),"B"),InventoryMovement("rice","purchase",Decimal("5"),"B")]
    rows=reconcile_inventory(opening,moves)
    result={(x.product_id,x.warehouse_id):x.closing_quantity for x in rows}
    assert result[("rice","A")]==Decimal("5") and result[("rice","B")]==Decimal("9")

def test_reconciliation_rejects_bad_direction_or_negative_close():
    with pytest.raises(ValueError): reconcile_inventory({},[InventoryMovement("rice","sale",Decimal("2"))])
    with pytest.raises(ValueError): reconcile_inventory({("rice",None):Decimal("1")},[InventoryMovement("rice","sale",Decimal("-2"))])

def test_reconciliation_can_report_negative_position_explicitly():
    rows=reconcile_inventory({("rice",None):Decimal("1")},[InventoryMovement("rice","sale",Decimal("-2"))],allow_negative=True)
    assert rows[0].closing_quantity==Decimal("-1")

def test_inventory_reconciliation_api():
    response=client.post("/v1/inventory/reconcile",json={"opening_balances":[{"product_id":"p1","quantity":"10","warehouse_id":"w1"}],"movements":[{"product_id":"p1","movement_type":"sale","quantity_delta":"-2","warehouse_id":"w1"}]})
    assert response.status_code==200 and response.json()["positions"][0]["closing_quantity"]==8


def test_inventory_movement_schema_rejects_zero_quantity():
    with pytest.raises(ValueError):
        InventoryMovementInput(product_id="p1",movement_type="adjustment",quantity_delta=Decimal("0"))


def test_finance_reconciles_pos_subtotal_discount_tax_and_total():
    sale=FinancialEntry(
        "sale", 10700, "KES", date(2026,12,6), "paid",
        subtotal_minor=10000, discount_minor=1000, tax_minor=1700,
    )
    result=summarize_finances([sale],currency="KES")
    assert result.gross_sales_minor==10700
    assert result.sales_subtotal_minor==10000
    assert result.sales_discount_minor==1000
    assert result.sales_tax_minor==1700
    assert result.sales_after_discount_before_tax_minor==9000

def test_finance_rejects_inconsistent_sale_components():
    sale=FinancialEntry(
        "sale", 10700, "KES", date(2026,12,6), "paid",
        subtotal_minor=10000, discount_minor=500, tax_minor=1700,
    )
    with pytest.raises(ValueError):
        summarize_finances([sale],currency="KES")

def test_finance_api_accepts_pos_tax_and_discount_fields():
    response=client.post("/v1/finance/summary",json={
        "currency":"KES",
        "entries":[{
            "kind":"sale","amount_minor":10700,"currency":"KES",
            "occurred_on":"2026-12-06","payment_status":"paid",
            "subtotal_minor":10000,"discount_minor":1000,"tax_minor":1700
        }]
    })
    assert response.status_code==200
    data=response.json()
    assert data["sales_subtotal_minor"]==10000
    assert data["sales_discount_minor"]==1000
    assert data["sales_tax_minor"]==1700
    assert data["sales_after_discount_before_tax_minor"]==9000
