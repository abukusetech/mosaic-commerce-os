import { useEffect, useState, type FormEvent } from "react";
import { useBusiness } from "./AuthGate";
import { supabase } from "./lib/supabase";
import { Building2, Coins, GitBranch, Save, Plus, Trash2, Pencil, RefreshCw } from "lucide-react";

type BusinessProfile = {
  name:string; address:string; contact_email:string; contact_phone:string; tax_identifier:string;
  logo_url:string; receipt_footer:string; receipt_prefix:string; invoice_prefix:string;
  locale:string; timezone:string; date_format:string; number_format:string; default_tax_rate_basis_points:number;
};
type OnboardingProfile={version:number;industry:string;subcategory:string;business_size:string;employee_count:number;branch_count:number;shop_count:number;warehouse_count:number;operating_model:string;country:string;region:string;city:string;address:string;departments:string[];branch_locations?:string[];warehouse_locations?:string[];configured_at:string};
type ExchangeRate = {id:string;base_currency:string;quote_currency:string;rate:number;effective_at:string;source:string;note:string};
type FxConversion={id:string;from_currency:string;to_currency:string;source_amount_minor:number;target_amount_minor:number;fee_minor:number;reference_rate:number;applied_rate:number;realized_gain_loss_minor:number;occurred_at:string;note:string};
const currencyChoices=["KES","USD","EUR","GBP","NGN","GHS","UGX","TZS","ZAR","RWF","ETB","INR","AED","CAD","AUD","JPY","CNY","CHF"];
const emptyProfile:BusinessProfile={name:"",address:"",contact_email:"",contact_phone:"",tax_identifier:"",logo_url:"",receipt_footer:"",receipt_prefix:"RCP-",invoice_prefix:"INV-",locale:"en-KE",timezone:"Africa/Nairobi",date_format:"dd/MM/yyyy",number_format:"en-KE",default_tax_rate_basis_points:0};
const inputDate=()=>new Date().toISOString().slice(0,16);

