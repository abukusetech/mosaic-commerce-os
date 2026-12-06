# MOSAIC browser-record to Python calculation mapping

This mapping is based on the current IndexedDB interfaces in `src/lib/db.ts`, write paths in `src/SalesDesk.tsx` and `src/Procurement.tsx`, finance reporting in `src/Finance.tsx`, and serialization in `src/lib/sync.ts`.

## Existing record sources

### Commerce entries

The local `LocalEntry` record contains:
- Identity/scope: `id`, `businessId`, optional `branchId`
- Money: `kind`, `amountMinor`, `currency`, optional `subtotalMinor`, `discountMinor`, `taxMinor`
- Time: `createdAt`
- Classification: optional `category`, `paymentMethod`, `paymentStatus`
- Relations: optional `customerId`, `supplierId`, `purchaseOrderId`, `relatedEntryId`, `accountId`, `shiftId`; optional `dueDate` for credit sales
- POS context: optional `receiptReference`, `saleLines`, `promotionLabel`

`src/lib/sync.ts` maps these to `commerce_entries` snake_case columns, including `related_entry_id`, `payment_status`, `subtotal_minor`, `discount_minor`, `tax_minor` and `account_id`.

### POS sale

`src/SalesDesk.tsx` records a POS sale with:
- `kind = sale`
- `amountMinor = subtotal - discount + tax`
- `subtotalMinor`, `discountMinor`, `taxMinor`
- `paymentStatus = paid | credit`
- Credit sales require an explicit `dueDate` in both the standard sale form and POS; the due date syncs to `commerce_entries.due_date` for invoice aging.
- `paymentMethod`, `accountId` (when explicitly selected), customer, branch, shift and receipt reference

The Python finance summary accepts these monetary fields and checks that the components reconcile.

### Supplier procurement

- Supplier invoices are stored separately in `supplierInvoices`.
- A supplier invoice has `amountMinor`, `invoiceDate`, optional `dueDate`, and a status of unpaid/part_paid/paid/disputed.
- Supplier payment entries currently reference `purchaseOrderId`, not a supplier invoice ID.
- Procurement computes purchase-order due amounts from order lines, returns and payments linked to the purchase order.
- Because one purchase order can have more than one supplier invoice, purchase-order linkage is not enough to allocate a payment to a particular invoice.

### Inventory

- Product-level stock is on `Product.quantity`.
- Warehouse stock is represented by `InventoryBalance.quantity`.
- Stock movements have a type and signed `quantityDelta`; sales are negative issues.
- Open purchase-order quantities are represented by ordered and received line quantities.
- Transfers, stock counts, batches and serial records are separate entities.

## Python request mapping

| Python contract | Source field |
| --- | --- |
| Finance entry ID (future traceability) | `LocalEntry.id` |
| Finance kind | `LocalEntry.kind` |
| Amount | `LocalEntry.amountMinor` |
| Currency | `LocalEntry.currency` |
| Occurred date | Date portion of `LocalEntry.createdAt` |
| Payment status | `LocalEntry.paymentStatus` |
| Subtotal/discount/tax | POS monetary fields on `LocalEntry` |
| Account movement account ID | `LocalEntry.accountId` only; no inference from payment-method text |
| Inventory issue quantity | Absolute value of negative sale movement `quantityDelta` |
| Inventory stock on hand | Product quantity or a specific warehouse balance, not both together |

## Known gaps before live integration

1. A customer receipt workflow now creates a payment entry and an explicit allocation to its selected credit sale. Historical customer payment entries remain unallocated; they are never auto-matched.
2. Supplier payment entries still retain their purchase-order link, and the Finance workspace now adds a separate explicit allocation to a selected supplier invoice. Historical supplier payments remain unallocated until a user allocates them.
3. New supplier invoice balances are derived from explicit allocations. Legacy invoices marked `part_paid` without allocation history have no exact paid amount and are excluded from quantified aging until reconciled.
4. Product quantity and warehouse balances must not be added together; they are alternative stock views depending on warehouse setup.
5. Inventory movement history, product quantities and warehouse balances need a reconciliation policy before Python becomes the source of truth.
6. The current finance screen has its own summary calculations. Python parity tests must use the same fixtures and documented semantics before changing any live UI.
7. Business ID and branch access must be derived from a verified authenticated membership on the server. Client-supplied business scope is untrusted.

