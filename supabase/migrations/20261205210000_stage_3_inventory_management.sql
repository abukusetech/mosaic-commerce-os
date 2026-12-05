alter table public.commerce_entries add column if not exists serial_ids jsonb;

alter table public.inventory_movements drop constraint if exists inventory_movements_movement_type_check;
alter table public.inventory_movements add constraint inventory_movements_movement_type_check
  check (movement_type in ('opening','purchase','sale','adjustment','return','waste','transfer','count'));

alter table public.products
  add column if not exists barcode text,
  add column if not exists category text,
  add column if not exists brand text,
  add column if not exists specifications text,
  add column if not exists variations jsonb not null default '[]'::jsonb,
  add column if not exists tracking_mode text not null default 'none'
    check (tracking_mode in ('none','batch','serial'));

create unique index if not exists products_business_barcode_unique
  on public.products (business_id, barcode) where barcode is not null and barcode <> '';

alter table public.inventory_movements
  add column if not exists warehouse_id uuid;

create table if not exists public.inventory_warehouses (
  id uuid primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.inventory_balances (
  id uuid primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.inventory_batches (
  id uuid primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.inventory_serials (
  id uuid primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.inventory_transfers (
  id uuid primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.stock_counts (
  id uuid primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists inventory_warehouses_business_idx on public.inventory_warehouses(business_id);
create index if not exists inventory_balances_business_idx on public.inventory_balances(business_id);
create index if not exists inventory_batches_business_idx on public.inventory_batches(business_id);
create index if not exists inventory_serials_business_idx on public.inventory_serials(business_id);
create index if not exists inventory_transfers_business_idx on public.inventory_transfers(business_id);
create index if not exists stock_counts_business_idx on public.stock_counts(business_id);

do $$
declare t text;
begin
  foreach t in array array['inventory_warehouses','inventory_balances','inventory_batches','inventory_serials','inventory_transfers','stock_counts']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "Business members can read inventory records" on public.%I', t);
    execute format('drop policy if exists "Business members can create inventory records" on public.%I', t);
    execute format('drop policy if exists "Business members can update inventory records" on public.%I', t);
    execute format('drop policy if exists "Business members can delete inventory records" on public.%I', t);
    execute format('create policy "Business members can read inventory records" on public.%I for select to authenticated using (exists (select 1 from public.business_memberships m where m.business_id = %I.business_id and m.user_id = (select auth.uid())))', t, t);
    execute format('create policy "Business members can create inventory records" on public.%I for insert to authenticated with check (exists (select 1 from public.business_memberships m where m.business_id = %I.business_id and m.user_id = (select auth.uid())))', t, t);
    execute format('create policy "Business members can update inventory records" on public.%I for update to authenticated using (exists (select 1 from public.business_memberships m where m.business_id = %I.business_id and m.user_id = (select auth.uid()))) with check (exists (select 1 from public.business_memberships m where m.business_id = %I.business_id and m.user_id = (select auth.uid())))', t, t, t);
    execute format('create policy "Business members can delete inventory records" on public.%I for delete to authenticated using (exists (select 1 from public.business_memberships m where m.business_id = %I.business_id and m.user_id = (select auth.uid())))', t, t);
  end loop;
end $$;
