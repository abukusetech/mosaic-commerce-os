"""Cash and bank account balances from explicitly assigned movements."""
from collections import defaultdict
from dataclasses import dataclass
from datetime import date
from typing import Iterable

@dataclass(frozen=True, slots=True)
class CashAccount:
    account_id: str
    name: str
    currency: str
    opening_minor: int
    statement_balance_minor: int | None = None
    opened_on: date | None = None
    statement_date: date | None = None

@dataclass(frozen=True, slots=True)
class CashMovement:
    entry_id: str
    account_id: str | None
    kind: str
    amount_minor: int
    currency: str
    occurred_on: date
    payment_status: str | None = None

@dataclass(frozen=True, slots=True)
class AccountBalance:
    account_id: str
    name: str
    currency: str
    opening_minor: int
    inflows_minor: int
    outflows_minor: int
    expected_balance_minor: int
    statement_balance_minor: int | None
    reconciliation_difference_minor: int | None
    transaction_count: int

@dataclass(frozen=True, slots=True)
class CashbookSummary:
    as_of: date
    accounts: tuple[AccountBalance, ...]
    unassigned_movement_count: int
    unassigned_amounts_by_currency: dict[str, int]

def calculate_account_balances(accounts: Iterable[CashAccount], movements: Iterable[CashMovement], *, as_of: date) -> CashbookSummary:
    account_list=list(accounts)
    movement_list=list(movements)
    by_id={}
    for account in account_list:
        if not account.account_id.strip(): raise ValueError("account_id is required")
        if account.account_id in by_id: raise ValueError(f"duplicate account_id: {account.account_id}")
        if not account.currency.strip(): raise ValueError("account currency is required")
        if account.opening_minor<0: raise ValueError("opening balance cannot be negative")
        if account.opened_on and account.opened_on>as_of: raise ValueError("account opened_on cannot be after as_of")
        if account.statement_balance_minor is not None and account.statement_date!=as_of: raise ValueError("statement_date must equal as_of when reconciling a statement balance")
        by_id[account.account_id]=account
    inflows=defaultdict(int); outflows=defaultdict(int); counts=defaultdict(int)
    unassigned=defaultdict(int); unassigned_count=0; seen=set()
    for movement in movement_list:
        if not movement.entry_id.strip(): raise ValueError("entry_id is required")
        if movement.entry_id in seen: raise ValueError(f"duplicate movement entry_id: {movement.entry_id}")
        seen.add(movement.entry_id)
        if movement.amount_minor<0: raise ValueError("movement amount cannot be negative")
        if movement.occurred_on>as_of: continue
        if movement.kind not in {"sale","payment","refund","expense","supplier_payment","note"}:
            raise ValueError(f"unsupported movement kind: {movement.kind}")
        if movement.kind=="sale" and movement.payment_status not in {None,"paid","credit"}:
            raise ValueError("sale payment_status must be paid or credit")
        if movement.kind=="refund" and movement.payment_status not in {None,"paid","credit"}:
            raise ValueError("refund payment_status must be paid or credit")
        is_inflow=(movement.kind=="payment" or (movement.kind=="sale" and movement.payment_status!="credit"))
        is_outflow=(movement.kind in {"expense","supplier_payment"} or (movement.kind=="refund" and movement.payment_status!="credit"))
        if not is_inflow and not is_outflow: continue
        code=movement.currency.strip().upper()
        if movement.account_id is None:
            unassigned_count+=1; unassigned[code]+=movement.amount_minor
            continue
        account=by_id.get(movement.account_id)
        if account is None: raise ValueError(f"movement references unknown account: {movement.account_id}")
        if account.currency.strip().upper()!=code: raise ValueError("movement currency must match linked account currency")
        if account.opened_on and movement.occurred_on<account.opened_on: continue
        if is_inflow: inflows[account.account_id]+=movement.amount_minor
        if is_outflow: outflows[account.account_id]+=movement.amount_minor
        counts[account.account_id]+=1
    rows=[]
    for account in account_list:
        incoming=inflows[account.account_id]; outgoing=outflows[account.account_id]
        expected=account.opening_minor+incoming-outgoing
        difference=None if account.statement_balance_minor is None else account.statement_balance_minor-expected
        rows.append(AccountBalance(account.account_id,account.name,account.currency.upper(),account.opening_minor,incoming,outgoing,expected,account.statement_balance_minor,difference,counts[account.account_id]))
    return CashbookSummary(as_of,tuple(rows),unassigned_count,dict(unassigned))
