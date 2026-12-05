create table if not exists public.business_fx_conversions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  from_currency char(3) not null,
  to_currency char(3) not null,
  source_amount_minor bigint not null check (source_amount_minor > 0),
  target_amount_minor bigint not null check (target_amount_minor >= 0),
  fee_minor bigint not null default 0 check (fee_minor >= 0),
  reference_rate numeric(20,10) not null check (reference_rate > 0),
  applied_rate numeric(20,10) not null check (applied_rate > 0),
  realized_gain_loss_minor bigint not null,
  occurred_at timestamptz not null,
  note text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint business_fx_conversion_pair_check check (from_currency <> to_currency)
);
create index if not exists business_fx_conversions_timeline_idx
  on public.business_fx_conversions(business_id,occurred_at desc);
alter table public.business_fx_conversions enable row level security;
grant select,insert,update,delete on public.business_fx_conversions to authenticated;
create policy "Finance permission reads FX conversions" on public.business_fx_conversions
  for select to authenticated using (private.has_business_permission(business_id,'finance.read'));
create policy "Finance permission creates FX conversions" on public.business_fx_conversions
  for insert to authenticated with check (private.has_business_permission(business_id,'finance.write') and created_by=(select auth.uid()));
create policy "Finance permission updates FX conversions" on public.business_fx_conversions
  for update to authenticated using (private.has_business_permission(business_id,'finance.write'))
  with check (private.has_business_permission(business_id,'finance.write'));
create policy "Admins delete FX conversions" on public.business_fx_conversions
  for delete to authenticated using (private.is_business_admin(business_id));

drop trigger if exists mosaic_activity_log on public.business_fx_conversions;
create trigger mosaic_activity_log after insert or update or delete on public.business_fx_conversions
  for each row execute function private.capture_business_activity();
