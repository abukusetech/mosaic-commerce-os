import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type SyncQueueItem } from "./lib/db";
import { useBusiness } from "./AuthGate";
import { Search, Save, Trash2, Database, AlertTriangle } from "lucide-react";

const managedTables=[
 {id:"products",label:"Products and stock",remote:"products"},
 {id:"customers",label:"Customers",remote:"customers"},
 {id:"entries",label:"Sales, payments and expenses",remote:"commerce_entries"},
 {id:"suppliers",label:"Suppliers",remote:"suppliers"},
 {id:"purchaseOrders",label:"Purchase orders",remote:"purchase_orders"},
 {id:"inventoryMovements",label:"Stock movements",remote:"inventory_movements"},
 {id:"salesDocuments",label:"Quotations and sales documents",remote:"sales_documents"},
 {id:"cashShifts",label:"Cash register shifts",remote:"cash_register_shifts"},
 {id:"inventoryWarehouses",label:"Warehouses",remote:"inventory_warehouses"},
 {id:"inventoryBalances",label:"Warehouse stock balances",remote:"inventory_balances"},
 {id:"inventoryBatches",label:"Stock batches and expiry",remote:"inventory_batches"},
 {id:"inventorySerials",label:"Serial number records",remote:"inventory_serials"},
 {id:"inventoryTransfers",label:"Stock transfers",remote:"inventory_transfers"},
 {id:"stockCounts",label:"Stock counts",remote:"stock_counts"},
 {id:"customerGroups",label:"Customer groups",remote:"business_operational_records",recordType:"customer_group"},
 {id:"customerInteractions",label:"Customer communications",remote:"business_operational_records",recordType:"customer_interaction"},
 {id:"loyaltyTransactions",label:"Loyalty transactions",remote:"business_operational_records",recordType:"loyalty_transaction"},
 {id:"customerPrices",label:"Customer-specific prices",remote:"business_operational_records",recordType:"customer_price"},
 {id:"supplierInvoices",label:"Supplier invoices",remote:"business_operational_records",recordType:"supplier_invoice"},
 {id:"purchaseReturns",label:"Supplier returns",remote:"business_operational_records",recordType:"purchase_return"},
 {id:"supplierPriceQuotes",label:"Supplier price quotations",remote:"business_operational_records",recordType:"supplier_price_quote"},
 {id:"financialAccounts",label:"Financial accounts",remote:"business_operational_records",recordType:"financial_account"},
 {id:"financeBudgets",label:"Budgets",remote:"business_operational_records",recordType:"finance_budget"},
 {id:"bankReconciliations",label:"Bank reconciliations",remote:"business_operational_records",recordType:"bank_reconciliation"},
 {id:"financialPeriodCloses",label:"Financial period closes",remote:"business_operational_records",recordType:"financial_period_close"},
] as const;
type TableId=typeof managedTables[number]["id"];
type ManagedRecord={id:string;businessId:string;syncStatus?:"local"|"synced";[key:string]:unknown};
const summary=(row:ManagedRecord)=>String(row.name??row.description??row.reference??row.invoiceNumber??row.productName??row.serialNumber??row.id);
const safeJson=(value:unknown)=>JSON.stringify(value,null,2)??"{}";

