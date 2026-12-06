"""Deterministic inventory replenishment planning from historical stock issues."""
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal, ROUND_CEILING
from typing import Iterable

@dataclass(frozen=True, slots=True)
class StockIssue:
    product_id: str
    quantity_issued: Decimal
    occurred_on: date

@dataclass(frozen=True, slots=True)
class ReplenishmentItem:
    product_id: str
    stock_on_hand: Decimal
    incoming_quantity: Decimal
    order_multiple: Decimal = Decimal("1")

@dataclass(frozen=True, slots=True)
class ReplenishmentPlan:
    product_id: str
    lookback_days: int
    units_sold: Decimal
    average_daily_demand: Decimal
    lead_time_demand: Decimal
    safety_stock: Decimal
    target_stock: Decimal
    stock_on_hand: Decimal
    incoming_quantity: Decimal
    suggested_order_quantity: Decimal

def plan_replenishment(items: Iterable[ReplenishmentItem], issues: Iterable[StockIssue], *,
                       as_of: date, lookback_days: int, lead_time_days: int,
                       review_period_days: int = 0, safety_stock_days: int = 0) -> list[ReplenishmentPlan]:
    if lookback_days<=0: raise ValueError("lookback_days must be positive")
    if min(lead_time_days,review_period_days,safety_stock_days)<0: raise ValueError("planning days cannot be negative")
    item_list=list(items); issue_list=list(issues)
    by_id={}
    for item in item_list:
        if not item.product_id.strip(): raise ValueError("product_id is required")
        if item.product_id in by_id: raise ValueError(f"duplicate product_id: {item.product_id}")
        if min(item.stock_on_hand,item.incoming_quantity)<0: raise ValueError("stock and incoming quantities cannot be negative")
        if item.order_multiple<=0: raise ValueError("order_multiple must be positive")
        by_id[item.product_id]=item
    demand={key:Decimal("0") for key in by_id}
    start=as_of-timedelta(days=lookback_days-1)
    for issue in issue_list:
        if issue.product_id not in by_id: raise ValueError(f"stock issue references unknown product: {issue.product_id}")
        if issue.quantity_issued<0: raise ValueError("quantity_issued must be non-negative")
        if start<=issue.occurred_on<=as_of: demand[issue.product_id]+=issue.quantity_issued
    plans=[]
    for product_id,item in by_id.items():
        sold=demand[product_id]
        average=sold/Decimal(lookback_days)
        lead=average*lead_time_days
        safety=average*safety_stock_days
        target=average*(lead_time_days+review_period_days+safety_stock_days)
        raw=max(Decimal("0"),target-item.stock_on_hand-item.incoming_quantity)
        suggested=(raw/item.order_multiple).to_integral_value(rounding=ROUND_CEILING)*item.order_multiple if raw else Decimal("0")
        plans.append(ReplenishmentPlan(product_id,lookback_days,sold,average,lead,safety,target,item.stock_on_hand,item.incoming_quantity,suggested))
    return plans
