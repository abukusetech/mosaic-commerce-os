import { useEffect, useMemo } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { Activity, Boxes, CircleHelp, CreditCard, LayoutDashboard, Plus, ShieldCheck, ShoppingBag, Wallet, ChartNoAxesCombined } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type LocalEntry } from "./lib/db";
import { money, dateLabel } from "./lib/format";

const FULL_NAME = "Merchant Operations, Sales, Analytics & Intelligence Core";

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
            <div className="operation-step"><span className="step-number">01</span><ShoppingBag/><strong>Sales</strong><small>Every transaction recorded</small></div>
            <div className="flow-rule"/>
            <div className="operation-step"><span className="step-number">02</span><Boxes/><strong>Inventory</strong><small>Stock movement accounted for</small></div>
            <div className="flow-rule"/>
            <div className="operation-step"><span className="step-number">03</span><Wallet/><strong>Accounts</strong><small>Payments and balances in view</small></div>
            <div className="flow-rule"/>
            <div className="operation-step"><span className="step-number">04</span><ChartNoAxesCombined/><strong>Intelligence</strong><small>Decisions grounded in records</small></div>
          </div>
          <div className="art-footer"><span>OPERATIONS</span><span>RECORDS</span><span>INSIGHT</span></div>
        </div>
      </section>

      <section className="definition-band"><div className="wrap definition-inner"><span className="definition-label">THE NAME, THE PURPOSE</span><p><strong>MOSAIC</strong> stands for <em>Merchant Operations, Sales, Analytics & Intelligence Core.</em> A single platform designed to connect the daily activity of a business with the information needed to run it well.</p></div></section>

      <section className="section wrap" id="platform">
        <div className="section-intro"><span className="eyebrow">A COMPLETE OPERATING VIEW</span><h2>Built around how<br/>commerce actually works.</h2><p>From the first sale to the end-of-day position, MOSAIC is being developed to keep business activity connected and understandable.</p></div>
        <div className="capability-list">
          <article><span className="cap-number">01</span><div><h3>Sales and transactions</h3><p>Capture sales, payment methods, customer details and outstanding amounts in a consistent ledger.</p></div><span className="cap-category">COMMERCE</span></article>
          <article><span className="cap-number">02</span><div><h3>Inventory and supply</h3><p>Follow stock coming in, moving out and requiring attention, with each movement linked to its source.</p></div><span className="cap-category">OPERATIONS</span></article>
          <article><span className="cap-number">03</span><div><h3>Customer accounts</h3><p>Understand who owes what, what has been paid and how account activity changes over time.</p></div><span className="cap-category">RELATIONSHIPS</span></article>
          <article><span className="cap-number">04</span><div><h3>Analytics and intelligence</h3><p>Turn verified business records into useful views of revenue, expenses, cash flow and operating patterns.</p></div><span className="cap-category">INSIGHT</span></article>
        </div>
      </section>

      <section className="principles" id="principles"><div className="wrap principles-inner"><div><span className="eyebrow">DESIGNED FOR REAL-WORLD CONDITIONS</span><h2>Reliable operations.<br/>Wherever business happens.</h2></div><div className="principles-copy"><p>Commerce does not stop when connectivity becomes unreliable. MOSAIC is being engineered with offline-capable recordkeeping and a synchronization model designed to keep business data consistent across devices.</p><p>The goal is straightforward: make professional business tools useful to merchants operating across different markets, devices and levels of connectivity.</p></div></div></section>

      <section className="section wrap questions" id="questions"><div className="section-intro"><span className="eyebrow">FREQUENTLY ASKED QUESTIONS</span><h2>Clarity before commitment.</h2></div><div className="faq-list">
        <details><summary>What does MOSAIC stand for?</summary><p>MOSAIC means Merchant Operations, Sales, Analytics & Intelligence Core. It is an operating platform for managing and understanding everyday commerce.</p></details>
        <details><summary>Who is MOSAIC designed for?</summary><p>Independent merchants, growing businesses, distributors and commerce operators who need a clearer way to manage sales, stock, customer accounts and business records.</p></details>
        <details><summary>Will MOSAIC work without an internet connection?</summary><p>Offline-capable recordkeeping is part of the product architecture. Full multi-device synchronization is still under development and is not being presented as a completed capability.</p></details>
        <details><summary>Does MOSAIC automatically read mobile money messages?</summary><p>Not through a standard web browser. Payment integrations and message imports will depend on supported providers, device permissions and explicit user authorization.</p></details>
        <details><summary>Does MOSAIC provide credit or lending decisions?</summary><p>No. The platform is being designed to organize business records and provide transparent operational insights. Any future credit-readiness feature would require consent, explainability and appropriate human oversight.</p></details>
      </div></section>

      <section className="closing"><div className="wrap closing-inner"><div><span className="eyebrow">MOSAIC / MERCHANT OPERATIONS, SALES, ANALYTICS & INTELLIGENCE CORE</span><h2>Bring every part<br/>of business into view.</h2></div><Link className="button button-light" to="/app">Enter the platform</Link></div></section>
    </main>
    <Footer/>
  </>;
}

