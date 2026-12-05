-- Align procurement approval triggers with Stage 8 permissions.
-- Preserve protection on both INSERT and UPDATE operations.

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
  if new.record_type is distinct from 'purchase_return' then
    return new;
  end if;

  new_status := coalesce(new.payload->>'status', '');

  if tg_op = 'INSERT' then
    if new_status in ('completed', 'rejected', 'approved')
      and not private.has_business_permission(
        new.business_id, 'transactions.approve'
      ) then
      raise exception 'You do not have permission to approve or reject this transaction';
    end if;

  else
    old_status := coalesce(old.payload->>'status', '');

    if new_status is distinct from old_status
      and new_status in ('completed', 'rejected', 'approved')
      and not private.has_business_permission(
        new.business_id, 'transactions.approve'
      ) then
      raise exception 'You do not have permission to approve or reject this transaction';
    end if;
  end if;

  return new;
end;
$$;
