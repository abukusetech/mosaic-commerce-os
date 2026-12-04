create table public.suppliers (
  id uuid primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 180),
  contact_name text not null default '',
  phone text not null default '',
  email text not null default '',
  address text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id)
);

create index suppliers_business_name_idx on public.suppliers (business_id, name);

create table public.purchase_orders (
  id uuid primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  supplier_id uuid,
  reference text not null,
  status text not null default 'draft' check (status in ('draft','ordered','received','cancelled')),
  currency char(3) not null default 'USD',
  notes text not null default '',
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  ordered_at timestamptz,
  received_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchase_orders_supplier_business_fk
    foreign key (supplier_id, business_id) references public.suppliers(id, business_id) on delete set null (supplier_id),
  unique (business_id, reference)
);

create index purchase_orders_business_created_idx on public.purchase_orders (business_id, created_at desc);
create index purchase_orders_supplier_idx on public.purchase_orders (supplier_id);

alter table public.suppliers enable row level security;
alter table public.purchase_orders enable row level security;

grant select, insert, update, delete on public.suppliers to authenticated;
grant select, insert, update, delete on public.purchase_orders to authenticated;

create policy "Members can read suppliers" on public.suppliers
  for select to authenticated
  using (exists (select 1 from public.business_memberships m where m.business_id = suppliers.business_id and m.user_id = (select auth.uid())));
create policy "Members can create suppliers" on public.suppliers
  for insert to authenticated
  with check (exists (select 1 from public.business_memberships m where m.business_id = suppliers.business_id and m.user_id = (select auth.uid())));
create policy "Members can update suppliers" on public.suppliers
  for update to authenticated
  using (exists (select 1 from public.business_memberships m where m.business_id = suppliers.business_id and m.user_id = (select auth.uid())))
  with check (exists (select 1 from public.business_memberships m where m.business_id = suppliers.business_id and m.user_id = (select auth.uid())));
create policy "Members can delete suppliers" on public.suppliers
  for delete to authenticated
  using (exists (select 1 from public.business_memberships m where m.business_id = suppliers.business_id and m.user_id = (select auth.uid())));

create policy "Members can read purchase orders" on public.purchase_orders
  for select to authenticated
  using (exists (select 1 from public.business_memberships m where m.business_id = purchase_orders.business_id and m.user_id = (select auth.uid())));
create policy "Members can create purchase orders" on public.purchase_orders
  for insert to authenticated
  with check (exists (select 1 from public.business_memberships m where m.business_id = purchase_orders.business_id and m.user_id = (select auth.uid())));
create policy "Members can update purchase orders" on public.purchase_orders
  for update to authenticated
  using (exists (select 1 from public.business_memberships m where m.business_id = purchase_orders.business_id and m.user_id = (select auth.uid())))
  with check (exists (select 1 from public.business_memberships m where m.business_id = purchase_orders.business_id and m.user_id = (select auth.uid())));
create policy "Members can delete purchase orders" on public.purchase_orders
  for delete to authenticated
  using (exists (select 1 from public.business_memberships m where m.business_id = purchase_orders.business_id and m.user_id = (select auth.uid())));
