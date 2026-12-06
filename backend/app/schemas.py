"""Validated API contracts for MOSAIC calculation services."""

from datetime import date
from decimal import Decimal
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class FinancialEntryInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: str
    amount_minor: int = Field(ge=0)
    currency: str = Field(min_length=3, max_length=3)
    occurred_on: date
    payment_status: str | None = None


class FinancialSummaryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    currency: str = Field(min_length=3, max_length=3)
    start_date: date | None = None
    end_date: date | None = None
    entries: list[FinancialEntryInput]

    @field_validator("currency")
    @classmethod
    def normalize_currency(cls, value: str) -> str:
        return value.strip().upper()

    @model_validator(mode="after")
    def validate_date_range(self):
        if self.start_date and self.end_date and self.start_date > self.end_date:
            raise ValueError("start_date must not be after end_date")
        return self


class InventoryItemInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str = Field(min_length=1)
    name: str = Field(min_length=1)
    quantity: Decimal = Field(ge=0)
    unit_cost_minor: int = Field(ge=0)
    reorder_level: Decimal = Field(default=Decimal("0"), ge=0)


class InventoryValuationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[InventoryItemInput]
