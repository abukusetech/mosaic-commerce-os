alter table public.customers
  add column if not exists email text not null default '',
  add column if not exists address text not null default '',
  add column if not exists group_id uuid,
  add column if not exists birthday date,
  add column if not exists loyalty_points integer not null default 0 check (loyalty_points >= 0),
  add column if not exists pricing_tier text,
  add column if not exists updated_at timestamptz not null default now();

alter table public.purchase_orders
  add column if not exists approval_status text not null default 'pending' check (approval_status in ('pending','approved','rejected')),
  add column if not exists approved_by text,
  add column if not exists approved_at timestamptz;

create table if not exists public.business_operational_records (
  id uuid primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid,
  record_type text not null check (record_type in ('customer_group','customer_interaction','loyalty_transaction','customer_price','supplier_invoice','purchase_return','supplier_price_quote')),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload)='object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, record_type, id)
);

create index if not exists business_operational_records_lookup_idx
  on public.business_operational_records (business_id, record_type, created_at desc);

alter table public.business_operational_records enable row level security;
grant select, insert, update, delete on public.business_operational_records to authenticated;

create policy "Members can read operational records" on public.business_operational_records
  for select to authenticated
  using (exists (select 1 from public.business_memberships m where m.business_id=business_operational_records.business_id and m.user_id=(select auth.uid())));

create policy "Members can create operational records" on public.business_operational_records
  for insert to authenticated
  with check (exists (select 1 from public.business_memberships m where m.business_id=business_operational_records.business_id and m.user_id=(select auth.uid())));

create policy "Members can update operational records" on public.business_operational_records
  for update to authenticated
  using (exists (select 1 from public.business_memberships m where m.business_id=business_operational_records.business_id and m.user_id=(select auth.uid())))
  with check (exists (select 1 from public.business_memberships m where m.business_id=business_operational_records.business_id and m.user_id=(select auth.uid())));

create policy "Members can delete operational records" on public.business_operational_records
  for delete to authenticated
  using (exists (select 1 from public.business_memberships m where m.business_id=business_operational_records.business_id and m.user_id=(select auth.uid())));

create or replace function public.guard_purchase_order_approval()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if (new.approval_status <> 'pending' or new.approved_by is not null or new.approved_at is not null)
      and not private.is_business_admin(new.business_id) then
      raise exception 'Only business owners and administrators can approve purchase orders';
    end if;
  elsif (
    new.approval_status is distinct from old.approval_status
    or new.approved_by is distinct from old.approved_by
    or new.approved_at is distinct from old.approved_at
  ) and not private.is_business_admin(new.business_id) then
    raise exception 'Only business owners and administrators can approve purchase orders';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_purchase_order_approval on public.purchase_orders;
create trigger guard_purchase_order_approval
before insert or update on public.purchase_orders
for each row execute function public.guard_purchase_order_approval();

create or replace function public.guard_supplier_return_approval()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.record_type = 'purchase_return'
      and coalesce(new.payload->>'status','') = 'completed'
      and not private.is_business_admin(new.business_id) then
      raise exception 'Only business owners and administrators can complete supplier returns';
    end if;
  elsif new.record_type = 'purchase_return'
    and coalesce(new.payload->>'status','') = 'completed'
    and coalesce(old.payload->>'status','') <> 'completed'
    and not private.is_business_admin(new.business_id) then
    raise exception 'Only business owners and administrators can complete supplier returns';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_supplier_return_approval on public.business_operational_records;
create trigger guard_supplier_return_approval
before insert or update on public.business_operational_records
for each row execute function public.guard_supplier_return_approval();
