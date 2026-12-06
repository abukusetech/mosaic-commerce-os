from datetime import date
from decimal import Decimal
import pytest
from app.adapters.local_records import (
    local_entry_to_financial_entry,
    local_entry_to_cash_movement,
    local_account_to_cash_account,
    local_inventory_movement_to_domain,
)

def test_local_entry_adapter_maps_pos_amounts_and_iso_timestamp():
    row={
        "id":"sale-1","kind":"sale","amountMinor":10700,"currency":"kes",
        "createdAt":"2026-12-06T10:30:00.000Z","paymentStatus":"paid",
        "subtotalMinor":10000,"discountMinor":1000,"taxMinor":1700,
        "accountId":"cash-1"
    }
    result=local_entry_to_financial_entry(row)
    assert result.occurred_on==date(2026,12,6)
    assert result.amount_minor==10700
    assert result.subtotal_minor==10000
    assert result.discount_minor==1000
    assert result.tax_minor==1700

def test_local_entry_adapter_preserves_explicit_account_assignment_only():
    row={"id":"e1","kind":"expense","amountMinor":500,"currency":"KES","createdAt":"2026-12-06T10:00:00Z","paymentMethod":"Bank transfer"}
    movement=local_entry_to_cash_movement(row)
    assert movement.account_id is None
    assert movement.kind=="expense"

def test_local_account_adapter_uses_created_at_as_opening_date():
    account=local_account_to_cash_account({
        "id":"cash-1","name":"Main till","currency":"KES","openingMinor":10000,
        "createdAt":"2026-12-01T09:00:00Z"
    })
    assert account.opened_on==date(2026,12,1)
    assert account.opening_minor==10000

def test_local_inventory_movement_adapter_preserves_signed_quantity():
    result=local_inventory_movement_to_domain({
        "productId":"p1","type":"sale","quantityDelta":-2.5,"warehouseId":"w1"
    })
    assert result.quantity_delta==Decimal("-2.5")
    assert result.warehouse_id=="w1"

@pytest.mark.parametrize("row",[
    {"kind":"sale","amountMinor":1,"currency":"KES","createdAt":"not-a-date"},
    {"kind":"sale","amountMinor":1.5,"currency":"KES","createdAt":"2026-12-06"},
    {"kind":"sale","amountMinor":-1,"currency":"KES","createdAt":"2026-12-06"},
])
def test_local_entry_adapter_rejects_invalid_records(row):
    with pytest.raises(ValueError):
        local_entry_to_financial_entry(row)
