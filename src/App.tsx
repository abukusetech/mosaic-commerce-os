import { useEffect, useMemo, useState, useRef, lazy, Suspense, type FormEvent, type ChangeEvent } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { Activity, Boxes, CircleHelp, CreditCard, LayoutDashboard, Plus, ShoppingBag, Wallet, ChartLine, Users, ReceiptText, Search, Trash2, Package, Download, Upload, ShieldCheck, Pencil, RefreshCw, Printer, Truck, ChartNoAxesCombined, Undo2, Database, Bell } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type LocalEntry, type Product, type Customer, type Supplier, type PurchaseOrder, type InventoryMovement, type InventoryWarehouse, type InventoryBalance, type InventoryBatch, type InventorySerial, type InventoryTransfer, type StockCount } from "./lib/db";
import { money, dateLabel } from "./lib/format";
import { queueRemoteDelete, synchronizeBusiness } from "./lib/sync";
import { supabase } from "./lib/supabase";
import AuthGate, { useBusiness } from "./AuthGate";
















const Procurement = lazy(() => import("./Procurement"));
const ProcurementPlus = lazy(() => import("./ProcurementPlus"));
const Reports = lazy(() => import("./Reports"));
const TeamManagement = lazy(() => import("./TeamManagement"));
const SalesDesk = lazy(() => import("./SalesDesk"));
const Inventory = lazy(() => import("./Inventory"));
const CustomerCRM = lazy(() => import("./CustomerCRM"));
const Finance = lazy(() => import("./Finance"));
const Intelligence = lazy(() => import("./Intelligence"));
const BusinessAdministration = lazy(() => import("./BusinessAdministration"));
const RecordManager = lazy(() => import("./RecordManager"));
const SecuritySettings = lazy(() => import("./SecuritySettings"));
const Notifications = lazy(() => import("./Notifications"));
const DiagnosticsPanel = lazy(() => import("./DiagnosticsPanel"));
const pageFallback = <div className="panel page-loading" role="status">Loading workspace section…</div>;

const FULL_NAME = "Merchant Operations, Sales, Analytics & Intelligence Core";
const newId = () => crypto.randomUUID();

function Seo({ title, description }: { title: string; description: string }) {
  useEffect(() => {
    document.title = title;
    let meta = document.querySelector('meta[name="description"]');
    if (!meta) { meta = document.createElement("meta"); meta.setAttribute("name", "description"); document.head.append(meta); }
    meta.setAttribute("content", description);
  }, [title, description]);
  return null;
}

function Brand({ compact = false }: { compact?: boolean }) {
  return <Link className={compact ? "brand brand-compact" : "brand"} to="/">
    <span className="brand-mark" aria-hidden="true">M</span>
    <span className="brand-copy"><strong>MOSAIC</strong>{!compact && <small>{FULL_NAME}</small>}</span>
  </Link>;
}

function Header() {
  return <header className="site-header"><Brand/><nav aria-label="Main navigation"><a href="/#platform">Platform</a><a href="/#principles">Our approach</a><a href="/#questions">Questions</a><Link to="/terms">Terms</Link><Link to="/privacy">Privacy</Link></nav><Link className="button button-primary header-cta" to="/app">Explore MOSAIC</Link></header>;
}

function Footer() {
  return <footer className="footer"><div className="wrap footer-main"><div className="footer-brand"><Brand/><p>A connected view of the work behind every sale.</p></div><div className="footer-links"><div><span>PRODUCT</span><a href="/#platform">Platform</a><Link to="/app">Workspace</Link><a href="/#questions">Questions</a></div><div><span>INFORMATION</span><Link to="/terms">Terms & Conditions</Link><Link to="/privacy">Privacy Policy</Link></div></div></div><div className="wrap footer-bottom"><span>© {new Date().getFullYear()} MOSAIC</span><span>{FULL_NAME}</span></div></footer>;
}

function Landing() {
  return <>
    <Seo title="MOSAIC | Merchant Operations, Sales, Analytics & Intelligence Core" description="MOSAIC brings sales, inventory, customer accounts and business intelligence into one operational platform for independent and growing businesses."/>
    <Header/>
    <main>
      <section className="hero wrap">
        <div className="hero-copy-block">
          <div className="brand-kicker">MOSAIC <span> / </span> {FULL_NAME}</div>
          <h1>Run the business.<br/><em>See the whole picture.</em></h1>
          <p className="hero-copy">MOSAIC brings the moving parts of commerce into one clear operating system. Record sales, manage stock, follow customer accounts and understand cash flow without relying on a complicated setup.</p>
          <div className="hero-actions"><Link className="button button-primary" to="/app">Explore the platform</Link><a className="button button-outline" href="#platform">Discover the system</a></div>
        </div>
        <div className="hero-art" aria-label="MOSAIC platform overview illustration">
          <div className="hero-art-head"><div><span className="art-overline">THE COMMERCE OPERATING SYSTEM</span><strong>One business. One clear view.</strong></div><span className="art-index">01 / 04</span></div>
          <div className="operation-flow">
            <div className="operation-step"><span className="step-number">01</span><ShoppingBag/><strong>Sales</strong><small>Every transaction recorded</small></div><div className="flow-rule"/>
            <div className="operation-step"><span className="step-number">02</span><Boxes/><strong>Inventory</strong><small>Stock movement accounted for</small></div><div className="flow-rule"/>
            <div className="operation-step"><span className="step-number">03</span><Wallet/><strong>Accounts</strong><small>Payments and balances in view</small></div><div className="flow-rule"/>
            <div className="operation-step"><span className="step-number">04</span><ChartLine/><strong>Intelligence</strong><small>Decisions grounded in records</small></div>
          </div>
          <div className="art-footer"><span>OPERATIONS</span><span>RECORDS</span><span>INSIGHT</span></div>
        </div>
      </section>
      <section className="definition-band"><div className="wrap definition-inner"><span className="definition-label">THE NAME, THE PURPOSE</span><p><strong>MOSAIC</strong> stands for <em>Merchant Operations, Sales, Analytics & Intelligence Core.</em> A single platform designed to connect the daily activity of a business with the information needed to run it well.</p></div></section>
      <section className="section wrap" id="platform"><div className="section-intro"><span className="eyebrow">A COMPLETE OPERATING VIEW</span><h2>Built around how<br/>commerce actually works.</h2><p>From the first sale to the end-of-day position, MOSAIC is being developed to keep business activity connected and understandable.</p></div><div className="capability-list">
        <article><span className="cap-number">01</span><div><h3>Sales and transactions</h3><p>Capture sales, payment methods, customer details and outstanding amounts in a consistent ledger.</p></div><span className="cap-category">COMMERCE</span></article>
        <article><span className="cap-number">02</span><div><h3>Inventory and supply</h3><p>Follow stock coming in, moving out and requiring attention, with each movement linked to its source.</p></div><span className="cap-category">OPERATIONS</span></article>
        <article><span className="cap-number">03</span><div><h3>Customer accounts</h3><p>Understand who owes what, what has been paid and how account activity changes over time.</p></div><span className="cap-category">RELATIONSHIPS</span></article>
        <article><span className="cap-number">04</span><div><h3>Analytics and intelligence</h3><p>Turn verified business records into useful views of revenue, expenses, cash flow and operating patterns.</p></div><span className="cap-category">INSIGHT</span></article>
      </div></section>
      <section className="principles" id="principles"><div className="wrap principles-inner"><div><span className="eyebrow">DESIGNED FOR REAL-WORLD CONDITIONS</span><h2>Reliable operations.<br/>Wherever business happens.</h2></div><div className="principles-copy"><p>Commerce does not stop when connectivity becomes unreliable. MOSAIC is being engineered with offline-capable recordkeeping and a synchronization model designed to keep business data consistent across devices.</p><p>The goal is straightforward: make professional business tools useful to merchants operating across different markets, devices and levels of connectivity.</p></div></div></section>
      <section className="section wrap questions" id="questions"><div className="section-intro"><span className="eyebrow">FREQUENTLY ASKED QUESTIONS</span><h2>Clarity before commitment.</h2></div><div className="faq-list">
        <details><summary>What does MOSAIC stand for?</summary><p>MOSAIC means Merchant Operations, Sales, Analytics & Intelligence Core. It is an operating platform for managing and understanding everyday commerce.</p></details>
        <details><summary>Who is MOSAIC designed for?</summary><p>Independent merchants, growing businesses, distributors and commerce operators who need a clearer way to manage sales, stock, customer accounts and business records.</p></details>
        <details><summary>Will MOSAIC work without an internet connection?</summary><p>Offline-capable recordkeeping and manual cloud synchronization are available in the merchant workspace. Automatic background synchronization and real-time collaboration are still under development.</p></details>
        <details><summary>Does MOSAIC automatically read mobile money messages?</summary><p>Not through a standard web browser. Payment integrations and message imports will depend on supported providers, device permissions and explicit user authorization.</p></details>
        <details><summary>Does MOSAIC provide credit or lending decisions?</summary><p>No. The platform is being designed to organize business records and provide transparent operational insights. Any future credit-readiness feature would require consent, explainability and appropriate human oversight.</p></details>
      </div></section>
      <section className="closing"><div className="wrap closing-inner"><div><span className="eyebrow">MOSAIC / MERCHANT OPERATIONS, SALES, ANALYTICS & INTELLIGENCE CORE</span><h2>Bring every part<br/>of business into view.</h2></div><Link className="button button-light" to="/app">Enter the platform</Link></div></section>
    </main><Footer/>
  </>;
}

function Legal({ privacy = false }: { privacy?: boolean }) {
  const title = privacy ? "Privacy Policy" : "Terms & Conditions";
  return <><Seo title={title + " | MOSAIC"} description={privacy ? "How MOSAIC handles account, business and device data." : "Terms governing access to the MOSAIC service."}/><Header/><main className="legal wrap"><Link to="/" className="back-link">Home / {title}</Link><span className="eyebrow">MOSAIC / LEGAL</span><h1>{title}</h1><p className="legal-updated">Development draft. This document requires jurisdiction-specific legal review before public launch.</p>{privacy ? <><h2>1. Information we handle</h2><p>MOSAIC may process account details, business records you enter, device-local records, support messages and technical information needed to operate and secure the service.</p><h2>2. How information is used</h2><p>Information is used to provide the platform, maintain records, synchronize devices when enabled, protect accounts and respond to support requests. We do not claim to sell personal information.</p><h2>3. Local storage and synchronization</h2><p>Some information may be stored on your device to support offline work. When synchronization is enabled, selected records are transmitted to the configured service. Shared devices should be protected with an appropriate device lock.</p><h2>4. Payments and sensitive information</h2><p>Do not enter passwords, PINs, one-time codes or full payment credentials into notes or voice recordings. Payment integrations will be documented separately before activation.</p><h2>5. Retention and deletion</h2><p>Retention periods, export and deletion procedures must be defined for each production service and jurisdiction. Contact the service operator for account-related requests.</p><h2>6. Security</h2><p>We use appropriate technical and organizational safeguards for the services provided. No internet-connected system can guarantee absolute security.</p><h2>7. Changes and contact</h2><p>This policy may be updated as the product develops. A production release must provide a monitored privacy contact and effective date.</p></> : <><h2>1. About the service</h2><p>MOSAIC is a developing commerce operations platform. Features may change as the product is built and tested.</p><h2>2. Account responsibility</h2><p>You are responsible for keeping your sign-in credentials secure, providing accurate account information and controlling access to your devices.</p><h2>3. Your business records</h2><p>You remain responsible for the accuracy and lawful use of information entered into the service. Keep independent backups of important business and tax records.</p><h2>4. Availability and offline use</h2><p>Offline functionality depends on the device and features available in the installed version. Synchronization may be delayed by connectivity, device or service interruptions.</p><h2>5. Financial information</h2><p>MOSAIC is not a bank, payment institution, accountant, lender or legal adviser. Any financial summaries are informational and should be checked against source records.</p><h2>6. Acceptable use</h2><p>Do not misuse the service, attempt unauthorized access, upload unlawful content or interfere with its operation.</p><h2>7. Changes, suspension and contact</h2><p>Terms for a production service must identify the operating legal entity, governing law, dispute process and a monitored contact address before launch.</p></>}</main><Footer/></>;
}

function SalesChart({ entries, currency }: { entries: LocalEntry[]; currency: string }) {
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly" | "yearly">("weekly");
  const points = useMemo(() => {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const buckets: { start: Date; end: Date; label: string }[] = [];
    if (period === "daily") {
      buckets.push({ start: startOfDay, end: (() => { const next = new Date(startOfDay); next.setDate(next.getDate() + 1); return next; })(), label: "Today" });
    } else if (period === "weekly") {
      for (let offset = 6; offset >= 0; offset--) {
        const start = new Date(startOfDay); start.setDate(start.getDate() - offset);
        buckets.push({ start, end: (() => { const next = new Date(start); next.setDate(next.getDate() + 1); return next; })(), label: new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(start) });
      }
    } else if (period === "monthly") {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      for (let day = 0; day <= now.getDate() - 1; day++) {
        const start = new Date(first); start.setDate(day + 1);
        const end = new Date(start); end.setDate(end.getDate() + 1); buckets.push({ start, end, label: String(day + 1) });
      }
    } else {
      for (let month = 0; month < 12; month++) {
        const start = new Date(now.getFullYear(), month, 1);
        const end = new Date(now.getFullYear(), month + 1, 1);
        buckets.push({ start, end, label: new Intl.DateTimeFormat(undefined, { month: "short" }).format(start) });
      }
    }
    return buckets.map(bucket => ({
      ...bucket,
      amount: entries.filter(entry => entry.kind === "sale" && entry.currency === currency && new Date(entry.createdAt) >= bucket.start && new Date(entry.createdAt) < bucket.end).reduce((sum, entry) => sum + entry.amountMinor, 0)
    }));
  }, [period, entries, currency]);
  const total = points.reduce((sum, point) => sum + point.amount, 0);
  const average = points.length ? Math.round(total / points.length) : 0;
  const max = Math.max(1, ...points.map(point => point.amount));
  const coordinates = points.map((point, index) => {
    const x = points.length === 1 ? 380 : 42 + index * (676 / (points.length - 1));
    const y = 190 - (point.amount / max) * 145;
    return { x, y, ...point };
  });
  const polyline = coordinates.map(point => point.x + "," + point.y).join(" ");
  const transactionCount = entries.filter(entry => entry.kind === "sale" && entry.currency === currency && coordinates.some(point => new Date(entry.createdAt) >= point.start && new Date(entry.createdAt) < point.end)).length;
  const periodLabel = { daily: "Today", weekly: "Last 7 days", monthly: "This month", yearly: "This year" }[period];
  return <section className="panel sales-chart-panel">
    <div className="panel-title"><div><span className="eyebrow">PERFORMANCE</span><h2>Sales overview</h2></div><label className="performance-filter"><span>Period</span><select value={period} onChange={event => setPeriod(event.target.value as typeof period)}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></label></div>
    <div className="performance-summary"><div><small>{periodLabel} sales</small><strong>{money(total, currency)}</strong></div><div><small>Average per period</small><strong>{money(average, currency)}</strong></div><div><small>Transactions</small><strong>{transactionCount}</strong></div></div>
    {total > 0 ? <div className="performance-chart-wrap"><svg className="performance-chart" viewBox="0 0 760 235" role="img" aria-label={periodLabel + " sales trend in " + currency}>
      {[45, 92, 139, 190].map(y => <line key={y} x1="42" x2="718" y1={y} y2={y} className="performance-gridline" />)}
      <polyline points={polyline} className="performance-line" />
      {coordinates.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r="4" className="performance-point"><title>{point.label}: {money(point.amount, currency)}</title></circle>)}
    </svg><div className="performance-labels">{coordinates.map((point,index)=><span key={index}>{point.label}</span>)}</div></div> : <div className="chart-empty"><ChartLine/><p>No sales recorded for {periodLabel.toLowerCase()}.</p></div>}
  </section>;
}