export default function RecordManager(){
 const {businessId,role}=useBusiness();
 const [tableId,setTableId]=useState<TableId>("products");
 const [selectedId,setSelectedId]=useState("");
 const [search,setSearch]=useState("");
 const [draft,setDraft]=useState("");
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const canDelete=role==="owner"||role==="admin";
 if(!canDelete)return <section className="panel"><h2>Restricted record administration</h2><p className="muted">Full business record editing and permanent deletion are available to business owners and administrators.</p></section>;
 const tableInfo=managedTables.find(item=>item.id===tableId)!;
 const records=useLiveQuery(async()=>await (db.table(tableId) as any).where("businessId").equals(businessId).toArray() as ManagedRecord[],[businessId,tableId],[])??[];
 const filtered=useMemo(()=>records.filter(row=>(summary(row)+" "+row.id).toLowerCase().includes(search.toLowerCase())).sort((a,b)=>summary(a).localeCompare(summary(b))),[records,search]);
 const selected=records.find(row=>row.id===selectedId);
 useEffect(()=>{setSelectedId("");setDraft("");setMessage("");setError("");},[tableId]);
 useEffect(()=>{if(selected)setDraft(safeJson(selected));},[selectedId,selected?.id]);

 async function saveRecord(){
  setError("");setMessage("");
  let parsed:ManagedRecord;
  try{parsed=JSON.parse(draft) as ManagedRecord;}catch{return setError("The record is not valid JSON. Correct the formatting before saving.");}
  if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))return setError("A record must be a JSON object.");
  if(parsed.id!==selectedId)return setError("The record ID cannot be changed.");
  if(parsed.businessId!==businessId)return setError("The business ID cannot be changed.");
  if(!selected)return setError("Select a record before saving.");
  const next:ManagedRecord={...parsed,id:selected.id,businessId,syncStatus:"local"};
  if("updatedAt" in next)next.updatedAt=new Date().toISOString();
  setBusy(true);
  try{
   const oldQuantity=Number(selected.quantity??0),newQuantity=Number(next.quantity??0);
   if((tableId==="products"||tableId==="inventoryBalances")&&"quantity" in next&&oldQuantity!==newQuantity){
    if(newQuantity<0)throw new Error("Stock quantity cannot be negative.");
    const productId=tableId==="products"?selected.id:String(next.productId??"");
    const product=tableId==="products"?next:await db.products.get(productId);
    if(!product)throw new Error("The linked product for this stock balance was not found.");
    const now=new Date().toISOString();
    const movement={id:crypto.randomUUID(),businessId,productId,productName:String(product.name??"Product"),type:"adjustment" as const,quantityDelta:newQuantity-oldQuantity,note:"Manual stock correction through record management",occurredAt:now,createdAt:now,branchId:typeof next.branchId==="string"?next.branchId:undefined,warehouseId:typeof next.warehouseId==="string"?next.warehouseId:undefined,syncStatus:"local" as const};
    await db.transaction("rw",[db.table(tableId),db.inventoryMovements],async()=>{
     await (db.table(tableId) as any).put(next);
     await db.inventoryMovements.add(movement);
    });
   }else await (db.table(tableId) as any).put(next);
   setMessage("Record saved locally and queued for cloud synchronization.");
  }
  catch(e){setError(e instanceof Error?e.message:"Could not save this record.");}
  finally{setBusy(false);}
 }
 async function deleteRecord(){
  if(!selected||!canDelete)return;
  if(!window.confirm("Permanently delete this record? Linked records may retain their historical references. Export a backup before deleting important financial or stock records."))return;
  setBusy(true);setError("");setMessage("");
  try{
   const queueItem:SyncQueueItem={id:crypto.randomUUID(),businessId,table:tableInfo.remote as SyncQueueItem["table"],recordType:"recordType" in tableInfo?tableInfo.recordType:undefined,operation:"delete",recordId:selected.id,createdAt:new Date().toISOString()};
   await db.transaction("rw",[db.syncQueue,db.table(tableId)],async()=>{
    await (db.table(tableId) as any).delete(selected.id);
    await db.syncQueue.put(queueItem);
   });
   setSelectedId("");setDraft("");setMessage("Record deleted locally. The cloud deletion is queued for the next successful sync.");
  }catch(e){setError(e instanceof Error?e.message:"Could not delete this record.");}
  finally{setBusy(false);}
 }
 const categoryGroups=[
  {title:"Core records",ids:["products","customers","entries","suppliers","purchaseOrders"]},
  {title:"Inventory operations",ids:["inventoryMovements","inventoryWarehouses","inventoryBalances","inventoryBatches","inventorySerials","inventoryTransfers","stockCounts"]},
  {title:"Customer relationships",ids:["salesDocuments","cashShifts","customerGroups","customerInteractions","loyaltyTransactions","customerPrices"]},
  {title:"Procurement",ids:["supplierInvoices","purchaseReturns","supplierPriceQuotes"]},
  {title:"Finance",ids:["financialAccounts","financeBudgets","bankReconciliations","financialPeriodCloses"]},
 ] as const;
 return <div className="record-manager-page">
  <section className="record-manager-intro">
   <div><span className="eyebrow">BUSINESS DATA CONTROL</span><h2>Manage every business record</h2><p>Find, inspect, correct or remove records across your business. Changes are saved offline first and synchronized when you next use Sync records.</p></div>
   <div className="record-manager-intro-mark"><Database size={25}/><span>{managedTables.length} record categories</span></div>
  </section>
  <div className="record-manager-workspace">
   <aside className="record-manager-categories">
    <div className="record-manager-sidebar-heading"><span className="eyebrow">BROWSE RECORDS</span><strong>Categories</strong></div>
    {categoryGroups.map(group=><div className="record-manager-category-group" key={group.title}>
     <span>{group.title}</span>
     {group.ids.map(id=>{const item=managedTables.find(entry=>entry.id===id)!;return <button type="button" key={id} className={tableId===id?"active":""} onClick={()=>setTableId(id as TableId)}>{item.label}</button>;})}
    </div>)}
   </aside>
   <section className="record-manager-browser">
    <div className="record-manager-browser-head"><div><span className="eyebrow">RECORD BROWSER</span><h3>{tableInfo.label}</h3><small>{filtered.length} {filtered.length===1?"record":"records"} found</small></div></div>
    <label className="record-manager-search"><Search size={16}/><input aria-label="Search records" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by name, reference or ID"/></label>
    <div className="record-manager-list">{filtered.length?filtered.map(row=><button type="button" key={row.id} className={selectedId===row.id?"record-manager-item selected":"record-manager-item"} onClick={()=>setSelectedId(row.id)}><strong>{summary(row)}</strong><small>{row.id} · {row.syncStatus==="synced"?"Cloud synced":"Local / pending sync"}</small></button>):<div className="record-manager-empty"><Database size={22}/><strong>No records found</strong><p>{search?"Try a different search term.":"Records in this category will appear here."}</p></div>}</div>
   </section>
   <section className="record-manager-editor"><div className="record-manager-editor-head"><div><span className="eyebrow">RECORD EDITOR</span><h3>{selected?summary(selected):"Select a record"}</h3></div>{selected&&<span className="record-manager-selected-tag">Selected</span>}</div>
    {selected?<><p className="muted">Inspect and edit the record data. Keep the existing record ID and business ID unchanged. Nested line items and structured values remain editable in JSON format.</p><label className="record-json-label">Record data<textarea className="record-json-editor" spellCheck={false} value={draft} onChange={e=>setDraft(e.target.value)} rows={20}/></label><div className="backup-actions"><button type="button" className="button button-primary" disabled={busy} onClick={()=>void saveRecord()}><Save size={15}/> Save changes</button><button type="button" className="button button-outline" disabled={busy||!canDelete} onClick={()=>void deleteRecord()}><Trash2 size={15}/> Delete record</button></div></>:<div className="record-manager-editor-empty"><Database size={27}/><strong>Nothing selected yet</strong><p>Choose a record from the list to inspect or edit it.</p></div>}
   </section>
  </div>
  {!canDelete&&<div className="backup-notice"><strong>Deletion access is restricted</strong><p>Only business owners and administrators can permanently delete records. Ask an administrator if a record needs removal.</p></div>}
  <div className="backup-notice"><strong><AlertTriangle size={15}/> Financial and inventory records</strong><p>Editing historical sales, refunds, stock movements or closed periods can change management reports. Keep an independent backup and make corrections only when the source document supports the change. This editor does not bypass business-level database permissions.</p></div>
  {message&&<p className="auth-message" role="status">{message}</p>}{error&&<p className="form-error" role="alert">{error}</p>}
 </div>;
}
