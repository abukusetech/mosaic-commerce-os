from datetime import date
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.domain.cashbook import CashAccount, CashMovement, calculate_account_balances

client=TestClient(app)

def test_account_balances_separate_cash_movements_and_credit_sales():
    accounts=[
        CashAccount("cash","Till","KES",10000,statement_balance_minor=14500,opened_on=date(2026,12,1),statement_date=date(2026,12,6)),
        CashAccount("bank","Bank","KES",5000),
    ]
    movements=[
        CashMovement("s1","cash","sale",10000,"KES",date(2026,12,1),"paid"),
        CashMovement("s2","cash","sale",8000,"KES",date(2026,12,1),"credit"),
        CashMovement("p1","cash","payment",3000,"KES",date(2026,12,2)),
        CashMovement("e1","cash","expense",1500,"KES",date(2026,12,2)),
        CashMovement("r1","cash","refund",1000,"KES",date(2026,12,2),"credit"),
        CashMovement("s3",None,"sale",2000,"KES",date(2026,12,2),"paid"),
    ]
    result=calculate_account_balances(accounts,movements,as_of=date(2026,12,6))
    rows={x.account_id:x for x in result.accounts}
    assert rows["cash"].inflows_minor==13000
    assert rows["cash"].outflows_minor==1500
    assert rows["cash"].expected_balance_minor==21500
    assert rows["cash"].reconciliation_difference_minor==-7000
    assert rows["bank"].expected_balance_minor==5000
    assert result.unassigned_movement_count==1
    assert result.unassigned_amounts_by_currency["KES"]==2000

def test_cashbook_excludes_movements_after_as_of_date():
    result=calculate_account_balances(
        [CashAccount("cash","Till","KES",1000)],
        [CashMovement("s1","cash","sale",500,"KES",date(2026,12,7),"paid")],
        as_of=date(2026,12,6))
    assert result.accounts[0].expected_balance_minor==1000

def test_cashbook_rejects_currency_mismatch_and_unknown_account():
    account=CashAccount("cash","Till","KES",0)
    with pytest.raises(ValueError):
        calculate_account_balances([account],[CashMovement("s1","cash","sale",100,"USD",date(2026,12,1))],as_of=date(2026,12,6))
    with pytest.raises(ValueError):
        calculate_account_balances([account],[CashMovement("s1","missing","sale",100,"KES",date(2026,12,1))],as_of=date(2026,12,6))

def test_cashbook_api_reconciles_statement_balance():
    response=client.post("/v1/finance/cashbook",json={
        "as_of":"2026-12-06",
        "accounts":[{"account_id":"cash","name":"Till","currency":"KES","opening_minor":10000,"opened_on":"2026-12-01","statement_balance_minor":12000,"statement_date":"2026-12-06"}],
        "movements":[{"entry_id":"s1","account_id":"cash","kind":"sale","amount_minor":3000,"currency":"KES","occurred_on":"2026-12-01","payment_status":"paid"},{"entry_id":"e1","account_id":"cash","kind":"expense","amount_minor":1000,"currency":"KES","occurred_on":"2026-12-02"}]
    })
    assert response.status_code==200
    body=response.json()
    assert body["accounts"][0]["expected_balance_minor"]==12000
    assert body["accounts"][0]["reconciliation_difference_minor"]==0


def test_cashbook_excludes_movements_before_account_opening_date():
    result=calculate_account_balances(
        [CashAccount("cash","Till","KES",5000,opened_on=date(2026,12,2))],
        [CashMovement("old","cash","sale",1000,"KES",date(2026,12,1),"paid"),
         CashMovement("new","cash","sale",2000,"KES",date(2026,12,3),"paid")],
        as_of=date(2026,12,6))
    assert result.accounts[0].expected_balance_minor==7000

def test_cashbook_requires_statement_date_when_statement_balance_is_supplied():
    response=client.post("/v1/finance/cashbook",json={
        "as_of":"2026-12-06",
        "accounts":[{"account_id":"cash","name":"Till","currency":"KES","opening_minor":0,"statement_balance_minor":100}],
        "movements":[]
    })
    assert response.status_code==422

def test_cashbook_statement_date_must_match_as_of_date():
    response=client.post("/v1/finance/cashbook",json={
        "as_of":"2026-12-06",
        "accounts":[{"account_id":"cash","name":"Till","currency":"KES","opening_minor":0,"statement_balance_minor":100,"statement_date":"2026-12-05"}],
        "movements":[]
    })
    assert response.status_code==422
