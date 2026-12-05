-- Stage 2: auditable sales returns and refunds.
alter table public.commerce_entries
  add constraint commerce_entries_id_business_id_unique unique (id, business_id);

alter table public.commerce_entries
  drop constraint if exists commerce_entries_kind_check;

alter table public.commerce_entries
  add constraint commerce_entries_kind_check
  check (kind in ('sale', 'expense', 'payment', 'note', 'refund', 'supplier_payment'));

alter table public.commerce_entries
  add column if not exists related_entry_id uuid;

alter table public.commerce_entries
  add constraint commerce_entries_related_entry_business_fk
  foreign key (related_entry_id, business_id)
  references public.commerce_entries (id, business_id)
  on delete set null (related_entry_id);

create index if not exists commerce_entries_related_entry_idx
  on public.commerce_entries (business_id, related_entry_id)
  where related_entry_id is not null;

-- Supplier payments are ledger records linked to the supplier and purchase order.
alter table public.purchase_orders
  add constraint purchase_orders_id_business_id_unique unique (id, business_id);

alter table public.commerce_entries
  add column if not exists supplier_id uuid,
  add column if not exists purchase_order_id uuid;

alter table public.commerce_entries
  add constraint commerce_entries_supplier_business_fk
  foreign key (supplier_id, business_id)
  references public.suppliers (id, business_id)
  on delete restrict;

alter table public.commerce_entries
  add constraint commerce_entries_purchase_order_business_fk
  foreign key (purchase_order_id, business_id)
  references public.purchase_orders (id, business_id)
  on delete set null (purchase_order_id);

create index if not exists commerce_entries_supplier_payment_idx
  on public.commerce_entries (business_id, supplier_id, purchase_order_id)
  where kind = 'supplier_payment';
