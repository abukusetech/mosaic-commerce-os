import { db, type Customer, type LocalEntry, type Product, type Supplier, type PurchaseOrder, type SyncQueueItem } from "./db";
import { supabase } from "./supabase";

type RemoteRow = Record<string, unknown>;

const iso = (value: unknown) => typeof value === "string" ? value : new Date().toISOString();
const number = (value: unknown) => Number(value ?? 0);

function productToRemote(row: Product, businessId: string) {
  return {
    id: row.id, business_id: businessId, name: row.name, sku: row.sku,
    quantity: row.quantity, unit: row.unit, cost_minor: row.costMinor,
    price_minor: row.priceMinor, currency: row.currency,
    created_at: row.createdAt, updated_at: row.updatedAt,
  };
}
function customerToRemote(row: Customer, businessId: string) {
  return {
    id: row.id, business_id: businessId, name: row.name, phone: row.phone,
    notes: row.notes, created_at: row.createdAt,
  };
}
function supplierToRemote(row: Supplier, businessId: string) {
  return { id: row.id, business_id: businessId, name: row.name, contact_name: row.contactName, phone: row.phone, email: row.email, address: row.address, notes: row.notes, created_at: row.createdAt, updated_at: row.updatedAt };
}
function orderToRemote(row: PurchaseOrder, businessId: string) {
  return { id: row.id, business_id: businessId, supplier_id: row.supplierId, reference: row.reference, status: row.status, currency: row.currency, notes: row.notes, items: row.lines, ordered_at: row.orderedAt ?? null, received_at: row.receivedAt ?? null, created_at: row.createdAt, updated_at: row.updatedAt };
}
function supplierFromRemote(row: RemoteRow): Supplier {
  return { id: String(row.id), name: String(row.name), contactName: String(row.contact_name ?? ""), phone: String(row.phone ?? ""), email: String(row.email ?? ""), address: String(row.address ?? ""), notes: String(row.notes ?? ""), createdAt: iso(row.created_at), updatedAt: iso(row.updated_at), syncStatus: "synced" };
}
function orderFromRemote(row: RemoteRow): PurchaseOrder {
  const items = Array.isArray(row.items) ? row.items as PurchaseOrder["lines"] : [];
  return { id: String(row.id), reference: String(row.reference), supplierId: String(row.supplier_id ?? ""), status: row.status as PurchaseOrder["status"], currency: String(row.currency ?? "USD"), notes: String(row.notes ?? ""), lines: items, orderedAt: row.ordered_at ? iso(row.ordered_at) : undefined, receivedAt: row.received_at ? iso(row.received_at) : undefined, createdAt: iso(row.created_at), updatedAt: iso(row.updated_at), syncStatus: "synced" };
}
function entryToRemote(row: LocalEntry, businessId: string) {
  return {
    id: row.id, business_id: businessId, kind: row.kind, description: row.description,
    amount_minor: row.amountMinor, currency: row.currency, created_at: row.createdAt,
    customer_id: row.customerId ?? null, product_id: row.productId ?? null,
    quantity: row.quantity ?? null, payment_method: row.paymentMethod ?? null,
    payment_status: row.paymentStatus ?? null,
  };
}
function productFromRemote(row: RemoteRow): Product {
  return {
    id: String(row.id), name: String(row.name), sku: String(row.sku ?? ""),
    quantity: number(row.quantity), unit: String(row.unit ?? "units"),
    costMinor: number(row.cost_minor), priceMinor: number(row.price_minor),
    currency: String(row.currency ?? "USD"), createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at), syncStatus: "synced",
  };
}
function customerFromRemote(row: RemoteRow): Customer {
  return {
    id: String(row.id), name: String(row.name), phone: String(row.phone ?? ""),
    notes: String(row.notes ?? ""), createdAt: iso(row.created_at), syncStatus: "synced",
  };
}
function entryFromRemote(row: RemoteRow): LocalEntry {
  return {
    id: String(row.id), kind: row.kind as LocalEntry["kind"],
    description: String(row.description), amountMinor: number(row.amount_minor),
    currency: String(row.currency ?? "USD"), createdAt: iso(row.created_at),
    syncStatus: "synced", customerId: row.customer_id ? String(row.customer_id) : undefined,
    productId: row.product_id ? String(row.product_id) : undefined,
    quantity: row.quantity == null ? undefined : number(row.quantity),
    paymentMethod: row.payment_method ? String(row.payment_method) : undefined,
    paymentStatus: row.payment_status as LocalEntry["paymentStatus"],
  };
}

