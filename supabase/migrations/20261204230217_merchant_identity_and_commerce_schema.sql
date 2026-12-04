create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 160),
  default_currency char(3) not null default 'USD',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.business_memberships (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','admin','staff')),
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  sku text not null default '',
  quantity numeric(14,3) not null default 0 check (quantity >= 0),
  unit text not null default 'units',
  cost_minor bigint not null default 0 check (cost_minor >= 0),
  price_minor bigint not null default 0 check (price_minor >= 0),
  currency char(3) not null default 'USD',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id)
);
create unique index products_business_sku_unique on public.products (business_id, lower(sku)) where sku <> '';

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  phone text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  unique (id, business_id)
);

create table public.commerce_entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('sale','expense','payment','note')),
  description text not null,
  amount_minor bigint not null default 0 check (amount_minor >= 0),
  currency char(3) not null default 'USD',
  created_at timestamptz not null default now(),
  customer_id uuid,
  product_id uuid,
  quantity numeric(14,3),
  payment_method text,
  payment_status text check (payment_status in ('paid','credit')),
  updated_at timestamptz not null default now(),
  constraint commerce_entries_customer_business_fk foreign key (customer_id, business_id) references public.customers(id, business_id) on delete set null (customer_id),
  constraint commerce_entries_product_business_fk foreign key (product_id, business_id) references public.products(id, business_id) on delete set null (product_id)
);

create index business_memberships_user_idx on public.business_memberships(user_id);
create index products_business_updated_idx on public.products(business_id, updated_at desc);
create index customers_business_name_idx on public.customers(business_id, name);
create index commerce_entries_business_created_idx on public.commerce_entries(business_id, created_at desc);
create index commerce_entries_business_customer_idx on public.commerce_entries(business_id, customer_id);

alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.business_memberships enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.commerce_entries enable row level security;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.businesses to authenticated;
grant select, insert on public.business_memberships to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.commerce_entries to authenticated;

create policy "Profiles are readable by their owner" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "Users can create their own profile" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "Users can update their own profile" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Business owners can read their businesses" on public.businesses for select to authenticated using (owner_id = (select auth.uid()));
create policy "Users can create businesses they own" on public.businesses for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Business owners can update their businesses" on public.businesses for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy "Users can read their own memberships" on public.business_memberships for select to authenticated using (user_id = (select auth.uid()));
create policy "Business owners can create their owner membership" on public.business_memberships for insert to authenticated with check (
  user_id = (select auth.uid()) and role = 'owner'
  and exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = (select auth.uid()))
);

create policy "Members can read products" on public.products for select to authenticated using (exists (select 1 from public.business_memberships m where m.business_id = products.business_id and m.user_id = (select auth.uid())));
create policy "Members can create products" on public.products for insert to authenticated with check (exists (select 1 from public.business_memberships m where m.business_id = products.business_id and m.user_id = (select auth.uid())));
create policy "Members can update products" on public.products for update to authenticated using (exists (select 1 from public.business_memberships m where m.business_id = products.business_id and m.user_id = (select auth.uid()))) with check (exists (select 1 from public.business_memberships m where m.business_id = products.business_id and m.user_id = (select auth.uid())));
create policy "Members can delete products" on public.products for delete to authenticated using (exists (select 1 from public.business_memberships m where m.business_id = products.business_id and m.user_id = (select auth.uid())));

create policy "Members can read customers" on public.customers for select to authenticated using (exists (select 1 from public.business_memberships m where m.business_id = customers.business_id and m.user_id = (select auth.uid())));
create policy "Members can create customers" on public.customers for insert to authenticated with check (exists (select 1 from public.business_memberships m where m.business_id = customers.business_id and m.user_id = (select auth.uid())));
create policy "Members can update customers" on public.customers for update to authenticated using (exists (select 1 from public.business_memberships m where m.business_id = customers.business_id and m.user_id = (select auth.uid()))) with check (exists (select 1 from public.business_memberships m where m.business_id = customers.business_id and m.user_id = (select auth.uid())));
create policy "Members can delete customers" on public.customers for delete to authenticated using (exists (select 1 from public.business_memberships m where m.business_id = customers.business_id and m.user_id = (select auth.uid())));

create policy "Members can read commerce entries" on public.commerce_entries for select to authenticated using (exists (select 1 from public.business_memberships m where m.business_id = commerce_entries.business_id and m.user_id = (select auth.uid())));
create policy "Members can create commerce entries" on public.commerce_entries for insert to authenticated with check (exists (select 1 from public.business_memberships m where m.business_id = commerce_entries.business_id and m.user_id = (select auth.uid())));
create policy "Members can update commerce entries" on public.commerce_entries for update to authenticated using (exists (select 1 from public.business_memberships m where m.business_id = commerce_entries.business_id and m.user_id = (select auth.uid()))) with check (exists (select 1 from public.business_memberships m where m.business_id = commerce_entries.business_id and m.user_id = (select auth.uid())));
create policy "Members can delete commerce entries" on public.commerce_entries for delete to authenticated using (exists (select 1 from public.business_memberships m where m.business_id = commerce_entries.business_id and m.user_id = (select auth.uid())));
