create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_business_member(target_business uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_memberships m
    where m.business_id = target_business
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_business_owner(target_business uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.businesses b
    where b.id = target_business
      and b.owner_id = (select auth.uid())
  );
$$;

create or replace function private.is_business_admin(target_business uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_business_owner(target_business)
    or exists (
      select 1
      from public.business_memberships m
      where m.business_id = target_business
        and m.user_id = (select auth.uid())
        and m.role = 'admin'
    );
$$;

revoke all on function private.is_business_member(uuid) from public, anon;
revoke all on function private.is_business_owner(uuid) from public, anon;
revoke all on function private.is_business_admin(uuid) from public, anon;
grant execute on function private.is_business_member(uuid) to authenticated;
grant execute on function private.is_business_owner(uuid) to authenticated;
grant execute on function private.is_business_admin(uuid) to authenticated;

drop policy if exists "Business owners can read their businesses" on public.businesses;
create policy "Business members can read their businesses"
on public.businesses for select to authenticated
using (owner_id = (select auth.uid()) or private.is_business_member(id));

drop policy if exists "Business owners can update their businesses" on public.businesses;
create policy "Business owners and admins can update their businesses"
on public.businesses for update to authenticated
using (private.is_business_admin(id))
with check (private.is_business_admin(id));

drop policy if exists "Users can read their own memberships" on public.business_memberships;
create policy "Members can read business memberships"
on public.business_memberships for select to authenticated
using (
  user_id = (select auth.uid())
  or private.is_business_admin(business_id)
);

create policy "Owners and admins can add business members"
on public.business_memberships for insert to authenticated
with check (
  user_id <> (select auth.uid())
  and role in ('admin','staff')
  and (
    private.is_business_owner(business_id)
    or (private.is_business_admin(business_id) and role = 'staff')
  )
);

create policy "Owners and admins can update business members"
on public.business_memberships for update to authenticated
using (
  role <> 'owner'
  and (
    private.is_business_owner(business_id)
    or (private.is_business_admin(business_id) and role = 'staff')
  )
)
with check (
  role <> 'owner'
  and (
    private.is_business_owner(business_id)
    or (private.is_business_admin(business_id) and role = 'staff')
  )
);

create policy "Owners and admins can remove business members"
on public.business_memberships for delete to authenticated
using (
  role <> 'owner'
  and (
    private.is_business_owner(business_id)
    or (private.is_business_admin(business_id) and role = 'staff')
  )
);

grant select, insert, update, delete on public.business_memberships to authenticated;
