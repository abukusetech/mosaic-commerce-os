import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./styles.css";
import { db } from "./lib/db";

const LOCAL_RESET_KEY = "mosaic-fresh-workspace-reset-20261205";
const SUPABASE_STORAGE_PREFIX = "sb-axxcwcyzpukqibkxgdwh-";

async function prepareFreshWorkspace() {
  if (localStorage.getItem(LOCAL_RESET_KEY) === "complete") return;
  await db.transaction("rw", [db.entries, db.products, db.customers, db.syncQueue, db.suppliers, db.purchaseOrders, db.inventoryMovements], async () => {
    await Promise.all([
      db.entries.clear(), db.products.clear(), db.customers.clear(), db.syncQueue.clear(),
      db.suppliers.clear(), db.purchaseOrders.clear(), db.inventoryMovements.clear()
    ]);
  });
  for (const storage of [localStorage, sessionStorage]) {
    for (let index = storage.length - 1; index >= 0; index--) {
      const key = storage.key(index);
      if (key?.startsWith(SUPABASE_STORAGE_PREFIX)) storage.removeItem(key);
    }
  }
  localStorage.setItem(LOCAL_RESET_KEY, "complete");
}

async function startApplication() {
  await prepareFreshWorkspace();
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode><BrowserRouter><App /></BrowserRouter></React.StrictMode>
  );
}

void startApplication().catch(error => {
  console.error("MOSAIC could not prepare a clean workspace:", error);
  const root = document.getElementById("root");
  if (root) root.textContent = "MOSAIC could not initialise its local workspace. Refresh the page to try again.";
});

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
      console.error("Service worker registration failed", error);
    });
  });
}