"""Validated API contracts for MOSAIC calculation services."""
from datetime import date
from decimal import Decimal
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

class FinancialEntryInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["sale", "refund", "expense", "payment", "supplier_payment", "note"]
    amount_minor: int = Field(ge=0)
    currency: str = Field(min_length=3, max_length=3)
    occurred_on: date
    payment_status: Literal["paid", "credit"] | None = None
    subtotal_minor: int | None = Field(default=None, ge=0)
    discount_minor: int = Field(default=0, ge=0)
    tax_minor: int = Field(default=0, ge=0)
    @field_validator("currency")
    @classmethod
    def normalize_currency(cls,value:str)->str:
        code=value.strip().upper()
        if len(code)!=3 or not code.isalpha(): raise ValueError("currency must be a three-letter code")
        return code

class FinancialSummaryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    currency: str = Field(min_length=3,max_length=3)
    start_date: date | None = None
    end_date: date | None = None
    entries: list[FinancialEntryInput]
    @field_validator("currency")
    @classmethod
    def normalize_currency(cls,value:str)->str:
        code=value.strip().upper()
        if len(code)!=3 or not code.isalpha(): raise ValueError("currency must be a three-letter code")
        return code
    @model_validator(mode="after")
    def validate_date_range(self):
        if self.start_date and self.end_date and self.start_date>self.end_date: raise ValueError("start_date must not be after end_date")
        return self

class InventoryItemInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str = Field(min_length=1)
    name: str = Field(min_length=1)
    quantity: Decimal = Field(ge=0)
    unit_cost_minor: int = Field(ge=0)
    reorder_level: Decimal = Field(default=Decimal("0"),ge=0)

class InventoryValuationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[InventoryItemInput]

class InventoryMovementInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str = Field(min_length=1)
    movement_type: Literal["opening","purchase","sale","adjustment","return","waste","transfer","count"]
    quantity_delta: Decimal
    warehouse_id: str | None = None
    @field_validator("quantity_delta")
    @classmethod
    def quantity_must_be_nonzero(cls,value:Decimal)->Decimal:
        if value==0: raise ValueError("quantity_delta must not be zero")
        return value

class InventoryOpeningBalanceInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str = Field(min_length=1)
    warehouse_id: str | None = None
    quantity: Decimal = Field(ge=0)

class InventoryReconciliationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    opening_balances: list[InventoryOpeningBalanceInput] = Field(default_factory=list)
    movements: list[InventoryMovementInput] = Field(default_factory=list)
    allow_negative: bool = False
    @model_validator(mode="after")
    def unique_opening_positions(self):
        keys=[(x.product_id,x.warehouse_id) for x in self.opening_balances]
        if len(keys)!=len(set(keys)): raise ValueError("opening balances must be unique per product and warehouse")
        return self


class LedgerDocumentInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    document_id: str = Field(min_length=1)
    document_type: Literal["receivable","payable"]
    reference: str = Field(min_length=1)
    currency: str = Field(min_length=3,max_length=3)
    amount_minor: int = Field(gt=0)
    document_date: date
    due_date: date | None = None
    @field_validator("currency")
    @classmethod
    def normalize_ledger_currency(cls,value:str)->str:
        code=value.strip().upper()
        if len(code)!=3 or not code.isalpha(): raise ValueError("currency must be a three-letter code")
        return code

class PaymentAllocationInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    allocation_id: str = Field(min_length=1)
    document_id: str = Field(min_length=1)
    currency: str = Field(min_length=3,max_length=3)
    amount_minor: int = Field(gt=0)
    allocated_on: date
    @field_validator("currency")
    @classmethod
    def normalize_allocation_currency(cls,value:str)->str:
        code=value.strip().upper()
        if len(code)!=3 or not code.isalpha(): raise ValueError("currency must be a three-letter code")
        return code

class LedgerAgingRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    as_of: date
    documents: list[LedgerDocumentInput]
    allocations: list[PaymentAllocationInput] = Field(default_factory=list)


class CashAccountInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    account_id: str = Field(min_length=1)
    name: str = Field(min_length=1)
    currency: str = Field(min_length=3,max_length=3)
    opening_minor: int = Field(ge=0)
    statement_balance_minor: int | None = Field(default=None,ge=0)
    opened_on: date | None = None
    statement_date: date | None = None
    @model_validator(mode="after")
    def validate_statement_date(self):
        if self.statement_balance_minor is not None and self.statement_date is None:
            raise ValueError("statement_date is required with statement_balance_minor")
        return self
    @field_validator("currency")
    @classmethod
    def normalize_account_currency(cls,value:str)->str:
        code=value.strip().upper()
        if len(code)!=3 or not code.isalpha(): raise ValueError("currency must be a three-letter code")
        return code

class CashMovementInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    entry_id: str = Field(min_length=1)
    account_id: str | None = None
    kind: Literal["sale","payment","refund","expense","supplier_payment","note"]
    amount_minor: int = Field(ge=0)
    currency: str = Field(min_length=3,max_length=3)
    occurred_on: date
    payment_status: Literal["paid","credit"] | None = None
    @field_validator("currency")
    @classmethod
    def normalize_movement_currency(cls,value:str)->str:
        code=value.strip().upper()
        if len(code)!=3 or not code.isalpha(): raise ValueError("currency must be a three-letter code")
        return code

class CashbookRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    as_of: date
    accounts: list[CashAccountInput]
    movements: list[CashMovementInput]


class StockIssueInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str = Field(min_length=1)
    quantity_issued: Decimal = Field(ge=0)
    occurred_on: date

class ReplenishmentItemInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str = Field(min_length=1)
    stock_on_hand: Decimal = Field(ge=0)
    incoming_quantity: Decimal = Field(default=Decimal("0"),ge=0)
    order_multiple: Decimal = Field(default=Decimal("1"),gt=0)

class ReplenishmentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    as_of: date
    lookback_days: int = Field(gt=0,le=730)
    lead_time_days: int = Field(ge=0,le=365)
    review_period_days: int = Field(default=0,ge=0,le=365)
    safety_stock_days: int = Field(default=0,ge=0,le=365)
    items: list[ReplenishmentItemInput]
    issues: list[StockIssueInput]


class CloudFinanceSummaryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    business_id: UUID
    currency: str = Field(min_length=3,max_length=3)
    start_date: date | None = None
    end_date: date | None = None
    branch_id: UUID | None = None
    @field_validator("currency")
    @classmethod
    def normalize_cloud_currency(cls,value:str)->str:
        code=value.strip().upper()
        if len(code)!=3 or not code.isalpha(): raise ValueError("currency must be a three-letter code")
        return code
    @model_validator(mode="after")
    def validate_cloud_date_range(self):
        if self.start_date and self.end_date and self.start_date>self.end_date:
            raise ValueError("start_date must not be after end_date")
        return self


class CloudInventoryValuationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    business_id: UUID
    branch_id: UUID | None = None
    currency: str | None = Field(default=None,min_length=3,max_length=3)
    @field_validator("currency")
    @classmethod
    def normalize_optional_inventory_currency(cls,value:str|None)->str|None:
        if value is None: return None
        code=value.strip().upper()
        if len(code)!=3 or not code.isalpha(): raise ValueError("currency must be a three-letter code")
        return code

class CloudReplenishmentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    business_id: UUID
    branch_id: UUID | None = None
    as_of: date
    lookback_days: int = Field(gt=0,le=730)
    lead_time_days: int = Field(ge=0,le=365)
    review_period_days: int = Field(default=0,ge=0,le=365)
    safety_stock_days: int = Field(default=0,ge=0,le=365)


class CloudLedgerAgingRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    business_id: UUID
    as_of: date
    branch_id: UUID | None = None
