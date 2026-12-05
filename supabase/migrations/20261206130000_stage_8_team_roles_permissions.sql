alter table public.business_memberships
  drop constraint if exists business_memberships_role_check,
  add constraint business_memberships_role_check
    check (role in ('owner','admin','manager','cashier','stock_controller','staff')),
  add column if not exists permissions jsonb not null default '{}'::jsonb,
  add column if not exists status text not null default 'active'
    check (status in ('active','suspended')),
  add column if not exists suspended_at timestamptz,
  add column if not exists suspended_by uuid references auth.users(id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();

create table if not exists public.business_invitations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  email text not null check (position('@' in email) > 1),
  role text not null check (role in ('manager','cashier','stock_controller','staff')),
  permissions jsonb not null default '{}'::jsonb,
  invite_code uuid not null unique default gen_random_uuid(),
  status text not null default 'pending' check (status in ('pending','accepted','revoked','expired')),
  expires_at timestamptz not null default now() + interval '7 days',
  created_by uuid not null references auth.users(id) on delete cascade,
  accepted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz
);
create unique index if not exists business_invitations_pending_email_unique
  on public.business_invitations(business_id, lower(email)) where status='pending';

create table if not exists public.business_activity_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);
create index if not exists business_activity_logs_timeline_idx
  on public.business_activity_logs(business_id, occurred_at desc);

create or replace function private.is_business_member(target_business uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.business_memberships m
    where m.business_id=target_business and m.user_id=(select auth.uid()) and m.status='active'
  );
$$;

