import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Download, ChartNoAxesCombined, FileSpreadsheet } from "lucide-react";
import { db } from "./lib/db";
import { money, dateLabel } from "./lib/format";
import { useBusiness } from "./AuthGate";

type Period = "today" | "yesterday" | "this-week" | "last-week" | "this-month" | "last-month";
const periodNames: Record<Period, string> = {
  today: "Today", yesterday: "Yesterday", "this-week": "This week",
  "last-week": "Last week", "this-month": "This month", "last-month": "Last month"
};
function bounds(period: Period) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monday = (date: Date) => { const result = new Date(date); result.setDate(result.getDate() - ((result.getDay() + 6) % 7)); return result; };
  let from = new Date(today), to = new Date(today);
  if (period === "yesterday") { from.setDate(from.getDate() - 1); to = new Date(from); }
  if (period === "this-week") from = monday(today);
  if (period === "last-week") { to = monday(today); to.setDate(to.getDate() - 1); from = monday(to); }
  if (period === "this-month") from = new Date(today.getFullYear(), today.getMonth(), 1);
  if (period === "last-month") { from = new Date(today.getFullYear(), today.getMonth() - 1, 1); to = new Date(today.getFullYear(), today.getMonth(), 0); }
  to.setHours(23, 59, 59, 999);
  return { from, to };
}
function csvCell(value: string | number) {
  const text = String(value);
  return '"' + text.replace(/"/g, '""') + '"';
}
export default function Reports() {
  const { businessId, enabledCurrencies, defaultCurrency, branches, activeBranchId } = useBusiness();
  const [period, setPeriod] = useState<Period>("this-week");
  const [currency, setCurrency] = useState(defaultCurrency);
  const entries = useLiveQuery(() => db.entries.where("businessId").equals(businessId).toArray().then(rows => rows.sort((a,b) => b.createdAt.localeCompare(a.createdAt))), [businessId], []) ?? [];
  const primaryBranchId = branches.find(branch => branch.is_primary)?.id ?? branches[0]?.id ?? "";
  const branchEntries = useMemo(() => activeBranchId === "all" ? entries : entries.filter(entry => (entry.branchId ?? primaryBranchId) === activeBranchId), [entries, activeBranchId, primaryBranchId]);
  const range = useMemo(() => bounds(period), [period]);
  const filtered = useMemo(() => branchEntries.filter(entry => entry.currency === currency && new Date(entry.createdAt) >= range.from && new Date(entry.createdAt) <= range.to), [branchEntries, currency, range]);
  const sales = filtered.filter(entry => entry.kind === "sale");
  const expenses = filtered.filter(entry => entry.kind === "expense");
  const payments = filtered.filter(entry => entry.kind === "payment");
  const refunds = filtered.filter(entry => entry.kind === "refund");
  const supplierPayments = filtered.filter(entry => entry.kind === "supplier_payment");
  const recentTrend = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const currentStart = new Date(today); currentStart.setDate(currentStart.getDate() - 6);
    const previousStart = new Date(today); previousStart.setDate(previousStart.getDate() - 13);
    const previousEnd = new Date(today); previousEnd.setDate(previousEnd.getDate() - 7); previousEnd.setHours(23, 59, 59, 999);
    const matchingSales = branchEntries.filter(entry => entry.kind === "sale" && entry.currency === currency);
    const currentSales = matchingSales.filter(entry => new Date(entry.createdAt) >= currentStart && new Date(entry.createdAt) <= now);
    const currentTotal = currentSales.reduce((sum, entry) => sum + entry.amountMinor, 0);
    const previousTotal = matchingSales.filter(entry => new Date(entry.createdAt) >= previousStart && new Date(entry.createdAt) <= previousEnd).reduce((sum, entry) => sum + entry.amountMinor, 0);
    const activeDays = new Set(currentSales.map(entry => new Date(entry.createdAt).toDateString())).size;
    return { currentTotal, previousTotal, projectedWeek: currentTotal, activeDays, change: previousTotal > 0 ? ((currentTotal - previousTotal) / previousTotal) * 100 : null };
  }, [branchEntries, currency]);
  const totalSales = sales.reduce((sum, entry) => sum + entry.amountMinor, 0);
  const totalExpenses = expenses.reduce((sum, entry) => sum + entry.amountMinor, 0);
  const paidSales = sales.filter(entry => entry.paymentStatus !== "credit").reduce((sum, entry) => sum + entry.amountMinor, 0);
  const creditSales = sales.filter(entry => entry.paymentStatus === "credit").reduce((sum, entry) => sum + entry.amountMinor, 0);
  const customerPayments = payments.reduce((sum, entry) => sum + entry.amountMinor, 0);
  const totalRefunds = refunds.reduce((sum, entry) => sum + entry.amountMinor, 0);
  const totalSupplierPayments = supplierPayments.reduce((sum, entry) => sum + entry.amountMinor, 0);
  const netMovement = totalSales - totalExpenses - totalRefunds - totalSupplierPayments;
  const days = useMemo(() => {
    const output: { key: string; label: string; amount: number }[] = [];
    for (let day = new Date(range.from); day <= range.to; day.setDate(day.getDate() + 1)) {
      const date = new Date(day);
      const key = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
      const amount = sales.filter(entry => new Date(entry.createdAt).toDateString() === date.toDateString()).reduce((sum, entry) => sum + entry.amountMinor, 0);
      output.push({ key, label: new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric" }).format(date), amount });
    }
    return output;
  }, [range, sales]);
  const max = Math.max(1, ...days.map(day => day.amount));

  function exportCsv() {
    const rows = [
      ["MOSAIC business report", periodNames[period], currency],
      ["From", range.from.toISOString(), "To", range.to.toISOString()],
      [],
      ["Date", "Record type", "Description", "Currency", "Amount", "Payment method", "Payment status"],
      ...filtered.map(entry => [new Date(entry.createdAt).toISOString(), entry.kind, entry.description, entry.currency, (entry.amountMinor / 100).toFixed(2), entry.paymentMethod ?? "", entry.paymentStatus ?? ""])
    ];
    const content = rows.map(row => row.map(value => csvCell(value ?? "")).join(",")).join(String.fromCharCode(13, 10));
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "mosaic-report-" + period + "-" + currency.toLowerCase() + ".csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return <div className="reports-page">
    <section className="panel">
      <div className="panel-title"><div><span className="eyebrow">MANAGEMENT INFORMATION</span><h2>Financial performance</h2></div><ChartNoAxesCombined/></div>
      <p className="muted">A period-based view of recorded sales, expenses and customer receipts. Figures are calculated from saved ledger entries, not estimates.</p>
      <div className="report-controls">
        <div className="analytics-controls">{(Object.keys(periodNames) as Period[]).map(key => <button type="button" key={key} className={period === key ? "period-button active" : "period-button"} onClick={() => setPeriod(key)}>{periodNames[key]}</button>)}</div>
        <label>Currency<select value={currency} onChange={event => setCurrency(event.target.value)}>{[...new Set([...enabledCurrencies, ...entries.map(entry => entry.currency)])].map(code => <option key={code}>{code}</option>)}</select></label>
      </div>
      <div className="report-period"><span>{range.from.toLocaleDateString()} – {range.to.toLocaleDateString()}</span><button className="button button-outline" type="button" onClick={exportCsv}><Download size={15}/> Export CSV</button></div>
    </section>
    <div className="metric-grid report-metrics">
      <div className="metric"><span>Gross recorded sales</span><strong>{money(totalSales, currency)}</strong><small>{sales.length} sales</small></div>
      <div className="metric"><span>Recorded expenses</span><strong>{money(totalExpenses, currency)}</strong><small>{expenses.length} expenses</small></div>
      <div className="metric"><span>Sales returns / refunds</span><strong>{money(totalRefunds, currency)}</strong><small>{refunds.length} returned transactions</small></div>
      <div className="metric"><span>Supplier payments</span><strong>{money(totalSupplierPayments, currency)}</strong><small>{supplierPayments.length} payable settlements</small></div>
      <div className="metric"><span>Customer payments received</span><strong>{money(customerPayments, currency)}</strong><small>{payments.length} payment records</small></div>
      <div className="metric"><span>Sales less expenses, refunds and supplier payments</span><strong>{money(netMovement, currency)}</strong><small>Before cost of goods and other adjustments</small></div>
    </div>
    <section className="panel">
      <div className="panel-title"><div><span className="eyebrow">BUSINESS INTELLIGENCE</span><h2>Rolling sales trend</h2></div><ChartNoAxesCombined/></div>
      <p className="muted">A directional seven-day outlook calculated from recorded sales in the selected currency. It is a run-rate indicator, not a guaranteed forecast.</p>
      <div className="metric-grid report-metrics">
        <div className="metric"><span>Last 7 days</span><strong>{money(recentTrend.currentTotal, currency)}</strong><small>{recentTrend.activeDays} active sales days</small></div>
        <div className="metric"><span>Previous 7 days</span><strong>{money(recentTrend.previousTotal, currency)}</strong><small>Comparable prior period</small></div>
        <div className="metric"><span>Next 7-day run rate</span><strong>{money(recentTrend.projectedWeek, currency)}</strong><small>Assumes the latest week repeats</small></div>
        <div className="metric"><span>Week-on-week movement</span><strong>{recentTrend.change === null ? "—" : (recentTrend.change > 0 ? "+" : "") + recentTrend.change.toFixed(1) + "%"}</strong><small>{recentTrend.change === null ? "Need prior-week sales for comparison" : "Compared with previous 7 days"}</small></div>
      </div>
    </section>
    <section className="panel">
      <div className="panel-title"><div><span className="eyebrow">DAILY SALES</span><h2>{periodNames[period]}</h2></div><span className="chart-unit">{currency}</span></div>
      {totalSales > 0 ? <div className="bar-chart report-chart" role="img" aria-label={periodNames[period] + " daily sales"}>{days.map(day => <div className="bar-column" key={day.key}><span className="bar-value">{day.amount ? money(day.amount, currency) : "—"}</span><div className="bar-track"><div className="bar-fill" style={{ height: (day.amount / max * 100) + "%" }}/></div><small>{day.label}</small></div>)}</div> : <div className="chart-empty"><FileSpreadsheet/><p>No sales recorded in this period.</p></div>}
    </section>
    <div className="metric-grid report-metrics report-metrics-secondary">
      <div className="metric"><span>Paid sales</span><strong>{money(paidSales, currency)}</strong><small>Sales marked paid</small></div>
      <div className="metric"><span>Credit sales</span><strong>{money(creditSales, currency)}</strong><small>Sales marked outstanding</small></div>
    </div>
    <section className="panel">
      <div className="panel-title"><div><span className="eyebrow">TRANSACTION DETAIL</span><h2>Report entries</h2></div><span className="chart-unit">{filtered.length} records</span></div>
      {!filtered.length ? <div className="empty-state compact-empty"><p>No ledger records match this period and currency.</p></div> : <div className="data-list">{filtered.map(entry => <div className="data-row" key={entry.id}><div><strong>{entry.description}</strong><small>{entry.kind.toUpperCase()} · {dateLabel(entry.createdAt)}{entry.paymentMethod ? " · " + entry.paymentMethod : ""}{entry.paymentStatus === "credit" ? " · On credit" : ""}</small></div><strong className={entry.kind === "expense" ? "expense-amount" : ""}>{entry.kind === "expense" ? "−" : entry.kind === "payment" ? "+" : ""}{money(entry.amountMinor, entry.currency)}</strong></div>)}</div>}
    </section>
  </div>;
}
