# MOSAIC

MOSAIC (Merchant Operations, Sales, Analytics & Intelligence Core) is an offline-first commerce workspace for independent merchants.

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

- Node.js 20 or newer
- npm
- A Supabase project for sign-in and cloud synchronization

## Local development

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

Review the migration list before pushing. The team access screen requires 20261205140000_team_membership_permissions.sql; inventory and procurement cloud sync require their corresponding migrations as well. These commands change the linked Supabase database, not the Vercel deployment.

## Supabase Auth configuration

In the Supabase Dashboard, configure the Site URL and allowed redirect URLs for the local app and the eventual production app URL. Password recovery redirects to /app on the current origin, so the local redirect should include http://localhost:5173/app.

Enable leaked-password protection and configure a production SMTP provider under Supabase Auth settings before inviting real users or relying on production recovery email delivery.

## Verification

```powershell
npm run typecheck
npm run build
```

GitHub Actions runs both checks on pushes to main.

## Security

- Keep Row Level Security enabled on every exposed business table.
- Never commit secrets or expose the Supabase service-role key in the browser.
- Review the SQL migrations before applying them to a live database.
- Use real provider credentials only in server-side functions when payment integrations are added.