alter table public.businesses
  add column if not exists enabled_currencies text[] not null default array['USD']::text[];

update public.businesses
set enabled_currencies = array[default_currency]
where enabled_currencies = array['USD']::text[]
  and default_currency <> 'USD';
