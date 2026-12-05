import Dexie, { type EntityTable } from "dexie";

export interface Product {
  businessId: string;
  id: string;
  name: string;
  sku: string;
  quantity: number;
  reorderLevel?: number;
  unit: string;
  costMinor: number;
  priceMinor: number;
  currency: string;
  createdAt: string;
  updatedAt: string;
  branchId?: string;
  syncStatus?: "local" | "synced";
}

export interface Customer {
  businessId: string;
  id: string;
  name: string;
  phone: string;
  notes: string;
  createdAt: string;
  branchId?: string;
  syncStatus?: "local" | "synced";
}

export interface Supplier {
  businessId: string;
  id: string; name: string; contactName: string; phone: string; email: string; address: string; notes: string;
  createdAt: string; updatedAt: string; branchId?: string; syncStatus?: "local" | "synced";
}

export interface PurchaseOrderLine {
  productId: string; description: string; unit: string; quantity: number; receivedQuantity: number; unitCostMinor: number;
}

export interface PurchaseOrder {
  businessId: string;
  id: string; reference: string; supplierId: string; status: "draft" | "ordered" | "received" | "cancelled";
  currency: string; notes: string; lines: PurchaseOrderLine[]; createdAt: string; updatedAt: string;
  orderedAt?: string; receivedAt?: string; branchId?: string; syncStatus?: "local" | "synced";
}

export interface InventoryMovement {
  businessId: string;
  id: string; productId?: string; productName: string; type: "opening" | "purchase" | "sale" | "adjustment" | "return" | "waste";
  quantityDelta: number; note: string; occurredAt: string; createdAt: string; branchId?: string; syncStatus?: "local" | "synced";
}

export interface SyncQueueItem {
  businessId: string;
  id: string;
  table: "products" | "customers" | "commerce_entries" | "suppliers" | "purchase_orders" | "inventory_movements";
  operation: "delete";
  recordId: string;
  createdAt: string;
}

export interface SalesDocumentLine {
  productId?: string;
  description: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
}
export interface SalesDocument {
  id: string; businessId: string; branchId?: string;
  type: "quotation" | "proforma" | "order";
  reference: string; status: "draft" | "issued" | "accepted" | "converted" | "cancelled";
  customerId?: string; currency: string; lines: SalesDocumentLine[];
  subtotalMinor: number; discountMinor: number; taxRateBasisPoints: number; taxMinor: number; totalMinor: number;
  notes: string; validUntil?: string; createdAt: string; updatedAt: string;
  syncStatus?: "local" | "synced";
}
export interface CashRegisterShift {
  id: string; businessId: string; branchId?: string;
  reference: string; currency: string; openedAt: string; closedAt?: string;
  openingFloatMinor: number; expectedCashMinor?: number; countedCashMinor?: number;
  differenceMinor?: number; openingNote: string; closingNote?: string;
  status: "open" | "closed"; syncStatus?: "local" | "synced";
}

export interface LocalEntry {
  businessId: string;
  id: string;
  kind: "sale" | "expense" | "payment" | "note" | "refund" | "supplier_payment";
  description: string;
  amountMinor: number;
  currency: string;
  createdAt: string;
  syncStatus: "local" | "synced";
  customerId?: string;
  productId?: string;
  relatedEntryId?: string;
  supplierId?: string;
  purchaseOrderId?: string;
  quantity?: number;
  paymentMethod?: string;
  paymentStatus?: "paid" | "credit";
  branchId?: string;
  receiptReference?: string;
  subtotalMinor?: number;
  discountMinor?: number;
  taxRateBasisPoints?: number;
  taxMinor?: number;
  promotionLabel?: string;
  shiftId?: string;
  saleLines?: { productId: string; productName: string; quantity: number; unitPriceMinor: number }[];
}