create or replace function private.is_business_admin(target_business uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_business_owner(target_business)
    or exists (
      select 1 from public.business_memberships m
      where m.business_id=target_business and m.user_id=(select auth.uid())
        and m.role='admin' and m.status='active'
    );
$$;

create or replace function private.has_business_permission(target_business uuid, permission_key text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case
    when private.is_business_admin(target_business) then true
    when not private.is_business_member(target_business) then false
    else coalesce((
      select case
        when m.permissions ? permission_key then (m.permissions->>permission_key)::boolean
        when m.role='manager' then permission_key in ('sales.read','sales.write','inventory.read','inventory.write','customers.read','customers.write','procurement.read','procurement.write','finance.read','finance.write','reports.read','team.read','transactions.approve')
        when m.role='cashier' then permission_key in ('sales.read','sales.write','customers.read','customers.write')
        when m.role='stock_controller' then permission_key in ('inventory.read','inventory.write','procurement.read','procurement.write')
        when m.role='staff' then permission_key in ('sales.read','sales.write','inventory.read','customers.read','customers.write')
        else false
      end
      from public.business_memberships m
      where m.business_id=target_business and m.user_id=(select auth.uid()) and m.status='active'
    ),false)
  end;
$$;

revoke all on function private.has_business_permission(uuid,text) from public,anon;
grant execute on function private.has_business_permission(uuid,text) to authenticated;

alter table public.business_invitations enable row level security;
alter table public.business_activity_logs enable row level security;
grant select,insert,update,delete on public.business_invitations to authenticated;
grant select on public.business_activity_logs to authenticated;

drop policy if exists "Business admins manage invitations" on public.business_invitations;
create policy "Business admins manage invitations" on public.business_invitations
  for all to authenticated
  using (private.is_business_admin(business_id))
  with check (private.is_business_admin(business_id));
drop policy if exists "Invitees can read their pending invitations" on public.business_invitations;
create policy "Invitees can read their pending invitations" on public.business_invitations
  for select to authenticated
  using (lower(email)=lower(coalesce((select auth.jwt()->>'email'),'')) and status='pending' and expires_at>now());

drop policy if exists "Business managers can read activity logs" on public.business_activity_logs;
create policy "Business managers can read activity logs" on public.business_activity_logs
  for select to authenticated
  using (private.is_business_admin(business_id) or private.has_business_permission(business_id,'team.read'));

create or replace function public.accept_business_invitation(target_invite_code uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare invite public.business_invitations%rowtype;
begin
  if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
  select * into invite from public.business_invitations i
  where i.invite_code=target_invite_code and i.status='pending'
    and i.expires_at>now()
    and lower(i.email)=lower(coalesce((select auth.jwt()->>'email'),'')) for update;
  if not found then raise exception 'Invitation is invalid, expired or belongs to another email address'; end if;
  insert into public.business_memberships(business_id,user_id,role,permissions,status)
  values(invite.business_id,(select auth.uid()),invite.role,invite.permissions,'active')
  on conflict (business_id,user_id) do nothing;
  update public.business_invitations set status='accepted',accepted_by=(select auth.uid()),accepted_at=now()
  where id=invite.id;
  return invite.business_id;
end;
$$;
revoke all on function public.accept_business_invitation(uuid) from public,anon;
grant execute on function public.accept_business_invitation(uuid) to authenticated;

create or replace function private.capture_business_activity()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare row_data jsonb; target_business uuid; target_id text; action_name text;
begin
  row_data := case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
  target_business := (row_data->>'business_id')::uuid;
  target_id := row_data->>'id';
  action_name := lower(tg_op);
  insert into public.business_activity_logs(business_id,actor_id,action,entity,entity_id,metadata)
  values(target_business,(select auth.uid()),action_name,tg_table_name,target_id,
    jsonb_build_object('recorded_at',now(),'record_kind',row_data->>'kind'));
  if tg_op='DELETE' then return old; else return new; end if;
end;
$$;
revoke all on function private.capture_business_activity() from public,anon;

do $$
declare t text;
begin
  foreach t in array array[
    'products','customers','commerce_entries','suppliers','purchase_orders','inventory_movements',
    'sales_documents','cash_register_shifts','inventory_warehouses','inventory_balances',
    'inventory_batches','inventory_serials','inventory_transfers','stock_counts','business_operational_records','business_branches','business_exchange_rates'
  ] loop
    execute format('drop trigger if exists mosaic_activity_log on public.%I',t);
    execute format('create trigger mosaic_activity_log after insert or update or delete on public.%I for each row execute function private.capture_business_activity()',t);
  end loop;
end $$;

-- Permission-aware access for core operational records.
drop policy if exists "Members can read products" on public.products;
drop policy if exists "Members can create products" on public.products;
drop policy if exists "Members can update products" on public.products;
drop policy if exists "Business admins can delete products" on public.products;
create policy "Inventory permission reads products" on public.products for select to authenticated using (private.has_business_permission(business_id,'inventory.read'));
create policy "Inventory permission creates products" on public.products for insert to authenticated with check (private.has_business_permission(business_id,'inventory.write'));
create policy "Inventory permission updates products" on public.products for update to authenticated using (private.has_business_permission(business_id,'inventory.write')) with check (private.has_business_permission(business_id,'inventory.write'));
create policy "Admins delete products" on public.products for delete to authenticated using (private.is_business_admin(business_id));

drop policy if exists "Members can read customers" on public.customers;
drop policy if exists "Members can create customers" on public.customers;
drop policy if exists "Members can update customers" on public.customers;
drop policy if exists "Business admins can delete customers" on public.customers;
create policy "Customer permission reads customers" on public.customers for select to authenticated using (private.has_business_permission(business_id,'customers.read'));
create policy "Customer permission creates customers" on public.customers for insert to authenticated with check (private.has_business_permission(business_id,'customers.write'));
create policy "Customer permission updates customers" on public.customers for update to authenticated using (private.has_business_permission(business_id,'customers.write')) with check (private.has_business_permission(business_id,'customers.write'));
create policy "Admins delete customers" on public.customers for delete to authenticated using (private.is_business_admin(business_id));

drop policy if exists "Members can read commerce entries" on public.commerce_entries;
drop policy if exists "Members can create commerce entries" on public.commerce_entries;
drop policy if exists "Members can update commerce entries" on public.commerce_entries;
drop policy if exists "Business admins can delete commerce entries" on public.commerce_entries;
create policy "Permission reads commerce entries" on public.commerce_entries for select to authenticated using (
  (kind in ('sale','payment','refund') and private.has_business_permission(business_id,'sales.read'))
  or (kind in ('expense','supplier_payment') and private.has_business_permission(business_id,'finance.read'))
  or (kind='note' and private.is_business_member(business_id))
);
create policy "Permission creates commerce entries" on public.commerce_entries for insert to authenticated with check (
  (kind in ('sale','payment','refund') and private.has_business_permission(business_id,'sales.write'))
  or (kind in ('expense','supplier_payment') and private.has_business_permission(business_id,'finance.write'))
  or (kind='note' and private.is_business_member(business_id))
);
create policy "Permission updates commerce entries" on public.commerce_entries for update to authenticated using (
  (kind in ('sale','payment','refund') and private.has_business_permission(business_id,'sales.write'))
  or (kind in ('expense','supplier_payment') and private.has_business_permission(business_id,'finance.write'))
  or (kind='note' and private.is_business_member(business_id))
) with check (
  (kind in ('sale','payment','refund') and private.has_business_permission(business_id,'sales.write'))
  or (kind in ('expense','supplier_payment') and private.has_business_permission(business_id,'finance.write'))
  or (kind='note' and private.is_business_member(business_id))
);
create policy "Admins delete commerce entries" on public.commerce_entries for delete to authenticated using (private.is_business_admin(business_id));

drop policy if exists "Members can read suppliers" on public.suppliers;
drop policy if exists "Members can create suppliers" on public.suppliers;
drop policy if exists "Members can update suppliers" on public.suppliers;
drop policy if exists "Business admins can delete suppliers" on public.suppliers;
create policy "Procurement permission reads suppliers" on public.suppliers for select to authenticated using (private.has_business_permission(business_id,'procurement.read'));
create policy "Procurement permission creates suppliers" on public.suppliers for insert to authenticated with check (private.has_business_permission(business_id,'procurement.write'));
create policy "Procurement permission updates suppliers" on public.suppliers for update to authenticated using (private.has_business_permission(business_id,'procurement.write')) with check (private.has_business_permission(business_id,'procurement.write'));
create policy "Admins delete suppliers" on public.suppliers for delete to authenticated using (private.is_business_admin(business_id));

drop policy if exists "Members can read purchase orders" on public.purchase_orders;
drop policy if exists "Members can create purchase orders" on public.purchase_orders;
drop policy if exists "Members can update purchase orders" on public.purchase_orders;
drop policy if exists "Business admins can delete purchase orders" on public.purchase_orders;
create policy "Procurement permission reads orders" on public.purchase_orders for select to authenticated using (private.has_business_permission(business_id,'procurement.read'));
create policy "Procurement permission creates orders" on public.purchase_orders for insert to authenticated with check (private.has_business_permission(business_id,'procurement.write'));
create policy "Procurement permission updates orders" on public.purchase_orders for update to authenticated using (private.has_business_permission(business_id,'procurement.write')) with check (private.has_business_permission(business_id,'procurement.write'));
create policy "Admins delete purchase orders" on public.purchase_orders for delete to authenticated using (private.is_business_admin(business_id));

-- Inventory extension tables inherit the same stock-controller permissions.
do $$
declare t text;
begin
  foreach t in array array['inventory_movements','inventory_warehouses','inventory_balances','inventory_batches','inventory_serials','inventory_transfers','stock_counts'] loop
    execute format('drop policy if exists "Members can read inventory movements" on public.%I',t);
    execute format('drop policy if exists "Members can create inventory movements" on public.%I',t);
    execute format('drop policy if exists "Members can update inventory movements" on public.%I',t);
    execute format('drop policy if exists "Members can delete inventory movements" on public.%I',t);
    execute format('drop policy if exists "Business members can read inventory records" on public.%I',t);
    execute format('drop policy if exists "Business members can create inventory records" on public.%I',t);
    execute format('drop policy if exists "Business members can update inventory records" on public.%I',t);
    execute format('drop policy if exists "Business members can delete inventory records" on public.%I',t);
    execute format('create policy "Inventory permission reads records" on public.%I for select to authenticated using (private.has_business_permission(business_id,''inventory.read''))',t);
    execute format('create policy "Inventory permission creates records" on public.%I for insert to authenticated with check (private.has_business_permission(business_id,''inventory.write''))',t);
    execute format('create policy "Inventory permission updates records" on public.%I for update to authenticated using (private.has_business_permission(business_id,''inventory.write'')) with check (private.has_business_permission(business_id,''inventory.write''))',t);
    execute format('create policy "Admins delete inventory records" on public.%I for delete to authenticated using (private.is_business_admin(business_id))',t);
  end loop;
end $$;

drop policy if exists "Members can read operational records" on public.business_operational_records;
drop policy if exists "Members can create operational records" on public.business_operational_records;
drop policy if exists "Members can update operational records" on public.business_operational_records;
drop policy if exists "Members can delete operational records" on public.business_operational_records;
create policy "Permissions read operational records" on public.business_operational_records for select to authenticated using (
  case record_type
    when 'customer_group' then private.has_business_permission(business_id,'customers.read')
    when 'customer_interaction' then private.has_business_permission(business_id,'customers.read')
    when 'loyalty_transaction' then private.has_business_permission(business_id,'customers.read')
    when 'customer_price' then private.has_business_permission(business_id,'customers.read')
    when 'supplier_invoice' then private.has_business_permission(business_id,'finance.read')
    when 'purchase_return' then private.has_business_permission(business_id,'procurement.read')
    when 'supplier_price_quote' then private.has_business_permission(business_id,'procurement.read')
    when 'financial_account' then private.has_business_permission(business_id,'finance.read')
    when 'finance_budget' then private.has_business_permission(business_id,'finance.read')
    when 'bank_reconciliation' then private.has_business_permission(business_id,'finance.read')
    when 'financial_period_close' then private.has_business_permission(business_id,'finance.read')
    else false
  end
);
create policy "Permissions create operational records" on public.business_operational_records for insert to authenticated with check (
  case record_type
    when 'customer_group' then private.has_business_permission(business_id,'customers.write')
    when 'customer_interaction' then private.has_business_permission(business_id,'customers.write')
    when 'loyalty_transaction' then private.has_business_permission(business_id,'customers.write')
    when 'customer_price' then private.has_business_permission(business_id,'customers.write')
    when 'supplier_invoice' then private.has_business_permission(business_id,'finance.write')
    when 'purchase_return' then private.has_business_permission(business_id,'procurement.write')
    when 'supplier_price_quote' then private.has_business_permission(business_id,'procurement.write')
    when 'financial_account' then private.has_business_permission(business_id,'finance.write')
    when 'finance_budget' then private.has_business_permission(business_id,'finance.write')
    when 'bank_reconciliation' then private.has_business_permission(business_id,'finance.write')
    when 'financial_period_close' then private.is_business_admin(business_id)
    else false
  end
);
create policy "Permissions update operational records" on public.business_operational_records for update to authenticated using (
  case record_type
    when 'customer_group' then private.has_business_permission(business_id,'customers.write')
    when 'customer_interaction' then private.has_business_permission(business_id,'customers.write')
    when 'loyalty_transaction' then private.has_business_permission(business_id,'customers.write')
    when 'customer_price' then private.has_business_permission(business_id,'customers.write')
    when 'supplier_invoice' then private.has_business_permission(business_id,'finance.write')
    when 'purchase_return' then private.has_business_permission(business_id,'procurement.write')
    when 'supplier_price_quote' then private.has_business_permission(business_id,'procurement.write')
    when 'financial_account' then private.has_business_permission(business_id,'finance.write')
    when 'finance_budget' then private.has_business_permission(business_id,'finance.write')
    when 'bank_reconciliation' then private.has_business_permission(business_id,'finance.write')
    when 'financial_period_close' then private.is_business_admin(business_id)
    else false
  end
) with check (
  case record_type
    when 'customer_group' then private.has_business_permission(business_id,'customers.write')
    when 'customer_interaction' then private.has_business_permission(business_id,'customers.write')
    when 'loyalty_transaction' then private.has_business_permission(business_id,'customers.write')
    when 'customer_price' then private.has_business_permission(business_id,'customers.write')
    when 'supplier_invoice' then private.has_business_permission(business_id,'finance.write')
    when 'purchase_return' then private.has_business_permission(business_id,'procurement.write')
    when 'supplier_price_quote' then private.has_business_permission(business_id,'procurement.write')
    when 'financial_account' then private.has_business_permission(business_id,'finance.write')
    when 'finance_budget' then private.has_business_permission(business_id,'finance.write')
    when 'bank_reconciliation' then private.has_business_permission(business_id,'finance.write')
    when 'financial_period_close' then private.is_business_admin(business_id)
    else false
  end
);
create policy "Admins delete operational records" on public.business_operational_records for delete to authenticated using (private.is_business_admin(business_id));


-- Employee profiles are visible only to colleagues in the same business.
drop policy if exists "Business colleagues can read profiles" on public.profiles;
create policy "Business colleagues can read profiles" on public.profiles
  for select to authenticated
  using (exists (
    select 1 from public.business_memberships mine
    join public.business_memberships colleague on colleague.business_id=mine.business_id
    where mine.user_id=(select auth.uid()) and mine.status='active'
      and colleague.user_id=profiles.id and colleague.status='active'
  ));

drop policy if exists "Managers can read business memberships" on public.business_memberships;
create policy "Managers can read business memberships" on public.business_memberships
  for select to authenticated
  using (user_id=(select auth.uid()) or private.has_business_permission(business_id,'team.read'));

-- Purchase-order approvals require an explicit approval permission.
create or replace function private.enforce_purchase_order_approval_permission()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.approval_status is distinct from new.approval_status
    and new.approval_status in ('approved','rejected')
    and not private.has_business_permission(new.business_id,'transactions.approve') then
    raise exception 'You do not have permission to approve or reject this transaction';
  end if;
  return new;
end;
$$;
revoke all on function private.enforce_purchase_order_approval_permission() from public,anon;
drop trigger if exists enforce_purchase_order_approval_permission on public.purchase_orders;
create trigger enforce_purchase_order_approval_permission
  before update of approval_status on public.purchase_orders
  for each row execute function private.enforce_purchase_order_approval_permission();

-- Keep an auditable trail of membership and invitation changes as well.
drop trigger if exists mosaic_activity_log on public.business_memberships;
create trigger mosaic_activity_log after insert or update or delete on public.business_memberships
  for each row execute function private.capture_business_activity();
drop trigger if exists mosaic_activity_log on public.business_invitations;
create trigger mosaic_activity_log after insert or update or delete on public.business_invitations
  for each row execute function private.capture_business_activity();

-- Business profile edits are available to owners and administrators.
drop policy if exists "Business owners can update their businesses" on public.businesses;
create policy "Business administrators can update their businesses"
  on public.businesses for update to authenticated
  using (private.is_business_admin(id))
  with check (private.is_business_admin(id));

-- Sales documents and cash register shifts follow sales permissions.
drop policy if exists "Business members can access sales documents" on public.sales_documents;
create policy "Sales permission reads documents" on public.sales_documents
  for select to authenticated using (private.has_business_permission(business_id,'sales.read'));
create policy "Sales permission creates documents" on public.sales_documents
  for insert to authenticated with check (private.has_business_permission(business_id,'sales.write'));
create policy "Sales permission updates documents" on public.sales_documents
  for update to authenticated using (private.has_business_permission(business_id,'sales.write'))
  with check (private.has_business_permission(business_id,'sales.write'));
create policy "Admins delete sales documents" on public.sales_documents
  for delete to authenticated using (private.is_business_admin(business_id));

drop policy if exists "Business members can access cash register shifts" on public.cash_register_shifts;
create policy "Sales permission reads shifts" on public.cash_register_shifts
  for select to authenticated using (private.has_business_permission(business_id,'sales.read'));
create policy "Sales permission creates shifts" on public.cash_register_shifts
  for insert to authenticated with check (private.has_business_permission(business_id,'sales.write'));
create policy "Sales permission updates shifts" on public.cash_register_shifts
  for update to authenticated using (private.has_business_permission(business_id,'sales.write'))
  with check (private.has_business_permission(business_id,'sales.write'));
create policy "Admins delete cash register shifts" on public.cash_register_shifts
  for delete to authenticated using (private.is_business_admin(business_id));

create or replace function private.capture_business_profile_activity()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.business_activity_logs(business_id,actor_id,action,entity,entity_id,metadata)
  values(new.id,(select auth.uid()),'update','businesses',new.id::text,jsonb_build_object('recorded_at',now()));
  return new;
end;
$$;
revoke all on function private.capture_business_profile_activity() from public,anon;
drop trigger if exists mosaic_business_profile_activity on public.businesses;
create trigger mosaic_business_profile_activity after update on public.businesses
  for each row execute function private.capture_business_profile_activity();

create or replace function private.enforce_operational_approval_permission()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.record_type='purchase_return'
    and old.payload->>'status' is distinct from new.payload->>'status'
    and new.payload->>'status' in ('completed','rejected','approved')
    and not private.has_business_permission(new.business_id,'transactions.approve') then
    raise exception 'You do not have permission to approve or reject this transaction';
  end if;
  return new;
end;
$$;
revoke all on function private.enforce_operational_approval_permission() from public,anon;
drop trigger if exists enforce_operational_approval_permission on public.business_operational_records;
create trigger enforce_operational_approval_permission
  before update of payload on public.business_operational_records
  for each row execute function private.enforce_operational_approval_permission();
