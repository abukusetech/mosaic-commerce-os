from datetime import date
from decimal import Decimal

import pytest

from app.domain.finance import FinancialEntry, summarize_finances
from app.domain.inventory import InventoryItem, value_inventory


def test_finance_summary_uses_minor_units_and_separates_currency():
    entries = [
        FinancialEntry("sale", 12500, "KES", date(2026, 12, 1), "paid"),
        FinancialEntry("sale", 5000, "KES", date(2026, 12, 2), "credit"),
        FinancialEntry("refund", 1000, "KES", date(2026, 12, 2)),
        FinancialEntry("expense", 2500, "KES", date(2026, 12, 2)),
        FinancialEntry("supplier_payment", 1000, "KES", date(2026, 12, 2)),
        FinancialEntry("sale", 9000, "USD", date(2026, 12, 2)),
    ]
    result = summarize_finances(entries, currency="kes")
    assert result.net_sales_minor == 16500
    assert result.operating_cash_flow_minor == 13000
    assert result.credit_sales_minor == 5000
    assert result.transaction_count == 5


def test_finance_summary_applies_inclusive_date_range():
    entries = [
        FinancialEntry("sale", 100, "KES", date(2026, 12, 1)),
        FinancialEntry("sale", 200, "KES", date(2026, 12, 2)),
        FinancialEntry("sale", 300, "KES", date(2026, 12, 3)),
    ]
    result = summarize_finances(
        entries, currency="KES", start_date=date(2026, 12, 2), end_date=date(2026, 12, 2)
    )
    assert result.gross_sales_minor == 200


def test_finance_summary_rejects_invalid_date_range():
    with pytest.raises(ValueError):
        summarize_finances(
            [], currency="KES", start_date=date(2026, 12, 3), end_date=date(2026, 12, 1)
        )


def test_inventory_valuation_and_reorder_alert():
    items = [
        InventoryItem("p1", "Rice", Decimal("2.5"), 10000, Decimal("3")),
        InventoryItem("p2", "Tea", Decimal("10"), 250, Decimal("5")),
    ]
    result = value_inventory(items)
    assert result[0].stock_value_minor == 25000
    assert result[0].below_reorder_level is True
    assert result[1].stock_value_minor == 2500
    assert result[1].below_reorder_level is False


def test_inventory_rejects_negative_stock():
    with pytest.raises(ValueError):
        value_inventory([InventoryItem("p1", "Rice", Decimal("-1"), 100, Decimal("0"))])
