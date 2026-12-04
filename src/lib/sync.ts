import { db, type Customer, type LocalEntry, type Product, type SyncQueueItem } from "./db";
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

  const [products, customers, entries, queue] = await Promise.all([
    db.products.toArray(), db.customers.toArray(), db.entries.toArray(), db.syncQueue.orderBy("createdAt").toArray(),
  ]);

  for (const item of queue) {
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
  if (localEntries.length) {
    const { error } = await supabase.from("commerce_entries").upsert(localEntries.map(row => entryToRemote(row, businessId)));
    if (error) throw error;
    await db.entries.bulkPut(localEntries.map(row => ({ ...row, syncStatus: "synced" as const })));
  }

  const [remoteProducts, remoteCustomers, remoteEntries] = await Promise.all([
    supabase.from("products").select("*").eq("business_id", businessId),
    supabase.from("customers").select("*").eq("business_id", businessId),
    supabase.from("commerce_entries").select("*").eq("business_id", businessId),
  ]);
  if (remoteProducts.error) throw remoteProducts.error;
  if (remoteCustomers.error) throw remoteCustomers.error;
  if (remoteEntries.error) throw remoteEntries.error;

  const pendingProductIds = new Set((await db.products.toArray()).filter(row => row.syncStatus !== "synced").map(row => row.id));
  const pendingCustomerIds = new Set((await db.customers.toArray()).filter(row => row.syncStatus !== "synced").map(row => row.id));
  const pendingEntryIds = new Set((await db.entries.toArray()).filter(row => row.syncStatus !== "synced").map(row => row.id));

  await db.transaction("rw", db.products, db.customers, db.entries, async () => {
    const remoteProductIds = new Set((remoteProducts.data ?? []).map(row => String(row.id)));
    const remoteCustomerIds = new Set((remoteCustomers.data ?? []).map(row => String(row.id)));
    const remoteEntryIds = new Set((remoteEntries.data ?? []).map(row => String(row.id)));
    for (const row of remoteProducts.data ?? []) if (!pendingProductIds.has(String(row.id))) await db.products.put(productFromRemote(row as RemoteRow));
    for (const row of remoteCustomers.data ?? []) if (!pendingCustomerIds.has(String(row.id))) await db.customers.put(customerFromRemote(row as RemoteRow));
    for (const row of remoteEntries.data ?? []) if (!pendingEntryIds.has(String(row.id))) await db.entries.put(entryFromRemote(row as RemoteRow));
    await db.products.filter(row => row.syncStatus === "synced" && !remoteProductIds.has(row.id)).delete();
    await db.customers.filter(row => row.syncStatus === "synced" && !remoteCustomerIds.has(row.id)).delete();
    await db.entries.filter(row => row.syncStatus === "synced" && !remoteEntryIds.has(row.id)).delete();
  });

  return {
    uploaded: localProducts.length + localCustomers.length + localEntries.length,
    downloaded: (remoteProducts.data?.length ?? 0) + (remoteCustomers.data?.length ?? 0) + (remoteEntries.data?.length ?? 0),
    pendingDeletes: queue.length,
  };
}

export async function queueRemoteDelete(table: SyncQueueItem["table"], recordId: string) {
  await db.syncQueue.put({
    id: crypto.randomUUID(), table, operation: "delete", recordId, createdAt: new Date().toISOString(),
  });
}
