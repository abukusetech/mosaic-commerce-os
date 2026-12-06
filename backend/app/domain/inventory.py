"""Inventory valuation and immutable movement-ledger calculations."""
from collections import defaultdict
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
from typing import Iterable

@dataclass(frozen=True, slots=True)
class InventoryItem:
    product_id: str
    name: str
    quantity: Decimal
    unit_cost_minor: int
    reorder_level: Decimal

@dataclass(frozen=True, slots=True)
class InventoryValuation:
    product_id: str
    quantity: Decimal
    unit_cost_minor: int
    stock_value_minor: int
    below_reorder_level: bool

@dataclass(frozen=True, slots=True)
class InventoryMovement:
    product_id: str
    movement_type: str
    quantity_delta: Decimal
    warehouse_id: str | None = None

@dataclass(frozen=True, slots=True)
class InventoryPosition:
    product_id: str
    warehouse_id: str | None
    opening_quantity: Decimal
    movement_quantity: Decimal
    closing_quantity: Decimal

def value_inventory(items: Iterable[InventoryItem]) -> list[InventoryValuation]:
    """Value stock at recorded unit cost; no currency conversion is attempted."""
    results = []
    for item in items:
        if item.quantity < 0 or item.unit_cost_minor < 0 or item.reorder_level < 0:
            raise ValueError(f"negative inventory input for product {item.product_id}")
        value = (item.quantity * item.unit_cost_minor).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
        results.append(InventoryValuation(item.product_id,item.quantity,item.unit_cost_minor,int(value),item.quantity <= item.reorder_level))
    return results

def reconcile_inventory(opening_balances: dict[tuple[str, str | None], Decimal],
                        movements: Iterable[InventoryMovement], *, allow_negative: bool = False) -> list[InventoryPosition]:
    """Calculate closing stock per product and warehouse from opening + deltas.

    Transfers must be represented by a negative source and positive destination
    movement. This function calculates only the supplied, consistently scoped ledger.
    """
    allowed = {"opening","purchase","sale","adjustment","return","waste","transfer","count"}
    deltas: dict[tuple[str, str | None], Decimal] = defaultdict(Decimal)
    for movement in movements:
        if not movement.product_id.strip():
            raise ValueError("movement product_id is required")
        if movement.movement_type not in allowed:
            raise ValueError(f"unsupported movement type: {movement.movement_type}")
        qty = movement.quantity_delta
        if qty == 0:
            raise ValueError("movement quantity_delta must not be zero")
        if movement.movement_type in {"purchase","return"} and qty < 0:
            raise ValueError(f"{movement.movement_type} movements must increase stock")
        if movement.movement_type in {"sale","waste"} and qty > 0:
            raise ValueError(f"{movement.movement_type} movements must decrease stock")
        deltas[(movement.product_id,movement.warehouse_id)] += qty
    keys = set(opening_balances) | set(deltas)
    result = []
    for product_id, warehouse_id in sorted(keys,key=lambda k:(k[0],k[1] or "")):
        opening = opening_balances.get((product_id,warehouse_id),Decimal("0"))
        if opening < 0:
            raise ValueError(f"negative opening stock for product {product_id}")
        moved = deltas[(product_id,warehouse_id)]
        closing = opening + moved
        if closing < 0 and not allow_negative:
            raise ValueError(f"movement ledger produces negative stock for product {product_id}")
        result.append(InventoryPosition(product_id,warehouse_id,opening,moved,closing))
    return result
