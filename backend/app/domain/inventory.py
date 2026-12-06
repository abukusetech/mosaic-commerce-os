"""Inventory calculations with explicit decimal quantities and minor-unit costs."""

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


def value_inventory(items: Iterable[InventoryItem]) -> list[InventoryValuation]:
    """Value stock at recorded unit cost; no currency conversion is attempted."""
    results: list[InventoryValuation] = []
    for item in items:
        if item.quantity < 0:
            raise ValueError(f"negative stock quantity for product {item.product_id}")
        if item.unit_cost_minor < 0:
            raise ValueError(f"negative unit cost for product {item.product_id}")
        if item.reorder_level < 0:
            raise ValueError(f"negative reorder level for product {item.product_id}")
        value = (item.quantity * item.unit_cost_minor).quantize(
            Decimal("1"), rounding=ROUND_HALF_UP
        )
        results.append(
            InventoryValuation(
                product_id=item.product_id,
                quantity=item.quantity,
                unit_cost_minor=item.unit_cost_minor,
                stock_value_minor=int(value),
                below_reorder_level=item.quantity <= item.reorder_level,
            )
        )
    return results
