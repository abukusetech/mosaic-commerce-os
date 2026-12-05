alter table public.businesses add column if not exists business_profile jsonb not null default '{}'::jsonb;
comment on column public.businesses.business_profile is 'Versioned onboarding configuration including industry, scale, staffing, locations, operating model and departments.';
