import { useMemo, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Users, Gift, MessageSquare, Tags, TrendingUp } from "lucide-react";
import { db, type Customer, type CustomerGroup, type CustomerInteraction, type LoyaltyTransaction, type CustomerPrice } from "./lib/db";
import { money, dateLabel } from "./lib/format";

const makeId = () => crypto.randomUUID();

export default function CustomerCRM({ businessId, branchId, primaryBranchId, currencies }: { businessId:string; branchId:string; primaryBranchId:string; currencies:string[] }) {
  const [tab,setTab]=useState<"directory"|"groups"|"loyalty"|"pricing"|"communications">("directory");
  const [selectedCustomer,setSelectedCustomer]=useState(""); const [groupDraft,setGroupDraft]=useState("");
  const [name,setName]=useState(""); const [phone,setPhone]=useState(""); const [email,setEmail]=useState(""); const [address,setAddress]=useState(""); const [birthday,setBirthday]=useState(""); const [notes,setNotes]=useState(""); const [groupId,setGroupId]=useState("");
  const [groupName,setGroupName]=useState(""); const [groupDescription,setGroupDescription]=useState(""); const [groupDiscount,setGroupDiscount]=useState("0");
  const [interactionChannel,setInteractionChannel]=useState<CustomerInteraction["channel"]>("phone"); const [interactionDirection,setInteractionDirection]=useState<CustomerInteraction["direction"]>("outbound"); const [interactionSubject,setInteractionSubject]=useState(""); const [interactionNotes,setInteractionNotes]=useState("");
  const [points,setPoints]=useState("1"); const [pointsType,setPointsType]=useState<LoyaltyTransaction["type"]>("earned"); const [pointsDescription,setPointsDescription]=useState("");
  const [priceProduct,setPriceProduct]=useState(""); const [priceCustomer,setPriceCustomer]=useState(""); const [priceCurrency,setPriceCurrency]=useState(currencies[0]??"KES"); const [priceAmount,setPriceAmount]=useState("");
  const [message,setMessage]=useState(""); const [error,setError]=useState("");
  const scope=branchId==="all"?"":branchId;
  const customers=useLiveQuery(()=>db.customers.where("businessId").equals(businessId).toArray(),[businessId],[]);
  const groups=useLiveQuery(()=>db.customerGroups.where("businessId").equals(businessId).toArray(),[businessId],[]);
  const interactions=useLiveQuery(()=>db.customerInteractions.where("businessId").equals(businessId).toArray(),[businessId],[]);
  const loyalty=useLiveQuery(()=>db.loyaltyTransactions.where("businessId").equals(businessId).toArray(),[businessId],[]);
  const prices=useLiveQuery(()=>db.customerPrices.where("businessId").equals(businessId).toArray(),[businessId],[]);
  const products=useLiveQuery(()=>db.products.where("businessId").equals(businessId).toArray(),[businessId],[]);
  const entries=useLiveQuery(()=>db.entries.where("businessId").equals(businessId).toArray(),[businessId],[]);
  const inScope=<T extends {branchId?:string}>(rows:T[])=>scope?rows.filter(row=>(row.branchId??primaryBranchId)===scope):rows;
  const people=inScope(customers??[]).sort((a,b)=>a.name.localeCompare(b.name));
  const scopedGroups=inScope(groups??[]);
  const scopedInteractions=inScope(interactions??[]);
  const scopedLoyalty=inScope(loyalty??[]);
  const scopedPrices=inScope(prices??[]).filter(row=>!row.archived);
  const active=people.find(person=>person.id===selectedCustomer);
  const pointsBalance=(customerId:string)=>scopedLoyalty.filter(row=>row.customerId===customerId).reduce((sum,row)=>sum+(row.type==="redeemed"?-row.points:row.points),0);
  const spend=(customerId:string,currency=currencies[0]??"KES")=> (entries??[]).filter(row=>row.customerId===customerId&&row.kind==="sale"&&row.currency===currency).reduce((sum,row)=>sum+row.amountMinor,0);
  const customerCount=people.length;
  const spendByCurrency=new Map<string,number>(); for(const entry of (entries??[]).filter(row=>row.kind==="sale"&&people.some(person=>person.id===row.customerId)))spendByCurrency.set(entry.currency,(spendByCurrency.get(entry.currency)??0)+entry.amountMinor); const totalSpendLabel=[...spendByCurrency].map(([code,value])=>money(value,code)).join(" · ")||"—";
  const interactionsFor=(customerId:string)=>scopedInteractions.filter(row=>row.customerId===customerId).sort((a,b)=>b.occurredAt.localeCompare(a.occurredAt));
  const clear=()=>{setError("");setMessage("");};
  async function saveCustomer(event:FormEvent){
    event.preventDefault();clear();
    if(!name.trim())return setError("Enter the customer's name.");
    const now=new Date().toISOString();
    const customer:Customer={id:makeId(),businessId,branchId:branchId==="all"?(primaryBranchId||undefined):(branchId||undefined),name:name.trim(),phone:phone.trim(),notes:notes.trim(),email:email.trim(),address:address.trim(),birthday:birthday||undefined,groupId:groupId||undefined,createdAt:now,updatedAt:now,syncStatus:"local"};
    await db.customers.add(customer);setSelectedCustomer(customer.id);setName("");setPhone("");setEmail("");setAddress("");setBirthday("");setNotes("");setGroupId("");setMessage("Customer profile saved.");
  }
  async function saveGroup(event:FormEvent){
    event.preventDefault();clear();const discount=Number(groupDiscount);
    if(!groupName.trim())return setError("Enter a group name.");
    if(!Number.isFinite(discount)||discount<0||discount>100)return setError("Group discount must be between 0 and 100 percent.");
    const row:CustomerGroup={id:makeId(),businessId,branchId:branchId==="all"?(primaryBranchId||undefined):(branchId||undefined),name:groupName.trim(),description:groupDescription.trim(),discountPercent:discount,createdAt:new Date().toISOString(),syncStatus:"local"};
    await db.customerGroups.add(row);setGroupName("");setGroupDescription("");setGroupDiscount("0");setMessage("Customer group created.");
  }
  async function saveInteraction(event:FormEvent){
    event.preventDefault();clear();if(!selectedCustomer)return setError("Select a customer first.");
    if(!interactionSubject.trim())return setError("Enter a subject for the interaction.");
    const row:CustomerInteraction={id:makeId(),businessId,branchId:branchId==="all"?(primaryBranchId||undefined):(branchId||undefined),customerId:selectedCustomer,channel:interactionChannel,direction:interactionDirection,subject:interactionSubject.trim(),notes:interactionNotes.trim(),occurredAt:new Date().toISOString(),syncStatus:"local"};
    await db.customerInteractions.add(row);setInteractionSubject("");setInteractionNotes("");setMessage("Customer communication saved to history.");
  }
  async function assignGroup(){if(!active)return;await db.customers.update(active.id,{groupId:groupDraft||undefined,updatedAt:new Date().toISOString(),syncStatus:"local"});setMessage("Customer group updated.");}
  async function savePoints(event:FormEvent){
    event.preventDefault();clear();const value=Number(points);
    if(!selectedCustomer)return setError("Select a customer first.");
    if(!Number.isInteger(value)||value<=0)return setError("Points must be a positive whole number.");
    const balance=pointsBalance(selectedCustomer);
    if(pointsType==="redeemed"&&value>balance)return setError("The customer only has "+balance+" available points.");
    const row:LoyaltyTransaction={id:makeId(),businessId,branchId:branchId==="all"?(primaryBranchId||undefined):(branchId||undefined),customerId:selectedCustomer,type:pointsType,points:value,description:pointsDescription.trim()||(pointsType==="earned"?"Manual points award":pointsType==="redeemed"?"Reward redemption":"Points adjustment"),createdAt:new Date().toISOString(),syncStatus:"local"};
    await db.loyaltyTransactions.add(row);await db.customers.update(selectedCustomer,{loyaltyPoints:balance+(pointsType==="redeemed"?-value:value),updatedAt:new Date().toISOString(),syncStatus:"local"});setPoints("1");setPointsDescription("");setMessage("Loyalty points transaction recorded.");
  }
  async function savePrice(event:FormEvent){
    event.preventDefault();clear();const value=Number(priceAmount);
    if(!priceCustomer||!priceProduct)return setError("Choose a customer and product.");
    const pricedProduct=products?.find(row=>row.id===priceProduct);if(pricedProduct&&pricedProduct.currency!==priceCurrency)return setError("Customer-specific price must use the product currency ("+pricedProduct.currency+").");
    if(!Number.isFinite(value)||value<0)return setError("Enter a valid customer price.");
    const existing=scopedPrices.find(row=>row.customerId===priceCustomer&&row.productId===priceProduct);
    const row:CustomerPrice={id:existing?.id??makeId(),businessId,branchId:branchId==="all"?(primaryBranchId||undefined):(branchId||undefined),customerId:priceCustomer,productId:priceProduct,currency:priceCurrency,unitPriceMinor:Math.round(value*100),createdAt:existing?.createdAt??new Date().toISOString(),updatedAt:new Date().toISOString(),syncStatus:"local"};
    await db.customerPrices.put(row);setPriceAmount("");setMessage("Customer-specific price saved.");
  }
  async function removePrice(row:CustomerPrice){if(!window.confirm("Remove this customer-specific price?"))return;await db.customerPrices.put({...row,archived:true,updatedAt:new Date().toISOString(),syncStatus:"local"});}
  const selectedPoints=active?pointsBalance(active.id):0;
  const selectedSpend=active?spend(active.id):0;
  const selectedInteractions=active?interactionsFor(active.id):[];
  const selectedPrices=active?scopedPrices.filter(row=>row.customerId===active.id):[];
  const groupFor=(id?:string)=>scopedGroups.find(group=>group.id===id);
  const topCustomers=useMemo(()=>people.map(person=>({person,total:spend(person.id)})).sort((a,b)=>b.total-a.total).slice(0,5),[people,entries]);
  return <div className="crm-page customer-crm-module">
    <div className="crm-overview-layout">
      <section className="panel"><div className="panel-title"><div><span className="eyebrow">CUSTOMER RELATIONSHIPS</span><h2>Customer intelligence</h2></div><Users/></div>
        <div className="analytics-summary"><div><small>Customer profiles</small><strong>{customerCount}</strong></div><div><small>Recorded sales value</small><strong>{totalSpendLabel}</strong></div><div><small>Communication records</small><strong>{scopedInteractions.length}</strong></div><div><small>Active loyalty points</small><strong>{scopedLoyalty.reduce((sum,row)=>sum+(row.type==="redeemed"?-row.points:row.points),0)}</strong></div></div>
        <p className="muted">Customer records, purchase behaviour, credit activity, rewards and service history in one place.</p>
      </section>
      <section className="panel crm-section-switcher">
        <div className="customer-workspace-heading">
          <span className="eyebrow">CUSTOMER WORKSPACE</span>
          <p>Choose the customer area you want to manage.</p>
        </div>
        <nav className="customer-workspace-tabs" aria-label="Customer workspace">
          {([{value:"directory",label:"Directory & analytics"},{value:"groups",label:"Groups"},{value:"loyalty",label:"Loyalty"},{value:"pricing",label:"Customer pricing"},{value:"communications",label:"Communications"}] as const).map(item=><button key={item.value} type="button" className={tab===item.value?"active":""} aria-current={tab===item.value?"page":undefined} onClick={()=>{setTab(item.value);clear();}}>{item.label}</button>)}
        </nav>
      </section>
    </div>
    {error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="sync-message" role="status">{message}</p>}
    {tab==="directory"&&<>
      <div className="crm-directory-grid"><section className="panel form-panel"><div className="panel-title"><div><span className="eyebrow">CUSTOMER PROFILE</span><h2>Register a customer</h2></div><Plus/></div>
        <form className="record-form" onSubmit={saveCustomer}>
          <label>Customer / business name<input required maxLength={180} value={name} onChange={e=>setName(e.target.value)} /></label>
          <div className="form-grid"><label>Phone<input value={phone} onChange={e=>setPhone(e.target.value)} /></label><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} /></label></div>
          <div className="form-grid"><label>Address / location<input value={address} onChange={e=>setAddress(e.target.value)} /></label><label>Birthday (optional)<input type="date" value={birthday} onChange={e=>setBirthday(e.target.value)} /></label></div>
          <div className="form-grid"><label>Customer group<select value={groupId} onChange={e=>setGroupId(e.target.value)}><option value="">No group</option>{scopedGroups.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}</select></label><label>Account notes<input value={notes} onChange={e=>setNotes(e.target.value)} /></label></div>
          <button className="button button-primary" type="submit">Save customer profile</button>
        </form>
      </section>
      <section className="panel"><div className="panel-title"><div><span className="eyebrow">CUSTOMER SEGMENTS</span><h2>Directory and purchase analytics</h2></div><span className="chart-unit">{people.length} records</span></div>
        {!people.length?<div className="empty-state compact-empty"><p>No customers registered yet.</p></div>:<div className="data-list">{people.map(person=><article className="data-row" key={person.id}><div><strong>{person.name}</strong><small>{[person.phone,person.email,groupFor(person.groupId)?.name].filter(Boolean).join(" · ")||"No contact or group details"}</small></div><div className="data-row-end"><strong>{money(spend(person.id),currencies[0]??"KES")}</strong><button className="text-action" type="button" onClick={()=>setSelectedCustomer(person.id)}>View account</button></div></article>)}</div>}
      </section>
      <section className="panel"><div className="panel-title"><div><span className="eyebrow">CUSTOMER VALUE</span><h2>Highest recorded spend</h2></div><TrendingUp/></div>
        {!topCustomers.length?<p className="muted">Sales linked to customers will appear here.</p>:<div className="data-list">{topCustomers.map(({person,total})=><div className="data-row" key={person.id}><strong>{person.name}</strong><strong>{money(total,currencies[0]??"KES")}</strong></div>)}</div>}
      </section></div>
    </>}
    {tab==="groups"&&<>
      <section className="panel form-panel"><div className="panel-title"><div><span className="eyebrow">SEGMENTATION</span><h2>Create customer group</h2></div><Tags/></div>
        <form className="record-form" onSubmit={saveGroup}><label>Group name<input required value={groupName} onChange={e=>setGroupName(e.target.value)} placeholder="Wholesale, VIP, Retail…"/></label><label>Description<input value={groupDescription} onChange={e=>setGroupDescription(e.target.value)}/></label><label>Default group discount (%)<input type="number" min="0" max="100" step="0.01" value={groupDiscount} onChange={e=>setGroupDiscount(e.target.value)}/></label><button className="button button-primary" type="submit">Create group</button></form>
      </section>
      <section className="panel"><div className="panel-title"><div><span className="eyebrow">CUSTOMER SEGMENTS</span><h2>Groups and membership</h2></div></div>
        {!scopedGroups.length?<p className="muted">No customer groups yet.</p>:<div className="data-list">{scopedGroups.map(group=><div className="data-row" key={group.id}><div><strong>{group.name}</strong><small>{group.description||"No description"} · {people.filter(person=>person.groupId===group.id).length} customers</small></div><strong>{group.discountPercent}% discount</strong></div>)}</div>}
      </section>
    </>}
    {tab==="loyalty"&&<>
      <section className="panel form-panel"><div className="panel-title"><div><span className="eyebrow">REWARDS PROGRAMME</span><h2>Earn or redeem loyalty points</h2></div><Gift/></div>
        <form className="record-form" onSubmit={savePoints}><label>Customer<select required value={selectedCustomer} onChange={e=>setSelectedCustomer(e.target.value)}><option value="">Choose customer</option>{people.map(person=><option key={person.id} value={person.id}>{person.name} · {pointsBalance(person.id)} points</option>)}</select></label><div className="form-grid"><label>Transaction<select value={pointsType} onChange={e=>setPointsType(e.target.value as LoyaltyTransaction["type"])}><option value="earned">Award points</option><option value="redeemed">Redeem reward</option><option value="adjustment">Adjust points</option></select></label><label>Points<input type="number" min="1" step="1" value={points} onChange={e=>setPoints(e.target.value)}/></label></div><label>Reason / reward<input value={pointsDescription} onChange={e=>setPointsDescription(e.target.value)} placeholder="Purchase reward, birthday bonus, redemption…"/></label><button className="button button-primary" type="submit">Record points transaction</button></form>
      </section>
      <section className="panel"><div className="panel-title"><div><span className="eyebrow">POINTS REGISTER</span><h2>Customer rewards balances</h2></div></div>
        {!people.length?<p className="muted">Register customers to start a loyalty programme.</p>:<div className="data-list">{people.map(person=><div className="data-row" key={person.id}><div><strong>{person.name}</strong><small>{scopedLoyalty.filter(row=>row.customerId===person.id).length} points transactions</small></div><strong>{pointsBalance(person.id)} points</strong></div>)}</div>}
      </section>
    </>}
    {tab==="pricing"&&<>
      <section className="panel form-panel"><div className="panel-title"><div><span className="eyebrow">ACCOUNT PRICING</span><h2>Set customer-specific product price</h2></div><Tags/></div>
        <form className="record-form" onSubmit={savePrice}><label>Customer<select required value={priceCustomer} onChange={e=>setPriceCustomer(e.target.value)}><option value="">Choose customer</option>{people.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label><label>Product<select required value={priceProduct} onChange={e=>{setPriceProduct(e.target.value);const product=products?.find(row=>row.id===e.target.value);if(product){setPriceCurrency(product.currency);setPriceAmount((product.priceMinor/100).toFixed(2));}}}><option value="">Choose product</option>{inScope(products??[]).map(product=><option key={product.id} value={product.id}>{product.name} · {money(product.priceMinor,product.currency)}</option>)}</select></label><div className="form-grid"><label>Currency<select value={priceCurrency} onChange={e=>setPriceCurrency(e.target.value)}>{currencies.map(code=><option key={code}>{code}</option>)}</select></label><label>Special unit price<input required type="number" min="0" step="0.01" value={priceAmount} onChange={e=>setPriceAmount(e.target.value)}/></label></div><button className="button button-primary" type="submit">Save customer price</button></form>
      </section>
      <section className="panel"><div className="panel-title"><div><span className="eyebrow">PRICE BOOK</span><h2>Customer-specific prices</h2></div></div>
        {!scopedPrices.length?<p className="muted">No special customer prices have been set.</p>:<div className="data-list">{scopedPrices.map(row=><div className="data-row" key={row.id}><div><strong>{people.find(person=>person.id===row.customerId)?.name??"Customer"} · {products?.find(product=>product.id===row.productId)?.name??"Product"}</strong><small>Updated {dateLabel(row.updatedAt)}</small></div><strong>{money(row.unitPriceMinor,row.currency)}</strong><button className="text-action" type="button" onClick={()=>void removePrice(row)}>Remove</button></div>)}</div>}
      </section>
    </>}
    {tab==="communications"&&<>
      <section className="panel form-panel"><div className="panel-title"><div><span className="eyebrow">SERVICE HISTORY</span><h2>Log customer communication</h2></div><MessageSquare/></div>
        <form className="record-form" onSubmit={saveInteraction}><label>Customer<select required value={selectedCustomer} onChange={e=>setSelectedCustomer(e.target.value)}><option value="">Choose customer</option>{people.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label><div className="form-grid"><label>Channel<select value={interactionChannel} onChange={e=>setInteractionChannel(e.target.value as CustomerInteraction["channel"])}><option value="phone">Phone</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option><option value="in_person">In person</option><option value="other">Other</option></select></label><label>Direction<select value={interactionDirection} onChange={e=>setInteractionDirection(e.target.value as CustomerInteraction["direction"])}><option value="outbound">Outbound</option><option value="inbound">Inbound</option></select></label></div><label>Subject<input required value={interactionSubject} onChange={e=>setInteractionSubject(e.target.value)} placeholder="Payment follow-up, order enquiry…"/></label><label>Notes<textarea rows={3} value={interactionNotes} onChange={e=>setInteractionNotes(e.target.value)}/></label><button className="button button-primary" type="submit">Save communication record</button></form>
      </section>
      <section className="panel"><div className="panel-title"><div><span className="eyebrow">RECENT CONTACT</span><h2>Communication history</h2></div></div>
        {!scopedInteractions.length?<p className="muted">No customer communications recorded yet.</p>:<div className="data-list">{scopedInteractions.slice().sort((a,b)=>b.occurredAt.localeCompare(a.occurredAt)).map(row=><div className="data-row" key={row.id}><div><strong>{people.find(person=>person.id===row.customerId)?.name??"Customer"} · {row.subject}</strong><small>{dateLabel(row.occurredAt)} · {row.channel.replace("_"," ")} · {row.direction}{row.notes?" · "+row.notes:""}</small></div></div>)}</div>}
      </section>
    </>}
    {active&&<section className="panel crm-customer-detail"><div className="panel-title"><div><span className="eyebrow">SELECTED CUSTOMER</span><h2>{active.name}</h2></div><button className="text-action" type="button" onClick={()=>setSelectedCustomer("")}>Close details</button></div>
      <div className="analytics-summary"><div><small>Recorded sales</small><strong>{money(selectedSpend,currencies[0]??"KES")}</strong></div><div><small>Loyalty balance</small><strong>{selectedPoints} points</strong></div><div><small>Communications</small><strong>{selectedInteractions.length}</strong></div><div><small>Group</small><strong>{groupFor(active.groupId)?.name??"Unassigned"}</strong></div></div>
      <div className="form-grid"><label>Customer group<select value={groupDraft||active.groupId||""} onChange={e=>setGroupDraft(e.target.value)}><option value="">No group</option>{scopedGroups.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}</select></label><button className="button button-outline" type="button" onClick={()=>void assignGroup()}>Update customer group</button></div>
      <h3>Customer account activity</h3>{(entries??[]).filter(row=>row.customerId===active.id).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,10).map(row=><div className="data-row" key={row.id}><span>{row.description}<small>{dateLabel(row.createdAt)} · {row.kind}</small></span><strong>{money(row.amountMinor,row.currency)}</strong></div>)}
      {selectedPrices.length>0&&<><h3>Special prices</h3>{selectedPrices.map(row=><div className="data-row" key={row.id}><span>{products?.find(product=>product.id===row.productId)?.name??"Product"}</span><strong>{money(row.unitPriceMinor,row.currency)}</strong></div>)}</>}
    </section>}
  </div>;
}
