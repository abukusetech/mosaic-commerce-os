import { useMemo, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { FileText, ClipboardList, Wallet, Plus, Printer } from "lucide-react";
import { db, type SalesDocument, type SalesDocumentLine } from "./lib/db";
import { useBusiness } from "./AuthGate";
import { money, dateLabel } from "./lib/format";
import { supabase } from "./lib/supabase";

const id = () => crypto.randomUUID();
const ref = (prefix: string) => prefix + "-" + new Date().toISOString().slice(0,10).replace(/-/g,"") + "-" + id().slice(0,6).toUpperCase();

export default function SalesDesk() {
  const { businessId, businessName, defaultCurrency, branches, activeBranchId } = useBusiness();
  const branchId = activeBranchId === "all" ? branches.find(b=>b.is_primary)?.id : activeBranchId;
  const products = useLiveQuery(()=>db.products.where("businessId").equals(businessId).toArray(),[businessId],[]) ?? [];
  const customers = useLiveQuery(()=>db.customers.where("businessId").equals(businessId).toArray(),[businessId],[]) ?? [];
  const entries = useLiveQuery(()=>db.entries.where("businessId").equals(businessId).toArray(),[businessId],[]) ?? [];
  const customerPrices = useLiveQuery(()=>db.customerPrices.where("businessId").equals(businessId).toArray(),[businessId],[]) ?? [];
  const customerGroups = useLiveQuery(()=>db.customerGroups.where("businessId").equals(businessId).toArray(),[businessId],[]) ?? [];
  const docs = useLiveQuery(()=>db.salesDocuments.where("businessId").equals(businessId).reverse().sortBy("createdAt"),[businessId],[]) ?? [];
  const shifts = useLiveQuery(()=>db.cashShifts.where("businessId").equals(businessId).reverse().sortBy("openedAt"),[businessId],[]) ?? [];
  const openShift = shifts.find(s=>s.status==="open" && (s.branchId ?? "")===(branchId ?? ""));
  const [posProduct,setPosProduct]=useState("");
  const [posBarcode,setPosBarcode]=useState("");
  const [posQuantity,setPosQuantity]=useState("1");
  const [posCart,setPosCart]=useState<{productId:string;productName:string;quantity:number;unitPriceMinor:number;currency:string}[]>([]);
  const [posCustomer,setPosCustomer]=useState("");
  const [posPayment,setPosPayment]=useState("Cash");
  const [posStatus,setPosStatus]=useState<"paid"|"credit">("paid");
  const [posDueDate,setPosDueDate]=useState("");
  const [posDiscount,setPosDiscount]=useState("0");
  const [posTax,setPosTax]=useState("0");
  const [posPromotion,setPosPromotion]=useState("");
  const posCurrency=posCart[0]?.currency ?? defaultCurrency;
  const effectiveCustomerPrice=(product:{id:string;priceMinor:number})=>{const special=customerPrices.find(row=>!row.archived&&row.customerId===posCustomer&&row.productId===product.id);if(special)return special.unitPriceMinor;const customer=customers.find(row=>row.id===posCustomer);const group=customerGroups.find(row=>row.id===customer?.groupId);return group?.discountPercent?Math.round(product.priceMinor*(1-group.discountPercent/100)):product.priceMinor;};
  const posSubtotal=posCart.reduce((n,l)=>n+Math.round(l.quantity*l.unitPriceMinor),0);
  const posDiscountMinor=Math.round(Math.max(0,Number(posDiscount)||0)*100);
  const posTaxBasis=Math.round(Math.max(0,Number(posTax)||0)*100);
  const posTaxMinor=Math.round(Math.max(0,posSubtotal-posDiscountMinor)*posTaxBasis/10000);
  const posTotal=Math.max(0,posSubtotal-posDiscountMinor)+posTaxMinor;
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
  const expectedCash=(openShift?.openingFloatMinor ?? 0)+shiftEntries.filter(e=>e.currency===openShift?.currency && e.paymentMethod==="Cash" && (e.kind==="sale" && e.paymentStatus!=="credit" || e.kind==="payment")).reduce((n,e)=>n+e.amountMinor,0)-shiftEntries.filter(e=>e.currency===openShift?.currency && (e.kind==="refund" || e.kind==="expense" || e.kind==="supplier_payment") && e.paymentMethod==="Cash").reduce((n,e)=>n+e.amountMinor,0);
  function resolvePosBarcode(value:string){
    const code=value.trim().toLowerCase();if(!code)return;
    const product=products.find(p=>p.sku.trim().toLowerCase()===code||(p.barcode??"").trim().toLowerCase()===code);
    if(!product){setError("No product matches barcode or SKU "+value.trim()+".");return;}
    if(posCart.length&&posCart[0].currency!==product.currency){setError("This product uses a different currency from the current POS cart.");return;}
    setPosCart(current=>{const existing=current.find(line=>line.productId===product.id);return existing?current.map(line=>line.productId===product.id?{...line,quantity:line.quantity+Math.max(1,Number(posQuantity)||1)}:line):[...current,{productId:product.id,productName:product.name,quantity:Math.max(1,Number(posQuantity)||1),unitPriceMinor:effectiveCustomerPrice(product),currency:product.currency}];});
    setPosBarcode("");setPosQuantity("1");setError("");
  }
  function addPosItem(){
    const product=products.find(p=>p.id===posProduct);const quantity=Number(posQuantity);
    if(!product||!Number.isFinite(quantity)||quantity<=0){setError("Choose a product and enter a valid quantity.");return;}
    if(posCart.length&&posCart[0].currency!==product.currency){setError("A POS sale must use one currency. Remove the other items or choose matching currency products.");return;}
    setPosCart(current=>{const existing=current.find(l=>l.productId===product.id);return existing?current.map(l=>l.productId===product.id?{...l,quantity:l.quantity+quantity}:l):[...current,{productId:product.id,productName:product.name,quantity,unitPriceMinor:effectiveCustomerPrice(product),currency:product.currency}];});
    setPosProduct("");setPosQuantity("1");setError("");
  }
  async function completePosSale(event:FormEvent){
    event.preventDefault();setError("");setMessage("");
    if(!posCart.length){setError("Add at least one product to the sale.");return;}
    if(posDiscountMinor>posSubtotal){setError("Discount cannot exceed the sale subtotal.");return;}
    if(Number(posTax)<0||Number(posTax)>100){setError("Tax must be between 0 and 100 percent.");return;}
    if(posStatus==="credit"&&!posCustomer){setError("Select a customer for a credit sale.");return;}
     if(posStatus==="credit"&&(!posDueDate||posDueDate<new Date().toISOString().slice(0,10))){setError("Set a due date today or later for this credit sale.");return;}
    if(posPayment==="Cash"&&posStatus!=="credit"&&!openShift){setError("Open the cash register before recording a cash sale.");return;}
    if(posPayment==="Cash"&&posStatus!=="credit"&&openShift&&openShift.currency!==posCurrency){setError("The POS currency must match the open register currency ("+openShift.currency+").");return;}
    const now=new Date().toISOString();const saleId=id();const receiptReference=ref("MOS");
    try{
      await db.transaction("rw",[db.entries,db.products,db.inventoryMovements,db.cashShifts,db.inventoryBatches,db.inventorySerials,db.inventoryBalances],async()=>{
        const currentProducts=await Promise.all(posCart.map(line=>db.products.get(line.productId)));
        for(let i=0;i<posCart.length;i++){
          const product=currentProducts[i];const line=posCart[i];
          if(!product||product.businessId!==businessId)throw new Error("A product in this cart is no longer available.");
          if(product.quantity<line.quantity)throw new Error("Insufficient stock for "+product.name+". Available: "+product.quantity+" "+product.unit+".");
          if((product.branchId??branchId)!==branchId)throw new Error(product.name+" belongs to another branch.");
          if(product.trackingMode==="batch"){const lots=await db.inventoryBatches.where("businessId").equals(businessId).filter(batch=>batch.productId===product.id&&batch.quantity>0&&(!batch.expiryDate||batch.expiryDate>=now.slice(0,10))).toArray();if(lots.reduce((sum,b)=>sum+b.quantity,0)<line.quantity)throw new Error("Unexpired tracked batch stock is insufficient for "+product.name+".");}
          if(product.trackingMode==="serial"){if(!Number.isInteger(line.quantity))throw new Error("Serial-tracked products must be sold in whole units.");const available=await db.inventorySerials.where("businessId").equals(businessId).filter(serial=>serial.productId===product.id&&serial.status==="available").count();if(available<line.quantity)throw new Error("Not enough available serial numbers for "+product.name+".");}
        }
        const saleSerialIdsByProduct=new Map<string,string[]>();
        for(let i=0;i<posCart.length;i++){
          const product=currentProducts[i]!;const line=posCart[i];
          if(product.trackingMode==="batch"){let remaining=line.quantity;const lots=await db.inventoryBatches.where("businessId").equals(businessId).filter(batch=>batch.productId===product.id&&batch.quantity>0&&(!batch.expiryDate||batch.expiryDate>=now.slice(0,10))).toArray();lots.sort((a,b)=>(a.expiryDate??"9999-12-31").localeCompare(b.expiryDate??"9999-12-31")||a.receivedAt.localeCompare(b.receivedAt));for(const batch of lots){if(remaining<=0)break;const used=Math.min(batch.quantity,remaining);await db.inventoryBatches.update(batch.id,{quantity:batch.quantity-used,syncStatus:"local"});remaining-=used;}}
          if(product.trackingMode==="serial"){const available=await db.inventorySerials.where("businessId").equals(businessId).filter(serial=>serial.productId===product.id&&serial.status==="available").toArray();const selected=available.slice(0,line.quantity);saleSerialIdsByProduct.set(product.id,selected.map(serial=>serial.id));for(const serial of selected)await db.inventorySerials.update(serial.id,{status:"sold",syncStatus:"local"});}
          let toAllocate=line.quantity;const balances=await db.inventoryBalances.where("businessId").equals(businessId).filter(balance=>balance.productId===product.id&&balance.quantity>0).toArray();for(const balance of balances){if(toAllocate<=0)break;const used=Math.min(balance.quantity,toAllocate);await db.inventoryBalances.update(balance.id,{quantity:balance.quantity-used,updatedAt:now,syncStatus:"local"});toAllocate-=used;}
          await db.products.update(product.id,{quantity:product.quantity-line.quantity,updatedAt:now,syncStatus:"local"});
          await db.inventoryMovements.add({id:id(),businessId,branchId:product.branchId??branchId,productId:product.id,productName:product.name,type:"sale",quantityDelta:-line.quantity,note:"POS sale "+receiptReference,occurredAt:now,createdAt:now,syncStatus:"local"});
        }
        await db.entries.add({id:saleId,businessId,branchId,shiftId:openShift?.id,kind:"sale",description:"POS sale · "+posCart.map(l=>l.productName).join(", "),category:posCart.length===1?(products.find(p=>p.id===posCart[0].productId)?.category||"Sales revenue"):"Mixed sales",amountMinor:posTotal,subtotalMinor:posSubtotal,discountMinor:posDiscountMinor,taxRateBasisPoints:posTaxBasis,taxMinor:posTaxMinor,receiptReference,currency:posCurrency,createdAt:now,syncStatus:"local",customerId:posCustomer||undefined,paymentMethod:posPayment,dueDate:posStatus==="credit"?posDueDate:undefined,paymentStatus:posStatus,promotionLabel:posPromotion.trim()||undefined,saleLines:posCart.map(l=>({productId:l.productId,productName:l.productName,quantity:l.quantity,unitPriceMinor:l.unitPriceMinor,serialIds:saleSerialIdsByProduct.get(l.productId)}))});
      });
      setMessage("Sale "+receiptReference+" recorded. Receipt is available in the business ledger.");
      setPosCart([]);setPosCustomer("");setPosDiscount("0");setPosTax("0");setPosPromotion("");
    }catch(reason){setError(reason instanceof Error?reason.message:"The POS sale could not be completed.");}
  }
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
    if(lines.some(line=>products.find(product=>product.id===line.productId)?.currency!==docCurrency)){setError("All document items must match the selected document currency.");return;}
    if(discount>subtotal){setError("Discount cannot exceed the subtotal.");return;}
    if(Number(docTax)<0||Number(docTax)>100){setError("Tax must be between 0 and 100 percent.");return;}
    const now=new Date().toISOString();const typePrefix=docType==="quotation"?"QUO":docType==="proforma"?"PRO":"ORD";
    const doc:SalesDocument={id:id(),businessId,branchId, type:docType,reference:ref(typePrefix),status:"issued",customerId:docCustomer||undefined,currency:docCurrency,lines,subtotalMinor:subtotal,discountMinor:discount,taxRateBasisPoints:taxRate,taxMinor:tax,totalMinor:total,notes:docNotes.trim(),validUntil:validUntil||undefined,createdAt:now,updatedAt:now,syncStatus:"local"};
    await db.salesDocuments.add(doc);setLines([]);setDocNotes("");setDocDiscount("0");setDocTax("0");setDocCustomer("");setMessage(doc.reference+" saved.");
  }
  async function openRegister(event:FormEvent){
    event.preventDefault();setError("");if(openShift){setError("A register shift is already open for this branch.");return;}
    const amount=Math.round(Number(openingFloat)*100);if(!Number.isFinite(amount)||amount<0){setError("Enter a valid opening float.");return;}
    const now=new Date().toISOString();await db.cashShifts.add({id:id(),businessId,branchId,reference:ref("SHIFT"),currency:defaultCurrency,openedAt:now,openingFloatMinor:amount,openingNote:openingNote.trim(),status:"open",syncStatus:"local"});setOpeningFloat("0");setOpeningNote("");setMessage("Cash register opened.");
  }
  async function closeRegister(event:FormEvent){
    event.preventDefault();if(!openShift)return;const counted=Math.round(Number(countedCash)*100);if(!Number.isFinite(counted)||counted<0){setError("Enter the physical cash counted.");return;}
    const difference=counted-expectedCash;await db.cashShifts.update(openShift.id,{status:"closed",closedAt:new Date().toISOString(),expectedCashMinor:expectedCash,countedCashMinor:counted,differenceMinor:difference,closingNote:closingNote.trim(),syncStatus:"local"});setCountedCash("");setClosingNote("");setMessage("Register shift closed and reconciled.");
  }
  async function printDocument(doc:SalesDocument){
    const {data:businessProfile}=supabase?await supabase.from("businesses").select("address,contact_phone,contact_email,tax_identifier,logo_url,receipt_footer,invoice_prefix,locale,timezone,date_format,number_format").eq("id",doc.businessId).maybeSingle():{data:null};
    const popup=window.open("","_blank","width=760,height=900");if(!popup){setError("Allow pop-ups to print documents.");return;}
    const esc=(s:string)=>s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]||c));
    const customer=customers.find(c=>c.id===doc.customerId);
    const reference=doc.type==="quotation"?doc.reference:(businessProfile?.invoice_prefix||"")+doc.reference;
    const docMoney=(amount:number,code:string)=>new Intl.NumberFormat(businessProfile?.number_format||"en-KE",{style:"currency",currency:code,maximumFractionDigits:2}).format(amount/100);
    const rows=doc.lines.map(l=>"<tr><td>"+esc(l.description)+"</td><td>"+l.quantity+"</td><td>"+esc(docMoney(l.unitPriceMinor,doc.currency))+"</td><td>"+esc(docMoney(l.lineTotalMinor,doc.currency))+"</td></tr>").join("");
    const logo=businessProfile?.logo_url?"<img class='logo' src='"+esc(businessProfile.logo_url)+"' alt='Business logo'>":"";
    const contact=[businessProfile?.address,businessProfile?.contact_phone,businessProfile?.contact_email,businessProfile?.tax_identifier?"Tax ID "+businessProfile.tax_identifier:""].filter(Boolean).map(v=>esc(String(v))).join(" · ");
    const footer=businessProfile?.receipt_footer?esc(businessProfile.receipt_footer):"";
    const dateText=new Date(doc.createdAt).toLocaleString(businessProfile?.locale||"en-KE",{timeZone:businessProfile?.timezone||"Africa/Nairobi"});
    popup.document.write("<!doctype html><html><head><title>"+esc(reference)+"</title><style>body{font:14px Arial;color:#401B1B;max-width:760px;margin:40px auto}h1{letter-spacing:4px}.logo{display:block;max-width:160px;max-height:75px;object-fit:contain}table{width:100%;border-collapse:collapse;margin:28px 0}td,th{text-align:left;padding:12px;border-bottom:1px solid #ddd}.total{text-align:right;font-size:22px;font-weight:bold}.muted{color:#777}.footer{margin-top:38px;text-align:center;color:#777;font-size:12px}</style></head><body>"+logo+"<h1>MOSAIC</h1><p class='muted'>"+esc(businessName)+"<br>"+contact+"</p><p class='muted'>"+esc(doc.type.toUpperCase())+" · "+esc(reference)+" · "+esc(dateText)+"</p><h2>"+esc(customer?.name||"Customer")+"</h2><table><thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Total</th></tr></thead><tbody>"+rows+"</tbody></table><p>Subtotal: "+esc(docMoney(doc.subtotalMinor,doc.currency))+"</p><p>Discount: "+esc(docMoney(doc.discountMinor,doc.currency))+"</p><p>Tax: "+esc(docMoney(doc.taxMinor,doc.currency))+"</p><p class='total'>Total: "+esc(docMoney(doc.totalMinor,doc.currency))+"</p><p>"+esc(doc.notes)+"</p><p class='footer'>"+footer+"</p><script>window.onload=()=>window.print()</script></body></html>");popup.document.close();
  }

  return <div className="sales-desk">
    <section className="panel form-panel"><div className="panel-title"><div><span className="eyebrow">POINT OF SALE</span><h2>Quick checkout</h2></div><ClipboardList/></div>
      <form className="record-form" onSubmit={completePosSale}>
        <label>Scan barcode / enter SKU<input value={posBarcode} onChange={e=>setPosBarcode(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();resolvePosBarcode(posBarcode);}}} placeholder="Scan barcode or type SKU"/></label>
        <div className="form-grid"><label>Product<select value={posProduct} onChange={e=>setPosProduct(e.target.value)}><option value="">Scan or select product</option>{products.map(p=><option key={p.id} value={p.id}>{p.name} · {p.quantity} available · {money(p.priceMinor,p.currency)}</option>)}</select></label><label>Quantity<input type="number" min="0.001" step="0.001" value={posQuantity} onChange={e=>setPosQuantity(e.target.value)}/></label></div>
        <button className="button button-outline" type="button" onClick={addPosItem} disabled={!posProduct}><Plus size={15}/> Add to cart</button>
        {posCart.map((line,index)=><div className="entry-row" key={line.productId}><div className="entry-main"><strong>{line.productName}</strong><small>{line.quantity} × {money(line.unitPriceMinor,line.currency)}</small></div><strong>{money(Math.round(line.quantity*line.unitPriceMinor),line.currency)}</strong><button type="button" className="icon-action" aria-label="Remove item" onClick={()=>setPosCart(current=>current.filter((_,i)=>i!==index))}>×</button></div>)}
        <div className="form-grid"><label>Customer<select value={posCustomer} onChange={e=>{const customerId=e.target.value;setPosCustomer(customerId);setPosCart(current=>current.map(line=>{const product=products.find(row=>row.id===line.productId);if(!product)return line;const special=customerPrices.find(row=>!row.archived&&row.customerId===customerId&&row.productId===product.id);const customer=customers.find(row=>row.id===customerId);const group=customerGroups.find(row=>row.id===customer?.groupId);const unitPriceMinor=special?.unitPriceMinor??(group?.discountPercent?Math.round(product.priceMinor*(1-group.discountPercent/100)):product.priceMinor);return {...line,unitPriceMinor};}));}}><option value="">Walk-in customer</option>{customers.map(customer=><option key={customer.id} value={customer.id}>{customer.name}</option>)}</select></label><label>Payment method<select value={posPayment} onChange={e=>setPosPayment(e.target.value)}>{["Cash","Mobile money","Card","Bank transfer","Other"].map(x=><option key={x}>{x}</option>)}</select></label></div>
        <div className="form-grid"><label>Payment status<select value={posStatus} onChange={e=>setPosStatus(e.target.value as "paid"|"credit")}><option value="paid">Paid</option><option value="credit">On credit</option></select></label>{posStatus==="credit"&&<label>Payment due date<input type="date" min={new Date().toISOString().slice(0,10)} required value={posDueDate} onChange={e=>setPosDueDate(e.target.value)}/></label>}<label>Discount amount<input type="number" min="0" step="0.01" value={posDiscount} onChange={e=>setPosDiscount(e.target.value)}/></label></div>
        <label>Tax rate (%)<input type="number" min="0" max="100" step="0.01" value={posTax} onChange={e=>setPosTax(e.target.value)}/></label>
        <label>Promotion / voucher reference (optional)<input value={posPromotion} onChange={e=>setPosPromotion(e.target.value)} placeholder="Promotion name or code"/></label>
        <div className="sale-calculation"><div><span>Subtotal</span><strong>{money(posSubtotal,posCurrency)}</strong></div><div><span>Discount</span><strong>−{money(posDiscountMinor,posCurrency)}</strong></div><div><span>Tax</span><strong>{money(posTaxMinor,posCurrency)}</strong></div><div className="sale-calculation-total"><span>Total due</span><strong>{money(posTotal,posCurrency)}</strong></div></div>
        <button className="button button-primary" type="submit" disabled={!posCart.length}>Complete sale</button>
      </form>
    </section>
    <section className="panel form-panel"><div className="panel-title"><div><span className="eyebrow">CASH CONTROL</span><h2>Register and shift reconciliation</h2></div><Wallet/></div>
      {openShift ? <><div className="backup-summary"><div><span>Shift reference</span><strong>{openShift.reference}</strong></div><div><span>Opened</span><strong>{dateLabel(openShift.openedAt)}</strong></div><div><span>Opening float</span><strong>{money(openShift.openingFloatMinor,openShift.currency)}</strong></div><div><span>Expected cash</span><strong>{money(expectedCash,openShift.currency)}</strong></div></div><form className="record-form" onSubmit={closeRegister}><label>Physical cash counted<input required type="number" min="0" step="0.01" value={countedCash} onChange={e=>setCountedCash(e.target.value)} placeholder="0.00"/></label><label>Closing notes<textarea rows={2} value={closingNote} onChange={e=>setClosingNote(e.target.value)}/></label><button className="button button-primary" type="submit">Close shift and reconcile</button></form></> :
      <form className="record-form" onSubmit={openRegister}><div className="form-grid"><label>Opening cash float<input required type="number" min="0" step="0.01" value={openingFloat} onChange={e=>setOpeningFloat(e.target.value)}/></label><label>Opening note<input value={openingNote} onChange={e=>setOpeningNote(e.target.value)} placeholder="Till handover or opening count"/></label></div><button className="button button-primary" type="submit">Open cash register</button></form>}
      {shifts.slice(0,8).map(s=><div className="entry-row" key={s.id}><div className="entry-main"><strong>{s.reference}</strong><small>{dateLabel(s.openedAt)} · {s.status}</small></div>{s.status==="closed"&&<strong>{money(s.differenceMinor??0,s.currency)} variance</strong>}</div>)}
    </section>
    <section className="panel form-panel"><div className="panel-title"><div><span className="eyebrow">SALES DOCUMENTS</span><h2>Quotations, pro forma invoices and orders</h2></div><FileText/></div>
      <form className="record-form" onSubmit={saveDocument}>
        <div className="form-grid"><label>Document type<select value={docType} onChange={e=>setDocType(e.target.value as SalesDocument["type"])}><option value="quotation">Quotation</option><option value="proforma">Pro forma invoice</option><option value="order">Sales order</option></select></label><label>Customer<select value={docCustomer} onChange={e=>{const customerId=e.target.value;setDocCustomer(customerId);setLines(current=>current.map(line=>{if(!line.productId)return line;const product=products.find(row=>row.id===line.productId);if(!product)return line;const special=customerPrices.find(row=>!row.archived&&row.customerId===customerId&&row.productId===product.id);const customer=customers.find(row=>row.id===customerId);const group=customerGroups.find(row=>row.id===customer?.groupId);const unitPriceMinor=special?.unitPriceMinor??(group?.discountPercent?Math.round(product.priceMinor*(1-group.discountPercent/100)):product.priceMinor);return {...line,unitPriceMinor,lineTotalMinor:Math.round(line.quantity*unitPriceMinor)};}));}}><option value="">Walk-in / not assigned</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>
        <div className="form-grid"><label>Currency<select value={docCurrency} onChange={e=>setDocCurrency(e.target.value)}>{[...new Set([defaultCurrency,...products.map(p=>p.currency)])].map(c=><option key={c}>{c}</option>)}</select></label><label>Valid until<input type="date" value={validUntil} onChange={e=>setValidUntil(e.target.value)}/></label></div>
        <div className="form-grid"><label>Product<select value={docProduct} onChange={e=>{setDocProduct(e.target.value);const p=products.find(x=>x.id===e.target.value);if(p){const special=customerPrices.find(row=>!row.archived&&row.customerId===docCustomer&&row.productId===p.id);const customer=customers.find(row=>row.id===docCustomer);const group=customerGroups.find(row=>row.id===customer?.groupId);const effective=special?.unitPriceMinor??(group?.discountPercent?Math.round(p.priceMinor*(1-group.discountPercent/100)):p.priceMinor);setDocPrice((effective/100).toFixed(2));}}}><option value="">Choose item</option>{products.map(p=><option key={p.id} value={p.id}>{p.name} · {p.quantity} available</option>)}</select></label><label>Quantity<input type="number" min="0.001" step="0.001" value={docQty} onChange={e=>setDocQty(e.target.value)}/></label></div>
        <div className="form-grid"><label>Unit price<input type="number" min="0" step="0.01" value={docPrice} onChange={e=>setDocPrice(e.target.value)}/></label><button className="button button-outline" type="button" onClick={addLine}><Plus size={15}/> Add line</button></div>
        {lines.map((l,i)=><div className="entry-row" key={i}><div className="entry-main"><strong>{l.description}</strong><small>{l.quantity} × {money(l.unitPriceMinor,docCurrency)}</small></div><strong>{money(l.lineTotalMinor,docCurrency)}</strong><button type="button" className="icon-action" onClick={()=>setLines(current=>current.filter((_,n)=>n!==i))}>×</button></div>)}
        <div className="form-grid"><label>Discount amount<input type="number" min="0" step="0.01" value={docDiscount} onChange={e=>setDocDiscount(e.target.value)}/></label><label>Tax rate (%)<input type="number" min="0" max="100" step="0.01" value={docTax} onChange={e=>setDocTax(e.target.value)}/></label></div>
        <label>Notes<textarea rows={2} value={docNotes} onChange={e=>setDocNotes(e.target.value)}/></label>
        <div className="sale-calculation"><div><span>Subtotal</span><strong>{money(subtotal,docCurrency)}</strong></div><div><span>Discount</span><strong>−{money(discount,docCurrency)}</strong></div><div><span>Tax</span><strong>{money(tax,docCurrency)}</strong></div><div className="sale-calculation-total"><span>Total</span><strong>{money(total,docCurrency)}</strong></div></div>
        <button className="button button-primary" type="submit" disabled={!lines.length}>Save document</button>
      </form>
      {docs.length>0&&<div className="entry-list">{docs.map(doc=><div className="entry-row" key={doc.id}><div className="entry-main"><strong>{doc.reference} · {doc.type}</strong><small>{dateLabel(doc.createdAt)} · {doc.status} · {doc.lines.length} lines</small></div><strong>{money(doc.totalMinor,doc.currency)}</strong><select aria-label={"Update "+doc.reference+" status"} value={doc.status} onChange={e=>void db.salesDocuments.update(doc.id,{status:e.target.value as SalesDocument["status"],updatedAt:new Date().toISOString(),syncStatus:"local"})}><option value="draft">Draft</option><option value="issued">Issued</option><option value="accepted">Accepted</option><option value="cancelled">Cancelled</option></select><button type="button" className="icon-action" aria-label="Print document" onClick={()=>printDocument(doc)}><Printer size={14}/></button></div>)}</div>}
    </section>
    {message&&<p className="sync-message" role="status">{message}</p>}{error&&<p className="form-error" role="alert">{error}</p>}
  </div>;
}
