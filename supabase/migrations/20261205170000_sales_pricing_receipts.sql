alter table public.commerce_entries
  add column if not exists receipt_reference text,
  add column if not exists subtotal_minor bigint,
  add column if not exists discount_minor bigint not null default 0,
  add column if not exists tax_rate_basis_points integer not null default 0,
  add column if not exists tax_minor bigint not null default 0,
  add column if not exists promotion_label text;

alter table public.commerce_entries
  add constraint commerce_entries_sales_pricing_nonnegative
  check (
    (subtotal_minor is null or subtotal_minor >= 0)
    and discount_minor >= 0
    and tax_rate_basis_points between 0 and 10000
    and tax_minor >= 0
  );

create unique index if not exists commerce_entries_business_receipt_reference_uidx
  on public.commerce_entries (business_id, receipt_reference)
  where receipt_reference is not null;

comment on column public.commerce_entries.receipt_reference is
  'Human-readable, business-scoped receipt reference generated at sale creation.';
comment on column public.commerce_entries.tax_rate_basis_points is
  'Tax percentage stored in basis points; 100 basis points equals 1 percent.';
