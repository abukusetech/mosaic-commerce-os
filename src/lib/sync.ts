import { db, type Customer, type LocalEntry, type Product, type Supplier, type PurchaseOrder, type InventoryMovement, type SyncQueueItem, type SalesDocument, type CashRegisterShift, type FinancialPaymentAllocation } from "./db";
import { supabase } from "./supabase";

type RemoteRow = Record<string, unknown>;

const iso = (value: unknown) => typeof value === "string" ? value : new Date().toISOString();
const number = (value: unknown) => Number(value ?? 0);

function inventoryPayloadToRemote(row: {id:string;businessId:string;branchId?:string;createdAt?:string}) {
  return { id:row.id, business_id:row.businessId, branch_id:row.branchId??null, payload:row, created_at:row.createdAt??new Date().toISOString(), updated_at:new Date().toISOString() };
}
function inventoryPayloadFromRemote<T>(row:RemoteRow):T {
  const payload=(row.payload&&typeof row.payload==="object"?row.payload:{}) as Record<string,unknown>;
  return { ...payload, id:String(row.id), businessId:String(row.business_id), branchId:row.branch_id?String(row.branch_id):undefined, syncStatus:"synced" } as T;
}
function productToRemote(row: Product, businessId: string) {
  return {
    id: row.id, business_id: businessId, branch_id: row.branchId ?? null, name: row.name, sku: row.sku,
    quantity: row.quantity, reorder_level: row.reorderLevel ?? 5, unit: row.unit, cost_minor: row.costMinor,
    price_minor: row.priceMinor, currency: row.currency, barcode: row.barcode ?? null, category: row.category ?? null, brand: row.brand ?? null, specifications: row.specifications ?? null, variations: row.variations ?? [], tracking_mode: row.trackingMode ?? "none",
    created_at: row.createdAt, updated_at: row.updatedAt,
  };
}
function customerToRemote(row: Customer, businessId: string) {
  const hasProfileExtension=!!(row.email||row.address||row.groupId||row.birthday||row.pricingTier||row.loyaltyPoints||(row.updatedAt&&row.updatedAt!==row.createdAt));
  return {
    id: row.id, business_id: businessId, branch_id: row.branchId ?? null, name: row.name, phone: row.phone,
    notes: row.notes, created_at: row.createdAt,
    ...(hasProfileExtension?{email:row.email??"",address:row.address??"",group_id:row.groupId??null,birthday:row.birthday??null,loyalty_points:row.loyaltyPoints??0,pricing_tier:row.pricingTier??null,updated_at:row.updatedAt??row.createdAt}:{})
  };
}
function movementToRemote(row: InventoryMovement, businessId: string) {
  return { id: row.id, business_id: businessId, branch_id: row.branchId ?? null, product_id: row.productId ?? null, product_name: row.productName, movement_type: row.type, quantity_delta: row.quantityDelta, note: row.note, occurred_at: row.occurredAt, created_at: row.createdAt, warehouse_id: row.warehouseId ?? null };
}
function movementFromRemote(row: RemoteRow): InventoryMovement {
  return { id: String(row.id), businessId: String(row.business_id), productId: row.product_id ? String(row.product_id) : undefined, productName: String(row.product_name), type: row.movement_type as InventoryMovement["type"], quantityDelta: number(row.quantity_delta), note: String(row.note ?? ""), occurredAt: iso(row.occurred_at), createdAt: iso(row.created_at), branchId: row.branch_id ? String(row.branch_id) : undefined, warehouseId: row.warehouse_id ? String(row.warehouse_id) : undefined, syncStatus: "synced" };
}
function supplierToRemote(row: Supplier, businessId: string) {
  return { id: row.id, business_id: businessId, branch_id: row.branchId ?? null, name: row.name, contact_name: row.contactName, phone: row.phone, email: row.email, address: row.address, notes: row.notes, created_at: row.createdAt, updated_at: row.updatedAt };
}
function orderToRemote(row: PurchaseOrder, businessId: string) {
  return { id: row.id, business_id: businessId, branch_id: row.branchId ?? null, supplier_id: row.supplierId, reference: row.reference, status: row.status, currency: row.currency, notes: row.notes, items: row.lines, ...((row.approvalStatus && row.approvalStatus !== "pending") || row.approvedBy || row.approvedAt ? {approval_status:row.approvalStatus??"pending",approved_by:row.approvedBy??null,approved_at:row.approvedAt??null} : {}), ordered_at: row.orderedAt ?? null, received_at: row.receivedAt ?? null, created_at: row.createdAt, updated_at: row.updatedAt };
}
function supplierFromRemote(row: RemoteRow): Supplier {
  return { id: String(row.id), businessId: String(row.business_id), name: String(row.name), contactName: String(row.contact_name ?? ""), phone: String(row.phone ?? ""), email: String(row.email ?? ""), address: String(row.address ?? ""), notes: String(row.notes ?? ""), createdAt: iso(row.created_at), updatedAt: iso(row.updated_at), branchId: row.branch_id ? String(row.branch_id) : undefined, syncStatus: "synced" };
}
function orderFromRemote(row: RemoteRow): PurchaseOrder {
  const items = Array.isArray(row.items) ? row.items as PurchaseOrder["lines"] : [];
  return { id: String(row.id), businessId: String(row.business_id), reference: String(row.reference), supplierId: String(row.supplier_id ?? ""), status: row.status as PurchaseOrder["status"], currency: String(row.currency ?? "USD"), notes: String(row.notes ?? ""), lines: items, approvalStatus: (row.approval_status as PurchaseOrder["approvalStatus"]) ?? "pending", approvedBy: row.approved_by ? String(row.approved_by) : undefined, approvedAt: row.approved_at ? iso(row.approved_at) : undefined, orderedAt: row.ordered_at ? iso(row.ordered_at) : undefined, receivedAt: row.received_at ? iso(row.received_at) : undefined, createdAt: iso(row.created_at), updatedAt: iso(row.updated_at), branchId: row.branch_id ? String(row.branch_id) : undefined, syncStatus: "synced" };
}
function entryToRemote(row: LocalEntry, businessId: string, includeDueDate: boolean) {
  return {
    id: row.id, business_id: businessId, branch_id: row.branchId ?? null, kind: row.kind, description: row.description,
    amount_minor: row.amountMinor, currency: row.currency, created_at: row.createdAt,
    customer_id: row.customerId ?? null, product_id: row.productId ?? null, ...(row.relatedEntryId ? { related_entry_id: row.relatedEntryId } : {}), ...(row.supplierId ? { supplier_id: row.supplierId } : {}), ...(row.purchaseOrderId ? { purchase_order_id: row.purchaseOrderId } : {}),
    quantity: row.quantity ?? null, payment_method: row.paymentMethod ?? null,
    payment_status: row.paymentStatus ?? null, ...(includeDueDate ? { due_date: row.dueDate ?? null } : {}), shift_id: row.shiftId ?? null, sale_lines: row.saleLines ?? null, serial_ids: row.serialIds ?? null, receipt_reference: row.receiptReference ?? null, subtotal_minor: row.subtotalMinor ?? null, discount_minor: row.discountMinor ?? null, tax_rate_basis_points: row.taxRateBasisPoints ?? null, tax_minor: row.taxMinor ?? null, promotion_label: row.promotionLabel ?? null, ...(row.category ? { category: row.category } : {}), ...(row.accountId ? { account_id: row.accountId } : {}),
  };
}
function productFromRemote(row: RemoteRow): Product {
  return {
    id: String(row.id), businessId: String(row.business_id), name: String(row.name), sku: String(row.sku ?? ""),
    quantity: number(row.quantity), reorderLevel: number(row.reorder_level ?? 5), unit: String(row.unit ?? "units"),
    costMinor: number(row.cost_minor), priceMinor: number(row.price_minor),
    currency: String(row.currency ?? "USD"), createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at), branchId: row.branch_id ? String(row.branch_id) : undefined, barcode: row.barcode ? String(row.barcode) : undefined, category: row.category ? String(row.category) : undefined, brand: row.brand ? String(row.brand) : undefined, specifications: row.specifications ? String(row.specifications) : undefined, variations: Array.isArray(row.variations) ? row.variations as string[] : [], trackingMode: (row.tracking_mode as Product["trackingMode"]) ?? "none", syncStatus: "synced",
  };
}
function customerFromRemote(row: RemoteRow): Customer {
  return {
    id: String(row.id), businessId: String(row.business_id), name: String(row.name), phone: String(row.phone ?? ""),
    notes: String(row.notes ?? ""), email: String(row.email ?? ""), address: String(row.address ?? ""), groupId: row.group_id ? String(row.group_id) : undefined, birthday: row.birthday ? String(row.birthday) : undefined, loyaltyPoints: number(row.loyalty_points), pricingTier: row.pricing_tier ? String(row.pricing_tier) : undefined, createdAt: iso(row.created_at), updatedAt: iso(row.updated_at ?? row.created_at), branchId: row.branch_id ? String(row.branch_id) : undefined, syncStatus: "synced",
  };
}
function entryFromRemote(row: RemoteRow): LocalEntry {
  return {
    id: String(row.id), businessId: String(row.business_id), kind: row.kind as LocalEntry["kind"],
    description: String(row.description), amountMinor: number(row.amount_minor),
    currency: String(row.currency ?? "USD"), createdAt: iso(row.created_at),
    syncStatus: "synced", branchId: row.branch_id ? String(row.branch_id) : undefined, customerId: row.customer_id ? String(row.customer_id) : undefined,
    productId: row.product_id ? String(row.product_id) : undefined,
    relatedEntryId: row.related_entry_id ? String(row.related_entry_id) : undefined,
    supplierId: row.supplier_id ? String(row.supplier_id) : undefined,
    purchaseOrderId: row.purchase_order_id ? String(row.purchase_order_id) : undefined,
    quantity: row.quantity == null ? undefined : number(row.quantity),
    paymentMethod: row.payment_method ? String(row.payment_method) : undefined,
    dueDate: row.due_date ? String(row.due_date).slice(0,10) : undefined, paymentStatus: row.payment_status as LocalEntry["paymentStatus"], shiftId: row.shift_id ? String(row.shift_id) : undefined, serialIds: Array.isArray(row.serial_ids) ? row.serial_ids as string[] : undefined, saleLines: Array.isArray(row.sale_lines) ? row.sale_lines as LocalEntry["saleLines"] : undefined, receiptReference: row.receipt_reference ? String(row.receipt_reference) : undefined, subtotalMinor: row.subtotal_minor == null ? undefined : number(row.subtotal_minor), discountMinor: row.discount_minor == null ? undefined : number(row.discount_minor), taxRateBasisPoints: row.tax_rate_basis_points == null ? undefined : number(row.tax_rate_basis_points), taxMinor: row.tax_minor == null ? undefined : number(row.tax_minor), promotionLabel: row.promotion_label ? String(row.promotion_label) : undefined, category: row.category ? String(row.category) : undefined, accountId: row.account_id ? String(row.account_id) : undefined,
  };
}

