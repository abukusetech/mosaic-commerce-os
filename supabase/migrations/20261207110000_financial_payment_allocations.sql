-- Invoice-linked allocations for customer receipts and supplier payments.
-- Existing commerce_entries and business_operational_records composite unique keys are reused.
-- This migration is committed for review; it is not applied to production here.

create table public.financial_payment_allocations (
  id uuid primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid references public.business_branches(id) on delete set null,
  payment_entry_id uuid not null,
  document_type text not null check (document_type in ('receivable','payable')),
  receivable_entry_id uuid,
  supplier_invoice_id uuid,
  supplier_invoice_record_type text generated always as ('supplier_invoice'::text) stored,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  allocated_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint financial_payment_allocations_one_target check (
    (document_type='receivable' and receivable_entry_id is not null and supplier_invoice_id is null)
    or
    (document_type='payable' and supplier_invoice_id is not null and receivable_entry_id is null)
  ),
  constraint financial_payment_allocations_payment_fk
    foreign key (payment_entry_id,business_id)
    references public.commerce_entries(id,business_id) on delete cascade,
  constraint financial_payment_allocations_receivable_fk
    foreign key (receivable_entry_id,business_id)
    references public.commerce_entries(id,business_id) on delete cascade,
  constraint financial_payment_allocations_supplier_invoice_fk
    foreign key (business_id,supplier_invoice_record_type,supplier_invoice_id)
    references public.business_operational_records(business_id,record_type,id) on delete cascade
);

create unique index financial_payment_allocations_receivable_unique
  on public.financial_payment_allocations(business_id,payment_entry_id,receivable_entry_id)
  where document_type='receivable';
create unique index financial_payment_allocations_payable_unique
  on public.financial_payment_allocations(business_id,payment_entry_id,supplier_invoice_id)
  where document_type='payable';

create index financial_payment_allocations_business_date_idx
  on public.financial_payment_allocations(business_id,allocated_at desc);
create index financial_payment_allocations_receivable_idx
  on public.financial_payment_allocations(business_id,receivable_entry_id)
  where receivable_entry_id is not null;
create index financial_payment_allocations_payable_idx
  on public.financial_payment_allocations(business_id,supplier_invoice_id)
  where supplier_invoice_id is not null;
create index financial_payment_allocations_payment_idx
  on public.financial_payment_allocations(business_id,payment_entry_id);

create or replace function private.validate_financial_payment_allocation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_payment_kind text;
  v_payment_amount bigint;
  v_payment_currency text;
  v_payment_branch uuid;
  v_payment_created_at timestamptz;
  v_payment_customer_id uuid;
  v_payment_supplier_id uuid;
  v_document_customer_id uuid;
  v_document_supplier_id text;
  v_document_amount bigint;
  v_document_currency text;
  v_document_branch uuid;
  v_document_kind text;
  v_document_status text;
  v_document_payload jsonb;
  v_document_created_at timestamptz;
  v_credit_refunds bigint;
  v_payment_allocated bigint;
  v_document_allocated bigint;
