create extension if not exists pgcrypto;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 160),
  default_currency char(3) not null default 'USD',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  preferred_locale text not null default 'en',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','manager','staff','viewer')),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 180),
  sku text,
  unit text not null default 'item',
  quantity numeric(14,3) not null default 0,
  reorder_level numeric(14,3) not null default 0,
  cost_minor bigint not null default 0 check (cost_minor >= 0),
  price_minor bigint not null default 0 check (price_minor >= 0),
  currency char(3) not null default 'USD',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, sku)
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 180),
  phone text,
  email text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  reference text,
  status text not null default 'completed' check (status in ('draft','completed','voided')),
  subtotal_minor bigint not null default 0 check (subtotal_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  total_minor bigint not null default 0 check (total_minor >= 0),
  amount_paid_minor bigint not null default 0 check (amount_paid_minor >= 0),
  currency char(3) not null default 'USD',
  notes text,
  occurred_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  description text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price_minor bigint not null check (unit_price_minor >= 0),
  line_total_minor bigint not null check (line_total_minor >= 0),
  created_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sale_id uuid references public.sales(id) on delete set null,
  customer_id uuid references public.customers(id) on delete set null,
  direction text not null check (direction in ('in','out')),
  method text not null default 'cash',
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null default 'USD',
  external_reference text,
  occurred_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  description text not null,
  category text not null default 'general',
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null default 'USD',
  occurred_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  movement_type text not null check (movement_type in ('opening','purchase','sale','adjustment','return','waste')),
  quantity_delta numeric(14,3) not null check (quantity_delta <> 0),
  source_id uuid,
  note text,
  occurred_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.sync_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  operation_id uuid not null,
  entity_type text not null,
  entity_id uuid not null,
  operation text not null check (operation in ('insert','update','delete')),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'received' check (status in ('received','applied','rejected')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, operation_id)
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index memberships_user_idx on public.memberships(user_id);
create index products_org_name_idx on public.products(organization_id, name);
create index customers_org_name_idx on public.customers(organization_id, name);
create index sales_org_occurred_idx on public.sales(organization_id, occurred_at desc);
create index payments_org_occurred_idx on public.payments(organization_id, occurred_at desc);
create index expenses_org_occurred_idx on public.expenses(organization_id, occurred_at desc);
create index inventory_product_occurred_idx on public.inventory_movements(product_id, occurred_at desc);
create index audit_org_created_idx on public.audit_logs(organization_id, created_at desc);

create or replace function public.is_org_member(target_org uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships
    where organization_id = target_org and user_id = auth.uid()
  );
$$;

create or replace function public.create_organization(org_name text, currency_code text default 'USD')
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare new_org_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if char_length(trim(org_name)) not between 1 and 160 then raise exception 'Business name must be between 1 and 160 characters'; end if;
  if currency_code !~ '^[A-Z]{3}$' then raise exception 'Currency must be a three-letter ISO code'; end if;
  insert into public.organizations(name, default_currency) values (trim(org_name), currency_code)
  returning id into new_org_id;
  insert into public.memberships(organization_id, user_id, role) values (new_org_id, auth.uid(), 'owner');
  insert into public.profiles(id) values (auth.uid()) on conflict (id) do nothing;
  return new_org_id;
end;
$$;

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.sync_events enable row level security;
alter table public.audit_logs enable row level security;

create policy "Members can read their organizations" on public.organizations for select using (public.is_org_member(id));
create policy "Owners and admins can update organizations" on public.organizations for update using (exists (select 1 from public.memberships m where m.organization_id = id and m.user_id = auth.uid() and m.role in ('owner','admin'))) with check (exists (select 1 from public.memberships m where m.organization_id = id and m.user_id = auth.uid() and m.role in ('owner','admin')));
create policy "Users can read their profile" on public.profiles for select using (id = auth.uid());
create policy "Users can update their profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy "Members can read memberships" on public.memberships for select using (public.is_org_member(organization_id));
create policy "Owners can manage memberships" on public.memberships for all using (exists (select 1 from public.memberships m where m.organization_id = memberships.organization_id and m.user_id = auth.uid() and m.role = 'owner')) with check (exists (select 1 from public.memberships m where m.organization_id = memberships.organization_id and m.user_id = auth.uid() and m.role = 'owner'));

create policy "Organization members manage products" on public.products for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "Organization members manage customers" on public.customers for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "Organization members manage sales" on public.sales for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "Organization members manage sale items" on public.sale_items for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "Organization members manage payments" on public.payments for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "Organization members manage expenses" on public.expenses for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "Organization members manage inventory movements" on public.inventory_movements for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "Organization members read sync events" on public.sync_events for select using (public.is_org_member(organization_id));
create policy "Organization members insert sync events" on public.sync_events for insert with check (public.is_org_member(organization_id));
create policy "Organization members read audit logs" on public.audit_logs for select using (public.is_org_member(organization_id));
