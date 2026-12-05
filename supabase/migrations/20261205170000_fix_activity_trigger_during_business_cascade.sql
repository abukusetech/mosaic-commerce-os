create or replace function private.capture_business_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  row_data jsonb;
  target_business uuid;
  target_id text;
  action_name text;
begin
  row_data := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  target_business := (row_data->>'business_id')::uuid;
  target_id := row_data->>'id';
  action_name := lower(tg_op);

  -- During a parent business deletion, ON DELETE CASCADE can remove the
  -- business row before child DELETE triggers execute. Do not write an
  -- activity record for a business that is already being removed.
  if target_business is not null
     and exists (select 1 from public.businesses b where b.id = target_business) then
    insert into public.business_activity_logs
      (business_id, actor_id, action, entity, entity_id, metadata)
    values (
      target_business,
      (select auth.uid()),
      action_name,
      tg_table_name,
      target_id,
      jsonb_build_object('recorded_at', now(), 'record_kind', row_data->>'kind')
    );
  end if;

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$function$;