begin
  if tg_op='UPDATE' and (
    new.business_id is distinct from old.business_id
    or new.payment_entry_id is distinct from old.payment_entry_id
    or new.document_type is distinct from old.document_type
    or new.receivable_entry_id is distinct from old.receivable_entry_id
    or new.supplier_invoice_id is distinct from old.supplier_invoice_id
    or new.currency is distinct from old.currency
  ) then
    raise exception 'Allocation identity, document and currency are immutable';
  end if;

  select e.kind,e.amount_minor,e.currency,e.branch_id,e.created_at,e.customer_id,e.supplier_id
    into v_payment_kind,v_payment_amount,v_payment_currency,v_payment_branch,v_payment_created_at,v_payment_customer_id,v_payment_supplier_id
  from public.commerce_entries e
  where e.id=new.payment_entry_id and e.business_id=new.business_id
  for update;
  if not found then raise exception 'Payment entry does not exist in this business'; end if;

  if new.allocated_at < v_payment_created_at then
    raise exception 'Allocation date cannot be before the payment date';
  end if;

  if new.document_type='receivable' then
    if v_payment_kind<>'payment' then raise exception 'Receivable allocations require a customer payment entry'; end if;
    select e.kind,e.payment_status,e.amount_minor,e.currency,e.branch_id,e.created_at,e.customer_id
      into v_document_kind,v_document_status,v_document_amount,v_document_currency,v_document_branch,v_document_created_at,v_document_customer_id
    from public.commerce_entries e
    where e.id=new.receivable_entry_id and e.business_id=new.business_id
    for update;
    if not found or v_document_kind<>'sale' or v_document_status<>'credit' then
      raise exception 'Receivable target must be a credit sale in the same business';
    end if;
    if new.allocated_at < v_document_created_at then
      raise exception 'Allocation date cannot be before the credit sale date';
    end if;
    if v_payment_customer_id is null or v_payment_customer_id is distinct from v_document_customer_id then
      raise exception 'Customer receipt and credit sale must belong to the same customer';
    end if;
    select coalesce(sum(r.amount_minor),0) into v_credit_refunds
    from public.commerce_entries r
    where r.business_id=new.business_id and r.kind='refund'
      and r.payment_status='credit' and r.related_entry_id=new.receivable_entry_id
      and r.created_at<=new.allocated_at;
    v_document_amount := greatest(0,v_document_amount-v_credit_refunds);
  else
    if v_payment_kind<>'supplier_payment' then raise exception 'Payable allocations require a supplier payment entry'; end if;
    select r.payload,r.branch_id
      into v_document_payload,v_document_branch
    from public.business_operational_records r
    where r.id=new.supplier_invoice_id and r.business_id=new.business_id and r.record_type='supplier_invoice'
    for update;
    if not found then raise exception 'Supplier invoice does not exist in this business'; end if;
    begin
      v_document_amount := (v_document_payload->>'amountMinor')::bigint;
      v_document_currency := upper(v_document_payload->>'currency');
      v_document_status := v_document_payload->>'status';
      v_document_supplier_id := v_document_payload->>'supplierId';
    exception when others then
      raise exception 'Supplier invoice has invalid amount or currency data';
    end;
    if v_document_amount is null or v_document_amount<=0 or v_document_currency is null then
      raise exception 'Supplier invoice has invalid amount or currency data';
    end if;
    if v_document_status='disputed' then raise exception 'Disputed supplier invoices cannot receive allocations'; end if;
    if v_payment_supplier_id is null or v_payment_supplier_id::text is distinct from v_document_supplier_id then
      raise exception 'Supplier payment and invoice must belong to the same supplier';
    end if;
    if v_document_payload ? 'invoiceDate' and new.allocated_at < ((v_document_payload->>'invoiceDate')::date::timestamp at time zone 'UTC') then
      raise exception 'Allocation date cannot be before the supplier invoice date';
    end if;
  end if;

  if upper(trim(new.currency))<>upper(trim(v_payment_currency))
    or upper(trim(new.currency))<>upper(trim(v_document_currency)) then
    raise exception 'Payment, invoice and allocation currencies must match';
  end if;
  if v_payment_branch is not null and v_document_branch is not null and v_payment_branch<>v_document_branch then
    raise exception 'Payment and document must belong to the same branch';
  end if;
  if new.branch_id is not null and new.branch_id is distinct from coalesce(v_payment_branch,v_document_branch) then
    raise exception 'Allocation branch must match its payment and document';
  end if;
  new.branch_id := coalesce(v_payment_branch,v_document_branch);
  if new.branch_id is not null and not exists (
    select 1 from public.business_branches b
    where b.id=new.branch_id and b.business_id=new.business_id
  ) then
    raise exception 'Allocation branch does not belong to this business';
  end if;

  select coalesce(sum(a.amount_minor),0) into v_payment_allocated
  from public.financial_payment_allocations a
  where a.business_id=new.business_id and a.payment_entry_id=new.payment_entry_id
    and a.id is distinct from new.id;
  if v_payment_allocated+new.amount_minor>v_payment_amount then
    raise exception 'Allocations cannot exceed the payment amount';
  end if;

  if new.document_type='receivable' then
    select coalesce(sum(a.amount_minor),0) into v_document_allocated
    from public.financial_payment_allocations a
    where a.business_id=new.business_id and a.document_type='receivable'
      and a.receivable_entry_id=new.receivable_entry_id and a.id is distinct from new.id;
  else
    select coalesce(sum(a.amount_minor),0) into v_document_allocated
    from public.financial_payment_allocations a
    where a.business_id=new.business_id and a.document_type='payable'
      and a.supplier_invoice_id=new.supplier_invoice_id and a.id is distinct from new.id;
  end if;
  if v_document_allocated+new.amount_minor>v_document_amount then
    raise exception 'Allocations cannot exceed the invoice amount';
  end if;

  return new;
end;
$$;

drop trigger if exists validate_financial_payment_allocation on public.financial_payment_allocations;
create trigger validate_financial_payment_allocation
before insert or update on public.financial_payment_allocations
for each row execute function private.validate_financial_payment_allocation();

create or replace function private.guard_allocated_commerce_entry()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $
declare
  v_payment_allocated bigint;
  v_receivable_allocated bigint;
