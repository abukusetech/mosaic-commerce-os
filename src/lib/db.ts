import Dexie, { type EntityTable } from "dexie";

export interface Product {
  id: string;
  name: string;
  sku: string;
  quantity: number;
  unit: string;
  costMinor: number;
  priceMinor: number;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  notes: string;
  createdAt: string;
}

export interface LocalEntry {
  id: string;
  kind: "sale" | "expense" | "payment" | "note";
  description: string;
  amountMinor: number;
  currency: string;
  createdAt: string;
  syncStatus: "local" | "synced";
  customerId?: string;
  productId?: string;
  quantity?: number;
  paymentMethod?: string;
  paymentStatus?: "paid" | "credit";
}

class MosaicDatabase extends Dexie {
  entries!: EntityTable<LocalEntry, "id">;
  products!: EntityTable<Product, "id">;
  customers!: EntityTable<Customer, "id">;
  constructor() {
    super("mosaic-local");
    this.version(1).stores({ entries: "id, kind, createdAt, syncStatus" });
    this.version(2).stores({
      entries: "id, kind, createdAt, syncStatus, customerId, productId",
      products: "id, name, sku, updatedAt",
      customers: "id, name, phone"
    });
  }
}
export const db = new MosaicDatabase();
