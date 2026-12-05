-- Stage 1: multi-branch business structure.
-- This migration is committed for review; it is not applied to the live database.

create table if not exists public.business_branches (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  code text not null,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint business_branches_name_nonempty check (length(trim(name)) > 0),
  constraint business_branches_code_nonempty check (length(trim(code)) > 0),
  constraint business_branches_business_code_unique unique (business_id, code)
);

create unique index if not exists business_branches_one_primary_per_business
  on public.business_branches (business_id) where is_primary;

alter table public.commerce_entries add column if not exists branch_id uuid references public.business_branches(id) on delete set null;
alter table public.products add column if not exists branch_id uuid references public.business_branches(id) on delete set null;
alter table public.customers add column if not exists branch_id uuid references public.business_branches(id) on delete set null;
alter table public.suppliers add column if not exists branch_id uuid references public.business_branches(id) on delete set null;
alter table public.purchase_orders add column if not exists branch_id uuid references public.business_branches(id) on delete set null;
alter table public.inventory_movements add column if not exists branch_id uuid references public.business_branches(id) on delete set null;

create index if not exists commerce_entries_business_branch_created_idx on public.commerce_entries(business_id, branch_id, created_at desc);
create index if not exists products_business_branch_idx on public.products(business_id, branch_id);
create index if not exists customers_business_branch_idx on public.customers(business_id, branch_id);
create index if not exists suppliers_business_branch_idx on public.suppliers(business_id, branch_id);
create index if not exists purchase_orders_business_branch_idx on public.purchase_orders(business_id, branch_id);
create index if not exists inventory_movements_business_branch_idx on public.inventory_movements(business_id, branch_id);

alter table public.business_branches enable row level security;

drop policy if exists "Business members can view branches" on public.business_branches;
create policy "Business members can view branches"
  on public.business_branches for select to authenticated
  using (exists (
    select 1 from public.business_memberships m
    where m.business_id = business_branches.business_id and m.user_id = auth.uid()
  ));

drop policy if exists "Business owners and admins can create branches" on public.business_branches;
create policy "Business owners and admins can create branches"
  on public.business_branches for insert to authenticated
  with check (exists (
    select 1 from public.business_memberships m
    where m.business_id = business_branches.business_id
      and m.user_id = auth.uid() and m.role in ('owner','admin')
  ));

drop policy if exists "Business owners and admins can update branches" on public.business_branches;
create policy "Business owners and admins can update branches"
  on public.business_branches for update to authenticated
  using (exists (
    select 1 from public.business_memberships m
    where m.business_id = business_branches.business_id
      and m.user_id = auth.uid() and m.role in ('owner','admin')
  ))
  with check (exists (
    select 1 from public.business_memberships m
    where m.business_id = business_branches.business_id
      and m.user_id = auth.uid() and m.role in ('owner','admin')
  ));

drop policy if exists "Business owners can delete non-primary branches" on public.business_branches;
create policy "Business owners can delete non-primary branches"
  on public.business_branches for delete to authenticated
  using (is_primary = false and exists (
    select 1 from public.business_memberships m
    where m.business_id = business_branches.business_id
      and m.user_id = auth.uid() and m.role = 'owner'
  ));

-- Provision one primary branch per existing business, then attach existing records.
insert into public.business_branches (business_id, name, code, is_primary)
select b.id, 'Main branch', 'MAIN', true
from public.businesses b
where not exists (select 1 from public.business_branches br where br.business_id = b.id);

update public.commerce_entries e set branch_id = br.id
from public.business_branches br
where e.business_id = br.business_id and br.is_primary = true and e.branch_id is null;

update public.products p set branch_id = br.id
from public.business_branches br
where p.business_id = br.business_id and br.is_primary = true and p.branch_id is null;

update public.customers c set branch_id = br.id
from public.business_branches br
where c.business_id = br.business_id and br.is_primary = true and c.branch_id is null;

update public.suppliers s set branch_id = br.id
from public.business_branches br
where s.business_id = br.business_id and br.is_primary = true and s.branch_id is null;

update public.purchase_orders p set branch_id = br.id
from public.business_branches br
where p.business_id = br.business_id and br.is_primary = true and p.branch_id is null;

update public.inventory_movements i set branch_id = br.id
from public.business_branches br
where i.business_id = br.business_id and br.is_primary = true and i.branch_id is null;

-- A branch must belong to the same business as the record referencing it.
create or replace function public.validate_record_branch_business()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.branch_id is not null and not exists (
    select 1 from public.business_branches br
    where br.id = new.branch_id and br.business_id = new.business_id
  ) then
    raise exception 'Branch does not belong to this business' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists commerce_entries_validate_branch_business on public.commerce_entries;
create trigger commerce_entries_validate_branch_business before insert or update of business_id, branch_id on public.commerce_entries
for each row execute function public.validate_record_branch_business();

drop trigger if exists products_validate_branch_business on public.products;
create trigger products_validate_branch_business before insert or update of business_id, branch_id on public.products
for each row execute function public.validate_record_branch_business();

drop trigger if exists customers_validate_branch_business on public.customers;
create trigger customers_validate_branch_business before insert or update of business_id, branch_id on public.customers
for each row execute function public.validate_record_branch_business();

drop trigger if exists suppliers_validate_branch_business on public.suppliers;
create trigger suppliers_validate_branch_business before insert or update of business_id, branch_id on public.suppliers
for each row execute function public.validate_record_branch_business();

drop trigger if exists purchase_orders_validate_branch_business on public.purchase_orders;
create trigger purchase_orders_validate_branch_business before insert or update of business_id, branch_id on public.purchase_orders
for each row execute function public.validate_record_branch_business();

drop trigger if exists inventory_movements_validate_branch_business on public.inventory_movements;
create trigger inventory_movements_validate_branch_business before insert or update of business_id, branch_id on public.inventory_movements
for each row execute function public.validate_record_branch_business();