class MosaicDatabase extends Dexie {
  entries!: EntityTable<LocalEntry, "id">;
  products!: EntityTable<Product, "id">;
  customers!: EntityTable<Customer, "id">;
  syncQueue!: EntityTable<SyncQueueItem, "id">;
  suppliers!: EntityTable<Supplier, "id">;
  purchaseOrders!: EntityTable<PurchaseOrder, "id">;
  inventoryMovements!: EntityTable<InventoryMovement, "id">;
  salesDocuments!: EntityTable<SalesDocument, "id">;
  cashShifts!: EntityTable<CashRegisterShift, "id">;
  constructor() {
    super("mosaic-local");
    this.version(1).stores({ entries: "id, kind, createdAt, syncStatus" });
    this.version(2).stores({
      entries: "id, kind, createdAt, syncStatus, customerId, productId",
      products: "id, name, sku, updatedAt",
      customers: "id, name, phone"
    });
    this.version(3).stores({
      entries: "id, kind, createdAt, syncStatus, customerId, productId",
      products: "id, name, sku, updatedAt, syncStatus",
      customers: "id, name, phone, syncStatus",
      syncQueue: "id, table, recordId, createdAt"
    });
    this.version(4).stores({
      entries: "id, kind, createdAt, syncStatus, customerId, productId",
      products: "id, name, sku, updatedAt, syncStatus",
      customers: "id, name, phone, syncStatus",
      syncQueue: "id, table, recordId, createdAt",
      suppliers: "id, name, updatedAt, syncStatus",
      purchaseOrders: "id, reference, supplierId, status, createdAt, updatedAt, syncStatus"
    });
    this.version(5).stores({
      entries: "id, kind, createdAt, syncStatus, customerId, productId",
      products: "id, name, sku, updatedAt, syncStatus",
      customers: "id, name, phone, syncStatus",
      syncQueue: "id, table, recordId, createdAt",
      suppliers: "id, name, updatedAt, syncStatus",
      purchaseOrders: "id, reference, supplierId, status, createdAt, updatedAt, syncStatus",
      inventoryMovements: "id, productId, type, occurredAt, syncStatus"
    });
    this.version(6).stores({
      entries: "id, kind, createdAt, syncStatus, customerId, productId, branchId",
      products: "id, name, sku, updatedAt, syncStatus, branchId",
      customers: "id, name, phone, syncStatus, branchId",
      syncQueue: "id, table, recordId, createdAt",
      suppliers: "id, name, updatedAt, syncStatus, branchId",
      purchaseOrders: "id, reference, supplierId, status, createdAt, updatedAt, syncStatus, branchId",
      inventoryMovements: "id, productId, type, occurredAt, syncStatus, branchId"
    });
    this.version(7).stores({
      entries: "id, businessId, kind, createdAt, syncStatus, customerId, productId, branchId",
      products: "id, businessId, name, sku, updatedAt, syncStatus, branchId",
      customers: "id, businessId, name, phone, syncStatus, branchId",
      syncQueue: "id, businessId, table, recordId, createdAt",
      suppliers: "id, businessId, name, updatedAt, syncStatus, branchId",
      purchaseOrders: "id, businessId, reference, supplierId, status, createdAt, updatedAt, syncStatus, branchId",
      inventoryMovements: "id, businessId, productId, type, occurredAt, syncStatus, branchId"
    });
    this.version(8).stores({
      entries: "id, businessId, kind, createdAt, syncStatus, customerId, productId, branchId, shiftId, receiptReference",
      products: "id, businessId, name, sku, updatedAt, syncStatus, branchId",
      customers: "id, businessId, name, phone, syncStatus, branchId",
      syncQueue: "id, businessId, table, recordId, createdAt",
      suppliers: "id, businessId, name, updatedAt, syncStatus, branchId",
      purchaseOrders: "id, businessId, reference, supplierId, status, createdAt, updatedAt, syncStatus, branchId",
      inventoryMovements: "id, businessId, productId, type, occurredAt, syncStatus, branchId",
      salesDocuments: "id, businessId, type, reference, status, customerId, createdAt, updatedAt, branchId",
      cashShifts: "id, businessId, reference, status, openedAt, closedAt, branchId"
    });
  }
}
export const db = new MosaicDatabase();
