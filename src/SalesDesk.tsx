import { useMemo, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { FileText, ClipboardList, Wallet, Plus, Printer } from "lucide-react";
import { db, type SalesDocument, type SalesDocumentLine } from "./lib/db";
import { useBusiness } from "./AuthGate";
import { money, dateLabel } from "./lib/format";

const id = () => crypto.randomUUID();
const ref = (prefix: string) => prefix + "-" + new Date().toISOString().slice(0,10).replace(/-/g,"") + "-" + id().slice(0,6).toUpperCase();

export default function SalesDesk() {
  const { businessId, defaultCurrency, branches, activeBranchId } = useBusiness();
  const branchId = activeBranchId === "all" ? branches.find(b=>b.is_primary)?.id : activeBranchId;
  const products = useLiveQuery(()=>db.products.where("businessId").equals(businessId).toArray(),[businessId],[]) ?? [];
  const customers = useLiveQuery(()=>db.customers.where("businessId").equals(businessId).toArray(),[businessId],[]) ?? [];
  const entries = useLiveQuery(()=>db.entries.where("businessId").equals(businessId).toArray(),[businessId],[]) ?? [];
  const docs = useLiveQuery(()=>db.salesDocuments.where("businessId").equals(businessId).reverse().sortBy("createdAt"),[businessId],[]) ?? [];
  const shifts = useLiveQuery(()=>db.cashShifts.where("businessId").equals(businessId).reverse().sortBy("openedAt"),[businessId],[]) ?? [];
  const openShift = shifts.find(s=>s.status==="open" && (s.branchId ?? "")===(branchId ?? ""));
  const [docType,setDocType]=useState<SalesDocument["type"]>("quotation");
  const [docCustomer,setDocCustomer]=useState("");
  const [docProduct,setDocProduct]=useState("");
  const [docQty,setDocQty]=useState("1");
  const [docPrice,setDocPrice]=useState("");
  const [docCurrency,setDocCurrency]=useState(defaultCurrency);
  const [docDiscount,setDocDiscount]=useState("0");
  const [docTax,setDocTax]=useState("0");
  const [docNotes,setDocNotes]=useState("");
  const [validUntil,setValidUntil]=useState("");
  const [lines,setLines]=useState<SalesDocumentLine[]>([]);
  const [openingFloat,setOpeningFloat]=useState("0");
  const [openingNote,setOpeningNote]=useState("");
  const [countedCash,setCountedCash]=useState("");
  const [closingNote,setClosingNote]=useState("");
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const subtotal=lines.reduce((n,l)=>n+l.lineTotalMinor,0);
  const discount=Math.round(Math.max(0,Number(docDiscount)||0)*100);
  const taxRate=Math.round(Math.max(0,Number(docTax)||0)*100);
  const tax=Math.round(Math.max(0,subtotal-discount)*taxRate/10000);
  const total=Math.max(0,subtotal-discount)+tax;
  const shiftEntries=useMemo(()=>openShift ? entries.filter(e=>e.shiftId===openShift.id) : [],[entries,openShift]);
  const expectedCash=(openShift?.openingFloatMinor ?? 0)+shiftEntries.filter(e=>e.paymentStatus!=="credit" && e.paymentMethod==="Cash" && e.kind==="sale").reduce((n,e)=>n+e.amountMinor,0)-shiftEntries.filter(e=>(e.kind==="refund" || e.kind==="expense") && e.paymentMethod==="Cash").reduce((n,e)=>n+e.amountMinor,0);
  function addLine(){
    const p=products.find(x=>x.id===docProduct);const q=Number(docQty);const price=Math.round(Number(docPrice)*100);
    if(!p||!Number.isFinite(q)||q<=0||!Number.isFinite(price)||price<0){setError("Choose a product and enter a valid quantity and unit price.");return;}
    if(p.currency!==docCurrency){setError("All document lines must use the selected document currency.");return;}
    setLines(current=>[...current,{productId:p.id,description:p.name,quantity:q,unitPriceMinor:price,lineTotalMinor:Math.round(q*price)}]);
    setDocProduct("");setDocQty("1");setDocPrice("");setError("");
  }
  async function saveDocument(event:FormEvent){
    event.preventDefault();setError("");setMessage("");
    if(!lines.length){setError("Add at least one item.");return;}
    if(discount>subtotal){setError("Discount cannot exceed the subtotal.");return;}
    if(Number(docTax)<0||Number(docTax)>100){setError("Tax must be between 0 and 100 percent.");return;}
    const now=new Date().toISOString();const typePrefix=docType==="quotation"?"QUO":docType==="proforma"?"PRO":"ORD";
    const doc:SalesDocument={id:id(),businessId,branchId, type:docType,reference:ref(typePrefix),status:"issued",customerId:docCustomer||undefined,currency:docCurrency,lines,subtotalMinor:subtotal,discountMinor:discount,taxRateBasisPoints:taxRate,taxMinor:tax,totalMinor:total,notes:docNotes.trim(),validUntil:validUntil||undefined,createdAt:now,updatedAt:now,syncStatus:"local"};
    await db.salesDocuments.add(doc);setLines([]);setDocNotes("");setDocDiscount("0");setDocTax("0");setDocCustomer("");setMessage(doc.reference+" saved.");
  }
  async function openRegister(event:FormEvent){
    event.preventDefault();setError("");if(openShift){setError("A register shift is already open for this branch.");return;}
    const amount=Math.round(Number(openingFloat)*100);if(!Number.isFinite(amount)||amount<0){setError("Enter a valid opening float.");return;}
    const now=new Date().toISOString();await db.cashShifts.add({id:id(),businessId,branchId,reference:ref("SHIFT"),openedAt:now,openingFloatMinor:amount,openingNote:openingNote.trim(),status:"open",syncStatus:"local"});setOpeningFloat("0");setOpeningNote("");setMessage("Cash register opened.");
  }
  async function closeRegister(event:FormEvent){
    event.preventDefault();if(!openShift)return;const counted=Math.round(Number(countedCash)*100);if(!Number.isFinite(counted)||counted<0){setError("Enter the physical cash counted.");return;}
    const difference=counted-expectedCash;await db.cashShifts.update(openShift.id,{status:"closed",closedAt:new Date().toISOString(),expectedCashMinor:expectedCash,countedCashMinor:counted,differenceMinor:difference,closingNote:closingNote.trim(),syncStatus:"local"});setCountedCash("");setClosingNote("");setMessage("Register shift closed and reconciled.");
  }
  function printDocument(doc:SalesDocument){
    const popup=window.open("","_blank","width=760,height=900");if(!popup){setError("Allow pop-ups to print documents.");return;}
    const esc=(s:string)=>s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]||c));
    const customer=customers.find(c=>c.id===doc.customerId);
    const rows=doc.lines.map(l=>"<tr><td>"+esc(l.description)+"</td><td>"+l.quantity+"</td><td>"+esc(money(l.unitPriceMinor,doc.currency))+"</td><td>"+esc(money(l.lineTotalMinor,doc.currency))+"</td></tr>").join("");
    popup.document.write("<!doctype html><html><head><title>"+esc(doc.reference)+"</title><style>body{font:14px Arial;color:#401B1B;max-width:760px;margin:40px auto}h1{letter-spacing:4px}table{width:100%;border-collapse:collapse;margin:28px 0}td,th{text-align:left;padding:12px;border-bottom:1px solid #ddd}.total{text-align:right;font-size:22px;font-weight:bold}.muted{color:#777}</style></head><body><h1>MOSAIC</h1><p class='muted'>"+esc(doc.type.toUpperCase())+" · "+esc(doc.reference)+"</p><h2>"+esc(customer?.name||"Customer")+"</h2><table><thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Total</th></tr></thead><tbody>"+rows+"</tbody></table><p>Subtotal: "+esc(money(doc.subtotalMinor,doc.currency))+"</p><p>Discount: "+esc(money(doc.discountMinor,doc.currency))+"</p><p>Tax: "+esc(money(doc.taxMinor,doc.currency))+"</p><p class='total'>Total: "+esc(money(doc.totalMinor,doc.currency))+"</p><p>"+esc(doc.notes)+"</p><script>window.onload=()=>window.print()</script></body></html>");popup.document.close();
  }
  return <div className="sales-desk">
    <section className="panel form-panel"><div className="panel-title"><div><span className="eyebrow">CASH CONTROL</span><h2>Register and shift reconciliation</h2></div><Wallet/></div>
      {openShift ? <><div className="backup-summary"><div><span>Shift reference</span><strong>{openShift.reference}</strong></div><div><span>Opened</span><strong>{dateLabel(openShift.openedAt)}</strong></div><div><span>Opening float</span><strong>{money(openShift.openingFloatMinor,defaultCurrency)}</strong></div><div><span>Expected cash</span><strong>{money(expectedCash,defaultCurrency)}</strong></div></div><form className="record-form" onSubmit={closeRegister}><label>Physical cash counted<input required type="number" min="0" step="0.01" value={countedCash} onChange={e=>setCountedCash(e.target.value)} placeholder="0.00"/></label><label>Closing notes<textarea rows={2} value={closingNote} onChange={e=>setClosingNote(e.target.value)}/></label><button className="button button-primary" type="submit">Close shift and reconcile</button></form></> :
      <form className="record-form" onSubmit={openRegister}><div className="form-grid"><label>Opening cash float<input required type="number" min="0" step="0.01" value={openingFloat} onChange={e=>setOpeningFloat(e.target.value)}/></label><label>Opening note<input value={openingNote} onChange={e=>setOpeningNote(e.target.value)} placeholder="Till handover or opening count"/></label></div><button className="button button-primary" type="submit">Open cash register</button></form>}
      {shifts.slice(0,8).map(s=><div className="entry-row" key={s.id}><div className="entry-main"><strong>{s.reference}</strong><small>{dateLabel(s.openedAt)} · {s.status}</small></div>{s.status==="closed"&&<strong>{money(s.differenceMinor??0,defaultCurrency)} variance</strong>}</div>)}
    </section>
    <section className="panel form-panel"><div className="panel-title"><div><span className="eyebrow">SALES DOCUMENTS</span><h2>Quotations, pro forma invoices and orders</h2></div><FileText/></div>
      <form className="record-form" onSubmit={saveDocument}>
        <div className="form-grid"><label>Document type<select value={docType} onChange={e=>setDocType(e.target.value as SalesDocument["type"])}><option value="quotation">Quotation</option><option value="proforma">Pro forma invoice</option><option value="order">Sales order</option></select></label><label>Customer<select value={docCustomer} onChange={e=>setDocCustomer(e.target.value)}><option value="">Walk-in / not assigned</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>
        <div className="form-grid"><label>Currency<select value={docCurrency} onChange={e=>setDocCurrency(e.target.value)}>{[...new Set([defaultCurrency,...products.map(p=>p.currency)])].map(c=><option key={c}>{c}</option>)}</select></label><label>Valid until<input type="date" value={validUntil} onChange={e=>setValidUntil(e.target.value)}/></label></div>
        <div className="form-grid"><label>Product<select value={docProduct} onChange={e=>{setDocProduct(e.target.value);const p=products.find(x=>x.id===e.target.value);if(p)setDocPrice((p.priceMinor/100).toFixed(2));}}><option value="">Choose item</option>{products.map(p=><option key={p.id} value={p.id}>{p.name} · {p.quantity} available</option>)}</select></label><label>Quantity<input type="number" min="0.001" step="0.001" value={docQty} onChange={e=>setDocQty(e.target.value)}/></label></div>
        <div className="form-grid"><label>Unit price<input type="number" min="0" step="0.01" value={docPrice} onChange={e=>setDocPrice(e.target.value)}/></label><button className="button button-outline" type="button" onClick={addLine}><Plus size={15}/> Add line</button></div>
        {lines.map((l,i)=><div className="entry-row" key={i}><div className="entry-main"><strong>{l.description}</strong><small>{l.quantity} × {money(l.unitPriceMinor,docCurrency)}</small></div><strong>{money(l.lineTotalMinor,docCurrency)}</strong><button type="button" className="icon-action" onClick={()=>setLines(current=>current.filter((_,n)=>n!==i))}>×</button></div>)}
        <div className="form-grid"><label>Discount amount<input type="number" min="0" step="0.01" value={docDiscount} onChange={e=>setDocDiscount(e.target.value)}/></label><label>Tax rate (%)<input type="number" min="0" max="100" step="0.01" value={docTax} onChange={e=>setDocTax(e.target.value)}/></label></div>
        <label>Notes<textarea rows={2} value={docNotes} onChange={e=>setDocNotes(e.target.value)}/></label>
        <div className="sale-calculation"><div><span>Subtotal</span><strong>{money(subtotal,docCurrency)}</strong></div><div><span>Discount</span><strong>−{money(discount,docCurrency)}</strong></div><div><span>Tax</span><strong>{money(tax,docCurrency)}</strong></div><div className="sale-calculation-total"><span>Total</span><strong>{money(total,docCurrency)}</strong></div></div>
        <button className="button button-primary" type="submit" disabled={!lines.length}>Save document</button>
      </form>
      {docs.length>0&&<div className="entry-list">{docs.map(doc=><div className="entry-row" key={doc.id}><div className="entry-main"><strong>{doc.reference} · {doc.type}</strong><small>{dateLabel(doc.createdAt)} · {doc.status} · {doc.lines.length} lines</small></div><strong>{money(doc.totalMinor,doc.currency)}</strong><button type="button" className="icon-action" aria-label="Print document" onClick={()=>printDocument(doc)}><Printer size={14}/></button></div>)}</div>}
    </section>
    {message&&<p className="sync-message" role="status">{message}</p>}{error&&<p className="form-error" role="alert">{error}</p>}
  </div>;
}