This document is a mapping plan, not a live data adapter. No Supabase schema or merchant records were changed.


## Implemented record adapters and API security

- `backend/app/adapters/local_records.py` maps the existing camelCase IndexedDB-shaped LocalEntry, FinancialAccount and InventoryMovement records into pure Python domain inputs.
- The adapters preserve explicit `accountId` values only. They never infer account assignment from `paymentMethod`.
- Account `createdAt` is mapped to the opening date, so pre-account movements are excluded from that account's calculated balance.
- The adapters do not trust or pass a client-supplied `businessId` into a database operation.
- All calculation endpoints now require a verified Supabase access token. The public health endpoint remains available.
- JWT verification supports asymmetric ES256/RS256 signing keys through Supabase JWKS and legacy HS256 only with a server-side `SUPABASE_JWT_SECRET`.
- No database connection is present yet. JWT verification alone does not establish a business membership; database queries must use the user's JWT and RLS before any merchant data is returned.


## First read-only cloud integration

The `POST /v1/cloud/finance/summary` endpoint is now implemented for synchronized `commerce_entries`.

- The caller's verified Supabase JWT is forwarded to PostgREST together with the publishable key. No service-role credential or privileged database connection is used.
- The API checks the caller's own `business_memberships` row through RLS, requires an active membership, and enforces both `sales.read` and `finance.read` permission semantics before reading entries.
- The requested business ID is treated only as a selection; it is not trusted until the authenticated user's membership row confirms access.
- The commerce query is scoped to that business and currency, optionally bounded by inclusive dates and an explicit branch ID. Supabase RLS remains active for every row.
- The endpoint returns synchronized cloud records only. Local unsynchronized IndexedDB records are not included.
- Pagination is supported with a 50,000-record request ceiling. The response identifies its source as `synced_cloud_records_only`.
- A branch filter matches explicit stored branch IDs. It does not infer a default branch for rows with a null branch ID.

This is read-only. It does not change Supabase data or replace the offline-first local TypeScript workflow.


## Read-only cloud inventory integration

- `POST /v1/cloud/inventory/valuation` reads the business's synchronized `products` rows under the user's JWT and RLS, requires `inventory.read`, and groups valuation by product currency.
- It uses the existing `products.quantity`, `cost_minor`, and `reorder_level` fields. It does not add or convert values across currencies.
- `POST /v1/cloud/inventory/replenishment-plan` requires both `inventory.read` and `procurement.read`.
- It uses current `products.quantity`, negative `sale` rows from `inventory_movements` in the requested historical window, and remaining quantities on `purchase_orders` with status `ordered`.
- The current product schema has no supplier pack/order multiple, so suggestions use a multiple of one and disclose this assumption.
- Both endpoints are read-only, limited to synchronized cloud records, and honor explicit business and branch filters. They do not write inventory or purchase-order data.


## Invoice-level payment allocation

The browser now stores `FinancialPaymentAllocation` records in a dedicated IndexedDB table and synchronizes them to `public.financial_payment_allocations` after the linked commerce payment entry and supplier invoice have synchronized.

- Customer receipts are `commerce_entries.kind='payment'` and link to one credit sale through `receivable_entry_id`.
- Supplier disbursements are `commerce_entries.kind='supplier_payment'` and link to one `business_operational_records` row of type `supplier_invoice` through `supplier_invoice_id`.
- Allocation currency must match both linked records. Payment/document business and branch scope are validated. Allocations cannot exceed either the payment amount or invoice amount.
- A payment can be split across multiple invoices; the first Finance UI supports recording a customer receipt against one selected credit sale and allocating existing supplier payments to a selected invoice. Further multi-invoice receipt distribution can be added without changing the allocation model.
- The allocation table uses RLS based on active business membership. Its database trigger is `SECURITY INVOKER`; it does not bypass RLS.
- The cloud ledger-aging endpoint reads synchronized credit sales, supplier invoices and allocations using the caller's JWT. It never guesses payment-to-invoice relationships.
- Supplier invoices with legacy `part_paid` status but no allocation history are unquantified and excluded from the calculated outstanding total with a warning. Newly allocated partial invoices are aged using their explicit allocation rows.

The migration file is committed but not applied to production. Until it is reviewed and applied, new allocations remain local and the sync process reports that the migration is required before uploading them.
