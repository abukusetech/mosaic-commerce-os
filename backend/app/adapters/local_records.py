"""Explicit adapters from MOSAIC IndexedDB-shaped records to Python domains.

These functions are pure transformations. They do not query storage, infer
account assignments from payment-method labels, or accept business scope.
"""
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from app.domain.finance import FinancialEntry
from app.domain.cashbook import CashAccount, CashMovement
from app.domain.inventory import InventoryMovement

def _record_date(value: Any, field: str) -> date:
    if not isinstance(value,str) or not value.strip():
        raise ValueError(f"{field} must be a non-empty ISO date or timestamp")
    try:
        return datetime.fromisoformat(value.replace("Z","+00:00")).date()
    except ValueError as exc:
        raise ValueError(f"{field} must be a valid ISO date or timestamp") from exc

def _required_string(row: dict, key: str) -> str:
    value=row.get(key)
    if not isinstance(value,str) or not value.strip():
        raise ValueError(f"{key} is required")
    return value

def _minor_amount(row: dict, key: str) -> int:
    value=row.get(key)
    if isinstance(value,bool) or not isinstance(value,int) or value<0:
        raise ValueError(f"{key} must be a non-negative integer minor-unit amount")
    return value

def local_entry_to_financial_entry(row: dict) -> FinancialEntry:
    """Map LocalEntry's camelCase shape without changing financial meaning."""
    kind=_required_string(row,"kind")
    if kind not in {"sale","expense","payment","note","refund","supplier_payment"}:
        raise ValueError(f"unsupported LocalEntry kind: {kind}")
    status=row.get("paymentStatus")
    if status not in {None,"paid","credit"}:
        raise ValueError("paymentStatus must be paid or credit")
    subtotal=row.get("subtotalMinor")
    if subtotal is not None and (isinstance(subtotal,bool) or not isinstance(subtotal,int) or subtotal<0):
        raise ValueError("subtotalMinor must be a non-negative integer")
    return FinancialEntry(
        kind=kind,
        amount_minor=_minor_amount(row,"amountMinor"),
        currency=_required_string(row,"currency"),
        occurred_on=_record_date(row.get("createdAt"),"createdAt"),
        payment_status=status,
        subtotal_minor=subtotal,
        discount_minor=_minor_amount({"discountMinor":row.get("discountMinor",0)},"discountMinor"),
        tax_minor=_minor_amount({"taxMinor":row.get("taxMinor",0)},"taxMinor"),
    )

def local_entry_to_cash_movement(row: dict) -> CashMovement:
    entry=local_entry_to_financial_entry(row)
    account_id=row.get("accountId")
    if account_id is not None and (not isinstance(account_id,str) or not account_id.strip()):
        raise ValueError("accountId must be a non-empty string when supplied")
    return CashMovement(
        entry_id=_required_string(row,"id"),
        account_id=account_id,
        kind=entry.kind,
        amount_minor=entry.amount_minor,
        currency=entry.currency,
        occurred_on=entry.occurred_on,
        payment_status=entry.payment_status,
    )

def local_account_to_cash_account(row: dict, *, statement_balance_minor: int | None = None,
                                  statement_date: date | None = None) -> CashAccount:
    return CashAccount(
        account_id=_required_string(row,"id"),
        name=_required_string(row,"name"),
        currency=_required_string(row,"currency"),
        opening_minor=_minor_amount(row,"openingMinor"),
        statement_balance_minor=statement_balance_minor,
        opened_on=_record_date(row.get("createdAt"),"createdAt"),
        statement_date=statement_date,
    )

def local_inventory_movement_to_domain(row: dict) -> InventoryMovement:
    movement_type=_required_string(row,"type")
    if movement_type not in {"opening","purchase","sale","adjustment","return","waste","transfer","count"}:
        raise ValueError(f"unsupported inventory movement type: {movement_type}")
    product_id=_required_string(row,"productId")
    quantity=row.get("quantityDelta")
    if isinstance(quantity,bool) or not isinstance(quantity,(int,float)) or not float("-inf")<float(quantity)<float("inf"):
        raise ValueError("quantityDelta must be a finite number")
    return InventoryMovement(
        product_id=product_id,
        movement_type=movement_type,
        quantity_delta=Decimal(str(quantity)),
        warehouse_id=row.get("warehouseId"),
    )