function Legal({ privacy = false }: { privacy?: boolean }) {
  const title = privacy ? "Privacy Policy" : "Terms & Conditions";
  return <><Seo title={title + " | MOSAIC"} description={privacy ? "How MOSAIC handles account, business and device data." : "Terms governing access to the MOSAIC service."}/><Header/><main className="legal wrap"><Link to="/" className="back-link">Home / {title}</Link><span className="eyebrow">MOSAIC / LEGAL</span><h1>{title}</h1><p className="legal-updated">Development draft. This document requires jurisdiction-specific legal review before public launch.</p>{privacy ? <><h2>1. Information we handle</h2><p>MOSAIC may process account details, business records you enter, device-local records, support messages and technical information needed to operate and secure the service.</p><h2>2. How information is used</h2><p>Information is used to provide the platform, maintain records, synchronize devices when enabled, protect accounts and respond to support requests. We do not claim to sell personal information.</p><h2>3. Local storage and synchronization</h2><p>Some information may be stored on your device to support offline work. When synchronization is enabled, selected records are transmitted to the configured service. Shared devices should be protected with an appropriate device lock.</p><h2>4. Payments and sensitive information</h2><p>Do not enter passwords, PINs, one-time codes or full payment credentials into notes or voice recordings. Payment integrations will be documented separately before activation.</p><h2>5. Retention and deletion</h2><p>Retention periods, export and deletion procedures must be defined for each production service and jurisdiction. Contact the service operator for account-related requests.</p><h2>6. Security</h2><p>We use appropriate technical and organizational safeguards for the services provided. No internet-connected system can guarantee absolute security.</p><h2>7. Changes and contact</h2><p>This policy may be updated as the product develops. A production release must provide a monitored privacy contact and effective date.</p></> : <><h2>1. About the service</h2><p>MOSAIC is a developing commerce operations platform. Features may change as the product is built and tested.</p><h2>2. Account responsibility</h2><p>You are responsible for keeping your sign-in credentials secure, providing accurate account information and controlling access to your devices.</p><h2>3. Your business records</h2><p>You remain responsible for the accuracy and lawful use of information entered into the service. Keep independent backups of important business and tax records.</p><h2>4. Availability and offline use</h2><p>Offline functionality depends on the device and features available in the installed version. Synchronization may be delayed by connectivity, device or service interruptions.</p><h2>5. Financial information</h2><p>MOSAIC is not a bank, payment institution, accountant, lender or legal adviser. Any financial summaries are informational and should be checked against source records.</p><h2>6. Acceptable use</h2><p>Do not misuse the service, attempt unauthorized access, upload unlawful content or interfere with its operation.</p><h2>7. Changes, suspension and contact</h2><p>Terms for a production service must identify the operating legal entity, governing law, dispute process and a monitored contact address before launch.</p></>}</main><Footer/></>;
}

function SalesChart({ entries }: { entries: LocalEntry[] }) {
  const data = useMemo(() => {
    const today = new Date();
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setHours(0, 0, 0, 0);
      date.setDate(today.getDate() - (6 - index));
      const key = date.toISOString().slice(0, 10);
      const amount = entries.filter(entry => entry.kind === "sale" && entry.createdAt.slice(0, 10) === key).reduce((sum, entry) => sum + entry.amountMinor, 0);
      return { key, label: new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(date), amount };
    });
    const max = Math.max(...days.map(day => day.amount), 0);
    const points = days.map((day, index) => ({ ...day, x: 36 + index * 112, y: max === 0 ? 118 : 118 - (day.amount / max) * 86 }));
    return { days: points, hasSales: max > 0, max };
  }, [entries]);
  const line = data.days.map(point => point.x + "," + point.y).join(" ");
  const area = "36,128 " + line + " 708,128";
  return <section className="panel sales-chart-panel"><div className="panel-title"><div><span className="eyebrow">SALES PERFORMANCE</span><h2>Last seven days</h2></div><span className="chart-unit">Recorded sales</span></div>{data.hasSales ? <><svg className="sales-chart" viewBox="0 0 744 158" role="img" aria-label="Sales recorded over the last seven days"><line x1="36" y1="32" x2="708" y2="32"/><line x1="36" y1="75" x2="708" y2="75"/><line x1="36" y1="128" x2="708" y2="128"/><polygon points={area}/><polyline points={line}/>{data.days.map(point => <circle key={point.key} cx={point.x} cy={point.y} r="3.5"/>)}</svg><div className="chart-labels">{data.days.map(day => <span key={day.key}>{day.label}</span>)}</div></> : <div className="chart-empty"><ChartNoAxesCombined/><p>Sales activity will appear here after transactions are recorded.</p></div>}</section>;
}

