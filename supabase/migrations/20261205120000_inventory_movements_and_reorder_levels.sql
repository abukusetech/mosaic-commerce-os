alter table public.products
  add column if not exists reorder_level numeric(14,3) not null default 5
  check (reorder_level >= 0);

create table public.inventory_movements (
  id uuid primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid,
  product_name text not null,
  movement_type text not null check (movement_type in ('opening','purchase','sale','adjustment','return','waste')),
  quantity_delta numeric(14,3) not null check (quantity_delta <> 0),
  note text not null default '',
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint inventory_movements_product_business_fk
    foreign key (product_id, business_id) references public.products(id, business_id) on delete set null (product_id)
);

create index inventory_movements_business_time_idx
  on public.inventory_movements (business_id, occurred_at desc);
create index inventory_movements_product_time_idx
  on public.inventory_movements (product_id, occurred_at desc);

alter table public.inventory_movements enable row level security;
grant select, insert, update, delete on public.inventory_movements to authenticated;

create policy "Members can read inventory movements" on public.inventory_movements
  for select to authenticated
  using (exists (select 1 from public.business_memberships m where m.business_id = inventory_movements.business_id and m.user_id = (select auth.uid())));
create policy "Members can create inventory movements" on public.inventory_movements
  for insert to authenticated
  with check (exists (select 1 from public.business_memberships m where m.business_id = inventory_movements.business_id and m.user_id = (select auth.uid())));
create policy "Members can update inventory movements" on public.inventory_movements
  for update to authenticated
  using (exists (select 1 from public.business_memberships m where m.business_id = inventory_movements.business_id and m.user_id = (select auth.uid())))
  with check (exists (select 1 from public.business_memberships m where m.business_id = inventory_movements.business_id and m.user_id = (select auth.uid())));
create policy "Members can delete inventory movements" on public.inventory_movements
  for delete to authenticated
  using (exists (select 1 from public.business_memberships m where m.business_id = inventory_movements.business_id and m.user_id = (select auth.uid())));