function salesDocumentToRemote(row: SalesDocument) {
  return { id:row.id,business_id:row.businessId,branch_id:row.branchId??null,document_type:row.type,reference:row.reference,status:row.status,customer_id:row.customerId??null,currency:row.currency,lines:row.lines,subtotal_minor:row.subtotalMinor,discount_minor:row.discountMinor,tax_rate_basis_points:row.taxRateBasisPoints,tax_minor:row.taxMinor,total_minor:row.totalMinor,notes:row.notes,valid_until:row.validUntil??null,created_at:row.createdAt,updated_at:row.updatedAt };
}
function salesDocumentFromRemote(row: RemoteRow): SalesDocument {
  return { id:String(row.id),businessId:String(row.business_id),branchId:row.branch_id?String(row.branch_id):undefined,type:row.document_type as SalesDocument["type"],reference:String(row.reference),status:row.status as SalesDocument["status"],customerId:row.customer_id?String(row.customer_id):undefined,currency:String(row.currency),lines:Array.isArray(row.lines)?row.lines as SalesDocument["lines"]:[],subtotalMinor:number(row.subtotal_minor),discountMinor:number(row.discount_minor),taxRateBasisPoints:number(row.tax_rate_basis_points),taxMinor:number(row.tax_minor),totalMinor:number(row.total_minor),notes:String(row.notes??""),validUntil:row.valid_until?String(row.valid_until):undefined,createdAt:iso(row.created_at),updatedAt:iso(row.updated_at),syncStatus:"synced" };
}
function cashShiftToRemote(row: CashRegisterShift) {
  return { id:row.id,business_id:row.businessId,branch_id:row.branchId??null,reference:row.reference,currency:row.currency,opened_at:row.openedAt,closed_at:row.closedAt??null,opening_float_minor:row.openingFloatMinor,expected_cash_minor:row.expectedCashMinor??null,counted_cash_minor:row.countedCashMinor??null,difference_minor:row.differenceMinor??null,opening_note:row.openingNote,closing_note:row.closingNote??null,status:row.status };
}
function cashShiftFromRemote(row: RemoteRow): CashRegisterShift {
  return { id:String(row.id),businessId:String(row.business_id),branchId:row.branch_id?String(row.branch_id):undefined,reference:String(row.reference),currency:String(row.currency??"USD"),openedAt:iso(row.opened_at),closedAt:row.closed_at?iso(row.closed_at):undefined,openingFloatMinor:number(row.opening_float_minor),expectedCashMinor:row.expected_cash_minor==null?undefined:number(row.expected_cash_minor),countedCashMinor:row.counted_cash_minor==null?undefined:number(row.counted_cash_minor),differenceMinor:row.difference_minor==null?undefined:number(row.difference_minor),openingNote:String(row.opening_note??""),closingNote:row.closing_note?String(row.closing_note):undefined,status:row.status as CashRegisterShift["status"],syncStatus:"synced" };
}