export async function synchronizeBusiness(businessId: string) {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("Sign in before synchronizing business records.");

  const [products, customers, entries, suppliers, orders, queue] = await Promise.all([
    db.products.toArray(), db.customers.toArray(), db.entries.toArray(), db.suppliers.toArray(), db.purchaseOrders.toArray(), db.syncQueue.orderBy("createdAt").toArray(),
  ]);

  for (const item of queue) {
    if (item.table === "suppliers") {
      const { error: detachError } = await supabase.from("purchase_orders").update({ supplier_id: null }).eq("business_id", businessId).eq("supplier_id", item.recordId);
      if (detachError) throw detachError;
    }
    if (item.table === "suppliers") {
      const { error: detachError } = await supabase.from("purchase_orders").update({ supplier_id: null }).eq("business_id", businessId).eq("supplier_id", item.recordId);
      if (detachError) throw detachError;
    }
    if (item.table === "customers") {
      const { error: detachError } = await supabase.from("commerce_entries").update({ customer_id: null }).eq("business_id", businessId).eq("customer_id", item.recordId);
      if (detachError) throw detachError;
    }
    if (item.table === "products") {
      const { error: detachError } = await supabase.from("commerce_entries").update({ product_id: null }).eq("business_id", businessId).eq("product_id", item.recordId);
      if (detachError) throw detachError;
    }
    const { error } = await supabase.from(item.table).delete().eq("id", item.recordId).eq("business_id", businessId);
    if (error) throw error;
    await db.syncQueue.delete(item.id);
  }

  const localProducts = products.filter(row => row.syncStatus !== "synced");
  const localCustomers = customers.filter(row => row.syncStatus !== "synced");
  const localEntries = entries.filter(row => row.syncStatus !== "synced");
  const localSuppliers = suppliers.filter(row => row.syncStatus !== "synced");
  const localOrders = orders.filter(row => row.syncStatus !== "synced");
  const localSuppliers = suppliers.filter(row => row.syncStatus !== "synced");
  const localOrders = orders.filter(row => row.syncStatus !== "synced");

  if (localProducts.length) {
    const { error } = await supabase.from("products").upsert(localProducts.map(row => productToRemote(row, businessId)));
    if (error) throw error;
    await db.products.bulkPut(localProducts.map(row => ({ ...row, syncStatus: "synced" as const })));
  }
  if (localCustomers.length) {
    const { error } = await supabase.from("customers").upsert(localCustomers.map(row => customerToRemote(row, businessId)));
    if (error) throw error;
    await db.customers.bulkPut(localCustomers.map(row => ({ ...row, syncStatus: "synced" as const })));
  }
  if (localSuppliers.length) {
    const { error } = await supabase.from("suppliers").upsert(localSuppliers.map(row => supplierToRemote(row, businessId)));
    if (error) throw error;
    await db.suppliers.bulkPut(localSuppliers.map(row => ({ ...row, syncStatus: "synced" as const })));
  }
  if (localOrders.length) {
    const { error } = await supabase.from("purchase_orders").upsert(localOrders.map(row => orderToRemote(row, businessId)));
    if (error) throw error;
    await db.purchaseOrders.bulkPut(localOrders.map(row => ({ ...row, syncStatus: "synced" as const })));
  }
  if (localSuppliers.length) {
    const { error } = await supabase.from("suppliers").upsert(localSuppliers.map(row => supplierToRemote(row, businessId)));
    if (error) throw error;
    await db.suppliers.bulkPut(localSuppliers.map(row => ({ ...row, syncStatus: "synced" as const })));
  }
  if (localOrders.length) {
    const { error } = await supabase.from("purchase_orders").upsert(localOrders.map(row => orderToRemote(row, businessId)));
    if (error) throw error;
    await db.purchaseOrders.bulkPut(localOrders.map(row => ({ ...row, syncStatus: "synced" as const })));
  }
  if (localEntries.length) {
    const { error } = await supabase.from("commerce_entries").upsert(localEntries.map(row => entryToRemote(row, businessId)));
    if (error) throw error;
    await db.entries.bulkPut(localEntries.map(row => ({ ...row, syncStatus: "synced" as const })));
  }

  const [remoteProducts, remoteCustomers, remoteEntries, remoteSuppliers, remoteOrders] = await Promise.all([
    supabase.from("products").select("*").eq("business_id", businessId),
    supabase.from("customers").select("*").eq("business_id", businessId),
    supabase.from("commerce_entries").select("*").eq("business_id", businessId),
    supabase.from("suppliers").select("*").eq("business_id", businessId),
    supabase.from("purchase_orders").select("*").eq("business_id", businessId),
  ]);
  if (remoteProducts.error) throw remoteProducts.error;
  if (remoteCustomers.error) throw remoteCustomers.error;
  if (remoteEntries.error) throw remoteEntries.error;
  if (remoteSuppliers.error) throw remoteSuppliers.error;
  if (remoteOrders.error) throw remoteOrders.error;
  if (remoteSuppliers.error) throw remoteSuppliers.error;
  if (remoteOrders.error) throw remoteOrders.error;

  const pendingProductIds = new Set((await db.products.toArray()).filter(row => row.syncStatus !== "synced").map(row => row.id));
  const pendingCustomerIds = new Set((await db.customers.toArray()).filter(row => row.syncStatus !== "synced").map(row => row.id));
  const pendingEntryIds = new Set((await db.entries.toArray()).filter(row => row.syncStatus !== "synced").map(row => row.id));
  const pendingSupplierIds = new Set((await db.suppliers.toArray()).filter(row => row.syncStatus !== "synced").map(row => row.id));
  const pendingOrderIds = new Set((await db.purchaseOrders.toArray()).filter(row => row.syncStatus !== "synced").map(row => row.id));
  const pendingSupplierIds = new Set((await db.suppliers.toArray()).filter(row => row.syncStatus !== "synced").map(row => row.id));
  const pendingOrderIds = new Set((await db.purchaseOrders.toArray()).filter(row => row.syncStatus !== "synced").map(row => row.id));

  await db.transaction("rw", db.products, db.customers, db.entries, db.suppliers, db.purchaseOrders, async () => {
    const remoteProductIds = new Set((remoteProducts.data ?? []).map(row => String(row.id)));
    const remoteCustomerIds = new Set((remoteCustomers.data ?? []).map(row => String(row.id)));
    const remoteEntryIds = new Set((remoteEntries.data ?? []).map(row => String(row.id)));
    const remoteSupplierIds = new Set((remoteSuppliers.data ?? []).map(row => String(row.id)));
    const remoteOrderIds = new Set((remoteOrders.data ?? []).map(row => String(row.id)));
    const remoteSupplierIds = new Set((remoteSuppliers.data ?? []).map(row => String(row.id)));
    const remoteOrderIds = new Set((remoteOrders.data ?? []).map(row => String(row.id)));
    for (const row of remoteProducts.data ?? []) if (!pendingProductIds.has(String(row.id))) await db.products.put(productFromRemote(row as RemoteRow));
    for (const row of remoteCustomers.data ?? []) if (!pendingCustomerIds.has(String(row.id))) await db.customers.put(customerFromRemote(row as RemoteRow));
    for (const row of remoteEntries.data ?? []) if (!pendingEntryIds.has(String(row.id))) await db.entries.put(entryFromRemote(row as RemoteRow));
    for (const row of remoteSuppliers.data ?? []) if (!pendingSupplierIds.has(String(row.id))) await db.suppliers.put(supplierFromRemote(row as RemoteRow));
    for (const row of remoteOrders.data ?? []) if (!pendingOrderIds.has(String(row.id))) await db.purchaseOrders.put(orderFromRemote(row as RemoteRow));
    for (const row of remoteSuppliers.data ?? []) if (!pendingSupplierIds.has(String(row.id))) await db.suppliers.put(supplierFromRemote(row as RemoteRow));
    for (const row of remoteOrders.data ?? []) if (!pendingOrderIds.has(String(row.id))) await db.purchaseOrders.put(orderFromRemote(row as RemoteRow));
    await db.products.filter(row => row.syncStatus === "synced" && !remoteProductIds.has(row.id)).delete();
    await db.customers.filter(row => row.syncStatus === "synced" && !remoteCustomerIds.has(row.id)).delete();
    await db.entries.filter(row => row.syncStatus === "synced" && !remoteEntryIds.has(row.id)).delete();
    await db.suppliers.filter(row => row.syncStatus === "synced" && !remoteSupplierIds.has(row.id)).delete();
    await db.purchaseOrders.filter(row => row.syncStatus === "synced" && !remoteOrderIds.has(row.id)).delete();
    await db.suppliers.filter(row => row.syncStatus === "synced" && !remoteSupplierIds.has(row.id)).delete();
    await db.purchaseOrders.filter(row => row.syncStatus === "synced" && !remoteOrderIds.has(row.id)).delete();
  });

  return {
    uploaded: localProducts.length + localCustomers.length + localEntries.length + localSuppliers.length + localOrders.length,
    downloaded: (remoteProducts.data?.length ?? 0) + (remoteCustomers.data?.length ?? 0) + (remoteEntries.data?.length ?? 0) + (remoteSuppliers.data?.length ?? 0) + (remoteOrders.data?.length ?? 0),
    pendingDeletes: queue.length,
  };
}

export async function queueRemoteDelete(table: SyncQueueItem["table"], recordId: string) {
  await db.syncQueue.put({
    id: crypto.randomUUID(), table, operation: "delete", recordId, createdAt: new Date().toISOString(),
  });
}