type Section = "overview" | "status" | "sales" | "salesdesk" | "returns" | "inventory" | "procurement" | "reports" | "notifications" | "intelligence" | "team" | "customers" | "records" | "finance" | "expenses" | "ledger" | "data" | "settings" | "security";

function Workspace() {
  const { businessId, businessName, defaultCurrency, enabledCurrencies, role, canApproveTransactions, branches, createBranch, activeBranchId, setActiveBranchId } = useBusiness();
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState("");
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const syncHistory = useLiveQuery(() => db.syncHistory.where("businessId").equals(businessId).reverse().limit(10).toArray(), [businessId], []) ?? [];
  useEffect(() => { const update = () => setIsOnline(navigator.onLine); window.addEventListener("online", update); window.addEventListener("offline", update); return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); }; }, []);
  const [addingBranch, setAddingBranch] = useState(false);
  const [newBranchName, setNewBranchName] = useState("");
  const [newBranchCode, setNewBranchCode] = useState("");
  const [saleCurrency, setSaleCurrency] = useState(defaultCurrency);
  const [expenseCurrency, setExpenseCurrency] = useState(defaultCurrency);
  const [productCurrency, setProductCurrency] = useState(defaultCurrency);
  const [paymentCurrency, setPaymentCurrency] = useState(defaultCurrency);
  const [editingEntry, setEditingEntry] = useState<LocalEntry | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editCurrency, setEditCurrency] = useState(defaultCurrency);
  const selectedBranchId = activeBranchId;
  const [dashboardRange, setDashboardRange] = useState<"today" | "yesterday" | "7d" | "30d" | "month" | "quarter" | "year" | "custom">("7d");
  const [customStart, setCustomStart] = useState(new Date(Date.now() - 6 * 86400000).toISOString().slice(0,10));
  const [customEnd, setCustomEnd] = useState(new Date().toISOString().slice(0,10));
  const [dashboardColumns, setDashboardColumns] = useState<"standard" | "wide">(() => localStorage.getItem("mosaic-dashboard-columns:"+businessId) === "wide" ? "wide" : "standard");
  const [visibleWidgets, setVisibleWidgets] = useState<Record<string, boolean>>(() => {
    try { const saved = localStorage.getItem("mosaic-dashboard-widgets:"+businessId); return saved ? { ...{ products:true, payments:true, stock:true, activity:true }, ...JSON.parse(saved) } : { products:true, payments:true, stock:true, activity:true }; }
    catch { return { products:true, payments:true, stock:true, activity:true }; }
  });
  const [section, setSection] = useState<Section>("overview");
  const [query, setQuery] = useState("");
  const [saleAmount, setSaleAmount] = useState("");
  const [saleProduct, setSaleProduct] = useState("");
  const [saleBarcode, setSaleBarcode] = useState("");
  const [saleCustomer, setSaleCustomer] = useState("");
  const [saleQuantity, setSaleQuantity] = useState("1");
  const [salePayment, setSalePayment] = useState("Cash");
  const [saleStatus, setSaleStatus] = useState<"paid" | "credit">("paid");
  const [saleDiscount, setSaleDiscount] = useState("0");
  const [saleTaxRate, setSaleTaxRate] = useState("0");
  const [salePromotion, setSalePromotion] = useState("");
  const [returnSaleId, setReturnSaleId] = useState("");
  const [returnAmount, setReturnAmount] = useState("");
  const [returnQuantity, setReturnQuantity] = useState("");
  const [returnProductId, setReturnProductId] = useState("");
  const [returnReason, setReturnReason] = useState("");
  const [returnMethod, setReturnMethod] = useState("Cash");
  const [expenseName, setExpenseName] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseMethod, setExpenseMethod] = useState("Cash");
  const [productName, setProductName] = useState("");
  const [productSku, setProductSku] = useState("");
  const [productQty, setProductQty] = useState("0");
  const [productReorderLevel, setProductReorderLevel] = useState("5");
  const [adjustmentProduct, setAdjustmentProduct] = useState("");
  const [adjustmentDirection, setAdjustmentDirection] = useState<"add" | "remove">("add");
  const [adjustmentQuantity, setAdjustmentQuantity] = useState("");
  const [adjustmentNote, setAdjustmentNote] = useState("");
  const [productUnit, setProductUnit] = useState("units");
  const [productCost, setProductCost] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [paymentCustomer, setPaymentCustomer] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [error, setError] = useState("");
  const importRef = useRef<HTMLInputElement>(null);
  useEffect(() => { setSaleCurrency(defaultCurrency); setExpenseCurrency(defaultCurrency); setProductCurrency(defaultCurrency); setPaymentCurrency(defaultCurrency); }, [defaultCurrency]);

  const entries = useLiveQuery(() => db.entries.where("businessId").equals(businessId).toArray().then(rows => rows.sort((a,b) => b.createdAt.localeCompare(a.createdAt))), [businessId], []);
  const products = useLiveQuery(() => db.products.where("businessId").equals(businessId).sortBy("name"), [businessId], []);
  const customers = useLiveQuery(() => db.customers.where("businessId").equals(businessId).sortBy("name"), [businessId], []);
  const supplierRows = useLiveQuery(() => db.suppliers.where("businessId").equals(businessId).sortBy("name"), [businessId], []);
  const purchaseOrderRows = useLiveQuery(() => db.purchaseOrders.where("businessId").equals(businessId).toArray().then(rows => rows.sort((a,b) => b.createdAt.localeCompare(a.createdAt))), [businessId], []);
  const movementRows = useLiveQuery(() => db.inventoryMovements.where("businessId").equals(businessId).toArray().then(rows => rows.sort((a,b) => b.occurredAt.localeCompare(a.occurredAt))), [businessId], []);
  const primaryBranchId = branches.find(branch=>branch.is_primary)?.id ?? branches[0]?.id ?? "";
  const branchScope = selectedBranchId === "all" ? "" : selectedBranchId;
  const inBranch = <T extends {branchId?:string}>(rows:T[]) => branchScope ? rows.filter(row=>(row.branchId ?? primaryBranchId)===branchScope) : rows;
  const records = inBranch(entries ?? []);
  const stock = inBranch(products ?? []);
  const activeCustomerIds = new Set(records.map(entry => entry.customerId).filter((id): id is string => !!id));
  const people = (customers ?? []).filter(person => !branchScope || (person.branchId ?? primaryBranchId) === branchScope || activeCustomerIds.has(person.id));
  const movementRecords = inBranch(movementRows ?? []);
  useEffect(() => {
    if (!primaryBranchId) return;
    void db.transaction("rw", [db.entries,db.products,db.customers,db.suppliers,db.purchaseOrders,db.inventoryMovements], async () => {
      await db.entries.filter(row=>row.businessId===businessId&&!row.branchId).modify({branchId:primaryBranchId,syncStatus:"local"});
      await db.products.filter(row=>!row.branchId).modify({branchId:primaryBranchId,syncStatus:"local"});
      await db.customers.filter(row=>!row.branchId).modify({branchId:primaryBranchId,syncStatus:"local"});
      await db.suppliers.filter(row=>!row.branchId).modify({branchId:primaryBranchId,syncStatus:"local"});
      await db.purchaseOrders.filter(row=>!row.branchId).modify({branchId:primaryBranchId,syncStatus:"local"});
      await db.inventoryMovements.filter(row=>!row.branchId).modify({branchId:primaryBranchId,syncStatus:"local"});
    });
  }, [primaryBranchId]);

  const lowStock = stock.filter(product => product.quantity <= (product.reorderLevel ?? 5));
  const selectedProduct = stock.find(product => product.id === saleProduct);
  const saleSubtotalMinor = Math.round(Math.max(0, Number(saleAmount) || 0) * 100);
  const saleDiscountMinor = Math.round(Math.max(0, Number(saleDiscount) || 0) * 100);
  const saleTaxBasisPoints = Math.round(Math.max(0, Number(saleTaxRate) || 0) * 100);
  const saleTaxMinor = Math.round(Math.max(0, saleSubtotalMinor - saleDiscountMinor) * saleTaxBasisPoints / 10000);
  const saleTotalMinor = Math.max(0, saleSubtotalMinor - saleDiscountMinor) + saleTaxMinor;
  const returnableSales = records.filter(entry => entry.kind === "sale").sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  const selectedReturnSale = returnableSales.find(entry => entry.id === returnSaleId);
  const linkedReturns = selectedReturnSale ? records.filter(entry => entry.kind === "refund" && entry.relatedEntryId === selectedReturnSale.id) : [];
  const remainingReturnAmount = selectedReturnSale ? Math.max(0, selectedReturnSale.amountMinor - linkedReturns.reduce((sum, entry) => sum + entry.amountMinor, 0)) : 0;
  const selectedReturnLine = selectedReturnSale?.saleLines?.find(line=>line.productId===returnProductId);
  const returnLineQuantity = selectedReturnSale?.productId ? selectedReturnSale.quantity ?? 0 : selectedReturnLine?.quantity ?? 0;
  const returnLineProductId = selectedReturnSale?.productId ?? selectedReturnLine?.productId;
  const remainingReturnQuantity = returnLineProductId ? Math.max(0, returnLineQuantity - linkedReturns.filter(entry=>entry.productId===returnLineProductId).reduce((sum,entry)=>sum+(entry.quantity??0),0)) : 0;
  useEffect(() => { localStorage.setItem("mosaic-dashboard-columns:"+businessId, dashboardColumns); }, [dashboardColumns]);
  useEffect(() => { localStorage.setItem("mosaic-dashboard-widgets:"+businessId, JSON.stringify(visibleWidgets)); }, [visibleWidgets]);
  const dashboardBounds = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let start = new Date(today), end = new Date(today); end.setDate(end.getDate() + 1);
    if (dashboardRange === "yesterday") { start.setDate(start.getDate()-1); end = new Date(today); }
    if (dashboardRange === "7d") start.setDate(start.getDate()-6);
    if (dashboardRange === "30d") start.setDate(start.getDate()-29);
    if (dashboardRange === "month") start = new Date(now.getFullYear(),now.getMonth(),1);
    if (dashboardRange === "quarter") start = new Date(now.getFullYear(),Math.floor(now.getMonth()/3)*3,1);
    if (dashboardRange === "year") start = new Date(now.getFullYear(),0,1);
    if (dashboardRange === "custom") {
      const parsedStart = new Date(customStart + "T00:00:00");
      const parsedEnd = new Date(customEnd + "T00:00:00");
      if (Number.isFinite(parsedStart.getTime())) start = parsedStart;
      if (Number.isFinite(parsedEnd.getTime())) { end = new Date(parsedEnd); end.setDate(end.getDate()+1); }
      if (end.getTime() <= start.getTime()) { end = new Date(start); end.setDate(end.getDate()+1); }
    }
    return { start, end };
  }, [dashboardRange,customStart,customEnd]);
  const dashboardRecords = useMemo(() => records.filter(entry => { const time = new Date(entry.createdAt).getTime(); return time >= dashboardBounds.start.getTime() && time < dashboardBounds.end.getTime(); }), [records,dashboardBounds]);
  const dashboardSales = dashboardRecords.filter(entry => entry.kind === "sale");
  const dashboardRefunds = dashboardRecords.filter(entry => entry.kind === "refund");
  const dashboardSupplierPayments = dashboardRecords.filter(entry => entry.kind === "supplier_payment");
  const dashboardExpenses = dashboardRecords.filter(entry => entry.kind === "expense");
  const previousDashboardRecords = useMemo(() => {
    const duration = dashboardBounds.end.getTime()-dashboardBounds.start.getTime();
    const start = new Date(dashboardBounds.start.getTime()-duration);
    return records.filter(entry => { const time = new Date(entry.createdAt).getTime(); return time >= start.getTime() && time < dashboardBounds.start.getTime(); });
  }, [records,dashboardBounds]);
  const comparisonFor = (kind: "sale" | "expense") => {
    const current = dashboardRecords.filter(entry => entry.kind === kind);
    const previous = previousDashboardRecords.filter(entry => entry.kind === kind);
    const currencies = [...new Set([...current, ...previous].map(entry => entry.currency))].sort();
    if (!currencies.length) return "No activity to compare";
    return currencies.map(code => {
      const currentTotal = current.filter(entry => entry.currency === code).reduce((total, entry) => total + entry.amountMinor, 0);
      const previousTotal = previous.filter(entry => entry.currency === code).reduce((total, entry) => total + entry.amountMinor, 0);
      if (previousTotal === 0) return code + (currentTotal === 0 ? ": no change" : ": new activity");
      const change = ((currentTotal - previousTotal) / previousTotal) * 100;
      return code + ": " + (change > 0 ? "+" : "") + change.toFixed(1) + "%";
    }).join(" · ") + " vs previous period";
  };
  const dashboardPeriodLabel = ({today:"Today",yesterday:"Yesterday","7d":"Last 7 days","30d":"Last 30 days",month:"This month",quarter:"This quarter",year:"This year",custom:"Custom range"} as const)[dashboardRange];


  useEffect(() => {
    if (selectedProduct) { setSaleAmount((selectedProduct.priceMinor * Math.max(1, Number(saleQuantity) || 1) / 100).toFixed(2)); if (enabledCurrencies.includes(selectedProduct.currency)) setSaleCurrency(selectedProduct.currency); }
  }, [selectedProduct, saleQuantity, enabledCurrencies]);

  async function printReceipt(entry: LocalEntry) {
    const customer=people.find(person=>person.id===entry.customerId);
    const {data:receiptProfile}=supabase?await supabase.from("businesses").select("address,contact_phone,contact_email,tax_identifier,logo_url,receipt_footer,receipt_prefix,locale,timezone,date_format,number_format").eq("id",businessId).maybeSingle():{data:null};
    const escape=(value:string)=>value.replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]||ch));
    const receiptRef=receiptProfile?.receipt_prefix?receiptProfile.receipt_prefix+(entry.receiptReference||entry.id.slice(0,8).toUpperCase()):entry.receiptReference||entry.id.slice(0,8).toUpperCase();
    const dateParts=new Intl.DateTimeFormat(receiptProfile?.locale||"en-KE",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:receiptProfile?.timezone||"Africa/Nairobi"}).formatToParts(new Date(entry.createdAt)).reduce((parts,part)=>({...parts,[part.type]:part.value}),{} as Record<string,string>);
    const dateOrder=receiptProfile?.date_format==="MM/dd/yyyy"?[dateParts.month,dateParts.day,dateParts.year]:receiptProfile?.date_format==="yyyy-MM-dd"?[dateParts.year,dateParts.month,dateParts.day]:[dateParts.day,dateParts.month,dateParts.year];
    const dateText=dateOrder.join(receiptProfile?.date_format==="yyyy-MM-dd"?"-":"/")+" "+dateParts.hour+":"+dateParts.minute;
    const receiptMoney=(amount:number,code:string)=>new Intl.NumberFormat(receiptProfile?.number_format||"en-KE",{style:"currency",currency:code,maximumFractionDigits:2}).format(amount/100);
    const receiptLines=(entry.saleLines??[]).map(line=>`<div class="line"><span>${escape(line.productName)} · ${line.quantity} × ${escape(receiptMoney(line.unitPriceMinor,entry.currency))}</span><strong>${escape(receiptMoney(Math.round(line.quantity*line.unitPriceMinor),entry.currency))}</strong></div>`).join("");
    const logo=receiptProfile?.logo_url?`<img class="logo" src="${escape(receiptProfile.logo_url)}" alt="Business logo">`:"";
    const contact=[receiptProfile?.address,receiptProfile?.contact_phone,receiptProfile?.contact_email,receiptProfile?.tax_identifier?"Tax ID "+receiptProfile.tax_identifier:""].filter(Boolean).map(value=>escape(String(value))).join(" · ");
    const footer=receiptProfile?.receipt_footer?escape(receiptProfile.receipt_footer):"Thank you for your business.";
    const popup=window.open("","_blank","width=720,height=800");
    if(!popup){fail("Allow pop-ups to print receipts.");return;}
    popup.document.write(`<!doctype html><html><head><title>Sales receipt</title><style>body{font:14px Arial,sans-serif;color:#241a18;padding:36px;max-width:560px;margin:auto}.brand{font-size:26px;font-weight:800;letter-spacing:5px;color:#401B1B}.logo{display:block;max-width:150px;max-height:70px;object-fit:contain;margin:0 0 12px}.muted{color:#716765;font-size:12px}.rule{border:0;border-top:1px solid #ddd;margin:22px 0}.line{display:flex;justify-content:space-between;gap:20px;margin:12px 0}.total{font-size:20px;font-weight:700}.status{padding:10px;background:#f2f2eb;margin-top:20px}@media print{button{display:none}}</style></head><body>${logo}<div class="brand">MOSAIC</div><p class="muted">${escape(businessName)}${contact?"<br>"+contact:""}</p><hr class="rule"><h2>SALES RECEIPT</h2><div class="line"><span>Receipt reference</span><strong>${escape(receiptRef)}</strong></div><div class="line"><span>Date</span><strong>${escape(dateText)}</strong></div><div class="line"><span>Customer</span><strong>${escape(customer?.name||"Walk-in customer")}</strong></div><div class="line"><span>Payment method</span><strong>${escape(entry.paymentMethod||"Not specified")}</strong></div><hr class="rule">${receiptLines || `<div class="line"><span>${escape(entry.description)}</span><strong>${escape(receiptMoney(entry.subtotalMinor ?? entry.amountMinor,entry.currency))}</strong></div>`}${entry.discountMinor ? "<div class=\"line\"><span>Discount"+(entry.promotionLabel ? " · "+escape(entry.promotionLabel) : "")+"</span><strong>−"+escape(receiptMoney(entry.discountMinor,entry.currency))+"</strong></div>" : ""}${entry.taxMinor ? "<div class=\"line\"><span>Tax"+(entry.taxRateBasisPoints ? " · "+(entry.taxRateBasisPoints/100).toFixed(2)+"%" : "")+"</span><strong>"+escape(receiptMoney(entry.taxMinor,entry.currency))+"</strong></div>" : ""}<hr class="rule"><div class="line total"><span>Total</span><strong>${escape(receiptMoney(entry.amountMinor,entry.currency))}</strong></div><div class="status">${entry.paymentStatus==="credit"?"OUTSTANDING / ON CREDIT":"PAID"}</div><p class="muted" style="text-align:center;margin-top:35px">${footer}</p><button onclick="window.print()">Print receipt</button><script>window.onload=()=>window.print()</script></body></html>`);
    popup.document.close();
  }

  async function runSync() {
    setSyncing(true); setSyncMessage(""); setError("");
    const startedAt = new Date().toISOString();
    let historyId: number | undefined;
    try {
      if (!navigator.onLine) throw new Error("You are offline. Your local records are safe; reconnect before synchronizing.");
      if (!branches.length) throw new Error("Apply the MOSAIC business branches migration before cloud sync. Your local records remain available.");
      historyId = await db.syncHistory.add({ businessId, startedAt, status: "running", uploaded: 0, downloaded: 0, pendingDeletes: 0 });
      const result = await synchronizeBusiness(businessId);
      await db.syncHistory.update(historyId, { completedAt: new Date().toISOString(), status: "success", uploaded: result.uploaded, downloaded: result.downloaded, pendingDeletes: result.pendingDeletes });
      setSyncMessage(`Sync complete. ${result.uploaded} uploaded, ${result.downloaded} available in cloud.`);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Synchronization failed.";
      if (historyId !== undefined) await db.syncHistory.update(historyId, { completedAt: new Date().toISOString(), status: "failed", message });
      setError(message);
    } finally { setSyncing(false); }
  }

  function fail(message: string) { setError(message); }
  function beginEditEntry(entry: LocalEntry) { setEditingEntry(entry); setEditDescription(entry.description); setEditAmount((entry.amountMinor / 100).toFixed(2)); setEditCurrency(entry.currency); }
  async function saveEntryEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editingEntry) return;
    const amount = Number(editAmount);
    if (!editDescription.trim() || !Number.isFinite(amount) || amount < 0) return fail("Enter a description and a valid amount.");
    await db.entries.update(editingEntry.id, { description: editDescription.trim(), amountMinor: Math.round(amount * 100), ...(editingEntry.kind === "sale" ? { subtotalMinor: Math.round(amount * 100), discountMinor: 0, taxRateBasisPoints: 0, taxMinor: 0, promotionLabel: undefined } : {}), currency: editCurrency, syncStatus: "local" });
    setEditingEntry(null); setError("");
  }
  async function deleteEntry(entry: LocalEntry) {
    if (entry.kind === "supplier_payment" || entry.kind === "payment") return fail("Payment records are part of the account settlement audit trail and cannot be deleted.");
    if (entry.kind === "sale" && records.some(row => row.kind === "refund" && row.relatedEntryId === entry.id)) return fail("This sale has recorded returns. Keep the original sale to preserve the audit trail.");
    if (entry.kind === "refund" && entry.productId && entry.quantity) {
      const product = await db.products.get(entry.productId);
      if (product && product.businessId === businessId && product.quantity < entry.quantity) return fail("This return cannot be deleted because the returned stock has already been sold or adjusted.");
    }
    if (!window.confirm("Delete this ledger entry? This action cannot be undone.")) return;
    await db.transaction("rw", db.entries, db.products, db.inventoryMovements, async () => {
      if (entry.kind === "sale" && entry.saleLines?.length) {
        for (const line of entry.saleLines) {
          const product = await db.products.get(line.productId);
          if (product && product.businessId === businessId) {
            const now = new Date().toISOString();
            await db.products.update(product.id, { quantity: product.quantity + line.quantity, updatedAt: now, syncStatus: "local" });
            await db.inventoryMovements.add({ id: newId(), businessId, branchId: (product.branchId ?? primaryBranchId) || undefined, productId: product.id, productName: product.name, type: "return", quantityDelta: line.quantity, note: "Reversal of deleted POS sale " + entry.id.slice(0,8), occurredAt: now, createdAt: now, syncStatus: "local" });
          }
        }
      }
      if ((entry.kind === "sale" || entry.kind === "refund") && entry.productId && entry.quantity) {
        const product = await db.products.get(entry.productId);
        if (product && product.businessId === businessId) {
          const now = new Date().toISOString();
          const delta = entry.kind === "sale" ? entry.quantity : -entry.quantity;
          if (product.quantity + delta < 0) throw new Error("This return cannot be deleted because the returned stock has already been sold or adjusted.");
          await db.products.update(product.id, { quantity: product.quantity + delta, updatedAt: now, syncStatus: "local" });
          await db.inventoryMovements.add({ id: newId(), businessId, branchId: (product.branchId ?? primaryBranchId) || undefined, productId: product.id, productName: product.name, type: entry.kind === "sale" ? "return" : "adjustment", quantityDelta: delta, note: "Reversal of deleted " + entry.kind + " " + entry.id.slice(0, 8), occurredAt: now, createdAt: now, syncStatus: "local" });
        }
      }
      await db.entries.delete(entry.id);
    });
    await queueRemoteDelete("commerce_entries", entry.id, businessId);
  }
  function resolveSaleBarcode(value: string) {
    const code = value.trim().toLowerCase();
    if (!code) return;
    const match = stock.find(product => product.sku.trim().toLowerCase() === code || (product.barcode ?? "").trim().toLowerCase() === code);
    if (!match) return fail("No product matches barcode or SKU " + value.trim() + ".");
    setSaleProduct(match.id);
    setSaleCurrency(match.currency);
    setSaleAmount((match.priceMinor * Math.max(1, Number(saleQuantity) || 1) / 100).toFixed(2));
    setSaleBarcode("");
    setError("");
  }

  async function recordSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const amountMinor = saleTotalMinor; const quantity = Number(saleQuantity);
    if (!Number.isFinite(Number(saleAmount)) || saleSubtotalMinor <= 0 || !Number.isFinite(quantity) || quantity <= 0) return fail("Enter a valid sale amount and quantity.");
    if (saleDiscountMinor > saleSubtotalMinor) return fail("The discount cannot exceed the sale subtotal.");
    if (!Number.isFinite(Number(saleTaxRate)) || Number(saleTaxRate) > 100) return fail("Enter a tax rate between 0 and 100 percent.");
    if (!Number.isFinite(Number(saleDiscount)) || Number(saleDiscount) < 0) return fail("Enter a valid discount amount.");
    if (saleStatus === "credit" && !saleCustomer) return fail("Choose the customer who is receiving this credit sale.");
    const customer = people.find(person => person.id === saleCustomer);
    try {
      await db.transaction("rw", [db.entries, db.products, db.inventoryMovements, db.cashShifts, db.inventoryBatches, db.inventorySerials, db.inventoryBalances], async () => {
        const now = new Date().toISOString();
        const currentProduct = selectedProduct ? await db.products.get(selectedProduct.id) : undefined;
        if (selectedProduct && (!currentProduct || currentProduct.businessId !== businessId)) throw new Error("The selected product is no longer available in this business.");
        if (currentProduct && currentProduct.quantity < quantity) throw new Error("There is not enough stock for this sale. Available: " + currentProduct.quantity + " " + currentProduct.unit + ".");
        if (currentProduct && selectedBranchId !== "all" && (currentProduct.branchId ?? primaryBranchId) !== selectedBranchId) throw new Error("The selected product belongs to another branch. Change the branch or select a product from this branch.");
        const saleBranchId = currentProduct?.branchId ?? (selectedBranchId === "all" ? customer?.branchId ?? primaryBranchId : selectedBranchId);
        const saleId = newId();
        const receiptReference = "MOS-" + now.slice(0,10).replace(/-/g,"") + "-" + saleId.slice(0,6).toUpperCase();
        const openShift = await db.cashShifts.where("businessId").equals(businessId).filter(shift => shift.status === "open" && (shift.branchId ?? primaryBranchId) === (saleBranchId ?? primaryBranchId)).first();
        if (salePayment === "Cash" && saleStatus !== "credit" && !openShift) throw new Error("Open the cash register before recording a cash sale.");
        if (salePayment === "Cash" && saleStatus !== "credit" && openShift?.currency !== saleCurrency) throw new Error("Sale currency must match the open register currency (" + (openShift?.currency ?? "") + ").");
        let soldSerialIds:string[]|undefined;
        if(currentProduct?.trackingMode==="serial"){
          if(!Number.isInteger(quantity))throw new Error("Serial-tracked products must be sold in whole units.");
          const available=await db.inventorySerials.where("businessId").equals(businessId).filter(serial=>serial.productId===currentProduct.id&&serial.status==="available").toArray();
          if(available.length<quantity)throw new Error("There are not enough available serial numbers for this sale.");
          soldSerialIds=available.slice(0,quantity).map(serial=>serial.id);
        }
        await db.entries.add({ id: saleId, businessId, branchId: saleBranchId || undefined, shiftId: openShift?.id, kind: "sale", description: currentProduct ? currentProduct.name + " sale" : "Sale", category: currentProduct?.category || "Sales revenue", amountMinor, subtotalMinor: saleSubtotalMinor, discountMinor: saleDiscountMinor, taxRateBasisPoints: saleTaxBasisPoints, taxMinor: saleTaxMinor, promotionLabel: salePromotion.trim() || undefined, receiptReference, currency: saleCurrency, createdAt: now, syncStatus: "local", customerId: customer?.id, productId: currentProduct?.id, quantity, paymentMethod: salePayment, paymentStatus: saleStatus, serialIds:soldSerialIds });
        if (currentProduct) {
          if(currentProduct.trackingMode==="batch"){
            let remaining=quantity;
            const lots=await db.inventoryBatches.where("businessId").equals(businessId).filter(batch=>batch.productId===currentProduct.id&&batch.quantity>0&&(!batch.expiryDate||batch.expiryDate>=now.slice(0,10))).toArray();
            lots.sort((a,b)=>(a.expiryDate??"9999-12-31").localeCompare(b.expiryDate??"9999-12-31")||a.receivedAt.localeCompare(b.receivedAt));
            if(lots.reduce((sum,batch)=>sum+batch.quantity,0)<quantity)throw new Error("Tracked batch quantities are insufficient for this sale. Receive or reconcile batches first.");
            for(const batch of lots){if(remaining<=0)break;const used=Math.min(batch.quantity,remaining);await db.inventoryBatches.update(batch.id,{quantity:batch.quantity-used,syncStatus:"local"});remaining-=used;}
          }
          if(soldSerialIds?.length){for(const serialId of soldSerialIds)await db.inventorySerials.update(serialId,{status:"sold",syncStatus:"local"});}
          let toAllocate=quantity;
          const balances=await db.inventoryBalances.where("businessId").equals(businessId).filter(balance=>balance.productId===currentProduct.id&&balance.quantity>0).toArray();
          for(const balance of balances){if(toAllocate<=0)break;const used=Math.min(balance.quantity,toAllocate);await db.inventoryBalances.update(balance.id,{quantity:balance.quantity-used,updatedAt:now,syncStatus:"local"});toAllocate-=used;}
          await db.products.update(currentProduct.id, { quantity: currentProduct.quantity - quantity, updatedAt: now, syncStatus: "local" });
          await db.inventoryMovements.add({ id: newId(), businessId, branchId: currentProduct.branchId ?? primaryBranchId, productId: currentProduct.id, productName: currentProduct.name, type: "sale", quantityDelta: -quantity, note: "Sale recorded", occurredAt: now, createdAt: now, syncStatus: "local" });
        }
      });
    } catch (reason) {
      return fail(reason instanceof Error ? reason.message : "The sale could not be recorded.");
    }
    setSaleAmount(""); setSaleProduct(""); setSaleCustomer(""); setSaleQuantity("1"); setSaleStatus("paid"); setSaleDiscount("0"); setSaleTaxRate("0"); setSalePromotion("");
    setSection("overview");
  }
  async function recordReturn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const sale = selectedReturnSale;
    const amount = Number(returnAmount);
    const amountMinor = Math.round(amount * 100);
    const productId = sale?.productId ?? returnProductId;
    const quantity = productId ? Number(returnQuantity) : undefined;
    if (!sale) return fail("Choose the original sale being returned.");
    if (sale.saleLines?.length && !productId) return fail("Choose the specific item being returned.");
    if (!returnReason.trim()) return fail("Enter the reason for this return.");
    if (!Number.isFinite(amount) || amount <= 0 || amountMinor > remainingReturnAmount) return fail("Enter a refund amount within the remaining refundable value of " + money(remainingReturnAmount, sale.currency) + ".");
    if (productId && (!Number.isFinite(quantity) || !quantity || quantity <= 0 || quantity > remainingReturnQuantity)) return fail("Enter a return quantity within the remaining sold quantity.");
    const now = new Date().toISOString();
    const refundBranchId = sale.branchId ?? primaryBranchId;
    const refundShift = sale.paymentStatus === "credit" || returnMethod !== "Cash" ? undefined : await db.cashShifts.where("businessId").equals(businessId).filter(shift => shift.status === "open" && (shift.branchId ?? primaryBranchId) === refundBranchId).first();
    if (sale.paymentStatus !== "credit" && returnMethod === "Cash" && !refundShift) return fail("Open the cash register before recording a cash refund.");
    if (sale.paymentStatus !== "credit" && returnMethod === "Cash" && refundShift?.currency !== sale.currency) return fail("Refund currency must match the open register currency (" + (refundShift?.currency ?? "") + ").");
    await db.transaction("rw", [db.entries, db.products, db.inventorySerials, db.inventoryMovements, db.cashShifts, db.inventoryBatches, db.inventoryBalances, db.inventoryWarehouses], async () => {
      await db.entries.add({
        id: newId(), businessId, branchId: (refundBranchId) || undefined, shiftId: refundShift?.id, kind: "refund",
        description: "Return: " + sale.description + " · " + returnReason.trim(),
        amountMinor, currency: sale.currency, createdAt: now, syncStatus: "local",
        customerId: sale.customerId, productId, relatedEntryId: sale.id,
        quantity, paymentMethod: sale.paymentStatus === "credit" ? "Account credit" : returnMethod,
        paymentStatus: sale.paymentStatus
      });
      if (productId && quantity) {
        const product = await db.products.get(productId);
        if (product && product.businessId === businessId) {
          await db.products.update(product.id, { quantity: product.quantity + quantity, updatedAt: now, syncStatus: "local" });
          const soldSerialIds=sale.serialIds??sale.saleLines?.find(line=>line.productId===product.id)?.serialIds??[];
          for(const serialId of soldSerialIds.slice(0,Math.floor(quantity)))await db.inventorySerials.update(serialId,{status:"returned",syncStatus:"local"});
          const defaultWarehouse=(await db.inventoryWarehouses.where("businessId").equals(businessId).toArray()).find(w=>w.isDefault&&(!w.branchId||w.branchId===product.branchId));
          if(defaultWarehouse){const balance=(await db.inventoryBalances.where("businessId").equals(businessId).toArray()).find(b=>b.productId===product.id&&b.warehouseId===defaultWarehouse.id);if(balance)await db.inventoryBalances.update(balance.id,{quantity:balance.quantity+quantity,updatedAt:now,syncStatus:"local"});else await db.inventoryBalances.add({id:newId(),businessId,productId:product.id,warehouseId:defaultWarehouse.id,quantity,updatedAt:now,branchId:product.branchId,syncStatus:"local"});}
          if(product.trackingMode==="batch")await db.inventoryBatches.add({id:newId(),businessId,productId:product.id,batchNumber:"RETURN-"+sale.id.slice(0,8).toUpperCase()+"-"+Date.now().toString(36).toUpperCase(),quantity,receivedAt:now,unitCostMinor:product.costMinor,warehouseId:defaultWarehouse?.id,branchId:product.branchId,syncStatus:"local"});
          await db.inventoryMovements.add({
            id: newId(), businessId, branchId: (sale.branchId ?? primaryBranchId) || undefined, productId: product.id,
            productName: product.name, type: "return", quantityDelta: quantity,
            note: "Customer return against sale " + sale.id.slice(0, 8) + ": " + returnReason.trim(),
            occurredAt: now, createdAt: now, warehouseId:defaultWarehouse?.id, syncStatus: "local"
          });
        }
      }
    });
    setReturnSaleId(""); setReturnProductId(""); setReturnAmount(""); setReturnQuantity(""); setReturnReason(""); setSection("ledger");
  }

  async function recordExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); const amount = Number(expenseAmount);
    if (!expenseName.trim() || !Number.isFinite(amount) || amount <= 0) return fail("Enter an expense description and a valid amount.");
    const expenseBranchId = (selectedBranchId === "all" ? primaryBranchId : selectedBranchId) || undefined;
    const openShift = expenseMethod === "Cash" ? await db.cashShifts.where("businessId").equals(businessId).filter(shift => shift.status === "open" && (shift.branchId ?? primaryBranchId) === (expenseBranchId ?? primaryBranchId)).first() : undefined;
    if (expenseMethod === "Cash" && !openShift) return fail("Open the cash register before recording a cash expense.");
    if (expenseMethod === "Cash" && openShift && openShift.currency !== expenseCurrency) return fail("Expense currency must match the open register currency (" + openShift.currency + ").");
    await db.entries.add({ id: newId(), businessId, branchId: expenseBranchId, shiftId: openShift?.id, kind: "expense", description: expenseName.trim(), amountMinor: Math.round(amount * 100), currency: expenseCurrency, createdAt: new Date().toISOString(), syncStatus: "local", paymentMethod: expenseMethod });
    setExpenseName(""); setExpenseAmount(""); setSection("overview");
  }
  async function addProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); const qty = Number(productQty); const reorder = Number(productReorderLevel); const cost = Number(productCost || 0); const price = Number(productPrice);
    if (!productName.trim() || !Number.isFinite(qty) || qty < 0 || !Number.isFinite(reorder) || reorder < 0 || !Number.isFinite(price) || price < 0 || !Number.isFinite(cost) || cost < 0) return fail("Enter a product name, valid stock quantity, cost and selling price.");
    const now = new Date().toISOString();
    const product: Product = { id: newId(), businessId, branchId: (selectedBranchId === "all" ? primaryBranchId : selectedBranchId) || undefined, name: productName.trim(), sku: productSku.trim(), quantity: qty, reorderLevel: reorder, unit: productUnit.trim() || "units", costMinor: Math.round(cost * 100), priceMinor: Math.round(price * 100), currency: productCurrency, createdAt: now, updatedAt: now, syncStatus: "local" };
    await db.transaction("rw", db.products, db.inventoryMovements, async () => {
      await db.products.add(product);
      if (qty > 0) await db.inventoryMovements.add({ id: newId(), businessId, branchId: product.branchId, productId: product.id, productName: product.name, type: "opening", quantityDelta: qty, note: "Opening stock", occurredAt: now, createdAt: now, syncStatus: "local" });
    });
    setProductName(""); setProductSku(""); setProductQty("0"); setProductReorderLevel("5"); setProductCost(""); setProductPrice("");
  }
  async function recordStockAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const product = stock.find(item => item.id === adjustmentProduct);
    const quantity = Number(adjustmentQuantity);
    if (!product || !Number.isFinite(quantity) || quantity <= 0 || !adjustmentNote.trim()) return fail("Choose a product, enter a quantity and explain the adjustment.");
    const delta = adjustmentDirection === "add" ? quantity : -quantity;
    if (product.quantity + delta < 0) return fail("This adjustment would make stock negative.");
    const now = new Date().toISOString();
    await db.transaction("rw", db.products, db.inventoryMovements, async () => {
      await db.products.update(product.id, { quantity: product.quantity + delta, updatedAt: now, syncStatus: "local" });
      await db.inventoryMovements.add({ id: newId(), businessId, branchId: (product.branchId ?? primaryBranchId) || undefined, productId: product.id, productName: product.name, type: "adjustment", quantityDelta: delta, note: adjustmentNote.trim(), occurredAt: now, createdAt: now, syncStatus: "local" });
    });
    setAdjustmentQuantity(""); setAdjustmentNote(""); setError("");
  }

  void addProduct;
  void recordStockAdjustment;
  void removeProduct;
  void movementRecords;
  void setAdjustmentProduct;
  void setAdjustmentDirection;
  void setProductUnit;

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); const amount = Number(paymentAmount);
    if (!paymentCustomer || !Number.isFinite(amount) || amount <= 0) return fail("Choose a customer and enter a valid payment amount.");
    const person = people.find(customer => customer.id === paymentCustomer);
    const amountMinor = Math.round(amount * 100);
    const outstanding = customerBalances(records, paymentCustomer).get(paymentCurrency) ?? 0;
    if (outstanding <= 0) return fail("This customer has no outstanding balance in " + paymentCurrency + ".");
    if (amountMinor > outstanding) return fail("The payment exceeds the outstanding " + paymentCurrency + " balance of " + money(outstanding, paymentCurrency) + ".");
    let remaining = amountMinor;
    const allocations = new Map<string, number>();
    for (const item of customerCreditSales(records, paymentCustomer).filter(row => row.sale.currency === paymentCurrency)) {
      if (remaining <= 0) break;
      const applied = Math.min(remaining, item.remainingMinor);
      const branchKey = item.sale.branchId ?? primaryBranchId;
      allocations.set(branchKey, (allocations.get(branchKey) ?? 0) + applied);
      remaining -= applied;
    }
    if (remaining > 0) return fail("The payment could not be matched to the customer's outstanding credit records.");
    const now = new Date().toISOString();
    let paymentRows;
    try {
      paymentRows = await Promise.all([...allocations].map(async ([branchId, allocatedAmount]) => {
        const openShift = paymentMethod === "Cash" ? await db.cashShifts.where("businessId").equals(businessId).filter(shift => shift.status === "open" && (shift.branchId ?? primaryBranchId) === branchId).first() : undefined;
        if (paymentMethod === "Cash" && !openShift) throw new Error("Open the cash register for branch payments before recording a cash receipt.");
        if (paymentMethod === "Cash" && openShift && openShift.currency !== paymentCurrency) throw new Error("Payment currency must match the open register currency (" + openShift.currency + ").");
        return { id: newId(), businessId, branchId: branchId || undefined, shiftId: openShift?.id, kind: "payment" as const, description: "Payment from " + (person?.name ?? "customer"), amountMinor: allocatedAmount, currency: paymentCurrency, createdAt: now, syncStatus: "local" as const, customerId: paymentCustomer, paymentMethod };
      }));
    } catch (reason) { return fail(reason instanceof Error ? reason.message : "Cash register is not open for this payment."); }
    await db.entries.bulkAdd(paymentRows);
    setPaymentAmount(""); setSection("customers");
  }
  function downloadCustomerStatement(customer: Customer) {
    const customerEntries = (entries ?? []).filter(entry => entry.customerId === customer.id).sort((a,b) => a.createdAt.localeCompare(b.createdAt));
    const balances = new Map<string, number>();
    const rows: (string | number)[][] = [
      ["MOSAIC customer statement", customer.name],
      ["Phone", customer.phone || "Not provided"],
      ["Generated", new Date().toLocaleString()],
      [],
      ["Date", "Reference", "Description", "Currency", "Charges", "Payments received", "Credit adjustments", "Cash refunds", "Running balance"]
    ];
    for (const entry of customerEntries) {
      let charge = 0, payment = 0, creditAdjustment = 0, cashRefund = 0;
      if (entry.kind === "sale") {
        charge = entry.amountMinor;
        if (entry.paymentStatus !== "credit") payment = entry.amountMinor;
      } else if (entry.kind === "payment") payment = entry.amountMinor;
      else if (entry.kind === "refund") {
        if (entry.paymentStatus === "credit") creditAdjustment = entry.amountMinor;
        else cashRefund = entry.amountMinor;
      } else continue;
      const balance = (balances.get(entry.currency) ?? 0) + charge - payment - creditAdjustment;
      balances.set(entry.currency, balance);
      rows.push([new Date(entry.createdAt).toLocaleString(), entry.id.slice(0,8).toUpperCase(), entry.description, entry.currency, (charge/100).toFixed(2), (payment/100).toFixed(2), (creditAdjustment/100).toFixed(2), (cashRefund/100).toFixed(2), (balance/100).toFixed(2)]);
    }
    const csv = rows.map(row => row.map(value => '"' + String(value ?? "").replace(/"/g,'""') + '"').join(",")).join(String.fromCharCode(13,10));
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "mosaic-customer-statement-" + customer.name.toLowerCase().replace(/[^a-z0-9]+/g,"-") + ".csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function prepareCustomerReminder(customer: Customer) {
    const due = customerBalances(entries ?? [], customer.id);
    const amounts = [...due].filter(([,amount]) => amount > 0).map(([code,amount]) => money(amount,code));
    if (!amounts.length) return fail("This customer has no outstanding balance.");
    const digits = customer.phone.replace(/\D/g,"");
    if (!/^[1-9]\d{7,14}$/.test(digits)) return fail("Add the customer's full international phone number before preparing a WhatsApp reminder.");
    const message = "Hello " + customer.name + ", our records show an outstanding balance of " + amounts.join(" and ") + ". Please let us know when payment can be arranged. Thank you.";
    void db.customerInteractions.add({id:newId(),businessId,branchId:customer.branchId,customerId:customer.id,channel:"whatsapp",direction:"outbound",subject:"Payment reminder prepared",notes:message,occurredAt:new Date().toISOString(),syncStatus:"local"});
    window.open("https://wa.me/" + digits + "?text=" + encodeURIComponent(message), "_blank", "noopener,noreferrer");
  }

  async function removeProduct(product: Product) {
    if ((entries ?? []).some(entry => entry.productId === product.id) || (movementRows ?? []).some(movement => movement.productId === product.id)) return fail("This product has transaction or stock movement history. Keep it in the catalogue to preserve the audit trail.");
    if (!window.confirm("Delete " + product.name + "?")) return;
    await db.transaction("rw", db.products, db.entries, db.inventoryMovements, async () => {
      await db.entries.where("productId").equals(product.id).filter(row => row.businessId === businessId).modify({ productId: undefined, syncStatus: "local" });
      await db.inventoryMovements.where("productId").equals(product.id).filter(row => row.businessId === businessId).modify({ productId: undefined, syncStatus: "local" });
      await db.products.delete(product.id);
    });
    await queueRemoteDelete("products", product.id, businessId);
  }
  async function removeCustomer(customer: Customer) {
    if ((entries ?? []).some(entry => entry.customerId === customer.id)) return fail("This customer has transaction history. Keep the customer record to preserve statements and account balances.");
    if (!window.confirm("Delete " + customer.name + "?")) return;
    await db.transaction("rw", db.customers, db.entries, async () => {
      await db.entries.where("customerId").equals(customer.id).filter(row => row.businessId === businessId).modify({ customerId: undefined, syncStatus: "local" });
      await db.customers.delete(customer.id);
    });
    await queueRemoteDelete("customers", customer.id, businessId);
  }

  async function exportBackup() {
    const [warehouses,balances,batches,serials,transfers,counts,customerGroups,customerInteractions,loyaltyTransactions,customerPrices,supplierInvoices,purchaseReturns,supplierPriceQuotes,financialAccounts,financeBudgets,bankReconciliations,financialPeriodCloses,salesDocuments,cashShifts,pendingDeletes] = await Promise.all([
      db.inventoryWarehouses.where("businessId").equals(businessId).toArray(), db.inventoryBalances.where("businessId").equals(businessId).toArray(), db.inventoryBatches.where("businessId").equals(businessId).toArray(), db.inventorySerials.where("businessId").equals(businessId).toArray(), db.inventoryTransfers.where("businessId").equals(businessId).toArray(), db.stockCounts.where("businessId").equals(businessId).toArray(), db.customerGroups.where("businessId").equals(businessId).toArray(), db.customerInteractions.where("businessId").equals(businessId).toArray(), db.loyaltyTransactions.where("businessId").equals(businessId).toArray(), db.customerPrices.where("businessId").equals(businessId).toArray(), db.supplierInvoices.where("businessId").equals(businessId).toArray(), db.purchaseReturns.where("businessId").equals(businessId).toArray(), db.supplierPriceQuotes.where("businessId").equals(businessId).toArray(), db.financialAccounts.where("businessId").equals(businessId).toArray(), db.financeBudgets.where("businessId").equals(businessId).toArray(), db.bankReconciliations.where("businessId").equals(businessId).toArray(), db.financialPeriodCloses.where("businessId").equals(businessId).toArray(), db.salesDocuments.where("businessId").equals(businessId).toArray(), db.cashShifts.where("businessId").equals(businessId).toArray(), db.syncQueue.where("businessId").equals(businessId).toArray(),
    ]);
    const payload = { format: "mosaic-backup", version: 1, exportedAt: new Date().toISOString(), data: { entries: entries ?? [], products: products ?? [], customers: customers ?? [], suppliers: supplierRows ?? [], purchaseOrders: purchaseOrderRows ?? [], inventoryMovements: movementRows ?? [], inventoryWarehouses:warehouses, inventoryBalances:balances, inventoryBatches:batches, inventorySerials:serials, inventoryTransfers:transfers, stockCounts:counts, customerGroups, customerInteractions, loyaltyTransactions, customerPrices, supplierInvoices, purchaseReturns, supplierPriceQuotes, financialAccounts, financeBudgets, bankReconciliations, financialPeriodCloses, salesDocuments, cashShifts, pendingDeletes } };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "mosaic-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    anchor.click(); URL.revokeObjectURL(url);
  }
  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; if (!file) return;
    setError("");
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== "object" || !("format" in parsed) || parsed.format !== "mosaic-backup" || !("version" in parsed) || parsed.version !== 1 || !("data" in parsed)) throw new Error("This is not a supported MOSAIC backup.");
      const data = parsed.data as { entries?: unknown; products?: unknown; customers?: unknown; suppliers?: unknown; purchaseOrders?: unknown; inventoryMovements?: unknown; inventoryWarehouses?:unknown; inventoryBalances?:unknown; inventoryBatches?:unknown; inventorySerials?:unknown; inventoryTransfers?:unknown; stockCounts?:unknown; customerGroups?:unknown; customerInteractions?:unknown; loyaltyTransactions?:unknown; customerPrices?:unknown; supplierInvoices?:unknown; purchaseReturns?:unknown; supplierPriceQuotes?:unknown; financialAccounts?:unknown; financeBudgets?:unknown; bankReconciliations?:unknown; financialPeriodCloses?:unknown; salesDocuments?:unknown; cashShifts?:unknown; syncQueue?:unknown };
      if (!Array.isArray(data.entries) || !Array.isArray(data.products) || !Array.isArray(data.customers) || (data.suppliers !== undefined && !Array.isArray(data.suppliers)) || (data.purchaseOrders !== undefined && !Array.isArray(data.purchaseOrders)) || (data.inventoryMovements !== undefined && !Array.isArray(data.inventoryMovements)) || [data.inventoryWarehouses,data.inventoryBalances,data.inventoryBatches,data.inventorySerials,data.inventoryTransfers,data.stockCounts,data.customerGroups,data.customerInteractions,data.loyaltyTransactions,data.customerPrices,data.supplierInvoices,data.purchaseReturns,data.supplierPriceQuotes,data.financialAccounts,data.financeBudgets,data.bankReconciliations,data.financialPeriodCloses,data.salesDocuments,data.cashShifts,data.syncQueue].some(value=>value!==undefined&&!Array.isArray(value))) throw new Error("The backup is missing one or more data collections.");
      const validRows = (rows: unknown[], required: string[]) => rows.every(row => !!row && typeof row === "object" && required.every(key => key in row));
      const supplierData = (data.suppliers ?? []) as unknown[];
      const orderData = (data.purchaseOrders ?? []) as unknown[];
      const movementData = (data.inventoryMovements ?? []) as unknown[];
      const warehouseData=(data.inventoryWarehouses??[]) as InventoryWarehouse[]; const balanceData=(data.inventoryBalances??[]) as InventoryBalance[]; const batchData=(data.inventoryBatches??[]) as InventoryBatch[]; const serialData=(data.inventorySerials??[]) as InventorySerial[]; const transferData=(data.inventoryTransfers??[]) as InventoryTransfer[]; const countData=(data.stockCounts??[]) as StockCount[]; const customerGroupData=(data.customerGroups??[]) as import("./lib/db").CustomerGroup[]; const interactionData=(data.customerInteractions??[]) as import("./lib/db").CustomerInteraction[]; const loyaltyData=(data.loyaltyTransactions??[]) as import("./lib/db").LoyaltyTransaction[]; const customerPriceData=(data.customerPrices??[]) as import("./lib/db").CustomerPrice[]; const invoiceData=(data.supplierInvoices??[]) as import("./lib/db").SupplierInvoice[]; const purchaseReturnData=(data.purchaseReturns??[]) as import("./lib/db").PurchaseReturn[]; const supplierQuoteData=(data.supplierPriceQuotes??[]) as import("./lib/db").SupplierPriceQuote[]; const accountData=(data.financialAccounts??[]) as import("./lib/db").FinancialAccount[]; const budgetData=(data.financeBudgets??[]) as import("./lib/db").FinanceBudget[]; const reconciliationData=(data.bankReconciliations??[]) as import("./lib/db").BankReconciliation[]; const periodCloseData=(data.financialPeriodCloses??[]) as import("./lib/db").FinancialPeriodClose[]; const salesDocumentData=(data.salesDocuments??[]) as import("./lib/db").SalesDocument[]; const cashShiftData=(data.cashShifts??[]) as import("./lib/db").CashRegisterShift[]; const queueData=(data.syncQueue??[]) as unknown[];
      if (!validRows(data.entries, ["id","kind","description","amountMinor","currency","createdAt","syncStatus"]) || !validRows(data.products, ["id","name","quantity","unit","priceMinor"]) || !validRows(data.customers, ["id","name","createdAt"]) || !validRows(supplierData, ["id","name","createdAt"]) || !validRows(orderData, ["id","reference","supplierId","status","currency","lines"]) || !validRows(movementData, ["id","productName","type","quantityDelta","occurredAt"]) || !validRows(warehouseData,["id","name","code"]) || !validRows(balanceData,["id","productId","warehouseId","quantity"]) || !validRows(batchData,["id","productId","batchNumber","quantity"]) || !validRows(serialData,["id","productId","serialNumber","status"]) || !validRows(transferData,["id","reference","fromWarehouseId","toWarehouseId","lines"]) || !validRows(countData,["id","reference","status","lines"]) || !validRows(customerGroupData,["id","name"]) || !validRows(interactionData,["id","customerId","channel"]) || !validRows(loyaltyData,["id","customerId","points"]) || !validRows(customerPriceData,["id","customerId","productId","unitPriceMinor"]) || !validRows(invoiceData,["id","supplierId","invoiceNumber","amountMinor"]) || !validRows(purchaseReturnData,["id","supplierId","purchaseOrderId","lines"]) || !validRows(supplierQuoteData,["id","supplierId","productId","unitCostMinor"]) || !validRows(accountData,["id","name","type","currency","openingMinor"]) || !validRows(budgetData,["id","name","category","currency","amountMinor","startDate","endDate"]) || !validRows(reconciliationData,["id","accountId","currency","statementBalanceMinor","bookBalanceMinor"]) || !validRows(periodCloseData,["id","startDate","endDate","currency","closedAt"]) || !validRows(salesDocumentData,["id","type","reference","status","currency","lines","subtotalMinor","totalMinor","createdAt","updatedAt"]) || !validRows(cashShiftData,["id","reference","currency","openedAt","openingFloatMinor","status"]) || !validRows(queueData,["id","businessId","table","operation","recordId","createdAt"]) || queueData.some(row=>!["products","customers","commerce_entries","suppliers","purchase_orders","inventory_movements","sales_documents","cash_register_shifts","inventory_warehouses","inventory_balances","inventory_batches","inventory_serials","inventory_transfers","stock_counts","business_operational_records"].includes(String((row as Record<string,unknown>).table)) || (row as Record<string,unknown>).operation!=="delete")) throw new Error("The backup contains invalid records.");
      if (!window.confirm("Restore this backup? Current records for this business will be replaced.")) { event.target.value = ""; return; }
      const restoreBranch = (branchId?: string) => branchId && branches.some(branch => branch.id === branchId) ? branchId : primaryBranchId || undefined;
      await db.transaction("rw", [db.entries, db.products, db.customers, db.suppliers, db.purchaseOrders, db.inventoryMovements, db.inventoryWarehouses, db.inventoryBalances, db.inventoryBatches, db.inventorySerials, db.inventoryTransfers, db.stockCounts, db.customerGroups, db.customerInteractions, db.loyaltyTransactions, db.customerPrices, db.supplierInvoices, db.purchaseReturns, db.supplierPriceQuotes, db.financialAccounts, db.financeBudgets, db.bankReconciliations, db.financialPeriodCloses, db.salesDocuments, db.cashShifts, db.syncQueue], async () => {
        await db.syncQueue.where("businessId").equals(businessId).delete();
        await db.entries.where("businessId").equals(businessId).delete(); await db.products.where("businessId").equals(businessId).delete(); await db.customers.where("businessId").equals(businessId).delete(); await db.suppliers.where("businessId").equals(businessId).delete(); await db.purchaseOrders.where("businessId").equals(businessId).delete(); await db.inventoryMovements.where("businessId").equals(businessId).delete(); await db.inventoryWarehouses.where("businessId").equals(businessId).delete(); await db.inventoryBalances.where("businessId").equals(businessId).delete(); await db.inventoryBatches.where("businessId").equals(businessId).delete(); await db.inventorySerials.where("businessId").equals(businessId).delete(); await db.inventoryTransfers.where("businessId").equals(businessId).delete(); await db.stockCounts.where("businessId").equals(businessId).delete(); await db.customerGroups.where("businessId").equals(businessId).delete(); await db.customerInteractions.where("businessId").equals(businessId).delete(); await db.loyaltyTransactions.where("businessId").equals(businessId).delete(); await db.customerPrices.where("businessId").equals(businessId).delete(); await db.supplierInvoices.where("businessId").equals(businessId).delete(); await db.purchaseReturns.where("businessId").equals(businessId).delete(); await db.supplierPriceQuotes.where("businessId").equals(businessId).delete(); await db.financialAccounts.where("businessId").equals(businessId).delete(); await db.financeBudgets.where("businessId").equals(businessId).delete(); await db.bankReconciliations.where("businessId").equals(businessId).delete(); await db.financialPeriodCloses.where("businessId").equals(businessId).delete(); await db.salesDocuments.where("businessId").equals(businessId).delete(); await db.cashShifts.where("businessId").equals(businessId).delete();
        await db.entries.bulkAdd((data.entries as LocalEntry[]).map(row => ({ ...row, businessId, branchId: restoreBranch(row.branchId), syncStatus: "local" as const })));
        await db.products.bulkAdd((data.products as Product[]).map(row => ({ ...row, businessId, branchId: restoreBranch(row.branchId), syncStatus: "local" as const })));
        await db.customers.bulkAdd((data.customers as Customer[]).map(row => ({ ...row, businessId, branchId: restoreBranch(row.branchId), syncStatus: "local" as const })));
        await db.suppliers.bulkAdd((supplierData as Supplier[]).map(row => ({ ...row, businessId, branchId: restoreBranch(row.branchId), syncStatus: "local" as const })));
        await db.purchaseOrders.bulkAdd((orderData as PurchaseOrder[]).map(row => ({ ...row, businessId, branchId: restoreBranch(row.branchId), syncStatus: "local" as const })));
        await db.inventoryMovements.bulkAdd((movementData as InventoryMovement[]).map(row => ({ ...row, businessId, branchId: restoreBranch(row.branchId), syncStatus: "local" as const })));
        await db.inventoryWarehouses.bulkAdd(warehouseData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.inventoryBalances.bulkAdd(balanceData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.inventoryBatches.bulkAdd(batchData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.inventorySerials.bulkAdd(serialData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.inventoryTransfers.bulkAdd(transferData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.stockCounts.bulkAdd(countData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.customerGroups.bulkAdd(customerGroupData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.customerInteractions.bulkAdd(interactionData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.loyaltyTransactions.bulkAdd(loyaltyData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.customerPrices.bulkAdd(customerPriceData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.supplierInvoices.bulkAdd(invoiceData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.purchaseReturns.bulkAdd(purchaseReturnData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.supplierPriceQuotes.bulkAdd(supplierQuoteData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.financialAccounts.bulkAdd(accountData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.financeBudgets.bulkAdd(budgetData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.bankReconciliations.bulkAdd(reconciliationData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.financialPeriodCloses.bulkAdd(periodCloseData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.salesDocuments.bulkAdd(salesDocumentData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.cashShifts.bulkAdd(cashShiftData.map(row=>({...row,businessId,branchId:restoreBranch(row.branchId),syncStatus:"local" as const}))); await db.syncQueue.bulkAdd((queueData as import("./lib/db").SyncQueueItem[]).map(row=>({...row,businessId})));
      });
      window.alert("Backup restored successfully.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not restore this backup.");
    } finally { event.target.value = ""; }
  }

  const filteredEntries = useMemo(() => records.filter(entry => (entry.description + " " + (entry.paymentMethod ?? "")).toLowerCase().includes(query.toLowerCase())), [records, query]);
  const navAll: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard }, { id: "status", label: "Platform information", icon: ShieldCheck }, { id: "sales", label: "Sales", icon: ShoppingBag }, { id: "salesdesk", label: "Sales desk & register", icon: ReceiptText }, { id: "returns", label: "Sales returns", icon: Undo2 }, { id: "inventory", label: "Inventory", icon: Boxes }, { id: "procurement", label: "Procurement", icon: Truck }, { id: "reports", label: "Financial reports", icon: ChartNoAxesCombined }, { id: "notifications", label: "Notifications", icon: Bell }, { id: "intelligence", label: "Business intelligence", icon: ChartLine }, { id: "team", label: "Team access", icon: Users }, { id: "security", label: "Account security", icon: ShieldCheck }, { id: "customers", label: "Customers", icon: Users }, { id: "records", label: "Record management", icon: Database }, { id: "finance", label: "Financial management", icon: Wallet }, { id: "ledger", label: "Ledger", icon: ReceiptText }, { id: "data", label: "Data & backup", icon: ShieldCheck }, ...((role === "owner" || role === "admin") ? [{ id: "settings" as Section, label: "Business settings", icon: Wallet }] : [])
  ];
  const nav = navAll.filter(item => {
    if (role === "owner" || role === "admin") return true;
    if (role === "manager") return !["records","data","settings"].includes(item.id);
    if (role === "cashier") return ["overview","status","sales","salesdesk","returns","customers","notifications","security"].includes(item.id);
    if (role === "stock_controller") return ["overview","status","inventory","procurement","notifications","security"].includes(item.id);
    return ["overview","status","sales","inventory","customers","notifications","security"].includes(item.id);
  });
  const heading: Record<Section, string> = { overview: "Business overview", status: "Platform information", sales: "Record a sale", salesdesk: "Sales desk & register", returns: "Sales returns", inventory: "Inventory", procurement: "Procurement & suppliers", reports: "Financial reports", notifications: "Notifications and automation", intelligence: "Business intelligence", finance: "Financial management", team: "Team access & permissions", customers: "Customer accounts", records: "Business record management", expenses: "Record an expense", ledger: "Business ledger", data: "Data & backup", settings: "Business settings", security: "Account security" };

  return <><Seo title={heading[section] + " | MOSAIC"} description="MOSAIC merchant operations and sales workspace."/><div className="app-shell">
    <aside className="sidebar"><Brand/><span className="side-label">MANAGEMENT</span>{nav.map(item => <button type="button" key={item.id} className={section === item.id ? "workspace-nav active" : "workspace-nav"} onClick={() => { setSection(item.id); setError(""); }}><item.icon/> {item.label}</button>)}<div className="sidebar-bottom"><button type="button" className="sidebar-info-button" onClick={() => { setSection("status"); setError(""); }}><CircleHelp/> Platform information</button><span className="sidebar-caption">MOSAIC / {FULL_NAME}</span></div></aside>
    <main className="workspace">
      <header className="workspace-header"><div><span className="eyebrow">{businessName.toUpperCase()} / MERCHANT OPERATIONS</span><span className={isOnline ? "connection-state online" : "connection-state offline"}>{isOnline ? "Online · Cloud sync available" : "Offline · Changes stay on this device"}</span><h1>{heading[section]}</h1><p>{section === "overview" ? "A live view of the records entered in this business." : section === "status" ? "Learn what MOSAIC is, what you can manage with it and which capabilities are still being completed." : "Manage your business records in one place."}</p></div><div className="workspace-header-actions">{section !== "status" && <button className="button button-outline" type="button" onClick={() => void runSync()} disabled={syncing}><RefreshCw size={15}/>{syncing ? "Syncing…" : "Sync records"}</button>}{section !== "overview" && section !== "status" && <button className="button button-outline" onClick={() => setSection("overview")}>Overview</button>}</div></header>{syncMessage && <p className="sync-message" role="status">{syncMessage}</p>}
      {error && <div className="form-error" role="alert">{error}</div>}
      {editingEntry && <div className="entry-edit-backdrop"><section className="panel entry-edit-panel" role="dialog" aria-modal="true" aria-labelledby="edit-entry-title"><div className="panel-title"><div><span className="eyebrow">LEDGER CORRECTION</span><h2 id="edit-entry-title">Edit activity</h2></div><button className="icon-action" type="button" aria-label="Close editor" onClick={() => setEditingEntry(null)}>×</button></div><form className="record-form" onSubmit={saveEntryEdit}><label>Description<input required value={editDescription} onChange={event => setEditDescription(event.target.value)}/></label><div className="form-grid"><label>Amount<input required type="number" min="0" step="0.01" value={editAmount} onChange={event => setEditAmount(event.target.value)}/></label><label>Currency<select value={editCurrency} onChange={event => setEditCurrency(event.target.value)}>{[...new Set([...enabledCurrencies, editingEntry.currency])].map(code => <option key={code}>{code}</option>)}</select></label></div><div className="backup-actions"><button className="button button-primary" type="submit">Save changes</button><button className="button button-outline" type="button" onClick={() => setEditingEntry(null)}>Cancel</button></div></form></section></div>}
      {section === "status" && <div className="platform-status-page">
        <section className="panel platform-status-intro">
          <span className="eyebrow">MOSAIC / PLATFORM INFORMATION</span>
          <h2>One operating platform for the work behind commerce</h2>
          <p>MOSAIC means Merchant Operations, Sales, Analytics & Intelligence Core. It brings sales, inventory, procurement, customer accounts, finance, team administration and business insights into one workspace. It is designed for independent merchants and growing businesses, from specialist shops and supermarkets to wholesalers, distributors and multi-location operators.</p>
          <p>Use MOSAIC to record daily activity, keep business records connected, understand performance and manage operations across branches. Records can be kept on the device when offline and synchronized manually when a connection is available.</p>
          <button className="button button-outline" type="button" onClick={() => setSection("overview")}>Back to workspace overview</button>
        </section>
        <section className="panel platform-status-section">
          <div className="panel-title"><div><span className="eyebrow">WHAT MOSAIC DOES</span><h2>Capabilities in the platform</h2></div></div>
          <div className="platform-capability-list">
            <article className="platform-capability"><span className="platform-capability-index">01</span><div><h3>Procurement</h3><p>Supplier directory and contact details, multi-item purchase orders, draft, ordered, received and cancelled statuses. Receiving an order updates inventory.</p></div></article>
            <article className="platform-capability"><span className="platform-capability-index">02</span><div><h3>Advanced inventory</h3><p>Custom reorder thresholds, stock adjustments with reasons, movement history for opening stock, sales, purchases and adjustments, plus fractional quantities for weight- and volume-based products.</p></div></article>
            <article className="platform-capability"><span className="platform-capability-index">03</span><div><h3>Financial reports</h3><p>A report builder for financial, sales, expense, customer receipt, credit sales, inventory, procurement, supplier and employee activity reports, with custom date ranges, CSV exports and browser print-to-PDF.</p></div></article>
            <article className="platform-capability"><span className="platform-capability-index">04</span><div><h3>Offline records and manual synchronization</h3><p>Local IndexedDB records, offline application shell, JSON backup and restoration, network status, sync history and retry controls. Cloud synchronization remains manual; newer cloud versions are detected and protected from silent overwrite.</p></div></article><article className="platform-capability"><span className="platform-capability-index">05</span><div><h3>Business administration and record control</h3><p>Business profile, branch, receipt and invoice preferences, multi-currency rate history, FX conversion records, employee access controls, universal record editing and account security settings are available.</p></div></article><article className="platform-capability"><span className="platform-capability-index">06</span><div><h3>Progressive web app and automated checks</h3><p>Installable web-app metadata, a service worker, offline application-shell fallback, network-first asset updates, lazy-loaded workspace modules and CI platform smoke tests are in place. Local client errors and page-load timing can be reviewed on this device.</p></div></article><article className="platform-capability"><span className="platform-capability-index">07</span><div><h3>Business notifications</h3><p>Local alerts cover low stock, customer balances, supplier invoices, purchase orders, sales, expiring batches and transaction review prompts. Daily and weekly summaries and per-category preferences are available while the workspace is open.</p></div></article><article className="platform-capability"><span className="platform-capability-index">08</span><div><h3>Intelligent business onboarding</h3><p>New businesses can configure their industry, operating model, size, employee headcount, outlets, branches, warehouse locations, departments, country and currency. The setup saves a versioned business profile and provisions the requested branches and warehouses. Product category and unit fields use standard selections, while free-text fields remain available for business-specific details.</p></div></article>
            <article className="platform-capability"><span className="platform-capability-index">09</span><div><h3>Sales and point of sale</h3><p>Record sales against catalogue products or as open sales, apply discounts and tax, track payment methods, manage cash-register shifts, issue receipts and record returns, refunds and customer credit payments.</p></div></article>
            <article className="platform-capability"><span className="platform-capability-index">10</span><div><h3>Customer and supplier management</h3><p>Maintain customer and supplier records, review purchase and account history, manage customer groups and loyalty records, track outstanding balances, prepare statements and record supplier invoices and payments.</p></div></article>
            <article className="platform-capability"><span className="platform-capability-index">11</span><div><h3>Financial management and business intelligence</h3><p>Record expenses, manage financial accounts, budgets and reconciliation records, review management-level income and expense summaries, and analyze sales patterns, product performance, customer activity and operating trends. Financial summaries are management tools, not audited or statutory accounts.</p></div></article>
            <article className="platform-capability"><span className="platform-capability-index">12</span><div><h3>Team access and account security</h3><p>Invite employees, assign roles and permissions, review recorded business activity, manage account security settings and enroll supported authenticator-based multi-factor challenges. Some database-level security controls still require configuration and verification.</p></div></article>
          </div>
        </section>
        <section className="panel platform-status-section">
          <div className="panel-title"><div><span className="eyebrow">CURRENT LIMITATIONS</span><h2>What is still being developed</h2></div></div>
          <div className="platform-roadmap"><div><h3>Onboarding and business setup</h3><p>The Stage 17 business profile migration has been applied to the connected MOSAIC production database. New-business onboarding includes business type, operating model, size, employee headcount, outlets, branches, warehouses, departments and location details. The full signup and onboarding journey still requires end-to-end browser testing.</p></div>
            <div><h3>Database migration and security verification</h3><p>All 19 tracked Supabase migrations, including the Stage 17 business-profile migration, have been applied to the connected MOSAIC production project. Row Level Security is enabled on all 23 public tables. Separate-account isolation and role tests still need to be exercised with real employee accounts. MFA challenges are implemented for enrolled users, but database-level AAL2 enforcement is not yet applied.</p></div>
            <div><h3>Payment provider integrations</h3><p>Direct payment collection and provider connections are not yet available.</p></div>
            <div><h3>Background synchronization and conflict resolution</h3><p>Manual synchronization, sync history, retry controls and protection against overwriting newer cloud versions are available. Automatic background sync, a guided conflict-resolution workspace and multi-device concurrency testing remain under development.</p></div>
            <div><h3>External service integrations</h3><p>Automatic email delivery, payment-provider connections and subscription billing require external provider configuration and are not active.</p></div>
            <div><h3>Scheduled reporting and cloud backups</h3><p>Reports can be exported or printed on demand. Scheduled delivery and automatic cloud backup retention require a server-side scheduler and storage policy, which are not configured yet.</p></div><div><h3>Notifications and automation</h3><p>The workspace now derives local alerts for low stock, customer balances, supplier invoice due dates, purchase orders, expiry dates, recent sales and unusual transaction review. Daily and weekly summaries and per-category preferences are available on this device. Server-scheduled email delivery, approval routing and background push notifications still require a protected server-side service and provider configuration.</p></div><div><h3>Security configuration</h3><p>Leaked-password protection, email confirmation policy, database-level MFA enforcement, device inventory and retention rules require additional Supabase project configuration and security review. The dependency audit reports zero known vulnerabilities after the React Router and Zod upgrades. Continue monitoring new advisories and retest before future major upgrades.</p></div>
          </div>
        </section>
        <section className="panel platform-status-notice">
          <span className="eyebrow">DATABASE STATUS</span>
          <h2>Database and platform foundations</h2>
          <p>All 17 pending migrations have been applied to the connected MOSAIC Supabase production project and verified in migration history. The required inventory, procurement, finance, team, administration, multi-currency and audit-log tables are present. Stage 11–16 application changes add local report, notification and diagnostic capabilities; no new Supabase schema migration has been applied. The local database currently uses IndexedDB schema v13.</p>
          <p>Separate-account permission tests, invitation acceptance, MFA recovery, and end-to-end multi-device synchronization still require functional verification. The Supabase Security Advisor reports leaked-password protection disabled and a privileged invitation-acceptance function that needs continued review. Local browser diagnostics do not replace central error monitoring or APM. Supabase backup retention, restore testing, API rate-limit configuration and provider security settings must be verified in the project dashboard before production launch.</p>
        </section>
        <Suspense fallback={pageFallback}><DiagnosticsPanel/></Suspense>
      </div>}
      {section === "overview" && <div className={"dashboard-grid " + (dashboardColumns === "wide" ? "dashboard-grid-wide" : "")}>
        <div className="dashboard-toolbar panel">
          <div><span className="eyebrow">DASHBOARD PERIOD</span><strong>{dashboardPeriodLabel}</strong></div>
          <label className="performance-filter"><span>Branch</span><select value={selectedBranchId} onChange={event=>setActiveBranchId(event.target.value)}><option value="all">All branches</option>{branches.map(branch=><option key={branch.id} value={branch.id}>{branch.name}{branch.is_primary?" · Main":""}</option>)}</select></label>{!branches.length && <span className="dashboard-migration-note">Branch setup migration required for cloud sync</span>}
          {(role==="owner"||role==="admin") && <button className="button button-outline" type="button" disabled={!branches.length} title={!branches.length?"Apply the business branches migration first":"Add a business branch"} onClick={()=>setAddingBranch(value=>!value)}>Add branch</button>}
          <label className="performance-filter"><span>Date range</span><select value={dashboardRange} onChange={event=>setDashboardRange(event.target.value as typeof dashboardRange)}><option value="today">Today</option><option value="yesterday">Yesterday</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="month">This month</option><option value="quarter">This quarter</option><option value="year">This year</option><option value="custom">Custom range</option></select></label>
          {dashboardRange==="custom" && <div className="dashboard-custom-dates"><label>From<input type="date" value={customStart} max={customEnd} onChange={event=>setCustomStart(event.target.value)}/></label><label>To<input type="date" value={customEnd} min={customStart} onChange={event=>setCustomEnd(event.target.value)}/></label></div>}
          <details className="dashboard-customize"><summary>Customize dashboard</summary><div className="dashboard-customize-menu"><label><input type="checkbox" checked={visibleWidgets.products} onChange={e=>setVisibleWidgets(v=>({...v,products:e.target.checked}))}/> Top selling products</label><label><input type="checkbox" checked={visibleWidgets.payments} onChange={e=>setVisibleWidgets(v=>({...v,payments:e.target.checked}))}/> Payment mix</label><label><input type="checkbox" checked={visibleWidgets.stock} onChange={e=>setVisibleWidgets(v=>({...v,stock:e.target.checked}))}/> Stock attention</label><label><input type="checkbox" checked={visibleWidgets.activity} onChange={e=>setVisibleWidgets(v=>({...v,activity:e.target.checked}))}/> Recent activity</label><label className="dashboard-layout-choice">Layout<select value={dashboardColumns} onChange={e=>setDashboardColumns(e.target.value as typeof dashboardColumns)}><option value="standard">Standard</option><option value="wide">Wide workspace</option></select></label></div></details>
        </div>
        {addingBranch && <section className="panel dashboard-branch-form"><div className="panel-title"><div><span className="eyebrow">NEW LOCATION</span><h2>Add a business branch</h2></div></div><form className="record-form" onSubmit={async event=>{event.preventDefault();try{const branch=await createBranch(newBranchName,newBranchCode);setActiveBranchId(branch.id);setNewBranchName("");setNewBranchCode("");setAddingBranch(false);setError("");}catch(reason){fail(reason instanceof Error?reason.message:"Could not create branch.");}}}><div className="form-grid"><label>Branch name<input required maxLength={100} value={newBranchName} onChange={event=>setNewBranchName(event.target.value)} placeholder="e.g. Westlands branch"/></label><label>Branch code<input required maxLength={12} pattern="[A-Za-z0-9_-]+" value={newBranchCode} onChange={event=>setNewBranchCode(event.target.value.toUpperCase())} placeholder="e.g. WEST"/></label></div><div className="backup-actions"><button className="button button-primary" type="submit">Create branch</button><button className="button button-outline" type="button" onClick={()=>setAddingBranch(false)}>Cancel</button></div></form></section>}
        <div className="dashboard-primary">
          <div className="metric-grid">
            <div className="metric"><span>Sales · {dashboardPeriodLabel}</span><strong>{formatCurrencyTotals(dashboardSales)}</strong><small>{dashboardSales.length} transactions · {comparisonFor("sale")}</small></div>
            <div className="metric"><span>Expenses · {dashboardPeriodLabel}</span><strong>{formatCurrencyTotals(dashboardExpenses)}</strong><small>{dashboardExpenses.length} expenses · {comparisonFor("expense")}</small></div>
            <div className="metric"><span>Sales returns · {dashboardPeriodLabel}</span><strong>{formatCurrencyTotals(dashboardRefunds)}</strong><small>{dashboardRefunds.length} refunds recorded</small></div>
            <div className="metric"><span>Supplier payments · {dashboardPeriodLabel}</span><strong>{formatCurrencyTotals(dashboardSupplierPayments)}</strong><small>{dashboardSupplierPayments.length} payments made</small></div>
            <div className="metric"><span>Customer balances due</span><strong>{people.length ? [...new Set(people.flatMap(person => [...customerBalances(records, person.id).keys()]))].map(code => money(people.reduce((sum, person) => sum + Math.max(0, customerBalances(records, person.id).get(code) ?? 0), 0), code)).join(" · ") || money(0, defaultCurrency) : money(0, defaultCurrency)}</strong><small>Current outstanding credit by currency</small></div>
          </div>
          <div className="metric-grid metric-grid-secondary">
            <div className="metric"><span>Products in catalogue</span><strong>{stock.length}</strong><small>{lowStock.length} at or below reorder level</small></div>
            <div className="metric"><span>Customer records</span><strong>{people.length}</strong><small>Saved customer profiles</small></div>
            <div className="metric"><span>Net movement · {dashboardPeriodLabel}</span><strong>{formatNetTotals(dashboardSales, dashboardExpenses, dashboardRefunds, dashboardSupplierPayments)}</strong><small>Sales less expenses in selected period</small></div>
          </div>
          <SalesChart entries={records.filter(entry => entry.currency === defaultCurrency)} currency={defaultCurrency}/>
          {visibleWidgets.activity && <section className="panel activity-panel"><div className="panel-title"><div><span className="eyebrow">BUSINESS LEDGER</span><h2>Recent activity</h2></div><button className="text-action" onClick={() => setSection("ledger")}>View ledger</button></div>{!dashboardRecords.length ? <div className="empty-state"><div className="empty-icon"><ShoppingBag/></div><h3>No activity in this period</h3><p>Try a wider date range or record a new business transaction.</p><button className="button button-primary" onClick={() => setSection("sales")}><Plus size={16}/> Record a sale</button></div> : <EntryRows entries={dashboardRecords.slice(0, 6)} customers={people} onEdit={beginEditEntry} onDelete={role === "staff" ? undefined : deleteEntry} onReceipt={printReceipt}/>}</section>}
        </div>
        <aside className="dashboard-rail">
          {branches.length>1 && <section className="panel dashboard-widget branch-performance-widget"><div className="panel-title"><div><span className="eyebrow">MULTI-BRANCH OVERVIEW</span><h2>Branch performance</h2></div><Boxes/></div><p className="dashboard-empty-note">Sales recorded in {dashboardPeriodLabel.toLowerCase()}, grouped by branch and currency.</p><div className="dashboard-rank-list">{branches.map(branch=>{const rows=(entries??[]).filter(entry=>(entry.branchId??primaryBranchId)===branch.id&&new Date(entry.createdAt)>=dashboardBounds.start&&new Date(entry.createdAt)<dashboardBounds.end);const branchSales=rows.filter(entry=>entry.kind==="sale");const branchExpenses=rows.filter(entry=>entry.kind==="expense");return <button type="button" className={"branch-performance-row"+(selectedBranchId===branch.id?" selected":"")} key={branch.id} onClick={()=>setActiveBranchId(branch.id)}><span><strong>{branch.name}</strong><small>{branch.is_primary?"Main branch":"Branch"} · {branchSales.length} sales</small></span><b>{formatCurrencyTotals(branchSales)}</b><small>Expenses {formatCurrencyTotals(branchExpenses)}</small></button>})}</div><button type="button" className="text-action" onClick={()=>setActiveBranchId("all")}>View all branches</button></section>}
          {visibleWidgets.products && <section className="panel dashboard-widget"><div className="panel-title"><div><span className="eyebrow">PRODUCT PERFORMANCE</span><h2>Top selling products</h2></div><Package/></div>{(() => { const totals = new Map<string, { quantity: number; revenue: Map<string, number> }>(); dashboardSales.forEach(entry => { if (!entry.productId) return; const current = totals.get(entry.productId) ?? { quantity: 0, revenue: new Map<string, number>() }; current.quantity += entry.quantity ?? 1; current.revenue.set(entry.currency, (current.revenue.get(entry.currency) ?? 0) + entry.amountMinor); totals.set(entry.productId, current); }); const rows = [...totals.entries()].map(([id, values]) => ({ product: stock.find(item => item.id === id), ...values })).filter(row => row.product).sort((left, right) => right.quantity - left.quantity).slice(0, 6); return rows.length ? <div className="dashboard-rank-list">{rows.map((row,index) => <div className="dashboard-rank-row" key={row.product!.id}><span>{String(index+1).padStart(2,"0")}</span><div><strong>{row.product!.name}</strong><small>{row.quantity} {row.product!.unit} sold</small></div><b>{[...row.revenue].map(([code,amount]) => money(amount,code)).join(" · ")}</b></div>)}</div> : <p className="dashboard-empty-note">Product-linked sales will appear here as transactions are recorded.</p>; })()}</section>}
          {visibleWidgets.payments && <section className="panel dashboard-widget"><div className="panel-title"><div><span className="eyebrow">PAYMENT MIX</span><h2>Sales by method</h2></div><CreditCard/></div>{(() => { const totals = new Map<string, number>(); dashboardRecords.filter(entry => entry.currency === defaultCurrency && ((entry.kind === "sale" && entry.paymentStatus !== "credit") || entry.kind === "payment")).forEach(entry => { const method = entry.paymentMethod || "Unspecified"; totals.set(method, (totals.get(method) ?? 0) + entry.amountMinor); }); const rows = [...totals.entries()].sort((left,right) => right[1]-left[1]); const total = rows.reduce((sum,row)=>sum+row[1],0); return rows.length ? <div className="payment-mix-list">{rows.slice(0,5).map(([method,amount])=><div className="payment-mix-row" key={method}><div><span>{method}</span><strong>{total ? (amount/total*100).toFixed(1) : "0.0"}%</strong></div><div className="payment-mix-track"><span style={{width:(total ? amount/total*100 : 0)+"%"}}/></div></div>)}</div> : <p className="dashboard-empty-note">Paid sales and customer receipts by payment method in {defaultCurrency}. Outstanding credit sales are excluded.</p>; })()}</section>}
          {visibleWidgets.stock && <section className="panel dashboard-widget"><div className="panel-title"><div><span className="eyebrow">STOCK CONTROL</span><h2>Items needing attention</h2></div><Boxes/></div>{!lowStock.length ? <p className="dashboard-empty-note">No products are currently below their reorder thresholds.</p> : <div className="dashboard-rank-list">{lowStock.slice(0,5).map(product=><div className="dashboard-rank-row" key={product.id}><span>!</span><div><strong>{product.name}</strong><small>{product.sku || "No SKU"}</small></div><b>{product.quantity} {product.unit}</b></div>)}</div>}<button className="text-action" type="button" onClick={()=>setSection("inventory")}>Manage inventory</button></section>}
        </aside>
      </div>}
      {section === "sales" && <section className="panel form-panel"><div className="panel-title"><div><span className="eyebrow">TRANSACTION ENTRY</span><h2>New sale</h2></div><ShoppingBag/></div><form className="record-form" onSubmit={recordSale}>
        <label>Barcode / SKU<input value={saleBarcode} onChange={event=>setSaleBarcode(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();resolveSaleBarcode(saleBarcode);}}} placeholder="Scan barcode or enter product SKU"/></label>
        <label>Product<select value={saleProduct} onChange={event => setSaleProduct(event.target.value)}><option value="">Sale without catalogue item</option>{stock.map(product => <option key={product.id} value={product.id}>{product.name} · {product.quantity} {product.unit} available</option>)}</select></label>
        <div className="form-grid"><label>Quantity<input type="number" min="0.001" step="0.001" value={saleQuantity} onChange={event => setSaleQuantity(event.target.value)}/></label><label>Sale amount<select value={saleCurrency} onChange={event => setSaleCurrency(event.target.value)}>{enabledCurrencies.map(code => <option key={code}>{code}</option>)}</select><input type="number" min="0.01" step="0.01" required value={saleAmount} onChange={event => setSaleAmount(event.target.value)} placeholder="0.00"/></label></div>
        <div className="form-grid"><label>Discount amount ({saleCurrency})<input type="number" min="0" max={saleAmount || undefined} step="0.01" value={saleDiscount} onChange={event=>setSaleDiscount(event.target.value)}/></label><label>Tax rate (%)<input type="number" min="0" max="100" step="0.01" value={saleTaxRate} onChange={event=>setSaleTaxRate(event.target.value)}/></label></div>
        <label>Promotion / discount reference (optional)<input value={salePromotion} onChange={event=>setSalePromotion(event.target.value)} placeholder="e.g. Weekend offer or voucher code"/></label>
        <div className="sale-calculation"><div><span>Subtotal</span><strong>{money(saleSubtotalMinor,saleCurrency)}</strong></div><div><span>Discount</span><strong>−{money(saleDiscountMinor,saleCurrency)}</strong></div><div><span>Tax</span><strong>{money(saleTaxMinor,saleCurrency)}</strong></div><div className="sale-calculation-total"><span>Total due</span><strong>{money(saleTotalMinor,saleCurrency)}</strong></div></div>
        <label>Customer<select value={saleCustomer} onChange={event => setSaleCustomer(event.target.value)}><option value="">Walk-in customer</option>{people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
        <div className="form-grid"><label>Payment method<select value={salePayment} onChange={event => setSalePayment(event.target.value)}>{["Cash","Mobile money","Card","Bank transfer","Other"].map(method => <option key={method}>{method}</option>)}</select></label><label>Payment status<select value={saleStatus} onChange={event => setSaleStatus(event.target.value as "paid" | "credit")}><option value="paid">Paid in full</option><option value="credit">On credit / unpaid</option></select></label></div>
        <p className="form-hint">When a catalogue product is selected, its stock quantity will be reduced after the sale is saved.</p><button className="button button-primary" type="submit"><Plus size={16}/> Save sale</button>
      </form></section>}
      {section === "salesdesk" && <Suspense fallback={pageFallback}><SalesDesk/></Suspense>}
      {section === "returns" && <section className="panel form-panel">
        <div className="panel-title"><div><span className="eyebrow">SALES ADJUSTMENT</span><h2>Record a return or refund</h2></div><Undo2/></div>
        <p className="muted">Returns are linked to the original sale, cannot exceed the remaining sale value or quantity, and restore returned stock to inventory.</p>
        {!returnableSales.length ? <Empty text="There are no sales available to return in the selected branch."/> : <form className="record-form" onSubmit={recordReturn}>
          <label>Original sale<select required value={returnSaleId} onChange={event => { setReturnSaleId(event.target.value); setReturnProductId(""); setReturnAmount(""); setReturnQuantity(""); }}>
            <option value="">Choose the original sale</option>
            {returnableSales.map(sale => <option key={sale.id} value={sale.id}>{dateLabel(sale.createdAt)} · {sale.description} · {money(sale.amountMinor,sale.currency)}</option>)}
          </select></label>
          {selectedReturnSale && <>
            <div className="backup-summary"><div><span>Original sale</span><strong>{money(selectedReturnSale.amountMinor,selectedReturnSale.currency)}</strong></div><div><span>Remaining refundable</span><strong>{money(remainingReturnAmount,selectedReturnSale.currency)}</strong></div>{selectedReturnSale.quantity !== undefined && <div><span>Remaining quantity</span><strong>{remainingReturnQuantity} {stock.find(item=>item.id===selectedReturnSale.productId)?.unit ?? "units"}</strong></div>}</div>
            <label>Refund amount ({selectedReturnSale.currency})<input required type="number" min="0.01" max={(remainingReturnAmount/100).toFixed(2)} step="0.01" value={returnAmount} onChange={event=>setReturnAmount(event.target.value)} placeholder="0.00"/></label>
            {selectedReturnSale.saleLines?.length && <label>Returned item<select required value={returnProductId} onChange={event=>{setReturnProductId(event.target.value);setReturnQuantity("");}}><option value="">Choose item to return</option>{selectedReturnSale.saleLines.map(line=><option key={line.productId} value={line.productId}>{line.productName} · {line.quantity} sold</option>)}</select></label>}
            {(selectedReturnSale.productId || selectedReturnLine) && <label>Quantity returned<input required type="number" min="0.001" max={remainingReturnQuantity} step="0.001" value={returnQuantity} onChange={event=>setReturnQuantity(event.target.value)} placeholder="Quantity returned"/></label>}
            <label>Reason for return<textarea required rows={2} value={returnReason} onChange={event=>setReturnReason(event.target.value)} placeholder="Damaged goods, incorrect item, customer cancellation…"/></label>
            {selectedReturnSale.paymentStatus === "credit" ? <p className="form-hint">This return will reduce the customer's outstanding credit balance. No cash refund will be recorded.</p> : <label>Refund method<select value={returnMethod} onChange={event=>setReturnMethod(event.target.value)}>{["Cash","Mobile money","Card","Bank transfer","Other"].map(method=><option key={method}>{method}</option>)}</select></label>}
          </>}
          <button className="button button-primary" type="submit" disabled={!selectedReturnSale || remainingReturnAmount <= 0}>Record return</button>
        </form>}
      </section>}
      {section === "procurement" && <Suspense fallback={pageFallback}><><Procurement/><ProcurementPlus businessId={businessId} branchId={selectedBranchId} primaryBranchId={primaryBranchId} canApproveTransactions={canApproveTransactions} currencies={enabledCurrencies}/></></Suspense>}
      {section === "reports" && <Suspense fallback={pageFallback}><Reports/></Suspense>}
      {section === "notifications" && <Suspense fallback={pageFallback}><Notifications/></Suspense>}
      {section === "finance" && <Suspense fallback={pageFallback}><Finance/></Suspense>}
      {section === "intelligence" && <Suspense fallback={pageFallback}><Intelligence/></Suspense>}
      {section === "team" && <Suspense fallback={pageFallback}><TeamManagement/></Suspense>}
      {section === "inventory" && <Suspense fallback={pageFallback}><Inventory businessId={businessId} branchId={selectedBranchId} primaryBranchId={primaryBranchId} defaultCurrency={defaultCurrency} role={role}/></Suspense>}{section === "customers" && <><Suspense fallback={pageFallback}><CustomerCRM businessId={businessId} branchId={selectedBranchId} primaryBranchId={primaryBranchId} currencies={enabledCurrencies}/></Suspense>
<section className="panel"><div className="panel-title"><div><span className="eyebrow">OUTSTANDING CREDIT</span><h2>Customers who owe you</h2><p className="muted">Credit purchases less payments received, grouped by currency.</p></div><span className="chart-unit">{people.filter(p=>[...customerBalances(records,p.id).values()].some(v=>v>0)).length} accounts owing</span></div>
{!people.some(p=>[...customerBalances(records,p.id).values()].some(v=>v>0))?<Empty text="No outstanding customer credit. Credit sales will appear here with each customer's balance."/>:<div className="data-list">{people.map(person=>{const balances=customerBalances(records,person.id);const due=[...balances].filter(([,v])=>v>0);if(!due.length)return null;const creditSales=customerCreditSales(records,person.id);return <article className="credit-customer" key={person.id}><div className="credit-customer-head"><div><strong>{person.name}</strong><small>{person.phone||"No phone number"} · {creditSales.length} credit purchase{creditSales.length===1?"":"s"}</small></div><div className="credit-due">{due.map(([code,value])=><strong key={code}>{money(value,code)} due</strong>)}</div></div><div className="credit-purchases">{creditSales.map(({sale,remainingMinor})=><div className="credit-purchase" key={sale.id}><span>{sale.description}<small>{dateLabel(sale.createdAt)}</small></span><strong>{money(remainingMinor,sale.currency)}</strong></div>)}</div><div className="credit-customer-actions"><button className="button button-outline" type="button" onClick={()=>{setPaymentCustomer(person.id);setPaymentCurrency(due[0][0]);}}>Record payment</button><button className="text-action" type="button" onClick={()=>downloadCustomerStatement(person)}>Download statement</button><button className="text-action" type="button" onClick={()=>prepareCustomerReminder(person)}>Prepare reminder</button>{role !== "staff" && <button className="icon-action" type="button" aria-label={"Delete "+person.name} onClick={()=>void removeCustomer(person)}><Trash2 size={15}/></button>}</div></article>})}</div>}</section>

<section className="panel form-panel"><div className="panel-title"><div><span className="eyebrow">ACCOUNT SETTLEMENT</span><h2>Record customer payment</h2></div><CreditCard/></div><form className="record-form" onSubmit={recordPayment}><label>Customer<select required value={paymentCustomer} onChange={event=>setPaymentCustomer(event.target.value)}><option value="">Choose a customer</option>{people.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label><div className="form-grid"><label>Amount received<select value={paymentCurrency} onChange={event=>setPaymentCurrency(event.target.value)}>{enabledCurrencies.map(code=><option key={code}>{code}</option>)}</select><input required type="number" min="0.01" step="0.01" value={paymentAmount} onChange={event=>setPaymentAmount(event.target.value)} placeholder="0.00"/></label><label>Payment method<select value={paymentMethod} onChange={event=>setPaymentMethod(event.target.value)}>{["Cash","Mobile money","Card","Bank transfer","Other"].map(method=><option key={method}>{method}</option>)}</select></label></div><button className="button button-primary" type="submit" disabled={!people.length}><Plus size={16}/> Record payment</button></form></section></>}{section === "expenses" && <section className="panel form-panel"><div className="panel-title"><div><span className="eyebrow">BUSINESS COSTS</span><h2>New expense</h2></div><Wallet/></div><form className="record-form" onSubmit={recordExpense}><label>Description<input required value={expenseName} onChange={event => setExpenseName(event.target.value)} placeholder="e.g. Transport, rent, supplies"/></label><div className="form-grid"><label>Amount<select value={expenseCurrency} onChange={event => setExpenseCurrency(event.target.value)}>{enabledCurrencies.map(code => <option key={code}>{code}</option>)}</select><input required type="number" min="0.01" step="0.01" value={expenseAmount} onChange={event => setExpenseAmount(event.target.value)} placeholder="0.00"/></label><label>Payment method<select value={expenseMethod} onChange={event => setExpenseMethod(event.target.value)}>{["Cash","Mobile money","Card","Bank transfer","Other"].map(method => <option key={method}>{method}</option>)}</select></label></div><button className="button button-primary" type="submit"><Plus size={16}/> Save expense</button></form></section>}
      {section === "settings" && <Suspense fallback={pageFallback}><BusinessAdministration/></Suspense>}
      {section === "security" && <Suspense fallback={pageFallback}><SecuritySettings/></Suspense>}
      {section === "records" && <Suspense fallback={pageFallback}><RecordManager/></Suspense>}
      {section === "data" && <section className="panel backup-panel"><div className="panel-title"><div><span className="eyebrow">YOUR BUSINESS RECORDS</span><h2>Data protection</h2></div><ShieldCheck/></div><p className="backup-intro">Business records are saved locally first for offline use. Use Sync records in the workspace header while online to transfer records to your business cloud workspace. Export backups regularly as an independent copy.</p><div className="backup-summary"><div><span>Transactions</span><strong>{records.length}</strong></div><div><span>Products</span><strong>{stock.length}</strong></div><div><span>Customers</span><strong>{people.length}</strong></div></div><div className="backup-actions"><button className="button button-primary" onClick={() => void exportBackup()}><Download size={16}/> Export business backup</button><button className="button button-outline" onClick={() => importRef.current?.click()}><Upload size={16}/> Restore from backup</button><input ref={importRef} type="file" accept="application/json,.json" hidden onChange={event => void importBackup(event)}/></div><div className="backup-notice"><strong>Important</strong><p>Restoring replaces the records currently stored in this browser. Export a fresh backup first. Backup files contain business and customer information, so keep them somewhere private and secure.</p></div><div className="backup-notice"><strong>Offline availability</strong><p>The app shell can load after it has been opened online once. Business records remain available locally while offline. Use Sync records when online to transfer them between devices. Synchronization is manual for now, so sync before switching devices; automatic background sync and automatic conflict merging remain disabled to protect newer records.</p></div><div className="panel-title sync-history-heading"><div><span className="eyebrow">SYNCHRONIZATION</span><h2>Recent sync activity</h2></div><span className="chart-unit">{syncHistory.length} runs</span></div>{!syncHistory.length?<p className="muted">No synchronization attempts have been recorded on this device.</p>:<div className="data-list">{syncHistory.map(item=><div className="data-row" key={item.id}><div><strong>{item.status==="success"?"Completed":item.status==="failed"?"Needs attention":"In progress"}</strong><small>{new Date(item.startedAt).toLocaleString()} · {item.uploaded} uploaded · {item.downloaded} downloaded · {item.pendingDeletes} pending deletions</small>{item.message&&<small>{item.message}</small>}</div><span className="chart-unit">{item.status.toUpperCase()}</span></div>)}</div>}<button className="button button-outline" type="button" onClick={()=>void runSync()} disabled={syncing||!isOnline}><RefreshCw size={15}/> Retry synchronization</button></section>}
      {section === "ledger" && <section className="panel"><div className="panel-title"><div><span className="eyebrow">ALL TRANSACTIONS</span><h2>Business ledger</h2></div><span className="chart-unit">{records.length} entries</span></div><div className="search-field"><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search descriptions or payment methods"/></div>{!filteredEntries.length ? <Empty text="No matching business records found."/> : <EntryRows entries={filteredEntries} customers={people} onEdit={beginEditEntry} onDelete={role === "staff" ? undefined : deleteEntry} onReceipt={printReceipt}/>}</section>}
    </main>
  </div></>;
}

function customerBalances(entries: LocalEntry[], customerId: string) {
  const credit = new Map<string, number>();
  const payments = new Map<string, number>();
  const refunds = new Map<string, number>();
  const keyFor = (entry: LocalEntry) => entry.currency + "::" + (entry.branchId ?? "unassigned");
  for (const entry of entries.filter(item => item.customerId === customerId)) {
    const key = keyFor(entry);
    if (entry.kind === "sale" && entry.paymentStatus === "credit") credit.set(key, (credit.get(key) ?? 0) + entry.amountMinor);
    if (entry.kind === "payment") payments.set(key, (payments.get(key) ?? 0) + entry.amountMinor);
    if (entry.kind === "refund" && entry.paymentStatus === "credit") refunds.set(key, (refunds.get(key) ?? 0) + entry.amountMinor);
  }
  const totals = new Map<string, number>();
  for (const [key, amount] of credit) {
    const [currency] = key.split("::");
    totals.set(currency, (totals.get(currency) ?? 0) + Math.max(0, amount - (payments.get(key) ?? 0) - (refunds.get(key) ?? 0)));
  }
  return totals;
}
function customerCreditSales(entries: LocalEntry[], customerId: string) {
  const customerEntries = entries.filter(entry => entry.customerId === customerId);
  const paidByAccount = new Map<string, number>();
  const refundedBySale = new Map<string, number>();
  const keyFor = (entry: LocalEntry) => entry.currency + "::" + (entry.branchId ?? "unassigned");
  for (const entry of customerEntries) {
    if (entry.kind === "payment") paidByAccount.set(keyFor(entry), (paidByAccount.get(keyFor(entry)) ?? 0) + entry.amountMinor);
    if (entry.kind === "refund" && entry.paymentStatus === "credit" && entry.relatedEntryId) refundedBySale.set(entry.relatedEntryId, (refundedBySale.get(entry.relatedEntryId) ?? 0) + entry.amountMinor);
  }
  const sales = customerEntries.filter(entry => entry.kind === "sale" && entry.paymentStatus === "credit").sort((a,b) => a.createdAt.localeCompare(b.createdAt));
  return sales.map(sale => {
    const key = keyFor(sale);
    const available = paidByAccount.get(key) ?? 0;
    const refundableCredit = Math.max(0, sale.amountMinor - (refundedBySale.get(sale.id) ?? 0));
    const applied = Math.min(refundableCredit, available);
    paidByAccount.set(key, available - applied);
    return { sale, remainingMinor: refundableCredit - applied };
  }).filter(item => item.remainingMinor > 0);
}
function EntryRows({ entries, customers, onEdit, onDelete, onReceipt }: { entries: LocalEntry[]; customers: Customer[]; onEdit: (entry: LocalEntry) => void; onDelete?: (entry: LocalEntry) => void; onReceipt: (entry: LocalEntry) => void }) {
  return <div className="entry-list">{entries.map(entry => { const customer = customers.find(person => person.id === entry.customerId); return <div className="entry-row" key={entry.id}><span className="entry-icon">{entry.kind === "sale" ? <ShoppingBag/> : entry.kind === "refund" ? <Undo2/> : entry.kind === "expense" || entry.kind === "supplier_payment" ? <Wallet/> : entry.kind === "payment" ? <CreditCard/> : <Activity/>}</span><div className="entry-main"><strong>{entry.description}</strong><small>{dateLabel(entry.createdAt)}{customer ? " · " + customer.name : ""}{entry.paymentMethod ? " · " + entry.paymentMethod : ""}{entry.paymentStatus === "credit" ? " · On credit" : ""}</small></div><strong className={entry.kind === "expense" || entry.kind === "refund" || entry.kind === "supplier_payment" ? "entry-amount expense-amount" : "entry-amount"}>{entry.kind === "expense" || entry.kind === "refund" || entry.kind === "supplier_payment" ? "−" : entry.kind === "payment" ? "+" : ""}{money(entry.amountMinor, entry.currency)}</strong><div className="entry-actions">{entry.kind === "sale" && <button className="icon-action" type="button" aria-label={"Print receipt for "+entry.description} onClick={() => onReceipt(entry)}><Printer size={14}/></button>}{(entry.kind === "sale" || entry.kind === "expense" || entry.kind === "note") && <button className="icon-action" type="button" aria-label={"Edit "+entry.description} onClick={() => onEdit(entry)}><Pencil size={14}/></button>}{onDelete && entry.kind !== "supplier_payment" && entry.kind !== "payment" && <button className="icon-action" type="button" aria-label={"Delete "+entry.description} onClick={() => onDelete(entry)}><Trash2 size={14}/></button>}</div></div>; })}</div>;
}
function formatCurrencyTotals(entries: LocalEntry[]) {
  const totals = new Map<string, number>();
  for (const entry of entries) totals.set(entry.currency, (totals.get(entry.currency) ?? 0) + entry.amountMinor);
  return [...totals.entries()].filter(([, amount]) => amount !== 0).map(([code, amount]) => money(amount, code)).join(" · ") || "—";
}
function formatNetTotals(sales: LocalEntry[], expenses: LocalEntry[], refunds: LocalEntry[] = [], supplierPayments: LocalEntry[] = []) {
  const totals = new Map<string, number>();
  for (const entry of sales) totals.set(entry.currency, (totals.get(entry.currency) ?? 0) + entry.amountMinor);
  for (const entry of expenses) totals.set(entry.currency, (totals.get(entry.currency) ?? 0) - entry.amountMinor);
  for (const entry of refunds) totals.set(entry.currency, (totals.get(entry.currency) ?? 0) - entry.amountMinor);
  for (const entry of supplierPayments) totals.set(entry.currency, (totals.get(entry.currency) ?? 0) - entry.amountMinor);
  return [...totals.entries()].map(([code, amount]) => money(amount, code)).join(" · ") || "—";
}
function Empty({ text }: { text: string }) { return <div className="empty-state compact-empty"><p>{text}</p></div>; }

function NotFound() { return <><Seo title="Page not found | MOSAIC" description="The page you requested could not be found."/><Header/><main className="not-found wrap"><span className="eyebrow">404 / PAGE NOT FOUND</span><h1>This page isn't available.</h1><p>The address may have changed, or the page may not exist.</p><Link className="button button-primary" to="/">Return to MOSAIC</Link></main><Footer/></>; }
function ThankYou() { return <><Seo title="Thank you | MOSAIC" description="Thank you for contacting MOSAIC."/><Header/><main className="not-found wrap"><span className="eyebrow">MESSAGE RECEIVED</span><h1>Thank you.</h1><p>Your message has been recorded. This page is ready to connect to the support form when that service is enabled.</p><Link className="button button-primary" to="/">Return to MOSAIC</Link></main><Footer/></>; }

export default function App() {
  const location = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);
  return <Routes><Route path="/" element={<Landing/>}/><Route path="/app/*" element={<AuthGate><Workspace/></AuthGate>}/><Route path="/terms" element={<Legal/>}/><Route path="/privacy" element={<Legal privacy/>}/><Route path="/thank-you" element={<ThankYou/>}/><Route path="*" element={<NotFound/>}/></Routes>;
}
