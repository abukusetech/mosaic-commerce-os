import Dexie, { type EntityTable } from "dexie";

export interface LocalEntry {
  id: string;
  kind: "sale" | "expense" | "note";
  description: string;
  amountMinor: number;
  currency: string;
  createdAt: string;
  syncStatus: "local" | "synced";
}

class MosaicDatabase extends Dexie {
  entries!: EntityTable<LocalEntry, "id">;
  constructor() {
    super("mosaic-local");
    this.version(1).stores({ entries: "id, kind, createdAt, syncStatus" });
  }
}
export const db = new MosaicDatabase();