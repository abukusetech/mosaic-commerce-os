# MOSAIC

MOSAIC (Merchant Operations, Sales, Analytics & Intelligence Core) is an offline-first commerce workspace for independent merchants.

## Platform architecture

MOSAIC is moving to a hybrid architecture:

- **Web application:** React, TypeScript and Vite remain responsible for the merchant interface and offline-first browser experience.
- **Python services:** FastAPI is the home for deterministic business calculations, financial analytics, inventory processing, reporting, automation and AI capabilities.
- **Data and identity:** Supabase Auth and PostgreSQL remain the system of record. Business data access must preserve existing Row Level Security (RLS) policies.
- **Offline operation:** the browser's IndexedDB store remains available for local-first workflows. Server-backed processing is added without removing offline workflows.

The Python service is being introduced incrementally. Existing frontend workflows are not considered migrated until they call the corresponding authenticated Python service and pass parity tests against existing behaviour.

## Current Python service foundation

The first service layer lives in `backend/`:

- `GET /health` — service health.
- `POST /v1/finance/summary` — deterministic, currency-separated financial summaries using integer minor units.
- `POST /v1/inventory/valuation` — stock valuation and reorder-level checks using decimal quantities.

These initial calculation endpoints are stateless: they only process the payload supplied in the request and do not read or write merchant records. Database-backed endpoints must add request-scoped Supabase JWT verification and preserve tenant isolation/RLS before they are exposed.

### Run the Python service

Requirements: Python 3.12 or newer.

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e ".[test]"
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000/docs` for the local API schema.

Run backend tests:

```powershell
cd backend
pytest -q
```

## Current workspace modules

- **Overview:** recorded sales, expenses, customer balances, stock alerts and recent activity.
- **Sales:** cash and credit sales, product stock deductions and printable receipts.
- **Inventory:** product catalogue, reorder thresholds, stock adjustments and movement history.
- **Procurement:** suppliers, purchase orders and goods receiving.
- **Customers:** customer directory, credit purchases, balances and payment records.
- **Reports:** period-based financial summaries, daily sales charts, CSV exports and a seven-day sales run-rate indicator.
- **Team access:** owner, administrator and staff roles, member management and role-restricted deletion.
- **Ledger:** searchable, editable business entries.
- **Data protection:** JSON export and restore.

## Important operating behaviour

- Business records are written to the browser's IndexedDB store first.
- Cloud synchronization is **manual**. Use **Sync records** while online to move records between this browser and the connected Supabase business.
- The seven-day outlook is a simple run-rate indicator based on recorded sales. It is not a guaranteed prediction.
- Team members must already have a MOSAIC account. Owners and administrators add them using the account ID shown in **Team access**. Email invitations are not enabled.
- Live payment collection is not connected. Cash, mobile money, card and bank transfer can be recorded as payment methods, but no provider is charged by the app.
- Restoring a JSON backup replaces the local browser records. Export a fresh backup first.

## Requirements

- Node.js 20 or newer for the web application
- Python 3.12 or newer for Python services
- npm
- A Supabase project for sign-in and cloud synchronization

## Local web development

```powershell
npm install
npm run typecheck
npm run build
npm run dev
```

Open the local Vite address shown in the terminal (normally http://localhost:5173).

## Environment

Copy .env.example to .env.local and set:

- VITE_SUPABASE_URL
- VITE_SUPABASE_PUBLISHABLE_KEY

The example file contains the MOSAIC Supabase project URL. Use its publishable key only; never place a Supabase service-role or secret key in browser environment variables.

## Apply database migrations

The migration files are in supabase/migrations. After confirming that the Supabase CLI is installed and authenticated, link the correct project and apply pending migrations:

```powershell
supabase login
supabase link --project-ref axxcwcyzpukqibkxgdwh
supabase migration list
supabase db push
```

Review the migration list before pushing. These commands change the linked Supabase database, not the website deployment.

## Supabase Auth configuration

In the Supabase Dashboard, configure the Site URL and allowed redirect URLs for the local app and the eventual production app URL. Password recovery redirects to /app on the current origin, so the local redirect should include http://localhost:5173/app.

Enable leaked-password protection and configure a production SMTP provider under Supabase Auth settings before inviting real users or relying on production recovery email delivery.

## Verification

GitHub Actions runs Python tests, frontend smoke tests, TypeScript checks and the Vite production build on pushes and pull requests.

## Security

- Keep Row Level Security enabled on every exposed business table.
- Never commit secrets or expose the Supabase service-role key in the browser.
- Python services must verify the caller's Supabase JWT and enforce business membership before accessing merchant data.
- Use integer minor units for money and explicit currency boundaries; never silently combine currencies.
- Review SQL migrations before applying them to a live database.
- Use real provider credentials only in server-side functions when payment integrations are added.
