alter table public.businesses
  add column if not exists address text not null default '',
  add column if not exists contact_email text not null default '',
  add column if not exists contact_phone text not null default '',
  add column if not exists tax_identifier text not null default '',
  add column if not exists logo_url text not null default '',
  add column if not exists receipt_footer text not null default '',
  add column if not exists receipt_prefix text not null default 'RCP-',
  add column if not exists invoice_prefix text not null default 'INV-',
  add column if not exists locale text not null default 'en-KE',
  add column if not exists timezone text not null default 'Africa/Nairobi',
  add column if not exists date_format text not null default 'dd/MM/yyyy',
  add column if not exists number_format text not null default 'en-KE',
  add column if not exists default_tax_rate_basis_points integer not null default 0
    check (default_tax_rate_basis_points between 0 and 10000);

create table if not exists public.business_exchange_rates (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  base_currency char(3) not null,
  quote_currency char(3) not null,
  rate numeric(20,10) not null check (rate > 0),
  effective_at timestamptz not null default now(),
  source text not null default 'manual',
  note text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint business_exchange_rates_pair_check check (base_currency <> quote_currency),
  constraint business_exchange_rates_business_pair_effective_unique unique (business_id, base_currency, quote_currency, effective_at)
);

create index if not exists business_exchange_rates_lookup_idx
  on public.business_exchange_rates (business_id, base_currency, quote_currency, effective_at desc);

alter table public.business_exchange_rates enable row level security;
grant select, insert, update, delete on public.business_exchange_rates to authenticated;

drop policy if exists "Members can read business exchange rates" on public.business_exchange_rates;
create policy "Members can read business exchange rates"
  on public.business_exchange_rates for select to authenticated
  using (private.is_business_member(business_id));

drop policy if exists "Owners and admins manage business exchange rates" on public.business_exchange_rates;
create policy "Owners and admins manage business exchange rates"
  on public.business_exchange_rates for all to authenticated
  using (private.is_business_admin(business_id))
  with check (private.is_business_admin(business_id));

