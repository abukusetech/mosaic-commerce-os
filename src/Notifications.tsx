import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { AlertTriangle, Bell, BellRing, CalendarClock, CheckCircle2, Download, Package, ShoppingCart, Truck, Wallet } from "lucide-react";
import { db } from "./lib/db";
import { money } from "./lib/format";
import { useBusiness } from "./AuthGate";

type Category = "stock" | "customerPayments" | "supplierPayments" | "procurement" | "sales" | "expiry" | "unusual" | "approvals" | "summaries";
type Preferences = Record<Category, boolean>;
type Notice = { id: string; category: Category; title: string; detail: string; date?: string; action?: { label: string; run: () => void } };

const defaults: Preferences = { stock: true, customerPayments: true, supplierPayments: true, procurement: true, sales: true, expiry: true, unusual: true, approvals: true, summaries: true };
const preferenceLabels: Record<Category, string> = {
  stock: "Low-stock alerts",
  customerPayments: "Customer payment reminders",
  supplierPayments: "Supplier payment reminders",
  procurement: "Purchase order updates",
  sales: "Sales notifications",
  expiry: "Expiry notifications",
  unusual: "Unusual transaction alerts",
  approvals: "Approval notifications",
  summaries: "Daily and weekly summaries"
};

function downloadSummary(filename: string, rows: (string | number)[][]) {
  const csv = rows.map(row => row.map(value => '"' + String(value ?? "").replace(/"/g, '""') + '"').join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export default function Notifications() {
  const { businessId, branches, activeBranchId, role } = useBusiness();
  const [preferences, setPreferences] = useState<Preferences>(defaults);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>(() => "Notification" in window ? Notification.permission : "denied");
  const seenNoticeIdsRef = useRef<Set<string> | null>(null);

  const entriesQuery = useLiveQuery(() => db.entries.where("businessId").equals(businessId).toArray(), [businessId]);
  const productsQuery = useLiveQuery(() => db.products.where("businessId").equals(businessId).toArray(), [businessId]);
  const customersQuery = useLiveQuery(() => db.customers.where("businessId").equals(businessId).toArray(), [businessId]);
  const suppliersQuery = useLiveQuery(() => db.suppliers.where("businessId").equals(businessId).toArray(), [businessId]);
  const ordersQuery = useLiveQuery(() => db.purchaseOrders.where("businessId").equals(businessId).toArray(), [businessId]);
  const invoicesQuery = useLiveQuery(() => db.supplierInvoices.where("businessId").equals(businessId).toArray(), [businessId]);
  const batchesQuery = useLiveQuery(() => db.inventoryBatches.where("businessId").equals(businessId).toArray(), [businessId]);
  const entries = entriesQuery ?? [];
  const products = productsQuery ?? [];
  const customers = customersQuery ?? [];
  const suppliers = suppliersQuery ?? [];
  const orders = ordersQuery ?? [];
  const invoices = invoicesQuery ?? [];
  const batches = batchesQuery ?? [];
  const dataReady = [entriesQuery, productsQuery, customersQuery, suppliersQuery, ordersQuery, invoicesQuery, batchesQuery].every(value => value !== undefined);

  useEffect(() => {
    seenNoticeIdsRef.current = null;
    setPreferencesLoaded(false);
    try {
      const saved = localStorage.getItem("mosaic-notification-preferences:" + businessId);
      setPreferences(saved ? { ...defaults, ...JSON.parse(saved) } : defaults);
    } catch {
      setPreferences(defaults);
    } finally {
      setPreferencesLoaded(true);
    }
  }, [businessId]);

  useEffect(() => {
    if (!preferencesLoaded) return;
    try { localStorage.setItem("mosaic-notification-preferences:" + businessId, JSON.stringify(preferences)); } catch { /* Preferences remain usable for this session. */ }
  }, [businessId, preferences, preferencesLoaded]);

  const canManageBusiness = role === "owner" || role === "admin" || role === "manager";
  const canAccessCategory = (category: Category) => {
    if (canManageBusiness) return true;
    if (role === "cashier") return ["stock", "customerPayments", "sales", "expiry"].includes(category);
    if (role === "stock_controller") return ["stock", "procurement", "expiry"].includes(category);
    return ["stock", "sales", "expiry"].includes(category);
  };

  const primaryBranch = branches.find(branch => branch.is_primary)?.id ?? branches[0]?.id ?? "";
  const inBranch = <T extends { branchId?: string }>(row: T) => activeBranchId === "all" || (row.branchId ?? primaryBranch) === activeBranchId;

  const notices = useMemo(() => {
    const now = new Date();
    const today = startOfDay(now);
    const horizon = new Date(today);
    horizon.setDate(horizon.getDate() + 30);
    const items: Notice[] = [];

    for (const product of products.filter(inBranch)) {
      if (product.quantity <= (product.reorderLevel ?? 5)) {
        items.push({ id: "stock:" + product.id, category: "stock", title: "Stock at reorder level", detail: product.name + " has " + product.quantity + " " + product.unit + " remaining (reorder at " + (product.reorderLevel ?? 5) + ")." });
      }
    }

    const balances = new Map<string, number>();
    for (const entry of entries.filter(inBranch)) {
      if (!entry.customerId) continue;
      const key = entry.customerId + "|" + entry.currency;
      const amount = balances.get(key) ?? 0;
      if (entry.kind === "sale" && entry.paymentStatus === "credit") balances.set(key, amount + entry.amountMinor);
      else if (entry.kind === "payment") balances.set(key, amount - entry.amountMinor);
      else if (entry.kind === "refund" && entry.paymentStatus === "credit") balances.set(key, amount - entry.amountMinor);
    }
    for (const customer of customers.filter(inBranch)) {
      for (const [key, amount] of balances) {
        if (key.startsWith(customer.id + "|") && amount > 0) {
          const currency = key.split("|").at(-1) ?? "USD";
          const digits = customer.phone.replace(/\D/g, "");
          items.push({
            id: "customer:" + customer.id + ":" + currency,
            category: "customerPayments",
            title: "Customer balance outstanding",
            detail: customer.name + " has " + money(amount, currency) + " outstanding.",
            action: digits && /^[1-9]\d{7,14}$/.test(digits) ? {
              label: "Prepare WhatsApp reminder",
              run: () => {
                const message = "Hello " + customer.name + ", our records show an outstanding balance of " + money(amount, currency) + ". Please let us know when payment can be arranged. Thank you.";
                void db.customerInteractions.add({ id: crypto.randomUUID(), businessId, branchId: customer.branchId, customerId: customer.id, channel: "whatsapp", direction: "outbound", subject: "Payment reminder prepared", notes: message, occurredAt: new Date().toISOString(), syncStatus: "local" });
                window.open("https://wa.me/" + digits + "?text=" + encodeURIComponent(message), "_blank", "noopener,noreferrer");
              }
            } : undefined
          });
        }
      }
    }

    for (const invoice of invoices.filter(inBranch)) {
      if (invoice.status === "paid" || !invoice.dueDate) continue;
      const due = new Date(invoice.dueDate + "T23:59:59");
      if (due <= horizon) {
        const supplier = suppliers.find(item => item.id === invoice.supplierId);
        items.push({ id: "supplier-invoice:" + invoice.id, category: "supplierPayments", title: due < today ? "Supplier invoice overdue" : "Supplier invoice due soon", detail: (supplier?.name ?? "Supplier") + " · " + invoice.invoiceNumber + " · " + money(invoice.amountMinor, invoice.currency) + " · Due " + invoice.dueDate, date: invoice.dueDate });
      }
    }

    for (const order of orders.filter(inBranch)) {
      if (order.status === "cancelled" || order.status === "received") continue;
      if (order.approvalStatus === "pending") items.push({ id: "approval:" + order.id, category: "approvals", title: "Purchase order awaiting approval", detail: order.reference + " requires an authorised review.", date: order.createdAt });
      else if (order.status === "ordered") items.push({ id: "procurement:" + order.id, category: "procurement", title: "Purchase order awaiting receipt", detail: order.reference + " is ordered and has not been fully received.", date: order.orderedAt ?? order.createdAt });
    }

    for (const batch of batches.filter(inBranch)) {
      if (!batch.expiryDate || batch.quantity <= 0) continue;
      const expiry = new Date(batch.expiryDate + "T23:59:59");
      if (expiry <= horizon) {
        const product = products.find(item => item.id === batch.productId);
        items.push({ id: "expiry:" + batch.id, category: "expiry", title: expiry < today ? "Stock batch expired" : "Stock batch nearing expiry", detail: (product?.name ?? "Product") + " · Batch " + batch.batchNumber + " · " + batch.quantity + " units · " + batch.expiryDate, date: batch.expiryDate });
      }
    }

    const todaySales = entries.filter(entry => inBranch(entry) && entry.kind === "sale" && new Date(entry.createdAt) >= today).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    for (const sale of todaySales.slice(0, 8)) {
      items.push({ id: "sale:" + sale.id, category: "sales", title: "Sale recorded", detail: sale.description + " · " + money(sale.amountMinor, sale.currency), date: sale.createdAt });
    }

    const recent = entries.filter(entry => inBranch(entry) && (entry.kind === "sale" || entry.kind === "expense") && new Date(entry.createdAt) >= new Date(now.getTime() - 30 * 86400000));
    for (const currency of [...new Set(recent.map(entry => entry.currency))]) {
      const values = recent.filter(entry => entry.currency === currency).map(entry => entry.amountMinor);
      if (values.length < 5) continue;
      const typical = median(values);
      if (typical <= 0) continue;
      for (const entry of recent.filter(row => row.currency === currency && row.amountMinor >= typical * 3).slice(0, 5)) {
        items.push({ id: "unusual:" + entry.id, category: "unusual", title: "Transaction worth reviewing", detail: entry.kind + " of " + money(entry.amountMinor, currency) + " is at least three times the recent median for this currency.", date: entry.createdAt });
      }
    }

    return items.filter(item => preferences[item.category] && canAccessCategory(item.category)).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  }, [entries, products, customers, suppliers, orders, invoices, batches, branches, activeBranchId, primaryBranch, preferences, businessId, role]);

  const daily = useMemo(() => {
    const start = startOfDay(new Date());
    const rows = entries.filter(entry => inBranch(entry) && new Date(entry.createdAt) >= start);
    const totals = new Map<string, { sales: number; expenses: number; count: number }>();
    for (const row of rows) {
      const item = totals.get(row.currency) ?? { sales: 0, expenses: 0, count: 0 };
      if (row.kind === "sale") item.sales += row.amountMinor;
      if (row.kind === "expense") item.expenses += row.amountMinor;
      item.count += 1;
      totals.set(row.currency, item);
    }
    return [...totals].map(([currency, values]) => ({ currency, ...values }));
  }, [entries, activeBranchId, primaryBranch]);

  const weekly = useMemo(() => {
    const start = startOfDay(new Date());
    start.setDate(start.getDate() - 6);
    const rows = entries.filter(entry => inBranch(entry) && new Date(entry.createdAt) >= start);
    const totals = new Map<string, { sales: number; expenses: number; count: number }>();
    for (const row of rows) {
      const item = totals.get(row.currency) ?? { sales: 0, expenses: 0, count: 0 };
      if (row.kind === "sale") item.sales += row.amountMinor;
      if (row.kind === "expense") item.expenses += row.amountMinor;
      item.count += 1;
      totals.set(row.currency, item);
    }
    return [...totals].map(([currency, values]) => ({ currency, ...values }));
  }, [entries, activeBranchId, primaryBranch]);

  useEffect(() => {
    if (!dataReady) return;
    const currentIds = new Set(notices.map(item => item.id));
    if (seenNoticeIdsRef.current === null) {
      seenNoticeIdsRef.current = currentIds;
      return;
    }
    if (permission === "granted" && "Notification" in window) {
      for (const item of notices) {
        if (seenNoticeIdsRef.current.has(item.id)) continue;
        try { new Notification("MOSAIC · " + item.title, { body: item.detail }); } catch { /* In-app alerts remain available if the browser blocks a notification. */ }
      }
    }
    seenNoticeIdsRef.current = currentIds;
  }, [notices, permission, dataReady]);

  async function enableBrowserAlerts() {
    if (!("Notification" in window)) return;
    const next = await Notification.requestPermission();
    setPermission(next);
  }

  const preferenceRows = (Object.keys(preferenceLabels) as Category[]).filter(canAccessCategory).map(category => (
    <label className="notification-preference" key={category}>
      <span><strong>{preferenceLabels[category]}</strong><small>Show this category in the business notification centre</small></span>
      <input type="checkbox" checked={preferences[category]} onChange={event => setPreferences(current => ({ ...current, [category]: event.target.checked }))} />
    </label>
  ));

  return <div className="notifications-page">
    <section className="panel">
      <div className="panel-title"><div><span className="eyebrow">BUSINESS ALERTS</span><h2>Notifications and automation</h2></div><BellRing /></div>
      <p className="muted">Alerts are generated from this business's locally available records. They are refreshed while the workspace is open and do not send messages or make payments automatically.</p>
      <div className="notification-toolbar">
        <span className="notification-count">{notices.length} active alerts</span>
        <button className="button button-outline" type="button" onClick={() => void enableBrowserAlerts()} disabled={permission === "granted" || !("Notification" in window)}>
          <Bell size={15} /> {permission === "granted" ? "Browser alerts enabled" : permission === "denied" ? "Browser alerts blocked" : "Enable browser alerts"}
        </button>
      </div>
    </section>

    <section className="panel">
      <div className="panel-title"><div><span className="eyebrow">NOTIFICATION PREFERENCES</span><h2>Choose what appears</h2></div></div>
      <div className="notification-preferences">{preferenceRows}</div>
      <p className="muted">Preferences are saved on this device for this business. They do not yet synchronize between devices.</p>
    </section>

    {canManageBusiness && preferences.summaries && <section className="panel">
      <div className="panel-title"><div><span className="eyebrow">CURRENT BUSINESS POSITION</span><h2>Daily and weekly summaries</h2></div><CalendarClock /></div>
      <div className="summary-periods">
        <div><h3>Today</h3>{daily.length ? daily.map(row => <p key={row.currency}><strong>{row.currency}</strong> · Sales {money(row.sales, row.currency)} · Expenses {money(row.expenses, row.currency)} · {row.count} records</p>) : <p>No business activity recorded today.</p>}</div>
        <div><h3>Last 7 days</h3>{weekly.length ? weekly.map(row => <p key={row.currency}><strong>{row.currency}</strong> · Sales {money(row.sales, row.currency)} · Expenses {money(row.expenses, row.currency)} · {row.count} records</p>) : <p>No business activity recorded in the last seven days.</p>}</div>
      </div>
      <div className="backup-actions">
        <button className="button button-outline" type="button" onClick={() => downloadSummary("mosaic-daily-summary.csv", [["Currency", "Sales", "Expenses", "Records"], ...daily.map(row => [row.currency, row.sales / 100, row.expenses / 100, row.count])])}><Download size={15}/> Export daily summary</button>
        <button className="button button-outline" type="button" onClick={() => downloadSummary("mosaic-weekly-summary.csv", [["Currency", "Sales", "Expenses", "Records"], ...weekly.map(row => [row.currency, row.sales / 100, row.expenses / 100, row.count])])}><Download size={15}/> Export weekly summary</button>
      </div>
      <p className="muted">These summaries are generated when the workspace is opened. Scheduled email delivery and cross-device push delivery require a configured server-side scheduler and messaging provider.</p>
    </section>}

    <section className="panel">
      <div className="panel-title"><div><span className="eyebrow">ACTION REQUIRED</span><h2>Business notifications</h2></div><AlertTriangle /></div>
      {!notices.length ? <div className="chart-empty"><CheckCircle2/><p>No alerts match the current preferences and business records.</p></div> : <div className="notification-list">{notices.map(item => <article className="notification-item" key={item.id}><div className="notification-icon">{item.category === "stock" || item.category === "expiry" ? <Package/> : item.category === "supplierPayments" ? <Truck/> : item.category === "procurement" || item.category === "approvals" ? <ShoppingCart/> : item.category === "unusual" ? <AlertTriangle/> : <Wallet/>}</div><div className="notification-copy"><strong>{item.title}</strong><p>{item.detail}</p>{item.date && <small>{new Date(item.date).toLocaleString()}</small>}{item.action && <button className="button button-outline" type="button" onClick={item.action.run}>{item.action.label}</button>}</div></article>)}</div>}
    </section>
    <p className="muted notification-disclaimer">Customer reminders open a message draft for a staff member to review and send. No message is sent automatically. Unusual-transaction alerts use a simple local median comparison and are review prompts, not fraud detection. Approval actions remain subject to existing role permissions.</p>
  </div>;
}