function Workspace() {
  const entries = useLiveQuery(() => db.entries.orderBy("createdAt").reverse().toArray(), [], []);
  const records = entries ?? [];
  const total = records.filter(entry => entry.kind === "sale").reduce((sum, entry) => sum + entry.amountMinor, 0);
  const saleCount = records.filter(entry => entry.kind === "sale").length;
  async function addSale() {
    const amount = window.prompt("Enter sale amount in USD");
    if (!amount) return;
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) { window.alert("Enter a valid amount greater than zero."); return; }
    await db.entries.add({ id: crypto.randomUUID(), kind: "sale", description: "Recorded sale", amountMinor: Math.round(value * 100), currency: "USD", createdAt: new Date().toISOString(), syncStatus: "local" });
  }
  return <><Seo title="Business overview | MOSAIC" description="MOSAIC merchant operations and sales workspace."/><div className="app-shell"><aside className="sidebar"><Brand/><span className="side-label">MANAGEMENT</span><NavLink to="/app" end><LayoutDashboard/> Overview</NavLink><a href="#activity"><Activity/> Activity</a><a href="#balances"><CreditCard/> Accounts</a><div className="sidebar-bottom"><Link to="/"><CircleHelp/> Platform information</Link><span className="sidebar-caption">MOSAIC / {FULL_NAME}</span></div></aside><main className="workspace"><header className="workspace-header"><div><span className="eyebrow">MERCHANT OPERATIONS</span><h1>Business overview</h1><p>Your sales and business activity at a glance.</p></div><button className="button button-primary" onClick={() => void addSale()}><Plus size={16}/> Record a sale</button></header><div className="metric-grid"><div className="metric"><span>Total recorded sales</span><strong>{money(total)}</strong><small>Across {saleCount} recorded {saleCount === 1 ? "sale" : "sales"}</small></div><div className="metric"><span>Sales transactions</span><strong>{saleCount}</strong><small>Recorded in this workspace</small></div><div className="metric"><span>All ledger entries</span><strong>{records.length}</strong><small>Sales, expenses and notes</small></div></div><SalesChart entries={records}/><section className="panel activity-panel" id="activity"><div className="panel-title"><div><span className="eyebrow">BUSINESS LEDGER</span><h2>Recent activity</h2></div><span className="chart-unit">{records.length} entries</span></div>{!records.length ? <div className="empty-state"><div className="empty-icon"><ShoppingBag/></div><h3>Your business ledger starts here</h3><p>Record your first sale to begin building a clear picture of business activity.</p><button className="button button-primary" onClick={() => void addSale()}><Plus size={16}/> Record a sale</button></div> : <div className="entry-list">{records.map(entry => <div className="entry-row" key={entry.id}><span className="entry-icon">{entry.kind === "sale" ? <ShoppingBag/> : <Wallet/>}</span><div className="entry-main"><strong>{entry.description}</strong><small>{dateLabel(entry.createdAt)}</small></div><strong className="entry-amount">{money(entry.amountMinor, entry.currency)}</strong></div>)}</div>}</section><section className="panel activity-panel" id="balances"><div className="panel-title"><div><span className="eyebrow">ACCOUNTS</span><h2>Customer and supplier accounts</h2></div></div><p className="muted">Account management will connect customer balances, supplier obligations and payment history in a single ledger.</p></section></main></div></>;
}

function NotFound() { return <><Seo title="Page not found | MOSAIC" description="The page you requested could not be found."/><Header/><main className="not-found wrap"><span className="eyebrow">404 / PAGE NOT FOUND</span><h1>This page isn't available.</h1><p>The address may have changed, or the page may not exist.</p><Link className="button button-primary" to="/">Return to MOSAIC</Link></main><Footer/></>; }
function ThankYou() { return <><Seo title="Thank you | MOSAIC" description="Thank you for contacting MOSAIC."/><Header/><main className="not-found wrap"><span className="eyebrow">MESSAGE RECEIVED</span><h1>Thank you.</h1><p>Your message has been recorded. This page is ready to connect to the support form when that service is enabled.</p><Link className="button button-primary" to="/">Return to MOSAIC</Link></main><Footer/></>; }

export default function App() {
  const location = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);
  return <Routes><Route path="/" element={<Landing/>}/><Route path="/app/*" element={<Workspace/>}/><Route path="/terms" element={<Legal/>}/><Route path="/privacy" element={<Legal privacy/>}/><Route path="/thank-you" element={<ThankYou/>}/><Route path="*" element={<NotFound/>}/></Routes>;
}