export async function synchronizeBusiness(businessId: string) {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("Sign in before synchronizing business records.");

  const [products, customers, entries, suppliers, orders, movements, documents, shifts, warehouses, balances, batches, serials, transfers, counts, queue, allocations] = await Promise.all([
    db.products.where("businessId").equals(businessId).toArray(), db.customers.where("businessId").equals(businessId).toArray(), db.entries.where("businessId").equals(businessId).toArray(), db.suppliers.where("businessId").equals(businessId).toArray(), db.purchaseOrders.where("businessId").equals(businessId).toArray(), db.inventoryMovements.where("businessId").equals(businessId).toArray(), db.salesDocuments.where("businessId").equals(businessId).toArray(), db.cashShifts.where("businessId").equals(businessId).toArray(),
    db.inventoryWarehouses.where("businessId").equals(businessId).toArray(), db.inventoryBalances.where("businessId").equals(businessId).toArray(), db.inventoryBatches.where("businessId").equals(businessId).toArray(), db.inventorySerials.where("businessId").equals(businessId).toArray(), db.inventoryTransfers.where("businessId").equals(businessId).toArray(), db.stockCounts.where("businessId").equals(businessId).toArray(), db.syncQueue.where("businessId").equals(businessId).toArray(), db.paymentAllocations.where("businessId").equals(businessId).toArray(),
  ]);

  for (const item of queue) {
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
    const deleteQuery = supabase.from(item.table).delete().eq("id", item.recordId).eq("business_id", businessId);
    const { error } = item.table === "business_operational_records"
      ? await deleteQuery.eq("record_type", item.recordType ?? "")
      : await deleteQuery;
    if (error) throw error;
    await db.syncQueue.delete(item.id);
  }

  if (entries.some(row => row.kind === "sale" && row.syncStatus !== "synced" && !!row.receiptReference)) {
    const { error: pricingSchemaError } = await supabase.from("commerce_entries").select("receipt_reference,subtotal_minor,discount_minor,tax_rate_basis_points,tax_minor,promotion_label").limit(1);
    if (pricingSchemaError) throw new Error("Apply the MOSAIC sales pricing and receipt reference migration before synchronizing new sales. Your local records are safe.");
  }

  if (entries.some(row => (row.kind === "refund" || row.kind === "supplier_payment") && row.syncStatus !== "synced")) {
    const { error: returnsSchemaError } = await supabase.from("commerce_entries").select("related_entry_id,supplier_id,purchase_order_id").limit(1);
    if (returnsSchemaError) throw new Error("Apply the MOSAIC Stage 2 sales returns and supplier payments migration before synchronizing returns or supplier payments. Your local records are safe.");
  }

  {
    const {error:salesOpsSchemaError}=await supabase.from("commerce_entries").select("shift_id,sale_lines,serial_ids").limit(1);
    if(salesOpsSchemaError) throw new Error("Apply the MOSAIC sales desk and register migration before syncing POS and shift records. Local data is safe.");
  }
  if(entries.some(row=>row.kind==="expense"&&!!row.category&&row.syncStatus!=="synced")){
    const {error:financeSchemaError}=await supabase.from("commerce_entries").select("category").limit(1);
    if(financeSchemaError)throw new Error("Apply the MOSAIC Stage 6 finance migration before synchronizing categorized expenses. Your local records are safe.");
  }
  const dueDateSchemaProbe=await supabase.from("commerce_entries").select("due_date").limit(1);
  const dueDateColumnReady=!dueDateSchemaProbe.error;
  let inventoryExtrasUploaded=0;
  let inventoryExtrasDownloaded=0;
  const hasPendingInventoryExtras=[...warehouses,...balances,...batches,...serials,...transfers,...counts].some(row=>row.syncStatus!=="synced");
  const inventorySchemaProbe=await supabase.from("inventory_warehouses").select("id").limit(1);
  const inventoryExtrasReady=!inventorySchemaProbe.error;
  if(!inventoryExtrasReady&&hasPendingInventoryExtras) throw new Error("Apply the Stage 3 inventory migration before synchronizing warehouses, batches, serial numbers, transfers or stock counts. Your local inventory records are safe.");
  const localDocuments=documents.filter(row=>row.syncStatus!=="synced");
  const localShifts=shifts.filter(row=>row.syncStatus!=="synced");
  const localProducts = products.filter(row => row.syncStatus !== "synced");
  const localCustomers = customers.filter(row => row.syncStatus !== "synced");
  const localEntries = entries.filter(row => row.syncStatus !== "synced");
  const localSuppliers = suppliers.filter(row => row.syncStatus !== "synced");
  const localOrders = orders.filter(row => row.syncStatus !== "synced");
  const localMovements = movements.filter(row => row.syncStatus !== "synced");

  // Refuse to overwrite a newer cloud version. The merchant can review the record
  // locally and deliberately save their chosen version before retrying sync.
  async function guardAgainstCloudOverwrite(table: string, rows: { id: string; updatedAt?: string; createdAt?: string }[]) {
    if (!rows.length) return;
    const client = supabase;
    if (!client) throw new Error("Supabase is not configured.");
    const { data, error } = await client.from(table).select("id,updated_at").eq("business_id", businessId).in("id", rows.map(row => row.id));
    if (error) throw error;
    const remote = new Map((data ?? []).map(row => [String(row.id), String(row.updated_at ?? "")]));
    const conflicts = rows.filter(row => {
      const cloudUpdated = remote.get(row.id);
      const localUpdated = row.updatedAt ?? row.createdAt;
      return !!cloudUpdated && !!localUpdated && Date.parse(cloudUpdated) > Date.parse(localUpdated);
    });
    if (conflicts.length) {
      const examples = conflicts.slice(0, 5).map(row => row.id.slice(0, 8)).join(", ");
      throw new Error("Synchronization paused to protect newer cloud changes in " + table + " (" + conflicts.length + " conflict(s): " + examples + "). Review and deliberately save the correct version in Record Management, then retry synchronization.");
    }
  }
  await Promise.all([
    guardAgainstCloudOverwrite("products", localProducts),
    guardAgainstCloudOverwrite("customers", localCustomers),
    guardAgainstCloudOverwrite("suppliers", localSuppliers),
    guardAgainstCloudOverwrite("purchase_orders", localOrders),
    guardAgainstCloudOverwrite("sales_documents", localDocuments),
  ]);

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
    await db.purchaseOrders.bulkPut(localOrders.map(row => ({ ...row, businessId, syncStatus: "synced" as const })));
  }
  if (localMovements.length) {
    const { error } = await supabase.from("inventory_movements").upsert(localMovements.map(row => movementToRemote(row, businessId)));
    if (error) throw error;
    await db.inventoryMovements.bulkPut(localMovements.map(row => ({ ...row, businessId, syncStatus: "synced" as const })));
  }
  if (localDocuments.length) {
    const {error}=await supabase.from("sales_documents").upsert(localDocuments.map(salesDocumentToRemote));if(error)throw error;
    await db.salesDocuments.bulkPut(localDocuments.map(row=>({...row,syncStatus:"synced" as const})));
  }
  if (localShifts.length) {
    const {error}=await supabase.from("cash_register_shifts").upsert(localShifts.map(cashShiftToRemote));if(error)throw error;
    await db.cashShifts.bulkPut(localShifts.map(row=>({...row,syncStatus:"synced" as const})));
  }
  if (localEntries.length) {
    const { error } = await supabase.from("commerce_entries").upsert(localEntries.map(row => entryToRemote(row, businessId, dueDateColumnReady)));
    if (error) throw error;
    await db.entries.bulkPut(localEntries.map(row => ({ ...row, syncStatus: row.dueDate && !dueDateColumnReady ? "local" as const : "synced" as const })));
  }

  const [remoteProducts, remoteCustomers, remoteEntries, remoteSuppliers, remoteOrders, remoteMovements, remoteDocuments, remoteShifts] = await Promise.all([
    supabase.from("products").select("*").eq("business_id", businessId),
    supabase.from("customers").select("*").eq("business_id", businessId),
    supabase.from("commerce_entries").select("*").eq("business_id", businessId),
    supabase.from("suppliers").select("*").eq("business_id", businessId),
    supabase.from("purchase_orders").select("*").eq("business_id", businessId),
    supabase.from("inventory_movements").select("*").eq("business_id", businessId),
    supabase.from("sales_documents").select("*").eq("business_id", businessId),
    supabase.from("cash_register_shifts").select("*").eq("business_id", businessId),
  ]);
  if (remoteProducts.error) throw remoteProducts.error;
  if (remoteCustomers.error) throw remoteCustomers.error;
  if (remoteEntries.error) throw remoteEntries.error;
  if (remoteSuppliers.error) throw remoteSuppliers.error;
  if (remoteOrders.error) throw remoteOrders.error;
  if (remoteMovements.error) throw remoteMovements.error;
  if (remoteDocuments.error) throw remoteDocuments.error;
  if (remoteShifts.error) throw remoteShifts.error;

  const pendingProductIds = new Set(products.filter(row => row.syncStatus !== "synced").map(row => row.id));
  const pendingCustomerIds = new Set(customers.filter(row => row.syncStatus !== "synced").map(row => row.id));
  const pendingEntryIds = new Set(entries.filter(row => row.syncStatus !== "synced").map(row => row.id));
  const pendingSupplierIds = new Set(suppliers.filter(row => row.syncStatus !== "synced").map(row => row.id));
  const pendingOrderIds = new Set(orders.filter(row => row.syncStatus !== "synced").map(row => row.id));
  const pendingMovementIds = new Set(movements.filter(row => row.syncStatus !== "synced").map(row => row.id));
  const pendingDocumentIds = new Set(documents.filter(row=>row.syncStatus!=="synced").map(row=>row.id));
  const pendingShiftIds = new Set(shifts.filter(row=>row.syncStatus!=="synced").map(row=>row.id));


  await db.transaction("rw", [db.products, db.customers, db.entries, db.suppliers, db.purchaseOrders, db.inventoryMovements, db.salesDocuments, db.cashShifts], async () => {
    const remoteProductIds = new Set((remoteProducts.data ?? []).map(row => String(row.id)));
    const remoteCustomerIds = new Set((remoteCustomers.data ?? []).map(row => String(row.id)));
    const remoteEntryIds = new Set((remoteEntries.data ?? []).map(row => String(row.id)));
    const remoteSupplierIds = new Set((remoteSuppliers.data ?? []).map(row => String(row.id)));
    const remoteOrderIds = new Set((remoteOrders.data ?? []).map(row => String(row.id)));
    const remoteMovementIds = new Set((remoteMovements.data ?? []).map(row => String(row.id)));
    const remoteDocumentIds=new Set((remoteDocuments.data??[]).map(row=>String(row.id)));
    const remoteShiftIds=new Set((remoteShifts.data??[]).map(row=>String(row.id)));
    for (const row of remoteProducts.data ?? []) if (!pendingProductIds.has(String(row.id))) await db.products.put(productFromRemote(row as RemoteRow));
    for (const row of remoteCustomers.data ?? []) if (!pendingCustomerIds.has(String(row.id))) await db.customers.put(customerFromRemote(row as RemoteRow));
    for (const row of remoteEntries.data ?? []) if (!pendingEntryIds.has(String(row.id))) await db.entries.put(entryFromRemote(row as RemoteRow));
    for (const row of remoteSuppliers.data ?? []) if (!pendingSupplierIds.has(String(row.id))) await db.suppliers.put(supplierFromRemote(row as RemoteRow));
    for (const row of remoteOrders.data ?? []) if (!pendingOrderIds.has(String(row.id))) await db.purchaseOrders.put(orderFromRemote(row as RemoteRow));
    for (const row of remoteMovements.data ?? []) if (!pendingMovementIds.has(String(row.id))) await db.inventoryMovements.put(movementFromRemote(row as RemoteRow));
    for(const row of remoteDocuments.data??[])if(!pendingDocumentIds.has(String(row.id)))await db.salesDocuments.put(salesDocumentFromRemote(row as RemoteRow));
    for(const row of remoteShifts.data??[])if(!pendingShiftIds.has(String(row.id)))await db.cashShifts.put(cashShiftFromRemote(row as RemoteRow));
    await db.products.where("businessId").equals(businessId).filter(row => row.syncStatus === "synced" && !remoteProductIds.has(row.id)).delete();
    await db.customers.where("businessId").equals(businessId).filter(row => row.syncStatus === "synced" && !remoteCustomerIds.has(row.id)).delete();
    await db.entries.where("businessId").equals(businessId).filter(row => row.syncStatus === "synced" && !remoteEntryIds.has(row.id)).delete();
    await db.suppliers.where("businessId").equals(businessId).filter(row => row.syncStatus === "synced" && !remoteSupplierIds.has(row.id)).delete();
    await db.purchaseOrders.where("businessId").equals(businessId).filter(row => row.syncStatus === "synced" && !remoteOrderIds.has(row.id)).delete();
    await db.inventoryMovements.where("businessId").equals(businessId).filter(row => row.syncStatus === "synced" && !remoteMovementIds.has(row.id)).delete();
    await db.salesDocuments.where("businessId").equals(businessId).filter(row=>row.syncStatus==="synced"&&!remoteDocumentIds.has(row.id)).delete();
    await db.cashShifts.where("businessId").equals(businessId).filter(row=>row.syncStatus==="synced"&&!remoteShiftIds.has(row.id)).delete();
  });

  if(inventoryExtrasReady){
    const groups: {table:string;rows:{id:string;businessId:string;branchId?:string;createdAt?:string;syncStatus?:"local"|"synced"}[];dbTable:any}[]=[
      {table:"inventory_warehouses",rows:warehouses,dbTable:db.inventoryWarehouses},
      {table:"inventory_balances",rows:balances,dbTable:db.inventoryBalances},
      {table:"inventory_batches",rows:batches,dbTable:db.inventoryBatches},
      {table:"inventory_serials",rows:serials,dbTable:db.inventorySerials},
      {table:"inventory_transfers",rows:transfers,dbTable:db.inventoryTransfers},
      {table:"stock_counts",rows:counts,dbTable:db.stockCounts},
    ];
    for(const group of groups){
      const pending=group.rows.filter(row=>row.syncStatus!=="synced");
      if(pending.length){
        const {error}=await supabase.from(group.table).upsert(pending.map(row=>inventoryPayloadToRemote(row)));
        if(error)throw error;
        await group.dbTable.bulkPut(pending.map(row=>({...row,syncStatus:"synced" as const})));
        inventoryExtrasUploaded+=pending.length;
      }
    }
    const remoteExtras=await Promise.all(groups.map(group=>supabase!.from(group.table).select("*").eq("business_id",businessId)));
    for(const result of remoteExtras)if(result.error)throw result.error;
    await db.transaction("rw",[db.inventoryWarehouses,db.inventoryBalances,db.inventoryBatches,db.inventorySerials,db.inventoryTransfers,db.stockCounts],async()=>{
      for(let i=0;i<groups.length;i++){
        const group=groups[i];const rows=remoteExtras[i].data??[];
        const pendingIds=new Set(group.rows.filter(row=>row.syncStatus!=="synced").map(row=>row.id));
        const remoteIds=new Set(rows.map(row=>String(row.id)));
        for(const row of rows)if(!pendingIds.has(String(row.id))){
          const mapped=inventoryPayloadFromRemote<Record<string,unknown>>(row as RemoteRow);
          await group.dbTable.put(mapped);
          inventoryExtrasDownloaded++;
        }
        await group.dbTable.where("businessId").equals(businessId).filter((row:{syncStatus?:string;id:string})=>row.syncStatus==="synced"&&!remoteIds.has(row.id)).delete();
      }
    });
  }


  const operationalTables=[
    {type:"customer_group",table:db.customerGroups},
    {type:"customer_interaction",table:db.customerInteractions},
    {type:"loyalty_transaction",table:db.loyaltyTransactions},
    {type:"customer_price",table:db.customerPrices},
    {type:"supplier_invoice",table:db.supplierInvoices},
    {type:"purchase_return",table:db.purchaseReturns},
    {type:"supplier_price_quote",table:db.supplierPriceQuotes},
    {type:"financial_account",table:db.financialAccounts},
    {type:"finance_budget",table:db.financeBudgets},
    {type:"bank_reconciliation",table:db.bankReconciliations},
    {type:"financial_period_close",table:db.financialPeriodCloses},
  ];
  let operationalUploaded=0,operationalDownloaded=0;
  const operationalProbe=await supabase.from("business_operational_records").select("id").limit(1);
  const operationalSchemaReady=!operationalProbe.error;
  for(const item of operationalTables){
    const table:any=item.table;
    const localRows=await table.where("businessId").equals(businessId).toArray() as {id:string;businessId:string;branchId?:string;createdAt?:string;syncStatus?:"local"|"synced"}[];
    const pending=localRows.filter(row=>row.syncStatus!=="synced");
    if(!operationalSchemaReady){if(pending.length)throw new Error("Apply the Stage 4 and 5 MOSAIC migration before synchronizing "+item.type+" records. Local records are safe.");continue;}
    if(pending.length){
      const payload=pending.map(row=>({id:row.id,business_id:businessId,branch_id:row.branchId??null,record_type:item.type,payload:row,created_at:row.createdAt??new Date().toISOString(),updated_at:new Date().toISOString()}));
      const {error}=await supabase.from("business_operational_records").upsert(payload);
      if(error)throw new Error("Apply the Stage 4 and 5 MOSAIC migration before synchronizing "+item.type+" records. Local records are safe. "+error.message);
      await table.bulkPut(pending.map(row=>({...row,syncStatus:"synced" as const})));
      operationalUploaded+=pending.length;
    }
    const remote=await supabase.from("business_operational_records").select("*").eq("business_id",businessId).eq("record_type",item.type);
    if(remote.error)throw remote.error;
    const pendingIds=new Set(pending.map(row=>row.id));
    for(const row of remote.data??[])if(!pendingIds.has(String(row.id))){
      const payload=(row.payload&&typeof row.payload==="object"?row.payload:{}) as Record<string,unknown>;
      await table.put({...payload,id:String(row.id),businessId:String(row.business_id),branchId:row.branch_id?String(row.branch_id):undefined,syncStatus:"synced"});
      operationalDownloaded++;
    }
    await table.where("businessId").equals(businessId).filter((row:{syncStatus?:string;id:string})=>row.syncStatus==="synced"&&!remoteIds.has(row.id)).delete();
  }

  // Invoice allocations sync after their payment entries and supplier invoices.
  const localAllocations=(allocations as FinancialPaymentAllocation[]).filter(row=>row.syncStatus!=="synced");
  let allocationsDownloaded=0;
  const allocationProbe=await supabase.from("financial_payment_allocations").select("id").limit(1);
  if(allocationProbe.error&&localAllocations.length) throw new Error("Apply the financial payment allocations migration before synchronizing invoice allocations. Your local records are safe.");
  if(!allocationProbe.error){
    if(localAllocations.length){
      const payload=localAllocations.map(row=>({
        id:row.id,business_id:businessId,branch_id:row.branchId??null,
        payment_entry_id:row.paymentEntryId,document_type:row.documentType,
        receivable_entry_id:row.documentType==="receivable"?row.documentId:null,
        supplier_invoice_id:row.documentType==="payable"?row.documentId:null,
        amount_minor:row.amountMinor,currency:row.currency,allocated_at:row.allocatedAt,
      }));
      const {error}=await supabase.from("financial_payment_allocations").upsert(payload);
      if(error) throw error;
      await db.paymentAllocations.bulkPut(localAllocations.map(row=>({...row,syncStatus:"synced" as const})));
    }
    const remote=await supabase.from("financial_payment_allocations").select("*").eq("business_id",businessId);
    if(remote.error) throw remote.error;
    const pendingIds=new Set(localAllocations.map(row=>row.id));
    const remoteIds=new Set((remote.data??[]).map(row=>String(row.id)));
    for(const row of remote.data??[]) if(!pendingIds.has(String(row.id))){
      const documentType=row.document_type as FinancialPaymentAllocation["documentType"];
      await db.paymentAllocations.put({
        id:String(row.id),businessId:String(row.business_id),branchId:row.branch_id?String(row.branch_id):undefined,
        paymentEntryId:String(row.payment_entry_id),documentType,
        documentId:String(documentType==="receivable"?row.receivable_entry_id:row.supplier_invoice_id),
        amountMinor:number(row.amount_minor),currency:String(row.currency),allocatedAt:iso(row.allocated_at),syncStatus:"synced",
      });
      allocationsDownloaded++;
    }
  }

  if(!dueDateColumnReady&&localEntries.some(row=>!!row.dueDate)){
    throw new Error("Apply the MOSAIC invoice due-date and payment allocation migration before synchronizing credit sale due dates. Sales remain saved locally; other eligible records have synchronized.");
  }

  return {
    uploaded: localProducts.length + localCustomers.length + localEntries.length + localSuppliers.length + localOrders.length + localMovements.length + localDocuments.length + localShifts.length + inventoryExtrasUploaded + operationalUploaded + localAllocations.length,
    downloaded: (remoteProducts.data?.length ?? 0) + (remoteCustomers.data?.length ?? 0) + (remoteEntries.data?.length ?? 0) + (remoteSuppliers.data?.length ?? 0) + (remoteOrders.data?.length ?? 0) + (remoteMovements.data?.length ?? 0) + (remoteDocuments.data?.length ?? 0) + (remoteShifts.data?.length ?? 0) + inventoryExtrasDownloaded + operationalDownloaded + allocationsDownloaded,
    pendingDeletes: queue.length,
  };
}

export async function queueRemoteDelete(table: SyncQueueItem["table"], recordId: string, businessId: string, recordType?: string) {
  await db.syncQueue.put({
    id: crypto.randomUUID(), businessId, table, recordType, operation: "delete", recordId, createdAt: new Date().toISOString(),
  });
}
