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

Open `http://127.0.0.1:8000/docs` for the interactive API reference. Health check: `GET /health` (public). All calculation endpoints require a verified Supabase access token in the `Authorization: Bearer` header.

To connect the local React application, set `VITE_MOSAIC_PYTHON_API_URL=http://127.0.0.1:8000` in the frontend `.env.local` file and restart Vite. Start the Python API in a separate terminal. Finance summaries, invoice aging and inventory forecasts use Python with the local IndexedDB payload when the API is reachable; otherwise the existing TypeScript/IndexedDB calculations remain active.

Configure the backend environment before calling calculation endpoints. Set these in the same PowerShell terminal before starting Uvicorn:

```powershell
$env:SUPABASE_URL = "https://YOUR_PROJECT_REF.supabase.co"
$env:SUPABASE_PUBLISHABLE_KEY = "YOUR_SUPABASE_PUBLISHABLE_KEY"
# For legacy HS256 projects only, set SUPABASE_JWT_SECRET in the backend process environment.
# Never place the JWT secret or service-role key in VITE_ variables or commit them.
```

The verifier accepts Supabase asymmetric ES256/RS256 signing keys through the project JWKS endpoint, or legacy HS256 only when the server-side `SUPABASE_JWT_SECRET` is configured. It verifies signature, issuer, audience, expiry, subject and the `authenticated` role. Unsupported algorithms fail closed. The cloud finance summary uses the user JWT and publishable key with PostgREST, verifies active membership and `sales.read` plus `finance.read`, and relies on Supabase RLS for every returned row. The cloud ledger-aging route requires `finance.read` plus the relevant `sales.read` and/or `procurement.read` permissions. It reads synchronized credit sales, supplier invoices and explicit allocation rows only. Queries paginate up to 50,000 records. A branch filter matches explicit stored branch IDs and does not infer a default branch.

Cloud inventory valuation requires `inventory.read` and never combines values across currencies. Cloud replenishment requires both `inventory.read` and `procurement.read`; it uses `products.quantity`, negative sale movements inside the requested lookback window, and unreceived quantities on purchase orders whose status is `ordered`. There is no supplier order-multiple field in the current product schema, so the plan uses a unit multiple of 1 and returns that assumption explicitly.

## Calculation endpoints

| Endpoint | Purpose |
| --- | --- |
| `POST /v1/finance/summary` | Currency-specific summary from a supplied payload |
| `POST /v1/cloud/finance/summary` | Read-only financial summary of synchronized cloud records after membership and permission checks |
| `POST /v1/cloud/inventory/valuation` | Read-only product valuation, grouped by currency, using synchronized product quantities and costs |
| `POST /v1/cloud/inventory/replenishment-plan` | Read-only stock recommendations using sale movements and outstanding ordered purchase quantities |
| `POST /v1/cloud/finance/ledger-aging` | Read-only invoice aging from synchronized credit sales, supplier invoices and explicit payment allocations |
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
- New customer receipts are recorded as payment entries and allocated to a credit sale. Supplier payments are allocated to a specific supplier invoice. Database constraints reject cross-business, cross-currency, wrong payment-kind, over-allocated and cross-branch links.
- Legacy supplier invoices marked `part_paid` without itemized allocation history have no reliable outstanding amount. They are excluded from calculated aging and reported as unquantified until reconciled. Disputed invoices are reported separately.
- Cash account balances use explicit account IDs. Movements without an account ID are returned as unassigned totals rather than guessed from payment-method text.
- Historical calculations exclude movements and allocations after the requested as-of date.
- An invoice with no due date is placed in the undated bucket, not silently labelled current. New credit sales require a due date; older sales without one remain undated until corrected.
- These endpoints are deterministic management calculations, not statutory accounting, tax filing, audited statements or a double-entry general ledger.

## Inventory semantics

- Inventory quantities use Decimal arithmetic.
- Transfers must be represented by equal and opposite source/destination movements.
- Replenishment suggestions use the supplied sales-issue history and planning assumptions. They are estimates, not guaranteed demand forecasts. Seasonality, promotions, supplier constraints and stock reservations are not inferred.

## Current integration boundary

The frontend remains IndexedDB-first and manually synchronized. The React Finance screen now sends local finance summaries and invoice-aging payloads to the authenticated Python calculation API, with TypeScript/local fallbacks when the API is unavailable. The Inventory forecast similarly uses Python when available and preserves its local fallback.

Read-only cloud routes also exist for synchronized finance, inventory and ledger data. They forward the verified user's JWT to PostgREST; they do not use a service-role credential. They verify active membership and permissions before returning business records. Cloud results do not include unsynchronized browser records.

The new invoice allocation workflow stores allocations in IndexedDB first. The migration `20261207110000_financial_payment_allocations.sql` adds the cloud table, RLS and database-level integrity checks. **The migration is committed to GitHub but has not been applied to the production Supabase project.** Until it is reviewed and applied, local allocations remain in the browser and synchronization will refuse to upload them while preserving those local records.

No production schema or merchant data has been changed by this phase.
