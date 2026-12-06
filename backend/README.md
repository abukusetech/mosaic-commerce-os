# MOSAIC Python calculation services

The Python service is being introduced incrementally alongside the existing React/TypeScript application. The browser application remains responsible for its current IndexedDB-first workflows and manual Supabase synchronization.

## Run locally

From the repository root:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e ".[test]"
pytest -q
uvicorn app.main:app --reload
```

Open `http://127.0.0.1:8000/docs` for the interactive API reference. Health check: `GET /health`.

## Calculation endpoints

| Endpoint | Purpose |
| --- | --- |
| `POST /v1/finance/summary` | Currency-specific sales, refunds, discounts, tax, receipts and operating cash movement summary |
| `POST /v1/finance/ledger-aging` | Accounts receivable/payable aging using explicit invoice-to-payment allocations |
| `POST /v1/finance/cashbook` | Account balances and statement reconciliation from explicitly assigned movements |
| `POST /v1/inventory/valuation` | Stock valuation and reorder-level flags |
| `POST /v1/inventory/reconcile` | Warehouse-level opening balance and movement reconciliation |
| `POST /v1/inventory/replenishment-plan` | Demand-rate replenishment suggestions with lead time, review period, safety stock and order multiples |

## Financial semantics

- All monetary values are integer minor units (for example, cents); never send floating-point currency amounts.
- Every summary is for one currency. The service does not silently convert or net different currencies.
- POS sale amount is the recorded total after discount and including tax. When supplied, subtotal, discount and tax must reconcile to that total.
- A credit sale is not a cash receipt. A customer payment is a cash inflow.
- A credit refund reduces receivables but is not treated as a cash outflow. A paid refund is a cash outflow.
- Receivables/payables aging requires explicit document IDs and payment allocation records. Unlinked payments are never guessed onto invoices.
- Cash account balances use explicit account IDs. Movements without an account ID are returned as unassigned totals rather than guessed from payment-method text.
- Historical calculations exclude movements and allocations after the requested as-of date.
- An invoice with no due date is placed in the undated bucket, not silently labelled current.
- These endpoints are deterministic management calculations, not statutory accounting, tax filing, audited statements or a double-entry general ledger.

## Inventory semantics

- Inventory quantities use Decimal arithmetic.
- Transfers must be represented by equal and opposite source/destination movements.
- Replenishment suggestions use the supplied sales-issue history and planning assumptions. They are estimates, not guaranteed demand forecasts. Seasonality, promotions, supplier constraints and stock reservations are not inferred.

## Current integration boundary

These endpoints are stateless calculation services. They do not read or write merchant records, do not authenticate users, and do not connect to Supabase. The existing frontend remains the source of local/offline records and TypeScript fallback calculations.

Before connecting live merchant data, the next engineering requirements are:
1. Define and test a versioned mapping from IndexedDB records and synchronized Supabase rows to these API contracts.
2. Add request-scoped Supabase JWT verification and preserve row-level security and business membership isolation.
3. Derive business access from the authenticated user; never trust a client-supplied business ID.
4. Add explicit payment allocation workflows for supplier invoices and customer invoices.
5. Prove parity against the existing TypeScript calculations and offline behavior before switching any production screen to Python.

No production schema or merchant data is changed by these calculation endpoints.