export default function BusinessAdministration(){
 const {businessId,businessName,defaultCurrency,enabledCurrencies,saveCurrencySettings,branches,createBranch,updateBranch,removeBranchFromContext,role,updateBusinessName}=useBusiness();
 const [profile,setProfile]=useState<BusinessProfile>({...emptyProfile,name:businessName});
 const [onboardingProfile,setOnboardingProfile]=useState<OnboardingProfile>({version:1,industry:"Retail",subcategory:"",business_size:"Small",employee_count:1,branch_count:1,shop_count:1,warehouse_count:0,operating_model:"Retail",country:"Kenya",region:"",city:"",address:"",departments:[],branch_locations:[],warehouse_locations:[],configured_at:""});
 const [currencyDraft,setCurrencyDraft]=useState(enabledCurrencies);
 const [defaultDraft,setDefaultDraft]=useState(defaultCurrency);
 const [addCurrency,setAddCurrency]=useState("KES");
 const [rates,setRates]=useState<ExchangeRate[]>([]);
 const [conversions,setConversions]=useState<FxConversion[]>([]);
 const [fromCurrency,setFromCurrency]=useState(defaultCurrency);
 const [toCurrency,setToCurrency]=useState(enabledCurrencies.find(code=>code!==defaultCurrency)??"USD");
 const [sourceAmount,setSourceAmount]=useState("");
 const [targetAmount,setTargetAmount]=useState("");
 const [referenceRate,setReferenceRate]=useState("");
 const [conversionFee,setConversionFee]=useState("0");
 const [conversionNote,setConversionNote]=useState("");
 const [occurredAt,setOccurredAt]=useState(inputDate());
 const [base,setBase]=useState(defaultCurrency);
 const [quote,setQuote]=useState(enabledCurrencies.find(c=>c!==defaultCurrency)??"USD");
 const [rate,setRate]=useState("");
 const [effectiveAt,setEffectiveAt]=useState(inputDate());
 const [rateNote,setRateNote]=useState("");
 const [conversionAmount,setConversionAmount]=useState("1");
 const [conversionDate,setConversionDate]=useState(new Date().toISOString().slice(0,10));
 const [branchName,setBranchName]=useState("");
 const [branchCode,setBranchCode]=useState("");
 const [editingBranch,setEditingBranch]=useState("");
 const [branchDraft,setBranchDraft]=useState({name:"",code:""});
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const [showDeleteAccount,setShowDeleteAccount]=useState(false);
 const [deleteConfirmation,setDeleteConfirmation]=useState("");
 const [deletingAccount,setDeletingAccount]=useState(false);
 const canManage=role==="owner"||role==="admin";
 const setField=<K extends keyof BusinessProfile>(key:K,value:BusinessProfile[K])=>setProfile(current=>({...current,[key]:value}));

 async function deleteBusinessAccount(event:FormEvent){
  event.preventDefault();
  if(!supabase||role!=="owner"||deleteConfirmation!==businessName)return;
  setDeletingAccount(true);setError("");setMessage("");
  try{
   const {data:deleteData,error:deleteError}=await supabase.functions.invoke("delete-business-account",{body:{business_id:businessId,confirmation:businessName}});
   if(deleteError){
    let detail=deleteError.message;
    const context=(deleteError as any).context;
    if(context&&typeof context.json==="function"){
     try{const payload=await context.json();if(typeof payload?.error==="string")detail=payload.error;else if(typeof payload?.message==="string")detail=payload.message;}catch{/* retain the SDK error */}
    }
    throw new Error(detail);
   }
   if(!deleteData?.success)throw new Error("The server did not confirm account deletion.");
   await supabase.auth.signOut({scope:"local"});
   window.location.assign("/");
  }catch(e){setError(e instanceof Error?e.message:"Business account deletion failed. No success was confirmed.");setDeletingAccount(false);}
 }
 async function load(){
  if(!supabase)return;
  setError("");
  const [{data:business,error:businessError},{data:rateRows,error:rateError},{data:conversionRows,error:conversionError}]=await Promise.all([
   supabase.from("businesses").select("name,address,contact_email,contact_phone,tax_identifier,logo_url,receipt_footer,receipt_prefix,invoice_prefix,locale,timezone,date_format,number_format,default_tax_rate_basis_points,business_profile").eq("id",businessId).single(),
   supabase.from("business_exchange_rates").select("id,base_currency,quote_currency,rate,effective_at,source,note").eq("business_id",businessId).order("effective_at",{ascending:false}).limit(100),
   supabase.from("business_fx_conversions").select("id,from_currency,to_currency,source_amount_minor,target_amount_minor,fee_minor,reference_rate,applied_rate,realized_gain_loss_minor,occurred_at,note").eq("business_id",businessId).order("occurred_at",{ascending:false}).limit(100)
  ]);
  if(businessError)throw businessError;
  if(rateError)throw rateError;
  if(conversionError)throw conversionError;
  setProfile({...emptyProfile,...business,default_tax_rate_basis_points:Number(business.default_tax_rate_basis_points??0)});
  setOnboardingProfile({...onboardingProfile,...((business.business_profile??{}) as Partial<OnboardingProfile>)});
  setRates((rateRows??[]) as ExchangeRate[]);
  setConversions((conversionRows??[]) as FxConversion[]);
 }
 useEffect(()=>{void load().catch(e=>setError(e instanceof Error?e.message:"Could not load business settings."));},[businessId]);
 useEffect(()=>{setCurrencyDraft(enabledCurrencies);setDefaultDraft(defaultCurrency);setBase(defaultCurrency);},[enabledCurrencies,defaultCurrency]);

 async function saveProfile(event:FormEvent){
  event.preventDefault();if(!supabase||!canManage)return;
  if(!profile.name.trim())return setError("Business name is required.");
  try{new Intl.DateTimeFormat(profile.locale,{timeZone:profile.timezone}).format();}catch{return setError("Enter a valid timezone and locale.");}
  setBusy(true);setError("");setMessage("");
  const {error:saveError}=await supabase.from("businesses").update({
   name:profile.name.trim(),address:profile.address.trim(),contact_email:profile.contact_email.trim(),
   contact_phone:profile.contact_phone.trim(),tax_identifier:profile.tax_identifier.trim(),logo_url:profile.logo_url.trim(),
   receipt_footer:profile.receipt_footer.trim(),receipt_prefix:profile.receipt_prefix.trim(),invoice_prefix:profile.invoice_prefix.trim(),
   locale:profile.locale,timezone:profile.timezone,date_format:profile.date_format,number_format:profile.number_format,
   default_tax_rate_basis_points:Math.round(Number(profile.default_tax_rate_basis_points)||0)
  }).eq("id",businessId);
  if(saveError)setError(saveError.message);else{updateBusinessName(profile.name.trim());setMessage("Business profile and document settings saved.");}
  setBusy(false);
 }
 async function saveOnboardingProfile(event:FormEvent){event.preventDefault();if(!supabase||!canManage)return;const counts=[onboardingProfile.employee_count,onboardingProfile.branch_count,onboardingProfile.shop_count,onboardingProfile.warehouse_count];if(counts.some(value=>!Number.isInteger(Number(value))||Number(value)<0)||onboardingProfile.employee_count<1||onboardingProfile.branch_count<1)return setError("Enter valid business structure counts.");setBusy(true);setError("");setMessage("");const next={...onboardingProfile,version:1,configured_at:new Date().toISOString()};const {error:saveError}=await supabase.from("businesses").update({business_profile:next}).eq("id",businessId);if(saveError)setError(saveError.message);else{setOnboardingProfile(next);setMessage("Business configuration updated.");}setBusy(false);}
 async function saveCurrencies(){
  setBusy(true);setError("");setMessage("");
  try{await saveCurrencySettings(defaultDraft,currencyDraft);setMessage("Currency preferences saved.");}
  catch(e){setError(e instanceof Error?e.message:"Could not save currencies.");}
  finally{setBusy(false);}
 }
 async function addRate(event:FormEvent){
  event.preventDefault();if(!supabase||!canManage)return;
  const value=Number(rate);
  if(!Number.isFinite(value)||value<=0)return setError("Enter an exchange rate greater than zero.");
  if(base===quote)return setError("Choose two different currencies.");
  setBusy(true);setError("");setMessage("");
  const {data:{user}}=await supabase.auth.getUser();
  const {error:insertError}=await supabase.from("business_exchange_rates").insert({business_id:businessId,base_currency:base,quote_currency:quote,rate:value,effective_at:new Date(effectiveAt).toISOString(),source:"manual",note:rateNote.trim(),created_by:user?.id??null});
  if(insertError)setError(insertError.message);else{setRate("");setRateNote("");setMessage("Exchange rate added to history.");await load();}
  setBusy(false);
 }
 const conversionRate=[...rates].filter(item=>item.base_currency.trim()===base&&item.quote_currency.trim()===quote&&new Date(item.effective_at)<=new Date(conversionDate+"T23:59:59")).sort((a,b)=>b.effective_at.localeCompare(a.effective_at))[0];
 const pairHistory=[...rates].filter(item=>item.base_currency.trim()===base&&item.quote_currency.trim()===quote).sort((a,b)=>b.effective_at.localeCompare(a.effective_at));
 const latestPairRate=pairHistory[0];
 const previousPairRate=pairHistory[1];
 const rateMovement=latestPairRate&&previousPairRate?(Number(latestPairRate.rate)/Number(previousPairRate.rate)-1)*100:null;
 async function deleteRate(item:ExchangeRate){
  if(!supabase||!canManage||!window.confirm("Delete this exchange-rate record? Historical records using this rate will not be recalculated."))return;
  setBusy(true);const {error:deleteError}=await supabase.from("business_exchange_rates").delete().eq("business_id",businessId).eq("id",item.id);
  if(deleteError)setError(deleteError.message);else{setRates(rows=>rows.filter(row=>row.id!==item.id));setMessage("Exchange-rate record deleted.");}
  setBusy(false);
 }
 const currencyDigits=(code:string)=>new Intl.NumberFormat("en",{style:"currency",currency:code}).resolvedOptions().maximumFractionDigits??2;
 async function addConversion(event:FormEvent){
  event.preventDefault();if(!supabase||!canManage)return;
  const source=Number(sourceAmount),target=Number(targetAmount),reference=Number(referenceRate),fee=Number(conversionFee||0);
  if(fromCurrency===toCurrency)return setError("Choose two different currencies.");
  if(!Number.isFinite(source)||source<=0||!Number.isFinite(target)||target<0||!Number.isFinite(reference)||reference<=0||!Number.isFinite(fee)||fee<0)return setError("Check the source amount, target amount, reference rate and fee.");
  const sourceMinor=Math.round(source*10**currencyDigits(fromCurrency));
  const targetMinor=Math.round(target*10**currencyDigits(toCurrency));
  const feeMinor=Math.round(fee*10**currencyDigits(toCurrency));
  const expectedTargetMinor=Math.round(source*reference*10**currencyDigits(toCurrency));
  const gainLossMinor=targetMinor-feeMinor-expectedTargetMinor;
  setBusy(true);setError("");setMessage("");
  const {data:{user}}=await supabase.auth.getUser();
  const {error:insertError}=await supabase.from("business_fx_conversions").insert({business_id:businessId,from_currency:fromCurrency,to_currency:toCurrency,source_amount_minor:sourceMinor,target_amount_minor:targetMinor,fee_minor:feeMinor,reference_rate:reference,applied_rate:target/source,realized_gain_loss_minor:gainLossMinor,occurred_at:new Date(occurredAt).toISOString(),note:conversionNote.trim(),created_by:user?.id??null});
  if(insertError)setError(insertError.message);else{setSourceAmount("");setTargetAmount("");setReferenceRate("");setConversionFee("0");setConversionNote("");setMessage("Currency conversion recorded with its realized exchange difference.");await load();}
  setBusy(false);
 }
 async function deleteConversion(item:FxConversion){
  if(!supabase||!canManage)return;
  if(!window.confirm("Delete this FX conversion record?"))return;
  setBusy(true);const {error:deleteError}=await supabase.from("business_fx_conversions").delete().eq("business_id",businessId).eq("id",item.id);
  if(deleteError)setError(deleteError.message);else{setConversions(rows=>rows.filter(row=>row.id!==item.id));setMessage("FX conversion record deleted.");}
  setBusy(false);
 }
 async function saveBranch(event:FormEvent){
  event.preventDefault();if(!supabase||role!=="owner")return;
  setBusy(true);setError("");setMessage("");
  const {error:updateError}=await supabase.from("business_branches").update({name:branchDraft.name.trim(),code:branchDraft.code.trim().toUpperCase()}).eq("business_id",businessId).eq("id",editingBranch);
  if(updateError)setError(updateError.message);else{updateBranch(editingBranch,branchDraft.name.trim(),branchDraft.code.trim().toUpperCase());setEditingBranch("");setMessage("Branch updated.");}
  setBusy(false);
 }
 async function removeBranch(id:string){
  if(!supabase||role!=="owner")return;
  if(!window.confirm("Delete this branch? Existing records will be retained and detached from the branch."))return;
  setBusy(true);const {error:deleteError}=await supabase.from("business_branches").delete().eq("business_id",businessId).eq("id",id).eq("is_primary",false);
  if(deleteError)setError(deleteError.message);else{removeBranchFromContext(id);setMessage("Branch deleted. Existing records were not deleted.");}
  setBusy(false);
 }
 async function addBranch(event:FormEvent){
  event.preventDefault();setBusy(true);setError("");setMessage("");
  try{await createBranch(branchName,branchCode);setBranchName("");setBranchCode("");setMessage("Branch created.");}
  catch(e){setError(e instanceof Error?e.message:"Could not create branch.");}
  finally{setBusy(false);}
 }

 return <div className="administration-page">
  <section className="panel">
   <div className="panel-title"><div><span className="eyebrow">BUSINESS PROFILE / STAGE 17</span><h2>Operating profile and structure</h2></div><Building2/></div>
   <p className="muted">Maintain the business information collected during onboarding. Employee headcount is informational; invite individual team members separately.</p>
   <form className="record-form" onSubmit={saveOnboardingProfile}>
    <div className="form-grid"><label>Industry<select value={onboardingProfile.industry} onChange={e=>setOnboardingProfile(v=>({...v,industry:e.target.value}))}>{["Retail","Supermarket and grocery","Automotive and spare parts","Clothing and fashion","Computers and electronics","Wholesale and distribution","Food and hospitality","Manufacturing","Construction and hardware","Pharmacy and healthcare","Agriculture and farming","Beauty and personal care","Home and furniture","Logistics and transport","Professional services","Education and training","Other"].map(v=><option key={v}>{v}</option>)}</select></label><label>Subcategory<input value={onboardingProfile.subcategory} onChange={e=>setOnboardingProfile(v=>({...v,subcategory:e.target.value}))}/></label></div>
    <div className="form-grid"><label>Business size<select value={onboardingProfile.business_size} onChange={e=>setOnboardingProfile(v=>({...v,business_size:e.target.value}))}>{["Micro","Small","Medium","Large","Enterprise"].map(v=><option key={v}>{v}</option>)}</select></label><label>Operating model<select value={onboardingProfile.operating_model} onChange={e=>setOnboardingProfile(v=>({...v,operating_model:e.target.value}))}>{["Retail","Wholesale","Manufacturing","Services","Distribution","Mixed operations"].map(v=><option key={v}>{v}</option>)}</select></label></div>
    <div className="form-grid"><label>Employees<input type="number" min="1" max="1000000" value={onboardingProfile.employee_count} onChange={e=>setOnboardingProfile(v=>({...v,employee_count:Number(e.target.value)}))}/></label><label>Branches<input type="number" min="1" max="500" value={onboardingProfile.branch_count} onChange={e=>setOnboardingProfile(v=>({...v,branch_count:Number(e.target.value)}))}/></label><label>Shops / outlets<input type="number" min="0" max="5000" value={onboardingProfile.shop_count} onChange={e=>setOnboardingProfile(v=>({...v,shop_count:Number(e.target.value)}))}/></label><label>Warehouses<input type="number" min="0" max="500" value={onboardingProfile.warehouse_count} onChange={e=>setOnboardingProfile(v=>({...v,warehouse_count:Number(e.target.value)}))}/></label></div>
    <div className="form-grid"><label>Country<input maxLength={80} value={onboardingProfile.country} onChange={e=>setOnboardingProfile(v=>({...v,country:e.target.value}))}/></label><label>Region / county<input maxLength={100} value={onboardingProfile.region} onChange={e=>setOnboardingProfile(v=>({...v,region:e.target.value}))}/></label><label>Town / city<input maxLength={100} value={onboardingProfile.city} onChange={e=>setOnboardingProfile(v=>({...v,city:e.target.value}))}/></label><label>Street address<input maxLength={240} value={onboardingProfile.address} onChange={e=>setOnboardingProfile(v=>({...v,address:e.target.value}))}/></label></div>
    <label>Branch names and locations <span className="muted">One per line</span><textarea rows={3} value={(onboardingProfile.branch_locations??[]).join("\n")} onChange={e=>setOnboardingProfile(v=>({...v,branch_locations:e.target.value.split("\n").map(x=>x.trim()).filter(Boolean)}))}/></label><label>Warehouse names and locations <span className="muted">One per line</span><textarea rows={3} value={(onboardingProfile.warehouse_locations??[]).join("\n")} onChange={e=>setOnboardingProfile(v=>({...v,warehouse_locations:e.target.value.split("\n").map(x=>x.trim()).filter(Boolean)}))}/></label><button className="button button-primary" disabled={busy||!canManage}><Save size={15}/> Save business configuration</button>
   </form>
  </section>
  <section className="panel">
   <div className="panel-title"><div><span className="eyebrow">BUSINESS IDENTITY</span><h2>Business profile</h2></div><Building2/></div>
   <form className="record-form" onSubmit={saveProfile}>
    <label>Business name<input required maxLength={160} value={profile.name} onChange={e=>setField("name",e.target.value)}/></label>
    <label>Business address<textarea rows={2} value={profile.address} onChange={e=>setField("address",e.target.value)}/></label>
    <div className="form-grid"><label>Business email<input type="email" value={profile.contact_email} onChange={e=>setField("contact_email",e.target.value)}/></label><label>Business phone<input value={profile.contact_phone} onChange={e=>setField("contact_phone",e.target.value)}/></label></div>
    <div className="form-grid"><label>Tax identification number<input value={profile.tax_identifier} onChange={e=>setField("tax_identifier",e.target.value)}/></label><label>Logo URL<input type="url" value={profile.logo_url} onChange={e=>setField("logo_url",e.target.value)} placeholder="https://…"/></label></div>
    <button className="button button-primary" disabled={busy||!canManage}><Save size={15}/> Save business profile</button>
   </form>
  </section>
  <section className="panel">
   <div className="panel-title"><div><span className="eyebrow">DOCUMENT CONTROL</span><h2>Receipts, invoices and regional formats</h2></div></div>
   <form className="record-form" onSubmit={saveProfile}>
    <div className="form-grid"><label>Receipt reference prefix<input value={profile.receipt_prefix} onChange={e=>setField("receipt_prefix",e.target.value)}/></label><label>Invoice reference prefix<input value={profile.invoice_prefix} onChange={e=>setField("invoice_prefix",e.target.value)}/></label></div>
    <label>Receipt footer<textarea rows={2} value={profile.receipt_footer} onChange={e=>setField("receipt_footer",e.target.value)} placeholder="Thank you for your business."/></label>
    <div className="form-grid"><label>Default tax rate (%)<input type="number" min="0" max="100" step="0.01" value={profile.default_tax_rate_basis_points/100} onChange={e=>setField("default_tax_rate_basis_points",Math.round(Number(e.target.value||0)*100))}/></label><label>Timezone<input value={profile.timezone} onChange={e=>setField("timezone",e.target.value)}/></label></div>
    <div className="form-grid"><label>Locale<select value={profile.locale} onChange={e=>setField("locale",e.target.value)}><option value="en-KE">English (Kenya)</option><option value="en-US">English (United States)</option><option value="en-GB">English (United Kingdom)</option><option value="fr-FR">French (France)</option><option value="sw-KE">Kiswahili (Kenya)</option></select></label><label>Date format<select value={profile.date_format} onChange={e=>setField("date_format",e.target.value)}><option>dd/MM/yyyy</option><option>MM/dd/yyyy</option><option>yyyy-MM-dd</option></select></label></div>
    <label>Number format<select value={profile.number_format} onChange={e=>setField("number_format",e.target.value)}><option value="en-KE">1,234.56 · Kenya</option><option value="en-US">1,234.56 · US</option><option value="de-DE">1.234,56 · Germany</option><option value="fr-FR">1 234,56 · France</option></select></label>
    <button className="button button-primary" disabled={busy||!canManage}><Save size={15}/> Save document settings</button>
   </form>
  </section>
  <section className="panel">
   <div className="panel-title"><div><span className="eyebrow">CURRENCY CONTROL</span><h2>Enabled business currencies</h2></div><Coins/></div>
   <div className="record-form"><label>Default currency<select value={defaultDraft} onChange={e=>setDefaultDraft(e.target.value)}>{currencyDraft.map(code=><option key={code}>{code}</option>)}</select></label>
    <div className="form-grid"><label>Add currency<select value={addCurrency} onChange={e=>setAddCurrency(e.target.value)}>{currencyChoices.map(code=><option key={code} disabled={currencyDraft.includes(code)}>{code}</option>)}</select></label><button className="button button-outline" type="button" disabled={currencyDraft.includes(addCurrency)||currencyDraft.length>=18} onClick={()=>setCurrencyDraft(rows=>[...rows,addCurrency])}>Add currency</button></div>
    <div className="data-list">{currencyDraft.map(code=><div className="data-row" key={code}><div><strong>{code}{code===defaultDraft?" · Default":""}</strong><small>New records can use this currency</small></div>{code!==defaultDraft&&<button className="icon-action" type="button" aria-label={"Remove "+code} onClick={()=>setCurrencyDraft(rows=>rows.filter(item=>item!==code))}><Trash2 size={15}/></button>}</div>)}</div>
    <button className="button button-primary" type="button" disabled={busy||!canManage||!currencyDraft.length||!currencyDraft.includes(defaultDraft)} onClick={()=>void saveCurrencies()}>Save currency preferences</button>
   </div>
  </section>
  <section className="panel">
   <div className="panel-title"><div><span className="eyebrow">FOREIGN EXCHANGE</span><h2>Exchange rates and history</h2></div><RefreshCw/></div>
   <p className="muted">Rates are stored with their effective date. Adding a new rate preserves previous history; it does not rewrite old sales, expenses or account balances.</p>
   <form className="record-form" onSubmit={addRate}>
    <div className="form-grid"><label>Base currency<select value={base} onChange={e=>setBase(e.target.value)}>{currencyDraft.map(code=><option key={code}>{code}</option>)}</select></label><label>Quote currency<select value={quote} onChange={e=>setQuote(e.target.value)}>{currencyDraft.filter(code=>code!==base).map(code=><option key={code}>{code}</option>)}</select></label></div>
    <div className="form-grid"><label>Rate<input required type="number" min="0.0000000001" step="any" value={rate} onChange={e=>setRate(e.target.value)} placeholder="1.0000"/></label><label>Effective from<input required type="datetime-local" value={effectiveAt} onChange={e=>setEffectiveAt(e.target.value)}/></label></div>
    <label>Source or note<input value={rateNote} onChange={e=>setRateNote(e.target.value)} placeholder="Manual rate / bank quote / provider"/></label>
    <button className="button button-primary" disabled={busy||!canManage||currencyDraft.length<2}><Plus size={15}/> Add exchange rate</button>
   </form>
   <div className="fx-conversion-panel"><span className="eyebrow">HISTORICAL CONVERSION CHECK</span><div className="form-grid"><label>Amount<input type="number" min="0" step="any" value={conversionAmount} onChange={e=>setConversionAmount(e.target.value)}/></label><label>Conversion date<input type="date" value={conversionDate} onChange={e=>setConversionDate(e.target.value)}/></label></div><div className="fx-conversion-result"><span>Indicative converted value</span><strong>{conversionRate?Number(conversionAmount||0)*Number(conversionRate.rate):"Rate not available"} {conversionRate?quote:""}</strong><small>{conversionRate?"Using the latest stored rate effective on or before "+conversionDate+" ("+Number(conversionRate.rate).toLocaleString(undefined,{maximumFractionDigits:8})+")":"Add a historical rate for this currency pair and date."}</small></div>{latestPairRate&&<p className="muted">Latest stored rate: {Number(latestPairRate.rate).toLocaleString(undefined,{maximumFractionDigits:8})} {quote} per {base}{rateMovement!==null?" · Change from previous recorded rate: "+rateMovement.toFixed(2)+"%":""}</p>}</div>
   <div className="fx-conversion-panel"><span className="eyebrow">REALIZED FX CONVERSION</span><form className="record-form" onSubmit={addConversion}><div className="form-grid"><label>Source currency<select value={fromCurrency} onChange={e=>setFromCurrency(e.target.value)}>{currencyDraft.map(code=><option key={code}>{code}</option>)}</select></label><label>Target currency<select value={toCurrency} onChange={e=>setToCurrency(e.target.value)}>{currencyDraft.filter(code=>code!==fromCurrency).map(code=><option key={code}>{code}</option>)}</select></label></div><div className="form-grid"><label>Source amount<input required type="number" min="0.01" step="any" value={sourceAmount} onChange={e=>setSourceAmount(e.target.value)}/></label><label>Amount received<input required type="number" min="0" step="any" value={targetAmount} onChange={e=>setTargetAmount(e.target.value)}/></label></div><div className="form-grid"><label>Reference / book rate<input required type="number" min="0.0000000001" step="any" value={referenceRate} onChange={e=>setReferenceRate(e.target.value)}/></label><label>Fees in target currency<input type="number" min="0" step="any" value={conversionFee} onChange={e=>setConversionFee(e.target.value)}/></label></div><div className="form-grid"><label>Conversion date<input required type="datetime-local" value={occurredAt} onChange={e=>setOccurredAt(e.target.value)}/></label><label>Reference note<input value={conversionNote} onChange={e=>setConversionNote(e.target.value)}/></label></div><button className="button button-primary" disabled={busy||!canManage||currencyDraft.length<2}><Plus size={15}/> Record conversion</button></form><p className="muted">Realized difference is calculated in the target currency: amount received minus fees and the source amount valued at the reference rate. Use a documented book/reference rate. Currency minor-unit precision follows ISO currency formatting.</p></div>
   <div className="data-list"><strong>Recorded conversions</strong>{conversions.length?conversions.map(item=><div className="data-row" key={item.id}><div><strong>{(item.source_amount_minor/10**currencyDigits(item.from_currency.trim())).toLocaleString()} {item.from_currency.trim()} → {(item.target_amount_minor/10**currencyDigits(item.to_currency.trim())).toLocaleString()} {item.to_currency.trim()}</strong><small>Applied {Number(item.applied_rate).toLocaleString(undefined,{maximumFractionDigits:8})} · Reference {Number(item.reference_rate).toLocaleString(undefined,{maximumFractionDigits:8})} · {new Date(item.occurred_at).toLocaleString()} · FX {item.realized_gain_loss_minor>=0?"gain":"loss"} {(Math.abs(item.realized_gain_loss_minor)/10**currencyDigits(item.to_currency.trim())).toLocaleString()} {item.to_currency.trim()}</small></div>{canManage&&<button className="icon-action" type="button" aria-label="Delete conversion" disabled={busy} onClick={()=>void deleteConversion(item)}><Trash2 size={15}/></button>}</div>):<p className="muted">No currency conversions recorded.</p>}</div>
   <div className="data-list"><strong>Rate history</strong>{rates.length?rates.map(item=><div className="data-row" key={item.id}><div><strong>1 {item.base_currency.trim()} = {Number(item.rate).toLocaleString(undefined,{maximumFractionDigits:8})} {item.quote_currency.trim()}</strong><small>{new Date(item.effective_at).toLocaleString()} · {item.note||item.source}</small></div>{canManage&&<button className="icon-action" type="button" disabled={busy} aria-label="Delete exchange rate" onClick={()=>void deleteRate(item)}><Trash2 size={15}/></button>}</div>):<p className="muted">No exchange rates have been recorded yet.</p>}</div>
  </section>
  <section className="panel">
   <div className="panel-title"><div><span className="eyebrow">BRANCH ADMINISTRATION</span><h2>Business branches</h2></div><GitBranch/></div>
   <div className="data-list">{branches.map(item=><div className="data-row" key={item.id}>{editingBranch===item.id?<form className="branch-inline-form" onSubmit={saveBranch}><input aria-label="Branch name" required value={branchDraft.name} onChange={e=>setBranchDraft(v=>({...v,name:e.target.value}))}/><input aria-label="Branch code" required value={branchDraft.code} onChange={e=>setBranchDraft(v=>({...v,code:e.target.value}))}/><button className="button button-primary" disabled={busy}>Save</button></form>:<><div><strong>{item.name}{item.is_primary?" · Primary":""}</strong><small>{item.code}</small></div>{role==="owner"&&!item.is_primary&&<div className="data-row-end"><button className="icon-action" type="button" aria-label="Edit branch" onClick={()=>{setEditingBranch(item.id);setBranchDraft({name:item.name,code:item.code});}}><Pencil size={15}/></button><button className="icon-action" type="button" aria-label="Delete branch" disabled={busy} onClick={()=>void removeBranch(item.id)}><Trash2 size={15}/></button></div>}</>}</div>)}</div>
   {canManage&&<form className="record-form branch-create-form" onSubmit={addBranch}><div className="form-grid"><label>New branch name<input required value={branchName} onChange={e=>setBranchName(e.target.value)}/></label><label>Branch code<input required maxLength={12} value={branchCode} onChange={e=>setBranchCode(e.target.value.toUpperCase())}/></label></div><button className="button button-outline" disabled={busy}><Plus size={15}/> Add branch</button></form>}
  </section>
  {message&&<p className="auth-message" role="status">{message}</p>}{error&&<p className="form-error" role="alert">{error}</p>}
  <aside className="backup-notice"><strong>Important data handling</strong><p>Changing the default currency never converts historical records. Exchange-rate history is retained separately. Branch deletion detaches existing records instead of deleting them. Subscription billing and direct logo-file uploads require separate provider setup and are not activated by these settings.</p></aside>
  {role==="owner"&&<section className="business-danger-zone" aria-labelledby="business-danger-title">
   <div className="business-danger-copy"><span className="eyebrow">DANGER ZONE</span><h2 id="business-danger-title">Delete business account</h2><p>Permanently remove this business, its sales, inventory, customers, suppliers, finance records, branches, operational history and staff access. The owner login account will also be deleted. This cannot be undone.</p></div>
   {!showDeleteAccount?<button className="business-danger-button" type="button" onClick={()=>{setShowDeleteAccount(true);setDeleteConfirmation("");setError("");}}><Trash2 size={16}/> Delete business account</button>:
   <form className="business-delete-confirmation" onSubmit={deleteBusinessAccount}>
    <label>Type <strong>{businessName}</strong> to confirm permanent deletion<input autoComplete="off" value={deleteConfirmation} onChange={e=>setDeleteConfirmation(e.target.value)} placeholder="Enter the exact business name"/></label>
    <div className="business-delete-actions"><button className="button button-outline" type="button" disabled={deletingAccount} onClick={()=>{setShowDeleteAccount(false);setDeleteConfirmation("");}}>Cancel</button><button className="business-danger-button" type="submit" disabled={deletingAccount||deleteConfirmation!==businessName}>{deletingAccount?"Deleting business…":"Permanently delete everything"}</button></div>
   </form>}
  </section>}
 </div>;
}