begin
  if old.kind in ('payment','supplier_payment') then
    select coalesce(sum(a.amount_minor),0) into v_payment_allocated
    from public.financial_payment_allocations a
    where a.business_id=old.business_id and a.payment_entry_id=old.id;
    if v_payment_allocated>0 and (
      new.business_id is distinct from old.business_id
      or new.kind is distinct from old.kind
      or new.currency is distinct from old.currency
      or new.customer_id is distinct from old.customer_id
      or new.supplier_id is distinct from old.supplier_id
      or new.branch_id is distinct from old.branch_id
      or new.created_at is distinct from old.created_at
      or new.amount_minor<v_payment_allocated
    ) then
      raise exception 'A payment with invoice allocations cannot change identity, scope, currency or fall below its allocated amount';
    end if;
  end if;

  if old.kind='sale' and old.payment_status='credit' then
    select coalesce(sum(a.amount_minor),0) into v_receivable_allocated
    from public.financial_payment_allocations a
    where a.business_id=old.business_id and a.document_type='receivable'
      and a.receivable_entry_id=old.id;
    if v_receivable_allocated>0 and (
      new.business_id is distinct from old.business_id
      or new.kind is distinct from old.kind
      or new.payment_status is distinct from old.payment_status
      or new.currency is distinct from old.currency
      or new.customer_id is distinct from old.customer_id
      or new.branch_id is distinct from old.branch_id
      or new.created_at is distinct from old.created_at
      or new.amount_minor<v_receivable_allocated
    ) then
      raise exception 'A credit sale with receipt allocations cannot change identity, scope, currency or fall below its allocated amount';
    end if;
  end if;
  return new;
end;
$;

drop trigger if exists guard_allocated_commerce_entry on public.commerce_entries;
create trigger guard_allocated_commerce_entry
before update on public.commerce_entries
for each row execute function private.guard_allocated_commerce_entry();

create or replace function private.guard_allocated_supplier_invoice()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $
declare
  v_allocated bigint;
begin
  if old.record_type='supplier_invoice' then
    select coalesce(sum(a.amount_minor),0) into v_allocated
    from public.financial_payment_allocations a
    where a.business_id=old.business_id and a.document_type='payable'
      and a.supplier_invoice_id=old.id;
    if v_allocated>0 and (
      new.business_id is distinct from old.business_id
      or new.record_type is distinct from old.record_type
      or new.payload->>'supplierId' is distinct from old.payload->>'supplierId'
      or new.payload->>'currency' is distinct from old.payload->>'currency'
      or new.payload->>'invoiceDate' is distinct from old.payload->>'invoiceDate'
      or new.branch_id is distinct from old.branch_id
      or coalesce((new.payload->>'amountMinor')::bigint,0)<v_allocated
    ) then
      raise exception 'A supplier invoice with payment allocations cannot change identity, supplier or currency, or fall below its allocated amount';
    end if;
  end if;
  return new;
end;
$;

drop trigger if exists guard_allocated_supplier_invoice on public.business_operational_records;
create trigger guard_allocated_supplier_invoice
before update on public.business_operational_records
for each row execute function private.guard_allocated_supplier_invoice();

alter table public.financial_payment_allocations enable row level security;
grant select,insert,update,delete on public.financial_payment_allocations to authenticated;

create policy "Authorized members can read financial allocations"
  on public.financial_payment_allocations for select to authenticated
  using (
    private.has_business_permission(business_id,'finance.read')
    or (document_type='receivable' and (
      private.has_business_permission(business_id,'sales.read')
      or private.has_business_permission(business_id,'sales.write')
    ))
    or (document_type='payable' and (
      private.has_business_permission(business_id,'procurement.read')
      or private.has_business_permission(business_id,'procurement.write')
    ))
  );
create policy "Authorized members can create financial allocations"
  on public.financial_payment_allocations for insert to authenticated
  with check (
    private.has_business_permission(business_id,'finance.read')
    and (
      (document_type='receivable' and private.has_business_permission(business_id,'sales.write'))
      or (document_type='payable' and private.has_business_permission(business_id,'procurement.write'))
    )
  );
create policy "Authorized members can update financial allocations"
  on public.financial_payment_allocations for update to authenticated
  using (
    private.has_business_permission(business_id,'finance.read')
    and (
      (document_type='receivable' and private.has_business_permission(business_id,'sales.write'))
      or (document_type='payable' and private.has_business_permission(business_id,'procurement.write'))
    )
  )
  with check (
    private.has_business_permission(business_id,'finance.read')
    and (
      (document_type='receivable' and private.has_business_permission(business_id,'sales.write'))
      or (document_type='payable' and private.has_business_permission(business_id,'procurement.write'))
    )
  );
create policy "Authorized members can delete financial allocations"
  on public.financial_payment_allocations for delete to authenticated
  using (
    private.has_business_permission(business_id,'finance.read')
    and (
      (document_type='receivable' and private.has_business_permission(business_id,'sales.write'))
      or (document_type='payable' and private.has_business_permission(business_id,'procurement.write'))
    )
  );
