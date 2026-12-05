-- Allow all operational record types used by MOSAIC finance and CRM modules.
-- This changes a CHECK constraint only; it does not delete or rewrite records.

alter table public.business_operational_records
  drop constraint if exists business_operational_records_record_type_check;

alter table public.business_operational_records
  add constraint business_operational_records_record_type_check
  check (record_type in (
    'customer_group',
    'customer_interaction',
    'loyalty_transaction',
    'customer_price',
    'supplier_invoice',
    'purchase_return',
    'supplier_price_quote',
    'financial_account',
    'finance_budget',
    'bank_reconciliation',
    'financial_period_close'
  ));
