import { useMemo, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Truck, ClipboardList, PackageCheck, Trash2, CreditCard } from "lucide-react";
import { db, type Supplier, type PurchaseOrder, type PurchaseOrderLine } from "./lib/db";
import { money, dateLabel } from "./lib/format";
import { queueRemoteDelete } from "./lib/sync";
import { useBusiness } from "./AuthGate";

type DraftLine = { productId: string; quantity: string; unitCost: string };
const blankLine = (): DraftLine => ({ productId: "", quantity: "1", unitCost: "" });
const makeId = () => crypto.randomUUID();

export default function Procurement() {
  const { businessId, enabledCurrencies, defaultCurrency, role, canApproveTransactions, branches, activeBranchId } = useBusiness();
  const [tab, setTab] = useState<"orders" | "suppliers">("orders");
  const [supplierName, setSupplierName] = useState("");
  const [supplierContact, setSupplierContact] = useState("");
  const [supplierPhone, setSupplierPhone] = useState("");
  const [supplierEmail, setSupplierEmail] = useState("");
  const [supplierAddress, setSupplierAddress] = useState("");
  const [supplierNotes, setSupplierNotes] = useState("");
  const [selectedSupplier, setSelectedSupplier] = useState("");
  const [currency, setCurrency] = useState(defaultCurrency);
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([blankLine()]);
  const [error, setError] = useState("");
  const [paymentOrderId, setPaymentOrderId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [paymentNote, setPaymentNote] = useState("");
  const suppliers = useLiveQuery(() => db.suppliers.where("businessId").equals(businessId).sortBy("name"), [businessId], []);
  const orders = useLiveQuery(() => db.purchaseOrders.where("businessId").equals(businessId).toArray().then(rows => rows.sort((a,b) => b.createdAt.localeCompare(a.createdAt))), [businessId], []);
  const products = useLiveQuery(() => db.products.where("businessId").equals(businessId).sortBy("name"), [businessId], []);
  const ledgerEntries = useLiveQuery(() => db.entries.where("businessId").equals(businessId).toArray(), [businessId], []);
  const purchaseReturns = useLiveQuery(() => db.purchaseReturns.where("businessId").equals(businessId).toArray(), [businessId], []);
  const primaryBranchId = branches.find(branch=>branch.is_primary)?.id ?? branches[0]?.id ?? "";
  const branchId = (activeBranchId === "all" ? primaryBranchId : activeBranchId) || undefined;
  const inBranch = <T extends {branchId?:string}>(rows:T[]) => activeBranchId === "all" ? rows : rows.filter(row=>(row.branchId ?? primaryBranchId)===activeBranchId);
  const people = inBranch(suppliers ?? []);
  const purchaseOrders = inBranch(orders ?? []);
  const stock = inBranch(products ?? []);
  const allSupplierPayments = (ledgerEntries ?? []).filter(entry => entry.kind === "supplier_payment");
  const supplierPayments = inBranch(allSupplierPayments);
  const orderTotalMinor = (order: PurchaseOrder) => order.lines.reduce((sum, line) => sum + Math.round(line.quantity * line.unitCostMinor), 0);
  const orderPaidMinor = (order: PurchaseOrder) => supplierPayments.filter(payment => payment.purchaseOrderId === order.id).reduce((sum, payment) => sum + payment.amountMinor, 0);
  const returnedValue=(orderId:string)=>(purchaseReturns??[]).filter(row=>row.purchaseOrderId===orderId&&row.status==="completed").reduce((sum,row)=>sum+row.lines.reduce((value,line)=>value+Math.round(line.quantity*line.unitCostMinor),0),0);
  const orderDueMinor = (order: PurchaseOrder) => Math.max(0, orderTotalMinor(order) - returnedValue(order.id) - orderPaidMinor(order));
  const payableOrders = purchaseOrders.filter(order => order.status === "received" && orderDueMinor(order) > 0);
  const selectedPaymentOrder = payableOrders.find(order => order.id === paymentOrderId);
  const outstanding = purchaseOrders.filter(order => order.status === "ordered").length;
  const totalOrdered = useMemo(() => { const totals = new Map<string, number>(); for (const order of purchaseOrders) totals.set(order.currency, (totals.get(order.currency) ?? 0) + order.lines.reduce((sum, line) => sum + Math.round(line.quantity * line.unitCostMinor), 0)); return [...totals].map(([code, amount]) => money(amount, code)).join(" · ") || "—"; }, [purchaseOrders]);
  const totalPayables = useMemo(() => { const totals = new Map<string, number>(); for (const order of purchaseOrders.filter(item => item.status === "received")) { const total = order.lines.reduce((sum, line) => sum + Math.round(line.quantity * line.unitCostMinor), 0); const paid = supplierPayments.filter(payment => payment.purchaseOrderId === order.id).reduce((sum, payment) => sum + payment.amountMinor, 0); const due = Math.max(0, total - returnedValue(order.id) - paid); if (due) totals.set(order.currency, (totals.get(order.currency) ?? 0) + due); } return [...totals].map(([code,amount])=>money(amount,code)).join(" · ") || "—"; }, [purchaseOrders, supplierPayments, purchaseReturns]);

  async function addSupplier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!supplierName.trim()) return setError("Enter the supplier's name.");
    const now = new Date().toISOString();
    const supplier: Supplier = {
      id: makeId(), businessId, branchId, name: supplierName.trim(), contactName: supplierContact.trim(),
      phone: supplierPhone.trim(), email: supplierEmail.trim(), address: supplierAddress.trim(),
      notes: supplierNotes.trim(), createdAt: now, updatedAt: now, syncStatus: "local"
    };
    await db.suppliers.add(supplier);
    setSupplierName(""); setSupplierContact(""); setSupplierPhone(""); setSupplierEmail(""); setSupplierAddress(""); setSupplierNotes("");
    setSelectedSupplier(supplier.id);
  }

  async function createOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!selectedSupplier) return setError("Choose a supplier before creating a purchase order.");
    const validLines = lines.map(line => {
      const product = stock.find(item => item.id === line.productId);
      const quantity = Number(line.quantity);
      const cost = Number(line.unitCost);
      return { product, quantity, cost };
    });
    if (!validLines.length || validLines.some(line => !line.product || !Number.isFinite(line.quantity) || line.quantity <= 0 || !Number.isFinite(line.cost) || line.cost < 0)) {
      return setError("Choose a product and enter a valid quantity and unit cost for every line.");
    }
    if (validLines.some(line => line.product && ((line.product.branchId ?? primaryBranchId) || undefined) !== branchId)) return setError("Select the branch that owns the selected products before creating this purchase order.");
    const now = new Date().toISOString();
    const orderLines: PurchaseOrderLine[] = validLines.map(({ product, quantity, cost }) => ({
      productId: product!.id, description: product!.name, unit: product!.unit,
      quantity, receivedQuantity: 0, unitCostMinor: Math.round(cost * 100)
    }));
    const order: PurchaseOrder = {
      id: makeId(), businessId, branchId, reference: "PO-" + new Date().toISOString().slice(0, 10).replaceAll("-", "") + "-" + Math.random().toString(36).slice(2, 6).toUpperCase(),
      supplierId: selectedSupplier, status: "draft", approvalStatus: "pending", currency, notes: notes.trim(), lines: orderLines,
      createdAt: now, updatedAt: now, syncStatus: "local"
    };
    await db.purchaseOrders.add(order);
    setNotes(""); setLines([blankLine()]); setTab("orders");
  }

  async function recordSupplierPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const order = selectedPaymentOrder;
    const amount = Number(paymentAmount);
    const amountMinor = Math.round(amount * 100);
    if (!order) return setError("Choose a received purchase order.");
    if (!Number.isFinite(amount) || amount <= 0) return setError("Enter a valid payment amount.");
    const due = orderDueMinor(order);
    if (amountMinor > due) return setError("The payment exceeds the outstanding order balance of " + money(due, order.currency) + ".");
    const now = new Date().toISOString();
    const paymentBranchId = order.branchId ?? branchId;
    const openShift = paymentMethod === "Cash" ? await db.cashShifts.where("businessId").equals(businessId).filter(shift => shift.status === "open" && (shift.branchId ?? primaryBranchId) === (paymentBranchId ?? primaryBranchId)).first() : undefined;
    if (paymentMethod === "Cash" && !openShift) return setError("Open the cash register before recording a cash supplier payment.");
    if (paymentMethod === "Cash" && openShift && openShift.currency !== order.currency) return setError("Payment currency must match the open register currency (" + openShift.currency + ").");
    await db.entries.add({
      id: makeId(), businessId, branchId: paymentBranchId, shiftId: openShift?.id, kind: "supplier_payment",
      description: "Supplier payment · " + order.reference + (paymentNote.trim() ? " · " + paymentNote.trim() : ""),
      amountMinor, currency: order.currency, createdAt: now, syncStatus: "local",
      supplierId: order.supplierId, purchaseOrderId: order.id, paymentMethod
    });
    setPaymentAmount(""); setPaymentNote(""); setPaymentOrderId("");
  }

  async function setOrdered(order: PurchaseOrder) {
    if (order.approvalStatus !== "approved") { setError("Approve this purchase order before marking it as ordered."); return; }
    const updated = { ...order, status: "ordered" as const, orderedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), syncStatus: "local" as const };
    await db.purchaseOrders.put(updated);
  }

  async function receiveOrder(order: PurchaseOrder) {
    if (order.status !== "ordered") return;
    const supplier = people.find(person => person.id === order.supplierId);
    if (!window.confirm("Receive all outstanding quantities for " + order.reference + " from " + (supplier?.name ?? "this supplier") + "? Stock levels will increase.")) return;
    const now = new Date().toISOString();
    await db.transaction("rw", [db.products, db.purchaseOrders, db.inventoryMovements, db.inventoryBalances, db.inventoryWarehouses, db.inventoryBatches], async () => {
      for (const line of order.lines) {
        const product = await db.products.get(line.productId);
        if (product) {
          const received = line.quantity - line.receivedQuantity;
          await db.products.update(product.id, { quantity: product.quantity + received, updatedAt: now, syncStatus: "local" });
          if(received>0){
            const defaultWarehouse=(await db.inventoryWarehouses.where("businessId").equals(businessId).toArray()).find(w=>w.isDefault&&(!w.branchId||w.branchId===(order.branchId??branchId)));
            if(defaultWarehouse){const balance=(await db.inventoryBalances.where("businessId").equals(businessId).toArray()).find(b=>b.productId===product.id&&b.warehouseId===defaultWarehouse.id);if(balance)await db.inventoryBalances.update(balance.id,{quantity:balance.quantity+received,updatedAt:now,syncStatus:"local"});else await db.inventoryBalances.add({id:makeId(),businessId,productId:product.id,warehouseId:defaultWarehouse.id,quantity:received,updatedAt:now,branchId:order.branchId??branchId,syncStatus:"local"});}
            if(product.trackingMode==="batch")await db.inventoryBatches.add({id:makeId(),businessId,productId:product.id,batchNumber:order.reference+"-"+product.id.slice(0,6).toUpperCase(),quantity:received,receivedAt:now,unitCostMinor:line.unitCostMinor,warehouseId:defaultWarehouse?.id,branchId:order.branchId??branchId,syncStatus:"local"});
            await db.inventoryMovements.add({ id: makeId(), businessId, branchId: order.branchId ?? branchId, productId: product.id, productName: product.name, type: "purchase", quantityDelta: received, note: "Goods received against " + order.reference, occurredAt: now, createdAt: now, warehouseId:defaultWarehouse?.id, syncStatus: "local" });
          }
        }
      }
      await db.purchaseOrders.put({ ...order, status: "received", lines: order.lines.map(line => ({ ...line, receivedQuantity: line.quantity })), receivedAt: now, updatedAt: now, syncStatus: "local" });
    });
  }

  async function removeSupplier(supplier: Supplier) {
    if ((orders ?? []).some(order => order.supplierId === supplier.id) || allSupplierPayments.some(payment => payment.supplierId === supplier.id)) return setError("This supplier has purchasing or payment history. Keep the supplier record to preserve accounts payable records.");
    if (!window.confirm("Delete supplier " + supplier.name + "?")) return;
    await db.suppliers.delete(supplier.id);
    await queueRemoteDelete("suppliers", supplier.id, businessId);
  }

  async function cancelOrder(order: PurchaseOrder) {
    if (order.status === "received") return setError("Received orders cannot be cancelled because stock has already been updated.");
    if (!window.confirm("Cancel purchase order " + order.reference + "?")) return;
    await db.purchaseOrders.put({ ...order, status: "cancelled", updatedAt: new Date().toISOString(), syncStatus: "local" });
  }

  return <div className="procurement-page">
    <section className="panel procurement-overview">
      <div className="panel-title"><div><span className="eyebrow">SUPPLY OPERATIONS</span><h2>Procurement overview</h2></div><Truck/></div>
      <div className="analytics-summary procurement-summary">
        <div><small>Suppliers</small><strong>{people.length}</strong></div>
        <div><small>Purchase orders</small><strong>{purchaseOrders.length}</strong></div>
        <div><small>Awaiting delivery</small><strong>{outstanding}</strong></div>
        <div><small>Accounts payable</small><strong>{totalPayables}</strong></div>
      </div>
      <p className="muted">Create purchase orders, track supplier commitments and receive goods into inventory. Stock changes only when an order is received.</p>
    </section>
    <div className="analytics-controls procurement-tabs">
      <button type="button" className={tab === "orders" ? "period-button active" : "period-button"} onClick={() => { setTab("orders"); setError(""); }}>Purchase orders</button>
      <button type="button" className={tab === "suppliers" ? "period-button active" : "period-button"} onClick={() => { setTab("suppliers"); setError(""); }}>Suppliers</button>
    </div>
    {error && <div className="form-error" role="alert">{error}</div>}
    {tab === "suppliers" ? <>
      <section className="panel form-panel">
        <div className="panel-title"><div><span className="eyebrow">SUPPLIER DIRECTORY</span><h2>Add a supplier</h2></div><Truck/></div>
        <form className="record-form" onSubmit={addSupplier}>
          <label>Supplier / company name<input required maxLength={180} value={supplierName} onChange={event => setSupplierName(event.target.value)} placeholder="Company or individual"/></label>
          <div className="form-grid"><label>Contact person<input value={supplierContact} onChange={event => setSupplierContact(event.target.value)} placeholder="Contact name"/></label><label>Phone number<input value={supplierPhone} onChange={event => setSupplierPhone(event.target.value)} placeholder="Phone number"/></label></div>
          <div className="form-grid"><label>Email address<input type="email" value={supplierEmail} onChange={event => setSupplierEmail(event.target.value)} placeholder="supplier@example.com"/></label><label>Location / address<input value={supplierAddress} onChange={event => setSupplierAddress(event.target.value)} placeholder="Town, street or delivery point"/></label></div>
          <label>Notes<textarea rows={2} value={supplierNotes} onChange={event => setSupplierNotes(event.target.value)} placeholder="Payment terms, delivery notes or other details"/></label>
          <button className="button button-primary" type="submit"><Plus size={16}/> Save supplier</button>
        </form>
      </section>
      <section className="panel">
        <div className="panel-title"><div><span className="eyebrow">REGISTERED SUPPLIERS</span><h2>Supplier directory</h2></div><span className="chart-unit">{people.length} suppliers</span></div>
        {!people.length ? <div className="empty-state compact-empty"><p>No suppliers added yet.</p></div> : <div className="data-list">{people.map(supplier => <div className="data-row" key={supplier.id}><div><strong>{supplier.name}</strong><small>{[supplier.contactName, supplier.phone, supplier.email, supplier.address].filter(Boolean).join(" · ") || "No contact details"}</small></div><div className="data-row-end">{role !== "staff" && <button className="icon-action" type="button" aria-label={"Delete " + supplier.name} onClick={() => void removeSupplier(supplier)}><Trash2 size={15}/></button>}</div></div>)}</div>}
      </section>
    </> : <>
      <section className="panel form-panel">
        <div className="panel-title"><div><span className="eyebrow">PURCHASE REQUEST</span><h2>Create purchase order</h2></div><ClipboardList/></div>
        {!people.length ? <div className="empty-state compact-empty"><p>Add a supplier before creating a purchase order.</p><button className="button button-outline" type="button" onClick={() => setTab("suppliers")}>Add supplier</button></div> : !stock.length ? <div className="empty-state compact-empty"><p>Add products to your catalogue before ordering stock.</p></div> : <form className="record-form" onSubmit={createOrder}>
          <label>Supplier<select required value={selectedSupplier} onChange={event => setSelectedSupplier(event.target.value)}><option value="">Choose supplier</option>{people.map(supplier => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label>
          <label>Order currency<select value={currency} onChange={event => setCurrency(event.target.value)}>{enabledCurrencies.map(code => <option key={code}>{code}</option>)}</select></label>
          <div className="procurement-lines">{lines.map((line, index) => <div className="procurement-line" key={index}>
            <label>Product<select required value={line.productId} onChange={event => setLines(current => current.map((item, i) => i === index ? { ...item, productId: event.target.value } : item))}><option value="">Choose product</option>{stock.map(product => <option key={product.id} value={product.id}>{product.name} · {product.quantity} {product.unit} in stock</option>)}</select></label>
            <div className="form-grid"><label>Quantity<input required type="number" min="0.001" step="0.001" value={line.quantity} onChange={event => setLines(current => current.map((item, i) => i === index ? { ...item, quantity: event.target.value } : item))}/></label><label>Unit cost ({currency})<input required type="number" min="0" step="0.01" value={line.unitCost} onChange={event => setLines(current => current.map((item, i) => i === index ? { ...item, unitCost: event.target.value } : item))}/></label></div>
            {lines.length > 1 && <button className="text-action" type="button" onClick={() => setLines(current => current.filter((_, i) => i !== index))}>Remove line</button>}
          </div>)}</div>
          <button className="button button-outline" type="button" onClick={() => setLines(current => [...current, blankLine()])}>Add another item</button>
          <label>Order notes<textarea rows={2} value={notes} onChange={event => setNotes(event.target.value)} placeholder="Delivery date, terms or instructions"/></label>
          <button className="button button-primary" type="submit"><Plus size={16}/> Save purchase order</button>
        </form>}
      </section>
      <section className="panel">
        <div className="panel-title"><div><span className="eyebrow">PURCHASING REGISTER</span><h2>Purchase orders</h2></div><span className="chart-unit">{purchaseOrders.length} orders</span></div>
        {!purchaseOrders.length ? <div className="empty-state compact-empty"><p>No purchase orders have been created.</p></div> : <div className="data-list">{purchaseOrders.map(order => {
          const supplier = people.find(person => person.id === order.supplierId);
          const total = orderTotalMinor(order);
          const paid = orderPaidMinor(order);
          const due = orderDueMinor(order);
          return <article className="purchase-order" key={order.id}>
            <div className="purchase-order-head"><div><strong>{order.reference}</strong><small>{supplier?.name ?? "Supplier record unavailable"} · {dateLabel(order.createdAt)}</small></div><span className={"purchase-status " + order.status}>{order.status}{order.status === "draft" ? " · " + (order.approvalStatus ?? "pending approval") : ""}</span></div>
            <div className="purchase-order-lines">{order.lines.map((line, index) => <div className="purchase-order-line" key={index}><span>{line.description}<small>{line.receivedQuantity} of {line.quantity} {line.unit} received</small></span><strong>{line.quantity} × {money(line.unitCostMinor, order.currency)}</strong></div>)}</div>
            {order.notes && <p className="form-hint">{order.notes}</p>}
            <div className="purchase-order-foot"><div><strong>{money(total, order.currency)}</strong><small>Paid {money(paid, order.currency)} · Due {money(due, order.currency)}</small></div><div>{order.status === "draft" && canApproveTransactions && order.approvalStatus !== "approved" && <button className="button button-outline" type="button" onClick={() => void db.purchaseOrders.put({ ...order, approvalStatus: "approved", approvedBy: role, approvedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), syncStatus: "local" })}>Approve order</button>}{order.status === "draft" && ["owner","admin","manager"].includes(role) && order.approvalStatus === "pending" && <button className="text-action" type="button" onClick={() => void db.purchaseOrders.put({ ...order, approvalStatus: "rejected", updatedAt: new Date().toISOString(), syncStatus: "local" })}>Reject</button>}{order.status === "draft" && <button className="button button-outline" type="button" disabled={order.approvalStatus !== "approved"} onClick={() => void setOrdered(order)}>Mark ordered</button>}{order.status === "ordered" && <button className="button button-primary" type="button" onClick={() => void receiveOrder(order)}><PackageCheck size={15}/> Receive goods</button>}{(order.status === "draft" || order.status === "ordered") && <button className="text-action" type="button" onClick={() => void cancelOrder(order)}>Cancel order</button>}</div></div>
          </article>;
        })}</div>}
      </section>
    </>}
    <section className="panel form-panel">
      <div className="panel-title"><div><span className="eyebrow">ACCOUNTS PAYABLE</span><h2>Settle a supplier balance</h2></div><CreditCard/></div>
      <p className="muted">Payments are attached to received purchase orders, tracked separately from operating expenses and cannot exceed the remaining order balance.</p>
      {!payableOrders.length ? <div className="empty-state compact-empty"><p>No received purchase orders have an outstanding supplier balance.</p></div> : <form className="record-form" onSubmit={recordSupplierPayment}>
        <label>Received purchase order<select required value={paymentOrderId} onChange={event=>{setPaymentOrderId(event.target.value);setPaymentAmount("");}}><option value="">Choose an outstanding order</option>{payableOrders.map(order=><option key={order.id} value={order.id}>{order.reference} · {people.find(person=>person.id===order.supplierId)?.name ?? "Supplier"} · Due {money(orderDueMinor(order),order.currency)}</option>)}</select></label>
        {selectedPaymentOrder && <>
          <div className="backup-summary"><div><span>Order total</span><strong>{money(orderTotalMinor(selectedPaymentOrder),selectedPaymentOrder.currency)}</strong></div><div><span>Already paid</span><strong>{money(orderPaidMinor(selectedPaymentOrder),selectedPaymentOrder.currency)}</strong></div><div><span>Outstanding</span><strong>{money(orderDueMinor(selectedPaymentOrder),selectedPaymentOrder.currency)}</strong></div></div>
          <label>Payment amount ({selectedPaymentOrder.currency})<input required type="number" min="0.01" max={(orderDueMinor(selectedPaymentOrder)/100).toFixed(2)} step="0.01" value={paymentAmount} onChange={event=>setPaymentAmount(event.target.value)} placeholder="0.00"/></label>
          <label>Payment method<select value={paymentMethod} onChange={event=>setPaymentMethod(event.target.value)}>{["Cash","Mobile money","Bank transfer","Card","Other"].map(method=><option key={method}>{method}</option>)}</select></label>
          <label>Reference / note<input value={paymentNote} onChange={event=>setPaymentNote(event.target.value)} placeholder="Receipt number or payment reference"/></label>
        </>}
        <button className="button button-primary" type="submit" disabled={!selectedPaymentOrder}>Record supplier payment</button>
      </form>}
    </section>
    <section className="panel">
      <div className="panel-title"><div><span className="eyebrow">PAYMENT REGISTER</span><h2>Supplier payments</h2></div><span className="chart-unit">{supplierPayments.length} payments</span></div>
      {!supplierPayments.length ? <div className="empty-state compact-empty"><p>No supplier payments recorded yet.</p></div> : <div className="data-list">{supplierPayments.slice().sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(payment=><div className="data-row" key={payment.id}><div><strong>{payment.description}</strong><small>{dateLabel(payment.createdAt)} · {payment.paymentMethod ?? "Method not specified"}</small></div><strong className="expense-amount">−{money(payment.amountMinor,payment.currency)}</strong></div>)}</div>}
    </section>
    <section className="panel procurement-value"><div className="panel-title"><div><span className="eyebrow">PURCHASING VALUE</span><h2>Recorded order value</h2></div></div><p className="muted">{totalOrdered} across recorded orders, shown separately by currency.</p></section>
  </div>;
}
