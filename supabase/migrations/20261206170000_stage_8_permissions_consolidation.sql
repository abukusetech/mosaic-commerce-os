-- Consolidate the Stage 8/10 permission corrections.
-- Safe to run after the financial-record-type and procurement-approval fixes.
-- No business records are deleted or rewritten.

-- Existing-user membership assignment must support every role offered by the UI.
-- The original owner-self-membership policy remains in place for workspace creation.
drop policy if exists "Owners and admins can add business members" on public.business_memberships;
create policy "Owners and admins can add business members"
on public.business_memberships for insert to authenticated
with check (
  user_id <> (select auth.uid())
  and role in ('manager','cashier','stock_controller','staff')
  and (
    private.is_business_owner(business_id)
    or (private.is_business_admin(business_id) and role = 'staff')
  )
);

-- Invitation creation follows the same privilege boundary as direct membership.
drop policy if exists "Business admins manage invitations" on public.business_invitations;
drop policy if exists "Business admins read invitations" on public.business_invitations;
drop policy if exists "Business admins create invitations" on public.business_invitations;
drop policy if exists "Business admins update invitations" on public.business_invitations;
drop policy if exists "Business admins delete invitations" on public.business_invitations;

create policy "Business admins read invitations"
on public.business_invitations for select to authenticated
using (private.is_business_admin(business_id));

create policy "Business admins create invitations"
on public.business_invitations for insert to authenticated
with check (
  private.is_business_admin(business_id)
  and created_by = (select auth.uid())
  and (private.is_business_owner(business_id) or role = 'staff')
);

create policy "Business admins update invitations"
on public.business_invitations for update to authenticated
using (private.is_business_admin(business_id))
with check (
  private.is_business_admin(business_id)
  and (
    private.is_business_owner(business_id)
    or role = 'staff'
    or status in ('revoked','expired')
  )
);

create policy "Business admins delete invitations"
on public.business_invitations for delete to authenticated
using (private.is_business_admin(business_id));

-- Keep database defaults aligned with the safer role defaults in the interface.
-- Managers can read financial information but cannot write financial records or approve transactions by default.
create or replace function private.has_business_permission(target_business uuid, permission_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when private.is_business_admin(target_business) then true
    when not private.is_business_member(target_business) then false
    else coalesce((
      select case
        when m.permissions ? permission_key then
          case
            when jsonb_typeof(m.permissions->permission_key) = 'boolean'
              then (m.permissions->>permission_key)::boolean
            else false
          end
        when m.role = 'manager' then permission_key in (
          'sales.read','sales.write',
          'inventory.read','inventory.write',
          'customers.read','customers.write',
          'procurement.read','procurement.write',
          'finance.read','reports.read','team.read'
        )
        when m.role = 'cashier' then permission_key in (
          'sales.read','sales.write','customers.read','customers.write'
        )
        when m.role = 'stock_controller' then permission_key in (
          'inventory.read','inventory.write','procurement.read','procurement.write'
        )
        when m.role = 'staff' then permission_key in (
          'sales.read','sales.write','inventory.read','customers.read','customers.write'
        )
        else false
      end
      from public.business_memberships m
      where m.business_id = target_business
        and m.user_id = (select auth.uid())
        and m.status = 'active'
    ), false)
  end;
$$;

revoke all on function private.has_business_permission(uuid,text) from public, anon;
grant execute on function private.has_business_permission(uuid,text) to authenticated;

-- Do not silently consume an invitation if the user is already a member.
create or replace function public.accept_business_invitation(target_invite_code uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite public.business_invitations%rowtype;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;

  select * into invite
  from public.business_invitations i
  where i.invite_code = target_invite_code
    and i.status = 'pending'
    and i.expires_at > now()
    and lower(i.email) = lower(coalesce((select auth.jwt()->>'email'), ''))
  for update;

  if not found then
    raise exception 'Invitation is invalid, expired or belongs to another email address';
  end if;

  if exists (
    select 1 from public.business_memberships m
    where m.business_id = invite.business_id
      and m.user_id = (select auth.uid())
  ) then
    raise exception 'This account is already a member of the business';
  end if;

  insert into public.business_memberships(business_id,user_id,role,permissions,status)
  values(invite.business_id,(select auth.uid()),invite.role,invite.permissions,'active');

  update public.business_invitations
  set status = 'accepted', accepted_by = (select auth.uid()), accepted_at = now()
  where id = invite.id;

  return invite.business_id;
end;
$$;

revoke all on function public.accept_business_invitation(uuid) from public, anon;
grant execute on function public.accept_business_invitation(uuid) to authenticated;

-- Keep the legacy procurement guards consistent with the custom approval permission.
create or replace function public.guard_purchase_order_approval()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if (
      new.approval_status is distinct from 'pending'
      or new.approved_by is not null
      or new.approved_at is not null
    ) and not private.has_business_permission(
      new.business_id, 'transactions.approve'
    ) then
      raise exception 'You do not have permission to approve or reject this transaction';
    end if;
  elsif (
    new.approval_status is distinct from old.approval_status
    or new.approved_by is distinct from old.approved_by
    or new.approved_at is distinct from old.approved_at
  ) and not private.has_business_permission(
    new.business_id, 'transactions.approve'
  ) then
    raise exception 'You do not have permission to approve or reject this transaction';
  end if;

  return new;
end;
$$;

create or replace function public.guard_supplier_return_approval()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_status text;
  old_status text;
begin
  if new.record_type <> 'purchase_return' then
    return new;
  end if;

  new_status := coalesce(new.payload->>'status', '');

  if tg_op = 'INSERT' then
    if new_status in ('completed','rejected','approved')
      and not private.has_business_permission(
        new.business_id, 'transactions.approve'
      ) then
      raise exception 'You do not have permission to approve or reject this transaction';
    end if;
  else
    old_status := coalesce(old.payload->>'status', '');
    if new_status is distinct from old_status
      and new_status in ('completed','rejected','approved')
      and not private.has_business_permission(
        new.business_id, 'transactions.approve'
      ) then
      raise exception 'You do not have permission to approve or reject this transaction';
    end if;
  end if;

  return new;
end;
$$;
