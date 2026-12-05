-- Stage 2: quotations, pro forma invoices, sales orders and cash-register shifts.
alter table public.customers
  add constraint customers_id_business_id_unique unique (id,business_id);

alter table public.commerce_entries
  add column if not exists shift_id uuid,
  add column if not exists sale_lines jsonb;

create table if not exists public.sales_documents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid references public.business_branches(id) on delete set null,
  document_type text not null check (document_type in ('quotation','proforma','order')),
  reference text not null,
  status text not null default 'issued' check (status in ('draft','issued','accepted','converted','cancelled')),
  customer_id uuid,
  currency text not null,
  lines jsonb not null default '[]'::jsonb,
  subtotal_minor bigint not null check (subtotal_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  tax_rate_basis_points integer not null default 0 check (tax_rate_basis_points between 0 and 10000),
  tax_minor bigint not null default 0 check (tax_minor >= 0),
  total_minor bigint not null check (total_minor >= 0),
  notes text not null default '',
  valid_until date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sales_documents_business_reference_unique unique (business_id, reference),
  constraint sales_documents_customer_business_fk foreign key (customer_id,business_id)
    references public.customers(id,business_id) on delete set null (customer_id)
);

create table if not exists public.cash_register_shifts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid references public.business_branches(id) on delete set null,
  reference text not null,
  currency text not null default 'USD',
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  opening_float_minor bigint not null default 0 check (opening_float_minor >= 0),
  expected_cash_minor bigint,
  counted_cash_minor bigint,
  difference_minor bigint,
  opening_note text not null default '',
  closing_note text,
  status text not null check (status in ('open','closed')),
  constraint cash_register_shifts_business_reference_unique unique (business_id,reference),
  constraint cash_register_shifts_id_business_unique unique (id,business_id),
  constraint cash_register_shifts_close_state check (
    (status='open' and closed_at is null and counted_cash_minor is null)
    or (status='closed' and closed_at is not null and counted_cash_minor is not null)
  )
);

create unique index if not exists cash_register_one_open_shift_per_branch
  on public.cash_register_shifts (business_id, coalesce(branch_id,'00000000-0000-0000-0000-000000000000'::uuid))
  where status='open';

alter table public.commerce_entries
  add constraint commerce_entries_shift_business_fk
  foreign key (shift_id,business_id)
  references public.cash_register_shifts(id,business_id)
  on delete set null (shift_id);

create index if not exists sales_documents_business_created_idx
  on public.sales_documents(business_id,created_at desc);
create index if not exists cash_register_shifts_business_opened_idx
  on public.cash_register_shifts(business_id,opened_at desc);
create index if not exists commerce_entries_shift_idx
  on public.commerce_entries(business_id,shift_id) where shift_id is not null;

drop trigger if exists sales_documents_validate_branch_business on public.sales_documents;
create trigger sales_documents_validate_branch_business
before insert or update of business_id, branch_id on public.sales_documents
for each row execute function public.validate_record_branch_business();

drop trigger if exists cash_register_shifts_validate_branch_business on public.cash_register_shifts;
create trigger cash_register_shifts_validate_branch_business
before insert or update of business_id, branch_id on public.cash_register_shifts
for each row execute function public.validate_record_branch_business();

alter table public.sales_documents enable row level security;
alter table public.cash_register_shifts enable row level security;

drop policy if exists "Business members can access sales documents" on public.sales_documents;
create policy "Business members can access sales documents"
  on public.sales_documents for all to authenticated
  using (exists (select 1 from public.business_memberships m where m.business_id=sales_documents.business_id and m.user_id=auth.uid()))
  with check (exists (select 1 from public.business_memberships m where m.business_id=sales_documents.business_id and m.user_id=auth.uid()));

drop policy if exists "Business members can access cash register shifts" on public.cash_register_shifts;
create policy "Business members can access cash register shifts"
  on public.cash_register_shifts for all to authenticated
  using (exists (select 1 from public.business_memberships m where m.business_id=cash_register_shifts.business_id and m.user_id=auth.uid()))
  with check (exists (select 1 from public.business_memberships m where m.business_id=cash_register_shifts.business_id and m.user_id=auth.uid()));
