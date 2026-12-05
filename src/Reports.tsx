import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Download, ChartNoAxesCombined, FileSpreadsheet, Printer } from "lucide-react";
import { db } from "./lib/db";
import { money } from "./lib/format";
import { useBusiness } from "./AuthGate";
import { supabase } from "./lib/supabase";

type ReportKind = "financial" | "sales" | "expenses" | "customer-receipts" | "credit-sales" | "customers" | "inventory" | "procurement" | "suppliers" | "employee-activity" | "custom";
type Period = "today" | "yesterday" | "this-week" | "last-week" | "this-month" | "last-month" | "this-year" | "all" | "custom";
const reportNames: Record<ReportKind,string> = {financial:"Financial statement",sales:"Sales report",expenses:"Expense report","customer-receipts":"Customer receipt report","credit-sales":"Credit sales report",customers:"Customer report",inventory:"Inventory report",procurement:"Procurement report",suppliers:"Supplier report","employee-activity":"Employee activity report",custom:"Custom ledger extract"};
const periodNames: Record<Period,string> = {today:"Today",yesterday:"Yesterday","this-week":"This week","last-week":"Last week","this-month":"This month","last-month":"Last month","this-year":"This year",all:"All dates",custom:"Custom dates"};
function bounds(period:Period,from:string,to:string){
 const now=new Date(),today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
 const monday=(date:Date)=>{const result=new Date(date);result.setDate(result.getDate()-((result.getDay()+6)%7));return result;};
 let start=new Date(0),end=new Date(8640000000000000);
 if(period!=="all"){start=new Date(today);end=new Date(today);}
 if(period==="yesterday"){start.setDate(start.getDate()-1);end=new Date(start);}
 if(period==="this-week")start=monday(today);
 if(period==="last-week"){end=monday(today);end.setDate(end.getDate()-1);start=monday(end);}
 if(period==="this-month")start=new Date(today.getFullYear(),today.getMonth(),1);
 if(period==="last-month"){start=new Date(today.getFullYear(),today.getMonth()-1,1);end=new Date(today.getFullYear(),today.getMonth(),0);}
 if(period==="this-year")start=new Date(today.getFullYear(),0,1);
 if(period==="custom"){start=new Date(from+"T00:00:00");end=new Date(to+"T23:59:59.999");}
 if(period!=="all"&&period!=="custom")end.setHours(23,59,59,999);
 return {from:start,to:end};
}
function safeCsv(value:unknown){let text=String(value??"");if(/^[=+@\\-\\t\\r]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';}
function downloadCsv(name:string,headers:string[],rows:(string|number)[][]){
 const csv=[headers,...rows].map(row=>row.map(safeCsv).join(",")).join("\r\n");
 const url=URL.createObjectURL(new Blob(["\\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
 const anchor=document.createElement("a");anchor.href=url;anchor.download=name;anchor.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function Reports(){
 const {businessId,enabledCurrencies,defaultCurrency,branches,activeBranchId}=useBusiness();
 const [kind,setKind]=useState<ReportKind>("financial"),[period,setPeriod]=useState<Period>("this-week"),[currency,setCurrency]=useState(defaultCurrency);
 const [from,setFrom]=useState(new Date(Date.now()-6*86400000).toISOString().slice(0,10)),[to,setTo]=useState(new Date().toISOString().slice(0,10));
 const entries=useLiveQuery(()=>db.entries.where("businessId").equals(businessId).toArray(),[businessId],[])??[];
 const products=useLiveQuery(()=>db.products.where("businessId").equals(businessId).toArray(),[businessId],[])??[];
 const customers=useLiveQuery(()=>db.customers.where("businessId").equals(businessId).toArray(),[businessId],[])??[];
 const suppliers=useLiveQuery(()=>db.suppliers.where("businessId").equals(businessId).toArray(),[businessId],[])??[];
 const orders=useLiveQuery(()=>db.purchaseOrders.where("businessId").equals(businessId).toArray(),[businessId],[])??[];
 const [activity,setActivity]=useState<{id:string;action:string;entity:string;entity_id:string|null;actor_id:string|null;occurred_at:string;metadata:Record<string,unknown>|null}[]>([]);
 const [activityMessage,setActivityMessage]=useState("");
 useEffect(()=>{let active=true;if(!supabase){setActivityMessage("Cloud activity reports require an active Supabase connection.");return;}void supabase.from("business_activity_logs").select("id,action,entity,entity_id,actor_id,occurred_at,metadata").eq("business_id",businessId).order("occurred_at",{ascending:false}).limit(1000).then(({data,error})=>{if(!active)return;if(error){setActivityMessage("Employee activity is restricted by the current account permissions or cloud connection.");return;}setActivity((data??[]) as typeof activity);setActivityMessage("");});return()=>{active=false;};},[businessId]);
 const range=useMemo(()=>bounds(period,from,to),[period,from,to]);
 const primaryBranch=branches.find(item=>item.is_primary)?.id??branches[0]?.id??"";
 const inBranch=(row:{branchId?:string})=>activeBranchId==="all"||(row.branchId??primaryBranch)===activeBranchId;
 const inRange=(date:string)=>{const value=new Date(date);return value>=range.from&&value<=range.to;};
 const selectedEntries=entries.filter(row=>inBranch(row)&&row.currency===currency&&inRange(row.createdAt));
 const sales=selectedEntries.filter(row=>row.kind==="sale"),expenses=selectedEntries.filter(row=>row.kind==="expense"),payments=selectedEntries.filter(row=>row.kind==="payment"),refunds=selectedEntries.filter(row=>row.kind==="refund"),supplierPayments=selectedEntries.filter(row=>row.kind==="supplier_payment");
 const total=(rows:typeof entries)=>rows.reduce((sum,row)=>sum+row.amountMinor,0);
 const reportRows=useMemo(()=>{
  if(kind==="customers")return customers.filter(inBranch).map(row=>[row.name,row.phone,row.email??"",row.address??"",row.loyaltyPoints??0,row.createdAt]);
  if(kind==="employee-activity")return activity.filter(row=>inRange(row.occurred_at)).map(row=>[row.occurred_at,row.actor_id??"",row.action,row.entity,row.entity_id??"",JSON.stringify(row.metadata??{})]);
  if(kind==="inventory")return products.filter(inBranch).map(row=>[row.name,row.sku,row.category??"",row.quantity,row.unit,row.reorderLevel??5,row.costMinor/100,row.priceMinor/100,row.currency,row.quantity<=(row.reorderLevel??5)?"Reorder":"In stock"]);
  if(kind==="suppliers")return suppliers.filter(inBranch).map(row=>[row.name,row.contactName,row.phone,row.email,row.address,row.createdAt]);
  if(kind==="procurement")return orders.filter(inBranch).filter(row=>row.currency===currency&&inRange(row.createdAt)).map(row=>[row.reference,row.supplierId,row.status,row.approvalStatus??"pending",row.currency,row.lines.reduce((sum,line)=>sum+line.quantity*line.unitCostMinor,0)/100,row.createdAt,row.receivedAt??""]);
  const rows=kind==="sales"?sales:kind==="expenses"?expenses:kind==="customer-receipts"?payments:kind==="credit-sales"?sales.filter(row=>row.paymentStatus==="credit"):kind==="financial"||kind==="custom"?selectedEntries:[];
  return rows.map(row=>[row.createdAt,row.kind,row.description,row.currency,row.amountMinor/100,row.paymentMethod??"",row.paymentStatus??"",row.category??"",row.customerId??"",row.supplierId??""]);
 },[kind,customers,products,suppliers,orders,selectedEntries,sales,expenses,payments,activity,currency,inBranch,inRange]);
 const reportHeaders=kind==="employee-activity"?["Occurred at","Actor user ID","Action","Entity","Entity ID","Metadata"]:kind==="customers"?["Customer","Phone","Email","Address","Loyalty points","Created"]:kind==="inventory"?["Product","SKU","Category","Quantity","Unit","Reorder level","Unit cost","Unit price","Currency","Stock status"]:kind==="suppliers"?["Supplier","Contact","Phone","Email","Address","Created"]:kind==="procurement"?["PO reference","Supplier ID","Status","Approval","Currency","Order value","Created","Received"]:["Date","Type","Description","Currency","Amount","Payment method","Payment status","Category","Customer ID","Supplier ID"];
 const financialSummary: [string,number][]=[["Gross sales",total(sales)],["Customer receipts",total(payments)],["Expenses",total(expenses)],["Refunds",total(refunds)],["Supplier payments",total(supplierPayments)]];
 const exportReport=()=>downloadCsv("mosaic-"+kind+"-"+period+"-"+currency.toLowerCase()+".csv",reportHeaders,reportRows);
 const printReport=()=>window.print();
 const recordCount=reportRows.length;
 return <div className="reports-page report-builder">
  <section className="panel report-builder-controls">
   <div className="panel-title"><div><span className="eyebrow">MANAGEMENT INFORMATION</span><h2>Reports and exports</h2></div><ChartNoAxesCombined/></div>
   <p className="muted">Build reports from records saved in this business workspace. Branch filters apply to branch-aware records; date ranges apply to transaction, procurement and activity reports. Inventory and directory reports show the current register.</p>
   <div className="report-controls report-builder-grid">
    <label>Report type<select value={kind} onChange={e=>setKind(e.target.value as ReportKind)}>{Object.entries(reportNames).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    <label>Reporting period<select value={period} onChange={e=>setPeriod(e.target.value as Period)}>{Object.entries(periodNames).map(([key,label])=><option key={key} value={key}>{label}</option>)}<option value="custom">Custom dates</option></select></label>
    {["financial","sales","expenses","customer-receipts","credit-sales","procurement","custom"].includes(kind)&&<label>Currency<select value={currency} onChange={e=>setCurrency(e.target.value)}>{[...new Set([...enabledCurrencies,...entries.map(row=>row.currency)])].map(code=><option key={code}>{code}</option>)}</select></label>}
    {period==="custom"&&<><label>From<input type="date" value={from} max={to} onChange={e=>setFrom(e.target.value)}/></label><label>To<input type="date" value={to} min={from} onChange={e=>setTo(e.target.value)}/></label></>}
   </div>
   <div className="report-period"><span>{range.from.getTime()===0?"All dates":range.from.toLocaleDateString()} – {range.to.getTime()>8640000000000000-1?"Present":range.to.toLocaleDateString()} · {recordCount} records</span><div className="backup-actions"><button className="button button-outline" type="button" onClick={exportReport}><Download size={15}/> Export CSV</button><button className="button button-primary" type="button" onClick={printReport}><Printer size={15}/> Print / Save PDF</button></div></div>
  </section>
  {kind==="financial"&&<><div className="metric-grid report-metrics">{financialSummary.map(([label,value])=><div className="metric" key={label}><span>{label}</span><strong>{money(value,currency)}</strong></div>)}</div><section className="panel"><div className="panel-title"><div><span className="eyebrow">FINANCIAL POSITION</span><h2>Recorded sales less outflows</h2></div><span className="chart-unit">{currency}</span></div><p className="muted">This management subtotal is recorded sales less expenses, refunds and supplier payments. It is not a cashbook balance or statutory profit figure; it excludes cost of goods, opening balances, receivables timing and non-cash adjustments.</p><div className="metric"><span>Net recorded movement</span><strong>{money(total(sales)-total(expenses)-total(refunds)-total(supplierPayments),currency)}</strong></div></section></>}
  {kind==="employee-activity"&&activityMessage&&<p className="muted">{activityMessage}</p>}
  {kind==="customer-receipts"&&<div className="metric-grid report-metrics"><div className="metric"><span>Customer receipts</span><strong>{money(total(payments),currency)}</strong><small>{payments.length} payment records</small></div></div>}
  {kind==="credit-sales"&&<div className="metric-grid report-metrics"><div className="metric"><span>Credit sales</span><strong>{money(total(sales.filter(row=>row.paymentStatus==="credit")),currency)}</strong><small>{sales.filter(row=>row.paymentStatus==="credit").length} outstanding sales records</small></div></div>}
  {kind==="sales"&&<div className="metric-grid report-metrics"><div className="metric"><span>Recorded sales</span><strong>{money(total(sales),currency)}</strong><small>{sales.length} transactions</small></div><div className="metric"><span>Paid sales</span><strong>{money(total(sales.filter(row=>row.paymentStatus!=="credit")),currency)}</strong></div><div className="metric"><span>Credit sales</span><strong>{money(total(sales.filter(row=>row.paymentStatus==="credit")),currency)}</strong></div><div className="metric"><span>Customer receipts</span><strong>{money(total(payments),currency)}</strong></div></div>}
  {kind==="expenses"&&<div className="metric-grid report-metrics"><div className="metric"><span>Recorded expenses</span><strong>{money(total(expenses),currency)}</strong><small>{expenses.length} records</small></div><div className="metric"><span>Average expense</span><strong>{money(expenses.length?Math.round(total(expenses)/expenses.length):0,currency)}</strong></div></div>}
  {kind==="inventory"&&<div className="metric-grid report-metrics"><div className="metric"><span>Products</span><strong>{reportRows.length}</strong></div><div className="metric"><span>Low stock</span><strong>{products.filter(inBranch).filter(row=>row.quantity<=(row.reorderLevel??5)).length}</strong></div><div className="metric"><span>Units on hand</span><strong>{products.filter(inBranch).reduce((sum,row)=>sum+row.quantity,0).toLocaleString()}</strong></div></div>}
  <section className="panel report-table-panel"><div className="panel-title"><div><span className="eyebrow">REPORT DETAIL</span><h2>{reportNames[kind]}</h2></div><span className="chart-unit">{recordCount} rows</span></div>
   {!reportRows.length?<div className="chart-empty"><FileSpreadsheet/><p>No records match this report and its current filters.</p></div>:<div className="table-scroll"><table className="report-data-table"><thead><tr>{reportHeaders.map(header=><th key={header}>{header}</th>)}</tr></thead><tbody>{reportRows.map((row,index)=><tr key={index}>{row.map((cell,col)=><td key={col}>{String(cell??"")}</td>)}</tr>)}</tbody></table></div>}
  </section>
  <p className="muted report-disclaimer">Reports are generated from locally stored business records. Synchronize before using another device. PDF output uses your browser's print dialog. Employee activity reports read the cloud audit log when the signed-in role has permission. Scheduled delivery and cross-branch consolidation across separate business accounts require a server-side scheduler and reporting service; they are not active in this browser workspace.</p>
 </div>;
}
